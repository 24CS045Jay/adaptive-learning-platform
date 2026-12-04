"""Agentic RAG as a LangGraph state machine.

START -> route --(smalltalk/offtopic)--> finalize
          |
          v academic
       rewrite  (light LLM: standalone question + sub-queries)
          |
       retrieve (hybrid dense+BM25+RRF, authorization-filtered)
          |
        grade   (light LLM: keep only passages that actually help)
          |
       decide --(nothing relevant & rounds left)--> refine --> retrieve
          |--(nothing relevant & no rounds left)--> no_answer --> finalize
          v
       generate (heavy LLM, strictly from numbered context, cites [n])
          |
        verify  (heavy LLM: is every claim supported by the context?)
          |--(ungrounded, 1st time)--> generate (stricter)   |--(ungrounded again)--> no_answer
          v
       finalize (citations, confidence, trace)

Fails closed: no relevant evidence => honest "not in the material" answer, never a guess.
"""
from __future__ import annotations

import json
import logging
import operator
import re
import time
from typing import Annotated, Any, Dict, List, Optional, TypedDict

from langgraph.graph import END, START, StateGraph

from app.config import get_settings
from app.learner_adaptive import (
    LearnerKnowledgeProfile,
    QueryLearningIntent,
    TeachingPlanner,
    analyze_query_and_intent,
    asdict,
)
from app.providers import get_llm, llm_text
from app.retriever import HybridRetriever, build_where

log = logging.getLogger("rag.agent")

NO_ANSWER = (
    "I couldn't find this in the course material that has been uploaded for your subject, so I "
    "won't guess. I've flagged it so your faculty can add or clarify the material."
)
SMALLTALK = "Hi! I'm your course assistant. Ask me anything about the material your faculty has uploaded."
OFFTOPIC = "I can only help with questions about your course material. Try asking about a topic from your subject."


class LLMUnavailable(RuntimeError):
    pass


class AgentState(TypedDict, total=False):
    # input
    question: str
    history: List[Dict[str, str]]
    subject_codes: List[str]
    subject_ids: List[str]
    department_id: Optional[str]
    document_ids: Optional[List[str]]
    learner_level: str
    response_language: str
    mode: str
    learner_profile: Optional[Dict[str, Any]]
    # working
    intent: str
    learning_intent: Optional[Dict[str, Any]]
    tool_used: Optional[str]
    tool_result: Optional[Any]
    standalone: str
    sub_queries: List[str]
    candidates: Dict[str, Dict[str, Any]]  # chunk_id -> {doc, score}
    relevant: List[Dict[str, Any]]
    round: int
    gen_attempt: int
    answer: str
    support: float
    grounded: bool
    # output
    confidence: float
    sources: List[Dict[str, Any]]
    understanding_check: Optional[Dict[str, Any]]
    trace: Annotated[List[Dict[str, Any]], operator.add]
    retrieval: Dict[str, Any]
    final: str



# ---------------------------------------------------------------- helpers
def _json(text: str) -> Optional[dict]:
    text = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except Exception:
        return None


def _t(node: str, **kw: Any) -> List[Dict[str, Any]]:
    return [{"node": node, "t": round(time.time(), 3), **kw}]


def _fmt_history(h: List[Dict[str, str]]) -> str:
    return "\n".join(f"{m['role']}: {m['content'][:400]}" for m in (h or [])[-4:]) or "(none)"


def _light(prompt: str) -> str:
    return llm_text(get_llm("light").invoke(prompt))


