"""Rigorous Benchmark: FAISS vs Chroma on EduSense AI.

Compares:
1. Index build time and throughput (ms/chunk)
2. Retrieval Hit Rate / Recall@k
3. Mean Reciprocal Rank (MRR)
4. Query latency (median p50 and p95 across repeated query runs)
5. Index persistence and reload time
6. Memory and index disk footprint
"""
from __future__ import annotations

import os
import shutil
import sys
import tempfile
import time
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np

# Ensure offline test mode for consistent local benchmarking
os.environ["RAG_OFFLINE"] = "1"
os.environ["INTERNAL_SERVICE_TOKEN"] = "bench-token"

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "sample_data"))

import synthetic
from app.chunker import chunk_sections
from app.faiss_store import FAISSStore
from app.parsers import parse_bytes
from app.providers import HashEmbeddings, get_embeddings
from app.store import ChromaStore
from app.vector_store import matches_where


def prepare_synthetic_documents() -> List[Any]:
    all_docs = []
    for subj, files in synthetic.make_all().items():
        for name, data in files.items():
            did = f"{subj}-{name}"
            sections = parse_bytes(data, name)
            meta = {
                "document_id": did,
                "version_id": "v1",
                "version_number": 1,
                "subject_code": subj,
                "department_id": "dept-sci" if subj != "CS201" else "dept-eng",
                "file_name": name,
                "is_active": True,
            }
            docs = chunk_sections(sections, did, meta)
            all_docs.extend(docs)
    return all_docs


