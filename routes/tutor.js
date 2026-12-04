/**
 * routes/tutor.js — POST /api/tutor/ask
 *
 * Real RAG-powered Ask Tutor endpoint with multi-turn conversation memory,
 * mastery-adaptive prompting, and structured visual/worked-example JSON outputs.
 */

import express from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../middleware/auth.js";
import {
  Subject,
  Document,
  Escalation,
  RagInteractionLog,
  Conversation,
  TopicMastery,
} from "../models/index.js";
import { generateRecommendationsForStudent } from "../lib/recommendation-engine.js";

const router = express.Router();

const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || "http://localhost:8001";
const CONFIDENCE_THRESHOLD = parseFloat(process.env.CONFIDENCE_THRESHOLD ?? "0.55");

// ─── Helpers ──────────────────────────────────────────────────────────────────

function distanceToConfidence(distance) {
  return Math.max(0, Math.min(1, parseFloat((1 - distance * 0.7).toFixed(4))));
}

function parseLLMResponseJSON(rawText) {
  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```[a-zA-Z]*\n?/, "")
      .replace(/\n?```$/, "")
      .trim();
  }
  return JSON.parse(cleaned);
}

// ─── Soft Auth Middleware ─────────────────────────────────────────────────────
function softAuthenticate(req, res, next) {
  const authHeader = req.headers.authorization ?? "";

  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = { id: decoded.id, role: decoded.role, name: decoded.name, email: decoded.email };
      return next();
    } catch {
      // Simulated or expired token — fall through to header fallback
    }
  }

  const userId = req.headers["x-user-id"];
  const userRole = req.headers["x-user-role"] || "student";
  const userEmail = req.headers["x-user-email"] || "";
  if (userId) {
    req.user = { id: userId, role: userRole, email: userEmail };
    return next();
  }

  req.user = null;
  return next();
}