# ---------------------------------------------------------------- nodes
def route_node(s: AgentState) -> dict:
    q = s["question"].strip()
    intent = "academic"
    try:
        out = _json(
            _light(
                "TASK:ROUTE\nClassify the student message. Reply ONLY JSON "
                '{"intent":"academic|computation|graph|smalltalk|offtopic"}.\n'
                "- computation: calculations, arithmetic, formulas, math equations, matrix, statistics, or numerical solving.\n"
                "- graph: plot, draw, chart, or visual graphing.\n"
                "- academic: course concepts, definitions, theories, coding problems, algorithms.\n"
                "- smalltalk: greetings, thanks, pleasantries.\n"
                "- offtopic: completely unrelated topics (celebrity gossip, sports scores, weather).\n"
                f"RECENT CHAT:\n{_fmt_history(s.get('history', []))}\nQUESTION: {q}"
            )
        )
        if out and out.get("intent") in {"academic", "computation", "graph", "smalltalk", "offtopic"}:
            intent = out["intent"]
    except Exception as e:  # degrade: treat as academic
        log.warning("route failed (%s) -> academic", e)
    return {
        "intent": intent,
        "round": 0,
        "gen_attempt": 0,
        "candidates": {},
        "tool_used": None,
        "tool_result": None,
        "trace": _t("route", intent=intent),
    }


def rewrite_node(s: AgentState) -> dict:
    q = s["question"].strip()
    profile = LearnerKnowledgeProfile.from_dict(s.get("learner_profile"))
    intent_obj = analyze_query_and_intent(q, s.get("history", []), profile)

    standalone, subs = intent_obj.normalized_query or q, [intent_obj.normalized_query or q]
    try:
        out = _json(
            _light(
                "TASK:REWRITE\n"
                "Given the chat history and the student's current question:\n"
                "- If the question is an obvious follow-up or uses pronouns referring to the conversation, rewrite it to be self-contained.\n"
                "- If the question asks about a new distinct topic or concept, DO NOT force or blend the prior conversation topic into it.\n"
                'Reply ONLY JSON {"standalone":"...","sub_queries":["..."]}.\n'
                f"CHAT:\n{_fmt_history(s.get('history', []))}\nQUESTION: {q}\n"
            )
        )
        if out and out.get("standalone"):
            standalone = str(out["standalone"]).strip() or standalone
            subs = [str(x).strip() for x in (out.get("sub_queries") or []) if str(x).strip()][:3] or [standalone]
    except Exception as e:
        log.warning("rewrite failed (%s) -> raw question", e)

    # Scaffolding: if student has prerequisite gaps, also retrieve the prerequisite concept
    if intent_obj.needs_scaffolding and intent_obj.prerequisite_gaps:
        for gap in intent_obj.prerequisite_gaps[:2]:
            gap_q = f"{gap} definition principles"
            if gap_q not in subs:
                subs.append(gap_q)

    if standalone not in subs:
        subs = [standalone] + subs
    if q not in subs:
        subs.append(q)

    return {
        "standalone": standalone,
        "sub_queries": subs[:5],
        "learning_intent": asdict(intent_obj),
        "trace": _t("rewrite", queries=subs[:5], intent_goal=intent_obj.immediate_goal, gaps=intent_obj.prerequisite_gaps),
    }


def retrieve_node(s: AgentState) -> dict:
    cfg = get_settings()
    where = build_where(s.get("subject_codes"), s.get("department_id"), s.get("document_ids"), subject_ids=s.get("subject_ids"))
    retr = HybridRetriever(where=where, top_k=cfg.final_k + 3)
    cands = dict(s.get("candidates") or {})
    agg = {"dense_hits": 0, "sparse_hits": 0}
    for q in s["sub_queries"]:
        for doc, score in retr.search(q):
            cid = doc.metadata["chunk_id"]
            if cid not in cands or score > cands[cid]["score"]:
                cands[cid] = {"doc": doc, "score": score}
        agg["dense_hits"] += retr.last_trace.get("dense_hits", 0)
        agg["sparse_hits"] += retr.last_trace.get("sparse_hits", 0)
    ranked = sorted(cands.values(), key=lambda c: c["score"], reverse=True)[: cfg.final_k + 3]
    cands = {c["doc"].metadata["chunk_id"]: c for c in ranked}
    return {
        "candidates": cands,
        "retrieval": {"strategy": "hybrid_rrf", **agg, "candidates": len(cands)},
        "trace": _t("retrieve", round=s.get("round", 0), candidates=len(cands), **agg),
    }