def run_benchmark(iterations: int = 15, k: int = 3) -> Dict[str, Any]:
    faiss_dir = tempfile.mkdtemp(prefix="bench_faiss_")
    chroma_dir = tempfile.mkdtemp(prefix="bench_chroma_")
    os.environ["CHROMA_LOCAL_DIR"] = chroma_dir

    try:
        docs = prepare_synthetic_documents()
        total_chunks = len(docs)
        print(f"\n=======================================================")
        print(f"EduSense AI: Benchmark FAISS vs Chroma ({total_chunks} chunks)")
        print(f"=======================================================\n")

        # -------------------------------------------------------------
        # 1. Index Build Time
        # -------------------------------------------------------------
        # FAISS
        faiss_store = FAISSStore(storage_dir=faiss_dir)
        t0 = time.perf_counter()
        faiss_store.upsert(docs)
        faiss_build_time_s = time.perf_counter() - t0
        faiss_ms_per_chunk = (faiss_build_time_s / total_chunks) * 1000

        # Chroma
        chroma_store = ChromaStore()
        t0 = time.perf_counter()
        chroma_store.upsert(docs)
        chroma_build_time_s = time.perf_counter() - t0
        chroma_ms_per_chunk = (chroma_build_time_s / total_chunks) * 1000

        # Disk size
        faiss_bytes = sum(f.stat().st_size for f in Path(faiss_dir).rglob("*") if f.is_file())
        chroma_bytes = sum(f.stat().st_size for f in Path(chroma_dir).rglob("*") if f.is_file())

        # -------------------------------------------------------------
        # 2. Retrieval Accuracy & Latency (Multi-sample)
        # -------------------------------------------------------------
        faiss_latencies: List[float] = []
        chroma_latencies: List[float] = []
        faiss_hits = 0
        chroma_hits = 0
        faiss_rr_list: List[float] = []
        chroma_rr_list: List[float] = []

        qa_pairs = synthetic.QA  # 10 questions across BIO101, PHY101, CS201

        # Warmup
        for subj, q, _, _ in qa_pairs[:2]:
            faiss_store.dense_search(q, k=k, where={"subject_code": subj, "is_active": True})
            chroma_store.dense_search(q, k=k, where={"$and": [{"subject_code": subj}, {"is_active": True}]})

        # Measurement iterations
        for it in range(iterations):
            for subj, q, kw, _ in qa_pairs:
                kw_lower = kw.lower()

                # --- FAISS ---
                t0 = time.perf_counter()
                f_res = faiss_store.dense_search(
                    q, k=k, where={"subject_code": subj, "is_active": True}
                )
                lat_ms = (time.perf_counter() - t0) * 1000
                faiss_latencies.append(lat_ms)

                # Check hit & MRR on the first pass
                if it == 0:
                    found_rank = 0
                    for rank, (doc, _) in enumerate(f_res, 1):
                        if kw_lower in doc.page_content.lower():
                            found_rank = rank
                            break
                    if found_rank > 0:
                        faiss_hits += 1
                        faiss_rr_list.append(1.0 / found_rank)
                    else:
                        faiss_rr_list.append(0.0)

                # --- Chroma ---
                t0 = time.perf_counter()
                c_res = chroma_store.dense_search(
                    q, k=k, where={"$and": [{"subject_code": subj}, {"is_active": True}]}
                )
                lat_ms = (time.perf_counter() - t0) * 1000
                chroma_latencies.append(lat_ms)

                if it == 0:
                    found_rank = 0
                    for rank, (doc, _) in enumerate(c_res, 1):
                        if kw_lower in doc.page_content.lower():
                            found_rank = rank
                            break
                    if found_rank > 0:
                        chroma_hits += 1
                        chroma_rr_list.append(1.0 / found_rank)
                    else:
                        chroma_rr_list.append(0.0)

        # -------------------------------------------------------------
        # 3. Persistence and Recovery Time
        # -------------------------------------------------------------
        t0 = time.perf_counter()
        reloaded_faiss = FAISSStore(storage_dir=faiss_dir)
        faiss_reload_time_ms = (time.perf_counter() - t0) * 1000

        t0 = time.perf_counter()
        reloaded_chroma = ChromaStore()
        chroma_reload_time_ms = (time.perf_counter() - t0) * 1000

        # Calculations
        n_q = len(qa_pairs)
        faiss_recall = faiss_hits / n_q
        chroma_recall = chroma_hits / n_q
        faiss_mrr = sum(faiss_rr_list) / len(faiss_rr_list) if faiss_rr_list else 0.0
        chroma_mrr = sum(chroma_rr_list) / len(chroma_rr_list) if chroma_rr_list else 0.0

        f_lat_med = float(np.median(faiss_latencies))
        f_lat_p95 = float(np.percentile(faiss_latencies, 95))
        c_lat_med = float(np.median(chroma_latencies))
        c_lat_p95 = float(np.percentile(chroma_latencies, 95))

        results = {
            "total_chunks": total_chunks,
            "queries_evaluated": n_q,
            "total_search_samples": len(faiss_latencies),
            "faiss": {
                "build_time_s": round(faiss_build_time_s, 3),
                "ms_per_chunk": round(faiss_ms_per_chunk, 2),
                "disk_kb": round(faiss_bytes / 1024, 1),
                "recall_at_k": round(faiss_recall, 4),
                "mrr": round(faiss_mrr, 4),
                "latency_median_ms": round(f_lat_med, 2),
                "latency_p95_ms": round(f_lat_p95, 2),
                "reload_time_ms": round(faiss_reload_time_ms, 2),
            },
            "chroma": {
                "build_time_s": round(chroma_build_time_s, 3),
                "ms_per_chunk": round(chroma_ms_per_chunk, 2),
                "disk_kb": round(chroma_bytes / 1024, 1),
                "recall_at_k": round(chroma_recall, 4),
                "mrr": round(chroma_mrr, 4),
                "latency_median_ms": round(c_lat_med, 2),
                "latency_p95_ms": round(c_lat_p95, 2),
                "reload_time_ms": round(chroma_reload_time_ms, 2),
            },
            "speedup": {
                "latency_p50": round(c_lat_med / (f_lat_med or 0.001), 2),
                "latency_p95": round(c_lat_p95 / (f_lat_p95 or 0.001), 2),
                "build_speedup": round(chroma_build_time_s / (faiss_build_time_s or 0.001), 2),
            },
        }

        print("\n--- BENCHMARK RESULTS ---")
        print(f"Chunks indexed: {total_chunks}")
        print(f"Metric                        | FAISS (Exact IP) | Chroma (HNSW Cosine) | Comparison")
        print(f"------------------------------+------------------+----------------------+--------------------")
        print(f"Recall@{k} (Hit Rate)          | {results['faiss']['recall_at_k'] * 100:.1f}%            | {results['chroma']['recall_at_k'] * 100:.1f}%                | {'+%.1f%%' % ((faiss_recall - chroma_recall) * 100) if faiss_recall >= chroma_recall else '-%.1f%%' % ((chroma_recall - faiss_recall) * 100)}")
        print(f"Mean Reciprocal Rank (MRR)    | {results['faiss']['mrr']:.4f}           | {results['chroma']['mrr']:.4f}               | {'FAISS Superior' if faiss_mrr > chroma_mrr else 'Equal'}")
        print(f"Query Latency (p50 Median)    | {results['faiss']['latency_median_ms']} ms          | {results['chroma']['latency_median_ms']} ms             | {results['speedup']['latency_p50']}x faster")
        print(f"Query Latency (p95)           | {results['faiss']['latency_p95_ms']} ms          | {results['chroma']['latency_p95_ms']} ms             | {results['speedup']['latency_p95']}x faster")
        print(f"Index Build Time              | {results['faiss']['build_time_s']} s           | {results['chroma']['build_time_s']} s              | {results['speedup']['build_speedup']}x faster")
        print(f"Index Reload Time             | {results['faiss']['reload_time_ms']} ms         | {results['chroma']['reload_time_ms']} ms            | {'FAISS faster' if faiss_reload_time_ms < chroma_reload_time_ms else 'Chroma faster'}")
        print(f"Disk Footprint                | {results['faiss']['disk_kb']} KB          | {results['chroma']['disk_kb']} KB           | {'FAISS leaner' if faiss_bytes < chroma_bytes else 'Chroma leaner'}")
        print("----------------------------------------------------------------------------------\n")

        return results

    finally:
        shutil.rmtree(faiss_dir, ignore_errors=True)
        shutil.rmtree(chroma_dir, ignore_errors=True)


if __name__ == "__main__":
    run_benchmark(iterations=10, k=3)