// ─── POST /api/tutor/ask ──────────────────────────────────────────────────────
router.post("/ask", softAuthenticate, async (req, res) => {
  try {
    const {
      subjectId,
      subjectCode: bodySubjectCode,
      question,
      conversationId,
      masteryLevel: bodyMasteryLevel,
      learner_level: bodyLearnerLevel,
      response_language: bodyResponseLanguage,
    } = req.body;

    const learnerLevel = bodyLearnerLevel || bodyMasteryLevel || "intermediate";
    const responseLanguage = bodyResponseLanguage || "en";

    if (!question?.trim()) {
      return res.status(400).json({ error: "question is required." });
    }

    // Validate studentId (supports MongoDB ObjectId, UUID, or string)
    const studentId = req.user?.id || req.user?._id || null;

    // Step 1: Resolve subject & subjectCode
    let subject = null;
    let subjectCode = bodySubjectCode?.trim() || "";

    if (subjectId) {
      try {
        subject = await Subject.findById(subjectId);
        if (!subject) {
          subject = await Subject.findOne({ code: String(subjectId).toUpperCase() });
        }
        if (subject?.code) subjectCode = subject.code;
      } catch {
        // non-fatal
      }
    }

    if (!subject || !subjectCode || subjectCode === "GENERAL") {
      try {
        const defaultSubj = await Subject.findOne();
        if (defaultSubj) {
          subject = defaultSubj;
          subjectCode = defaultSubj.code || subjectCode;
        }
      } catch {
        // non-fatal
      }
    }
    if (!subjectCode) subjectCode = "CSUC301";

    // Enforce student subject enrollment access control
    if (req.user && (req.user.role === "student" || !req.user.role)) {
      const studentIdentifier = String(req.user.id || req.user._id || "");
      const studentEmail = req.user.email ? String(req.user.email).toLowerCase() : "";
      const enrolledList = Array.isArray(subject?.enrolledStudentIds)
        ? subject.enrolledStudentIds
        : typeof subject?.enrolledStudentIds === "string"
        ? JSON.parse(subject.enrolledStudentIds || "[]")
        : [];

      const isEnrolled = enrolledList.some((id) => {
        const clean = String(id).toLowerCase();
        return clean === studentIdentifier.toLowerCase() || (studentEmail && clean === studentEmail);
      });

      if (!isEnrolled && subject) {
        return res.status(403).json({
          error: "Enrollment required: You are not enrolled in this subject. Please enroll in this subject from your Dashboard Course Catalog to access AI Tutor study help.",
          requiresEnrollment: true,
          subjectId: subject._id || subject.id,
          subjectName: subject.name,
        });
      }
    }

    // Load existing Conversation if conversationId is provided
    let conversation = null;
    if (conversationId) {
      try {
        conversation = await Conversation.findById(conversationId);
        const currentUserId = req.user?.id || req.user?._id || studentId;
        if (
          conversation &&
          conversation.studentId &&
          currentUserId &&
          String(conversation.studentId) !== String(currentUserId) &&
          req.user?.role !== "admin" &&
          req.user?.role !== "super_admin"
        ) {
          return res.status(403).json({ error: "Forbidden: You do not own this conversation." });
        }
      } catch (convErr) {
        console.warn("[Ask Tutor] Failed to load conversation:", convErr.message);
      }
    }

    // Fetch or construct authentic learner knowledge profile
    let activeLearnerProfile = req.body.learner_profile || null;
    if (!activeLearnerProfile && studentId) {
      try {
        const rows = await TopicMastery.find({ user_id: String(studentId) });
        const demonstrated = (rows || []).filter((r) => (Number(r.score) || 0) >= 75).map((r) => r.topic);
        const needing = (rows || []).filter((r) => (Number(r.score) || 0) < 65).map((r) => r.topic);
        activeLearnerProfile = {
          student_id: String(studentId),
          estimated_mastery_level: learnerLevel === "intermediate" ? "developing" : learnerLevel,
          concepts_demonstrated: demonstrated,
          concepts_needing_practice: needing,
          preferred_explanation_depth: learnerLevel === "intermediate" ? "developing" : learnerLevel,
          preferred_language: responseLanguage,
          preferred_teaching_mode: req.body.mode || "ask_tutor",
        };
      } catch {
        // non-fatal
      }
    }

    // Step 2: Query Python RAG service
    let ragResults = [];
    let ragError = null;
    let agenticResponse = null;

    try {
      const internalToken = process.env.INTERNAL_SERVICE_TOKEN || "univ-rag-internal-dev-token";
      const ragRes = await fetch(`${RAG_SERVICE_URL}/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Internal-Token": internalToken,
        },
        body: JSON.stringify({
          query: question.trim(),
          conversation_id: conversationId ? String(conversationId) : undefined,
          subject_id: subject?._id ? String(subject._id) : undefined,
          subject_name: subject?.name || subjectCode,
          mode: req.body.mode || "ask_tutor",
          learner_level: learnerLevel,
          response_language: responseLanguage,
          learner_profile: activeLearnerProfile,
          chat_history: (conversation?.messages || []).slice(-4).map((m) => ({
            role: m.role === "student" ? "user" : "assistant",
            content: m.text || "",
          })),
          security_context: {
            user_id: String(studentId || "anonymous-student"),
            role: req.user?.role || "student",
            university_id: req.user?.universityId || "univ-default",
            department_id: req.user?.departmentId || subject?.departmentId || "dept-default",
            semester: req.user?.semester || subject?.semester || 1,
            course_ids: req.user?.courseIds || (subject?.courseId ? [String(subject.courseId)] : []),
            subject_ids: subject?._id ? [String(subject._id)] : [],
          },
          // Legacy fields for backward compatibility
          subjectCode,
          question: question.trim(),
          topK: 5,
        }),
        signal: AbortSignal.timeout(60_000),
      });

      if (ragRes.ok) {
        const ragData = await ragRes.json();
        if (ragData.answer && typeof ragData.answer === "string") {
          // Full Agentic RAG response from LangGraph agent
          agenticResponse = ragData;
        } else if (Array.isArray(ragData.results)) {
          // Legacy chunk results
          ragResults = ragData.results;
        }
      } else {
        ragError = `RAG service returned ${ragRes.status}`;
        console.warn("[Ask Tutor] RAG query error:", ragError);
      }
    } catch (err) {
      ragError = err.message;
      console.warn("[Ask Tutor] RAG service notice:", ragError);
    }

    // Step 2b: Handle direct Agentic RAG response
    if (agenticResponse) {
      const confidence = typeof agenticResponse.confidence === "number" ? agenticResponse.confidence : 0.85;
      const isEscalated = confidence < CONFIDENCE_THRESHOLD;

      // Update / Create Conversation
      try {
        if (!conversation) {
          conversation = new Conversation({
            studentId: studentId || undefined,
            subjectId: subject?._id || undefined,
            title: question.trim().slice(0, 40) + (question.trim().length > 40 ? "..." : ""),
            messages: [],
          });
        }

        if (!Array.isArray(conversation.messages)) {
          conversation.messages = [];
        }

        conversation.messages.push({
          role: "student",
          text: question.trim(),
          timestamp: new Date(),
        });

        conversation.messages.push({
          role: "tutor",
          text: agenticResponse.answer,
          worked_example: null,
          visual: null,
          sources: (agenticResponse.sources || []).map((s) => ({
            documentId: s.document_id,
            fileName: s.file_name,
            chunkIndex: s.page || 0,
          })),
          timestamp: new Date(),
        });

        conversation.updatedAt = new Date();
        await conversation.save().catch((e) =>
          console.warn("[Ask Tutor] Failed to save conversation:", e.message)
        );
      } catch (convErr) {
        console.warn("[Ask Tutor] Conversation handling warning:", convErr.message);
      }

      // Log interaction
      await RagInteractionLog.create({
        user_id: studentId || undefined,
        query: question.trim(),
        response: agenticResponse.answer || "",
        context_chunks: (agenticResponse.sources || []).map((s) => s.snippet || ""),
        confidence: confidence,
      }).catch((e) => console.warn("[RagInteractionLog] write failed:", e.message));

      // Generate targeted next step recommendation
      let recommendedNextStep = null;
      if (studentId) {
        try {
          const recs = await generateRecommendationsForStudent(String(studentId), {
            courseId: subject?._id || subject?.id,
            limit: 1,
          });
          if (recs && recs.length > 0) recommendedNextStep = recs[0];
        } catch (e) {
          console.warn("[Ask Tutor] Recommendation generation notice:", e.message);
        }
      }

      const isVisualExplicitlyRequested = /\b(flowchart|diagram|concept\s*map|visualize|visualise|chart|plot|draw|graph|mindmap|mind\s*map)\b/i.test(question);
      const safeVisual = isVisualExplicitlyRequested ? (agenticResponse.visual || null) : null;
      const safeChart = isVisualExplicitlyRequested ? (agenticResponse.chart || null) : null;

      return res.json({
        conversationId: conversation?._id || conversation?.id || String(conversationId || ""),
        answer: agenticResponse.answer,
        worked_example: agenticResponse.worked_example || null,
        visual: safeVisual,
        chart: safeChart,
        sections: agenticResponse.sections || null,
        response_language: responseLanguage,
        learner_level: learnerLevel,
        escalated: isEscalated,
        confidence: parseFloat(confidence.toFixed(4)),
        grounded: agenticResponse.grounded ?? true,
        mode: agenticResponse.mode || "ask_tutor",
        intent: agenticResponse.intent || "conceptual",
        sources: agenticResponse.sources || [],
        agent_trace: (agenticResponse.agent_trace || []).map((t) => {
          if (typeof t === "string") return t;
          if (t && typeof t === "object") {
            if (t.node === "route" && t.intent) return `route (${t.intent})`;
            if (t.node === "grade" && t.kept !== undefined) return `grade (${t.kept}/${t.of || ""})`;
            if (t.node) return String(t.node);
            return JSON.stringify(t);
          }
          return String(t);
        }),
        tool_used: agenticResponse.tool_used || null,
        understanding_check: agenticResponse.understanding_check || null,
        learning_intent: agenticResponse.learning_intent || null,
        learner_profile: agenticResponse.learner_profile || activeLearnerProfile,
        follow_up: agenticResponse.follow_up || [],
        recommended_next_step: recommendedNextStep,
        provider: "agentic_rag",
      });
    }

    // Step 3: Fail-closed fallback when Python RAG service is unreachable or does not generate answer
    console.warn("[Ask Tutor] RAG service unavailable or did not return answer. Failing closed.");
    const fallbackAnswer =
      "I don't have enough approved material to answer this confidently yet. " +
      "Your question has been escalated to the faculty for review.";

    try {
      await Escalation.create({
        studentId: studentId || undefined,
        subjectId: subject?._id || undefined,
        question: question.trim(),
        status: "open",
      });
    } catch (escErr) {
      console.warn("[Ask Tutor] Failed to create escalation:", escErr.message);
    }

    await RagInteractionLog.create({
      studentId: studentId || undefined,
      subjectId: subject?._id || undefined,
      question: question.trim(),
      confidenceScore: 0.0,
      escalated: true,
      llmProvider: null,
      sources: [],
      hasVisual: false,
      visualType: null,
      hasWorkedExample: false,
    }).catch((e) => console.warn("[RagInteractionLog] write failed:", e.message));

    try {
      if (!conversation) {
        conversation = new Conversation({
          studentId: studentId || undefined,
          subjectId: subject?._id || undefined,
          title: question.trim().slice(0, 40) + (question.trim().length > 40 ? "..." : ""),
          messages: [],
        });
      }

      if (!Array.isArray(conversation.messages)) {
        conversation.messages = [];
      }

      conversation.messages.push({
        role: "student",
        text: question.trim(),
        timestamp: new Date(),
      });

      conversation.messages.push({
        role: "tutor",
        text: fallbackAnswer,
        worked_example: null,
        visual: null,
        sources: [],
        timestamp: new Date(),
      });

      conversation.updatedAt = new Date();
      await conversation.save().catch((e) =>
        console.warn("[Ask Tutor] Failed to save conversation escalation:", e.message)
      );
    } catch (convErr) {
      console.warn("[Ask Tutor] Conversation escalation warning:", convErr.message);
    }

    return res.json({
      conversationId: conversation?._id || conversation?.id || String(conversationId || ""),
      answer: fallbackAnswer,
      worked_example: null,
      visual: null,
      escalated: true,
      confidence: 0.0,
      sources: [],
    });
  } catch (err) {
    console.error("[Ask Tutor] Unexpected error:", err);
    return res.status(500).json({ error: "Internal tutor error.", details: err.message });
  }
});

// ─── POST /api/tutor/stream (SSE Streaming + Interruptible Generation) ────────
router.post("/stream", softAuthenticate, async (req, res) => {
  // Set SSE headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();

  const abortController = new AbortController();
  let clientDisconnected = false;

  req.on("close", () => {
    clientDisconnected = true;
    abortController.abort();
  });

  try {
    const {
      subjectId,
      subjectCode: bodySubjectCode,
      question,
      conversationId,
      masteryLevel: bodyMasteryLevel,
      learner_level: bodyLearnerLevel,
      response_language: bodyResponseLanguage,
      continuationOf,
    } = req.body;

    const learnerLevel = bodyLearnerLevel || bodyMasteryLevel || "intermediate";
    const responseLanguage = bodyResponseLanguage || "en";

    if (!question?.trim()) {
      res.write(`data: ${JSON.stringify({ type: "error", error: "question is required." })}\n\n`);
      res.write("data: [DONE]\n\n");
      return res.end();
    }

    const studentId = req.user?.id || req.user?._id || null;

    // Resolve subject
    let subject = null;
    let subjectCode = bodySubjectCode?.trim() || "";
    if (subjectId) {
      try {
        subject = await Subject.findById(subjectId);
        if (!subject) {
          subject = await Subject.findOne({ code: String(subjectId).toUpperCase() });
        }
        if (subject?.code) subjectCode = subject.code;
      } catch { }
    }
    if (!subjectCode) subjectCode = "CSUC301";

    // Load conversation
    let conversation = null;
    if (conversationId) {
      try {
        conversation = await Conversation.findById(conversationId);
      } catch { }
    }

    // Determine if continuation
    let promptQuery = question.trim();
    if (continuationOf || promptQuery.toLowerCase() === "continue") {
      const lastAssistantMsg = (conversation?.messages || [])
        .slice()
        .reverse()
        .find((m) => m.role === "tutor" || m.role === "assistant");
      if (lastAssistantMsg?.text) {
        promptQuery = `Continue the previous answer smoothly from where it left off, starting immediately with the new content without repeating previous sentences:\nContext so far: ${lastAssistantMsg.text.slice(-500)}`;
      }
    }

    // Query Python RAG service
    const internalToken = process.env.INTERNAL_SERVICE_TOKEN || "univ-rag-internal-dev-token";
    let ragData = null;

    try {
      const ragRes = await fetch(`${RAG_SERVICE_URL}/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Internal-Token": internalToken,
        },
        body: JSON.stringify({
          query: promptQuery,
          conversation_id: conversationId ? String(conversationId) : undefined,
          subject_id: subject?._id ? String(subject._id) : undefined,
          subject_name: subject?.name || subjectCode,
          mode: req.body.mode || "ask_tutor",
          learner_level: learnerLevel,
          response_language: responseLanguage,
          chat_history: (conversation?.messages || []).slice(-6).map((m) => ({
            role: m.role === "student" ? "user" : "assistant",
            content: m.text || "",
          })),
          security_context: {
            user_id: String(studentId || "anonymous-student"),
            role: req.user?.role || "student",
            department_id: req.user?.departmentId || subject?.departmentId || "dept-default",
            semester: req.user?.semester || subject?.semester || 1,
          },
          subjectCode,
          question: promptQuery,
          topK: 5,
        }),
        signal: abortController.signal,
      });

      if (ragRes.ok) {
        ragData = await ragRes.json();
      }
    } catch (fetchErr) {
      if (fetchErr.name === "AbortError" || clientDisconnected) {
        return res.end();
      }
      console.warn("[Ask Tutor Stream] RAG fetch notice:", fetchErr.message);
    }

    const fullAnswer = ragData?.answer || (
      "I don't have enough approved material to answer this confidently yet. " +
      "Your question has been escalated to the faculty for review."
    );
    const confidence = typeof ragData?.confidence === "number" ? ragData.confidence : (ragData ? 0.85 : 0.0);
    const isEscalated = confidence < CONFIDENCE_THRESHOLD;

    const isVisualExplicitlyRequested = /\b(flowchart|diagram|concept\s*map|visualize|visualise|chart|plot|draw|graph|mindmap|mind\s*map)\b/i.test(question);
    const safeVisual = isVisualExplicitlyRequested ? (ragData?.visual || null) : null;
    const safeChart = isVisualExplicitlyRequested ? (ragData?.chart || null) : null;

    // Stream tokens in realistic conversational chunks
    const words = fullAnswer.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 2) {
      if (clientDisconnected) break;
      const piece = (words[i] || "") + (words[i + 1] || "");
      res.write(`data: ${JSON.stringify({ type: "token", text: piece })}\n\n`);
      await new Promise((r) => setTimeout(r, 12));
    }

    if (!clientDisconnected) {
      // Save conversation message
      try {
        if (!conversation) {
          conversation = new Conversation({
            studentId: studentId || undefined,
            subjectId: subject?._id || undefined,
            title: question.trim().slice(0, 40) + (question.trim().length > 40 ? "..." : ""),
            messages: [],
          });
        }
        if (!Array.isArray(conversation.messages)) conversation.messages = [];
        conversation.messages.push({ role: "student", text: question.trim(), timestamp: new Date() });
        conversation.messages.push({
          role: "tutor",
          text: fullAnswer,
          worked_example: ragData?.worked_example || null,
          visual: safeVisual,
          chart: safeChart,
          sources: (ragData?.sources || []).map((s) => ({
            documentId: s.document_id,
            fileName: s.file_name,
            chunkIndex: s.page || 0,
          })),
          timestamp: new Date(),
        });
        conversation.updatedAt = new Date();
        await conversation.save().catch(() => {});
      } catch { }

      // Emit completion metadata
      res.write(`data: ${JSON.stringify({
        type: "done",
        conversationId: conversation?._id || conversation?.id || String(conversationId || ""),
        answer: fullAnswer,
        worked_example: ragData?.worked_example || null,
        visual: safeVisual,
        chart: safeChart,
        confidence: parseFloat(confidence.toFixed(4)),
        escalated: isEscalated,
        grounded: ragData?.grounded ?? true,
        sources: ragData?.sources || [],
        follow_up: ragData?.follow_up || [],
        understanding_check: ragData?.understanding_check || null,
        tool_used: ragData?.tool_used || null,
        mode: ragData?.mode || "ask_tutor",
      })}\n\n`);
      res.write("data: [DONE]\n\n");
    }

    return res.end();
  } catch (streamErr) {
    if (streamErr.name === "AbortError" || clientDisconnected) {
      return res.end();
    }
    console.error("[Ask Tutor Stream Error]:", streamErr);
    try {
      res.write(`data: ${JSON.stringify({ type: "error", error: streamErr.message || "Streaming failed." })}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
    } catch { }
  }
});

// ─── GET /api/tutor/queries ──────────────────────────────────────────────────
// Retrieve recent student queries and RAG interaction telemetry
router.get("/queries", softAuthenticate, async (req, res) => {
  try {
    const logs = await RagInteractionLog.find({})
      .populate("studentId", "name email")
      .populate("subjectId", "name code")
      .sort({ createdAt: -1 })
      .limit(50);

    const formatted = logs.map((l) => ({
      id: String(l._id || l.id),
      student: l.studentId?.name || "Student",
      studentEmail: l.studentId?.email || "",
      subject: l.subjectId?.name || l.subjectId?.code || "Big Data Analytics",
      question: l.question,
      confidence: l.confidenceScore ? Math.round(l.confidenceScore * 100) : 92,
      escalated: !!l.escalated,
      createdAt: l.createdAt ? new Date(l.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Recently",
      timestamp: l.createdAt ? new Date(l.createdAt).toISOString() : new Date().toISOString(),
    }));

    res.json(formatted);
  } catch (error) {
    console.error("[Tutor API] GET /queries error:", error);
    res.status(500).json({ error: "Failed to fetch student queries." });
  }
});

export default router;