def grade_node(s: AgentState) -> dict:
    cfg = get_settings()
    ranked = sorted(s["candidates"].values(), key=lambda c: c["score"], reverse=True)
    if not ranked:
        return {"relevant": [], "trace": _t("grade", kept=0)}
    block = "\n".join(f"[P{i+1}] {c['doc'].page_content[:1800]}" for i, c in enumerate(ranked))
    keep = None
    target_q = s.get("question", "").strip() or s["standalone"]
    try:
        out = _json(
            _light(
                "TASK:GRADE\nFor each passage decide if it contains information that helps answer the "
                "question. If a passage explains, defines, or discusses concepts in either question, mark it relevant.\n"
                'Reply ONLY JSON {"grades":[{"id":1,"relevant":true}, ...]}.\n'
                f"QUESTION: {s['standalone']}\nORIGINAL_QUESTION: {target_q}\nPASSAGES:\n{block}"
            )
        )
        if out and isinstance(out.get("grades"), list):
            ok = {int(g["id"]) for g in out["grades"] if g.get("relevant")}
            keep = [c for i, c in enumerate(ranked) if (i + 1) in ok]
    except Exception as e:
        log.warning("grade failed (%s) -> score threshold", e)
    if keep is None:  # grader unavailable: fall back to score threshold
        keep = [c for c in ranked if c["score"] >= cfg.min_relevance * 2]
    keep = keep[: cfg.final_k]
    return {"relevant": keep, "trace": _t("grade", kept=len(keep), of=len(ranked))}


def refine_node(s: AgentState) -> dict:
    """Round > 0: ask the light LLM for alternative search phrasings (never widens access scope)."""
    q = s.get("question", "").strip() or s["standalone"]
    alts: List[str] = [q]
    try:
        out = _json(
            _light(
                "TASK:REWRITE\nThe first search found nothing useful. Give 2 alternative search phrasings or synonyms for the question.\n"
                'Reply ONLY JSON {"standalone":"...","sub_queries":["..."]}.\n'
                f"QUESTION: {q}\n"
            )
        )
        if out:
            alts = [str(x) for x in (out.get("sub_queries") or []) if str(x).strip()]
    except Exception as e:
        log.warning("refine failed (%s)", e)
    # lexical fallback: keep only content words
    from app.providers import tokenize

    alts.append(" ".join(tokenize(q)) or q)
    seen, uniq = set(), []
    for a in alts:
        if a not in seen and a != q:
            seen.add(a)
            uniq.append(a)
    return {"sub_queries": uniq[:3] or [q], "round": s.get("round", 0) + 1, "trace": _t("refine", queries=uniq[:3])}


def _ctx_block(rel: List[Dict[str, Any]]) -> str:
    parts = []
    for i, c in enumerate(rel, 1):
        m = c["doc"].metadata
        parts.append(f"[{i}] ({m.get('file_name','doc')}, p.{m.get('page','?')})\n{c['doc'].page_content}")
    return "\n".join(parts)


_LEVEL = {
    "beginner": "Explain simply with an everyday intuitive analogy, define basic jargon, and focus on fundamental intuition.",
    "intermediate": "Explain clearly with standard academic rigor, key mechanisms, and practical applications.",
    "advanced": "Be concise and precise; include mathematical depth, algorithmic complexity, nuances, and edge cases.",
}

_LANG_NAMES = {
    "en": "English",
    "gu": "Gujarati (ગુજરાતી)",
    "hi": "Hindi (हिन्दी)",
    "mr": "Marathi (मराठी)",
    "bn": "Bengali (বাংলা)",
    "ta": "Tamil (தமிழ்)",
    "te": "Telugu (తెలుగు)",
    "es": "Spanish (Español)",
    "fr": "French (Français)",
}


def generate_node(s: AgentState) -> dict:
    attempt = s.get("gen_attempt", 0)
    strict = (
        "\nYour previous draft contained unsupported statements. Use ONLY facts explicitly in the "
        "context; drop anything you cannot cite."
        if attempt > 0
        else ""
    )
    lang = s.get("response_language", "en")
    lang_inst = ""
    if lang and lang != "en":
        lang_name = _LANG_NAMES.get(lang, lang)
        lang_inst = (
            f"\nLANGUAGE REQUIREMENT: Formulate your entire educational explanation in {lang_name}. "
            "Use natural, fluent phrasing. Preserve core technical terms (e.g., 'Overfitting', 'MapReduce', 'Pipeline') "
            "in English or alongside the translated term (e.g., 'ઓવરફિટિંગ (Overfitting)'). "
            "Keep code keywords, programming syntax, mathematical equations, and source citation markers like [1] untouched."
        )

    q_lower = (s.get("standalone") or s.get("question") or "").lower()
    visual_requested = bool(
        re.search(r"\b(flowchart|diagram|concept\s*map|visualize|visualise|chart|plot|draw|graph|mindmap|mind\s*map)\b", q_lower)
        or s.get("intent") == "graph"
    )

    if visual_requested:
        tutor_formatting = (
            "\nTEACHING FORMATTING GUIDELINES (VISUAL REQUESTED):\n"
            "- The student explicitly requested a visual representation. Include a clean, valid ```mermaid diagram "
            "or ```json:chart specification that directly matches the concepts in context.\n"
            "- Do not invent fake data or arbitrary nodes.\n"
            "- Structure your explanation clearly with Markdown.\n"
            "- Format code with language syntax tags (e.g. ```python), formulas with LaTeX ($inline$ or $$block$$).\n"
            "- Cite numbered context inline like [1] or [2][3] after the sentences they support."
        )
    else:
        tutor_formatting = (
            "\nTEACHING FORMATTING GUIDELINES:\n"
            "- CRITICAL RULE: Do NOT generate any flowchart, mermaid diagram, concept map, or chart specification unless explicitly asked.\n"
            "- Answer directly and naturally using clear, beautiful Markdown with appropriate headings, bullet points, comparisons, and intuitive analogies.\n"
            "- Format code with language syntax tags (e.g. ```python), formulas with LaTeX ($inline$ or $$block$$).\n"
            "- Cite numbered context inline like [1] or [2][3] after the sentences they support."
        )

    prof_dict = s.get("learner_profile")
    profile = LearnerKnowledgeProfile.from_dict(prof_dict)
    intent_dict = s.get("learning_intent")
    if intent_dict and isinstance(intent_dict, dict):
        try:
            intent_obj = QueryLearningIntent(**intent_dict)
        except Exception:
            intent_obj = analyze_query_and_intent(s["question"], s.get("history", []), profile)
    else:
        intent_obj = analyze_query_and_intent(s["question"], s.get("history", []), profile)

    effective_mode = s.get("mode", profile.preferred_teaching_mode or "ask_tutor")
    adaptive_plan = TeachingPlanner.generate_instruction(intent_obj, profile, effective_mode)

    prompt = (
        "TASK:ANSWER\nYou are an expert university AI tutor. Answer the student's question using the "
        "numbered context below. Cite sources inline like [1] or [2][3] after the sentences they support. "
        "Do not invent facts outside the context. If the context does not contain the answer, reply exactly "
        f"INSUFFICIENT_CONTEXT.\n{adaptive_plan}{lang_inst}{tutor_formatting}{strict}\n"
        f"CONTEXT:\n{_ctx_block(s['relevant'])}\n"
        f"QUESTION: {s['standalone']}\n"
    )
    try:
        ans = llm_text(get_llm("heavy").invoke(prompt)).strip()
    except Exception as e:
        raise LLMUnavailable(f"All LLM providers failed during generation: {str(e)[:300]}")
    return {"answer": ans, "gen_attempt": attempt + 1, "trace": _t("generate", attempt=attempt + 1, chars=len(ans), mode=effective_mode)}


def compute_node(s: AgentState) -> dict:
    from app.tools.registry import get_tool_registry
    q = s.get("standalone") or s["question"]
    intent = s.get("intent", "computation")
    reg = get_tool_registry()
    tool_used = "calculator"
    tool_out = None

    if intent == "graph" or any(w in q.lower() for w in ["plot", "graph", "chart"]):
        tool_used = "generate_chart"
        try:
            spec = _json(_light(
                f"TASK:EXTRACT_CHART_PARAMS\nGiven the user request, output JSON for generate_chart: "
                f'{{"chart_type":"line|bar|histogram|function","title":"...","x_data":"...","y_data":"...","x_label":"...","y_label":"..."}}\n'
                f"REQUEST: {q}"
            ))
            if spec and isinstance(spec, dict):
                tool_out = reg.execute("generate_chart", **spec)
            else:
                tool_out = reg.execute("generate_chart", chart_type="function", title="Course Plot", x_data="x", y_data="sin(x)")
        except Exception as e:
            tool_out = {"success": False, "error": str(e)}
    else:
        calc_spec = _json(_light(
            f"TASK:EXTRACT_MATH\nGiven the student question, extract the exact mathematical expression to evaluate, or a short educational python snippet.\n"
            f'Reply ONLY JSON {{"tool":"calculator|python_executor","expression":"...","code":"..."}}.\n'
            f"QUESTION: {q}"
        ))
        if calc_spec and calc_spec.get("tool") == "python_executor" and calc_spec.get("code"):
            tool_used = "python_executor"
            tool_out = reg.execute("python_executor", code=calc_spec["code"])
        elif calc_spec and calc_spec.get("expression"):
            tool_used = "calculator"
            tool_out = reg.execute("calculator", expression=calc_spec["expression"])
        else:
            tool_used = "calculator"
            tool_out = reg.execute("calculator", expression=q)

    ctx = _ctx_block(s.get("relevant", [])) if s.get("relevant") else "(No specific course formula document needed)"
    chart_md = tool_out.get("markdown", "") if isinstance(tool_out, dict) else ""
    calc_str = str(tool_out)
    explanation_prompt = (
        f"TASK:EXPLAIN_COMPUTATION\n"
        f"You are an expert university AI tutor. Explain the solution to the student clearly with step-by-step mathematical reasoning.\n"
        f"Verified Tool Output: {calc_str}\n"
        f"Course Reference Context: {ctx}\n"
        f"Student Question: {q}\n\n"
        f"Guidelines:\n"
        f"1. State the calculated or generated answer clearly upfront.\n"
        f"2. Show the mathematical steps, definitions, and equations using LaTeX notation ($...$).\n"
        f"3. If a chart markdown was generated ({chart_md}), embed it in your response.\n"
        f"4. Cite course material [1] if the context provided relevant formulas or definitions.\n"
    )
    try:
        ans = llm_text(get_llm("heavy").invoke(explanation_prompt)).strip()
    except Exception:
        ans = f"Calculated Result: {calc_str}\n\n{chart_md}"

    return {
        "answer": ans,
        "tool_used": tool_used,
        "tool_result": tool_out,
        "support": 1.0,
        "grounded": True,
        "trace": _t("compute", tool=tool_used, result=str(tool_out)[:100]),
    }



def verify_node(s: AgentState) -> dict:
    ans = s["answer"]
    if ans.strip().startswith("INSUFFICIENT_CONTEXT"):
        return {"support": 0.0, "grounded": False, "trace": _t("verify", verdict="insufficient")}
    support, verdict = 0.7, "unverified"
    try:
        out = _json(
            llm_text(
                get_llm("heavy").invoke(
                    "TASK:VERIFY\nCheck whether every factual claim in the ANSWER is supported by the CONTEXT. "
                    'Reply ONLY JSON {"supported_ratio":0.0-1.0,"verdict":"grounded|ungrounded"}.\n'
                    f"ANSWER: {ans}\nCONTEXT: {_ctx_block(s['relevant'])}"
                )
            )
        )
        if out and "supported_ratio" in out:
            support = max(0.0, min(1.0, float(out["supported_ratio"])))
            verdict = str(out.get("verdict", "grounded" if support >= 0.6 else "ungrounded"))
    except Exception as e:
        log.warning("verify failed (%s) -> neutral", e)
    return {"support": support, "grounded": support >= 0.6, "trace": _t("verify", support=support, verdict=verdict)}


def no_answer_node(s: AgentState) -> dict:
    return {"final": NO_ANSWER, "grounded": False, "confidence": 0.1, "sources": [], "trace": _t("no_answer")}


def finalize_node(s: AgentState) -> dict:
    intent = s.get("intent", "academic")
    if intent == "smalltalk":
        return {"final": SMALLTALK, "grounded": True, "confidence": 1.0, "sources": [], "trace": _t("finalize")}
    if intent == "offtopic":
        return {"final": OFFTOPIC, "grounded": True, "confidence": 1.0, "sources": [], "trace": _t("finalize")}
    if s.get("final"):  # no_answer path already filled it
        return {"trace": _t("finalize")}

    rel = s.get("relevant") or []
    ans = s.get("answer", "")

    if s.get("tool_used"):
        sources = []
        for idx, r in enumerate(rel, 1):
            m = r["doc"].metadata
            sources.append({
                "document_id": m.get("document_id"),
                "file_name": m.get("file_name"),
                "page": m.get("page"),
                "chunk_index": m.get("chunk_index"),
                "section": m.get("heading") or None,
                "snippet": r["doc"].page_content[:240],
                "score": r["score"],
                "ref": idx,
            })
        return {
            "final": ans,
            "confidence": 0.98,
            "sources": sources,
            "trace": _t("finalize", confidence=0.98, tool_used=s.get("tool_used")),
        }

    cited = sorted({int(n) for grp in re.findall(r"\[(\d+(?:\s*,\s*\d+)*)\]", ans) for n in re.split(r"\s*,\s*", grp)})
    cited = [n for n in cited if 1 <= n <= len(rel)] or list(range(1, len(rel) + 1))
    sources = []
    for n in cited:
        m = rel[n - 1]["doc"].metadata
        sources.append(
            {
                "document_id": m.get("document_id"),
                "file_name": m.get("file_name"),
                "page": m.get("page"),
                "chunk_index": m.get("chunk_index"),
                "section": m.get("heading") or None,
                "snippet": rel[n - 1]["doc"].page_content[:240],
                "score": rel[n - 1]["score"],
                "ref": n,
            }
        )
    top = max((c["score"] for c in rel), default=0.0)
    frac = len(rel) / max(1, len(s.get("candidates", {})) or 1)
    conf = 0.40 * s.get("support", 0.0) + 0.35 * min(1.0, top / 0.7) + 0.25 * min(1.0, frac * 2)

    # Extract formative understanding check if generated
    check_data = None
    check_match = re.search(r"###\s*💡\s*Quick Concept Check\s*\n+([\s\S]*?)(?=\n###|\Z)", ans)
    if check_match:
        cq = check_match.group(1).strip()
        if cq:
            check_data = {
                "question": cq,
                "topic": (s.get("learning_intent") or {}).get("topic") or "Course Concept",
                "subtopic": (s.get("learning_intent") or {}).get("subtopic"),
            }

    return {
        "final": ans,
        "confidence": round(max(0.0, min(1.0, conf)), 3),
        "sources": sources,
        "understanding_check": check_data,
        "trace": _t("finalize", confidence=round(conf, 3), cited=cited),
    }


# ---------------------------------------------------------------- edges
def after_route(s: AgentState) -> str:
    return "rewrite" if s.get("intent") in {"academic", "computation", "graph"} else "finalize"


def after_grade(s: AgentState) -> str:
    if s.get("intent") in {"computation", "graph"}:
        return "compute"
    if s.get("relevant"):
        return "generate"
    return "refine" if s.get("round", 0) < get_settings().max_rounds - 1 else "no_answer"


def after_generate(s: AgentState) -> str:
    return "no_answer" if s["answer"].strip().startswith("INSUFFICIENT_CONTEXT") else "verify"


def after_verify(s: AgentState) -> str:
    if s.get("grounded"):
        return "finalize"
    return "generate" if s.get("gen_attempt", 0) < 2 else "no_answer"


def build_graph():
    g = StateGraph(AgentState)
    for name, fn in [
        ("route", route_node), ("rewrite", rewrite_node), ("retrieve", retrieve_node), ("grade", grade_node),
        ("compute", compute_node), ("refine", refine_node), ("generate", generate_node), ("verify", verify_node),
        ("no_answer", no_answer_node), ("finalize", finalize_node),
    ]:
        g.add_node(name, fn)
    g.add_edge(START, "route")
    g.add_conditional_edges("route", after_route, {"rewrite": "rewrite", "finalize": "finalize"})
    g.add_edge("rewrite", "retrieve")
    g.add_edge("retrieve", "grade")
    g.add_conditional_edges("grade", after_grade, {"generate": "generate", "compute": "compute", "refine": "refine", "no_answer": "no_answer"})
    g.add_edge("compute", "finalize")
    g.add_edge("refine", "retrieve")
    g.add_conditional_edges("generate", after_generate, {"verify": "verify", "no_answer": "no_answer"})
    g.add_conditional_edges("verify", after_verify, {"finalize": "finalize", "generate": "generate", "no_answer": "no_answer"})
    g.add_edge("no_answer", "finalize")
    g.add_edge("finalize", END)
    return g.compile()


_graph = None


def get_graph():
    global _graph
    if _graph is None:
        _graph = build_graph()
    return _graph


def ask(
    question: str,
    *,
    subject_codes: Optional[List[str]] = None,
    subject_ids: Optional[List[str]] = None,
    department_id: Optional[str] = None,
    document_ids: Optional[List[str]] = None,
    history: Optional[List[Dict[str, str]]] = None,
    learner_level: str = "intermediate",
    response_language: str = "en",
    mode: str = "ask_tutor",
    learner_profile: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    t0 = time.time()
    st = get_graph().invoke(
        {
            "question": question,
            "history": history or [],
            "subject_codes": subject_codes or [],
            "subject_ids": subject_ids or [],
            "department_id": department_id,
            "document_ids": document_ids,
            "learner_level": learner_level,
            "response_language": response_language,
            "mode": mode,
            "learner_profile": learner_profile,
            "trace": [],
        },
        config={"recursion_limit": 25},
    )

    final_ans = st.get("final", NO_ANSWER)

    q_lower = question.lower()
    visual_requested = bool(
        re.search(r"\b(flowchart|diagram|concept\s*map|visualize|visualise|chart|plot|draw|graph|mindmap|mind\s*map)\b", q_lower)
        or st.get("intent") == "graph"
    )

    # Extract chart data if present in markdown codeblock or returned by tool
    chart_data = None
    if st.get("tool_used") == "generate_chart" and isinstance(st.get("tool_result"), dict):
        chart_data = st.get("tool_result")
    elif visual_requested:
        chart_match = re.search(r"```(?:json:chart|chart)\s*([\s\S]*?)```", final_ans)
        if chart_match:
            try:
                chart_data = json.loads(chart_match.group(1).strip())
            except Exception:
                pass
    else:
        # Strip unrequested visual/chart blocks from the final answer
        final_ans = re.sub(r"```(?:json:chart|chart)\s*[\s\S]*?```\n*", "", final_ans).strip()
        final_ans = re.sub(r"```mermaid\s*[\s\S]*?```\n*", "", final_ans).strip()

    return {
        "answer": final_ans,
        "confidence": st.get("confidence", 0.0),
        "grounded": bool(st.get("grounded", False)),
        "intent": st.get("intent", "academic"),
        "mode": st.get("mode", mode),
        "tool_used": st.get("tool_used"),
        "sources": st.get("sources", []),
        "chart": chart_data,
        "understanding_check": st.get("understanding_check"),
        "learning_intent": st.get("learning_intent"),
        "learner_profile": st.get("learner_profile"),
        "retrieval": st.get("retrieval", {"strategy": "hybrid_rrf"}),
        "agent_trace": st.get("trace", []),
        "standalone_question": st.get("standalone"),
        "latency_ms": int((time.time() - t0) * 1000),
    }

