"""FAISS-backed vector store implementation for EduSense AI.

Features:
- Exact cosine similarity via L2-normalized vectors and inner-product index (IndexFlatIP wrapped in IndexIDMap2)
- Explicit, stable int64 vector IDs mapped to rich document chunk metadata
- Multi-field metadata filtering ($and, $or, $in, $ne, comparisons) matching Chroma/MongoDB semantics
- Atomic persistence to disk (index.faiss + metadata.json) with corrupted-index recovery
- Document-level and version-level chunk management and atomic activation
- Fast in-memory candidate scoring with O(k) top-k selection
- Thread-safe operations using reentrant locks
"""
from __future__ import annotations

import json
import logging
import os
import shutil
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import numpy as np
from langchain_core.documents import Document

try:
    import faiss
except ImportError:
    faiss = None  # type: ignore[assignment]

from app.config import get_settings
from app.providers import embedding_id, get_embeddings
from app.vector_store import BaseVectorStore, matches_where

log = logging.getLogger("rag.faiss_store")

_EMBED_BATCH = 32
_UPSERT_BATCH = 64


def _clean_meta(m: Dict[str, Any]) -> Dict[str, Any]:
    """Normalize metadata types for consistent indexing and filtering."""
    out = {}
    for k, v in m.items():
        if v is None:
            continue
        if isinstance(v, (str, int, float, bool)):
            out[k] = v
        else:
            out[k] = str(v)
    return out


def _retry(fn, tries: int = 4, base: float = 1.5):
    last = None
    for i in range(tries):
        try:
            return fn()
        except Exception as e:
            last = e
            wait = base ** (i + 1)
            log.warning("FAISS embed retry %s/%s after error: %s (sleep %.1fs)", i + 1, tries, str(e)[:160], wait)
            time.sleep(wait)
    raise last  # type: ignore[misc]


class FAISSStore(BaseVectorStore):
    """High-performance exact vector store using Facebook AI Similarity Search (FAISS)."""

    def __init__(self, storage_dir: Optional[str] = None) -> None:
        if faiss is None:
            raise RuntimeError(
                "faiss-cpu is not installed in the Python environment. Run 'pip install faiss-cpu'."
            )
        s = get_settings()
        self.mode = "faiss"
        self.storage_dir = Path(storage_dir or s.faiss_local_dir)
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        self.collection_name = f"edu_faiss__{embedding_id()}"
        self._lock = threading.RLock()
        self.version = 0

        # Dimension determination
        self.dim = self._resolve_dimension()

        # In-memory mapping stores
        self._id_to_meta: Dict[int, Dict[str, Any]] = {}
        self._id_to_text: Dict[int, str] = {}
        self._chunk_id_to_id: Dict[str, int] = {}
        self._doc_id_to_ids: Dict[str, Set[int]] = {}
        self._next_id: int = 1

        # Initialize or load FAISS index
        self.index: Any = None
        self._init_index()

    def _resolve_dimension(self) -> int:
        s = get_settings()
        if s.offline:
            return 512
        if s.embedding_provider == "gemini":
            return s.gemini_embedding_dim
        if s.embedding_provider == "openai":
            return 1536
        if s.embedding_provider == "local":
            return 384
        # Probe from model if unspecified
        try:
            probe = get_embeddings().embed_query("test")
            return len(probe)
        except Exception:
            return 768

    def _create_empty_index(self) -> Any:
        base_index = faiss.IndexFlatIP(self.dim)
        return faiss.IndexIDMap2(base_index)

    def _init_index(self) -> None:
        with self._lock:
            index_path = self.storage_dir / "index.faiss"
            meta_path = self.storage_dir / "metadata.json"
            if index_path.exists() and meta_path.exists():
                try:
                    loaded = self._load()
                    if loaded:
                        log.info(
                            "Loaded existing FAISS index from %s (%d vectors, dim=%d)",
                            self.storage_dir,
                            self.index.ntotal,
                            self.dim,
                        )
                        return
                except Exception as e:
                    log.warning("Failed to load existing FAISS index: %s. Creating backup and reinitializing.", e)
                    ts = int(time.time())
                    shutil.copy2(index_path, self.storage_dir / f"index.faiss.corrupted.{ts}")
                    shutil.copy2(meta_path, self.storage_dir / f"metadata.json.corrupted.{ts}")

            self.index = self._create_empty_index()
            self._id_to_meta.clear()
            self._id_to_text.clear()
            self._chunk_id_to_id.clear()
            self._doc_id_to_ids.clear()
            self._next_id = 1
            log.info("Initialized clean FAISS index at %s (dim=%d)", self.storage_dir, self.dim)

    # -------------------------------------------------------------------------
    # Serialization and Persistence
    # -------------------------------------------------------------------------
    def persist(self) -> None:
        """Atomically persist FAISS index and metadata mappings to disk."""
        with self._lock:
            self.storage_dir.mkdir(parents=True, exist_ok=True)
            index_file = self.storage_dir / "index.faiss"
            meta_file = self.storage_dir / "metadata.json"
            tmp_index = self.storage_dir / "index.faiss.tmp"
            tmp_meta = self.storage_dir / "metadata.json.tmp"

            # 1. Write FAISS index
            faiss.write_index(self.index, str(tmp_index))

            # 2. Write metadata JSON
            data = {
                "dim": self.dim,
                "embedding_model": embedding_id(),
                "version": self.version,
                "next_id": self._next_id,
                "records": {
                    str(vid): {
                        "chunk_id": self._id_to_meta[vid].get("chunk_id", ""),
                        "document_id": self._id_to_meta[vid].get("document_id", ""),
                        "metadata": self._id_to_meta[vid],
                        "text": self._id_to_text[vid],
                    }
                    for vid in self._id_to_meta
                },
            }
            with open(tmp_meta, "w", encoding="utf-8") as f:
                json.dump(data, f)

            # 3. Atomic rename
            os.replace(tmp_index, index_file)
            os.replace(tmp_meta, meta_file)

    def _load(self) -> bool:
        index_file = self.storage_dir / "index.faiss"
        meta_file = self.storage_dir / "metadata.json"
        if not index_file.exists() or not meta_file.exists():
            return False

        with open(meta_file, "r", encoding="utf-8") as f:
            data = json.load(f)

        saved_dim = data.get("dim")
        saved_model = data.get("embedding_model")
        current_model = embedding_id()

        if saved_dim != self.dim or saved_model != current_model:
            log.warning(
                "FAISS model mismatch (saved: %s/dim=%s, current: %s/dim=%s). Initializing fresh index.",
                saved_model,
                saved_dim,
                current_model,
                self.dim,
            )
            return False

        loaded_index = faiss.read_index(str(index_file))
        self.index = loaded_index
        self.version = data.get("version", 0)
        self._next_id = data.get("next_id", 1)

        self._id_to_meta.clear()
        self._id_to_text.clear()
        self._chunk_id_to_id.clear()
        self._doc_id_to_ids.clear()

        for str_id, item in data.get("records", {}).items():
            vid = int(str_id)
            meta = item.get("metadata", {})
            text = item.get("text", "")
            cid = item.get("chunk_id") or meta.get("chunk_id", "")
            did = item.get("document_id") or meta.get("document_id", "")

            self._id_to_meta[vid] = meta
            self._id_to_text[vid] = text
            if cid:
                self._chunk_id_to_id[cid] = vid
            if did:
                self._doc_id_to_ids.setdefault(did, set()).add(vid)

        return True

    # -------------------------------------------------------------------------
    # Write Operations
    # -------------------------------------------------------------------------
    def upsert(self, docs: List[Document]) -> int:
        if not docs:
            return 0

        emb = get_embeddings()
        texts = [d.page_content for d in docs]
        vectors: List[List[float]] = []

        for i in range(0, len(texts), _EMBED_BATCH):
            batch = texts[i : i + _EMBED_BATCH]
            vectors.extend(_retry(lambda b=batch: emb.embed_documents(b)))

        if len(vectors) != len(docs):
            raise RuntimeError(f"Embedding count mismatch: {len(vectors)} vs {len(docs)}")

        vec_np = np.array(vectors, dtype=np.float32)
        if vec_np.shape[1] != self.dim:
            raise ValueError(
                f"Embedding dimension mismatch: vector store configured for {self.dim}, got {vec_np.shape[1]}"
            )

        # L2-normalize vectors so that Inner Product == Cosine Similarity
        faiss.normalize_L2(vec_np)

        with self._lock:
            ids_to_add: List[int] = []
            for doc in docs:
                cid = doc.metadata.get("chunk_id") or f"{doc.metadata.get('document_id')}:{len(ids_to_add)}"
                doc.metadata["chunk_id"] = cid

                # Check if replacing an existing chunk
                if cid in self._chunk_id_to_id:
                    old_vid = self._chunk_id_to_id[cid]
                    self._remove_vector_ids({old_vid})

                vid = self._next_id
                self._next_id += 1
                ids_to_add.append(vid)

            ids_np = np.array(ids_to_add, dtype=np.int64)

            # Add vectors into FAISS IndexIDMap2
            for i in range(0, len(docs), _UPSERT_BATCH):
                sl = slice(i, i + _UPSERT_BATCH)
                self.index.add_with_ids(vec_np[sl], ids_np[sl])

            # Update mapping tables
            for vid, doc in zip(ids_to_add, docs):
                meta = _clean_meta(doc.metadata)
                cid = meta["chunk_id"]
                did = meta.get("document_id", "")

                self._id_to_meta[vid] = meta
                self._id_to_text[vid] = doc.page_content
                self._chunk_id_to_id[cid] = vid
                if did:
                    self._doc_id_to_ids.setdefault(did, set()).add(vid)

            self.version += 1
            self.persist()

        return len(docs)

    def _remove_vector_ids(self, vids: Set[int]) -> int:
        """Internal helper to remove a set of integer vector IDs from the index and maps."""
        if not vids:
            return 0

        target_ids = np.array(list(vids), dtype=np.int64)
        selector = faiss.IDSelectorArray(len(target_ids), faiss.swig_ptr(target_ids))
        self.index.remove_ids(selector)

        for vid in vids:
            meta = self._id_to_meta.pop(vid, None)
            self._id_to_text.pop(vid, None)
            if meta:
                cid = meta.get("chunk_id")
                did = meta.get("document_id")
                if cid and self._chunk_id_to_id.get(cid) == vid:
                    self._chunk_id_to_id.pop(cid, None)
                if did and did in self._doc_id_to_ids:
                    self._doc_id_to_ids[did].discard(vid)
                    if not self._doc_id_to_ids[did]:
                        self._doc_id_to_ids.pop(did, None)
        return len(vids)

    def delete_document(self, doc_id: str) -> int:
        with self._lock:
            vids = set(self._doc_id_to_ids.get(doc_id, set()))
            if not vids:
                # Fallback scan in case doc_id_to_ids was out of sync
                vids = {vid for vid, m in self._id_to_meta.items() if m.get("document_id") == doc_id}
            n = self._remove_vector_ids(vids)
            if n > 0:
                self.version += 1
                self.persist()
            return n

    def delete_version(self, doc_id: str, version_id: str) -> int:
        with self._lock:
            candidate_vids = self._doc_id_to_ids.get(doc_id, set())
            vids_to_del = {
                vid for vid in candidate_vids if self._id_to_meta.get(vid, {}).get("version_id") == version_id
            }
            n = self._remove_vector_ids(vids_to_del)
            if n > 0:
                self.version += 1
                self.persist()
            return n

    def set_active(self, doc_id: str, active: bool) -> int:
        with self._lock:
            vids = self._doc_id_to_ids.get(doc_id, set())
            count = 0
            for vid in vids:
                if vid in self._id_to_meta:
                    self._id_to_meta[vid]["is_active"] = active
                    count += 1
            if count > 0:
                self.version += 1
                self.persist()
            return count

    def set_active_version(self, doc_id: str, active_version_id: str) -> int:
        with self._lock:
            vids = self._doc_id_to_ids.get(doc_id, set())
            count = 0
            for vid in vids:
                if vid in self._id_to_meta:
                    is_active = self._id_to_meta[vid].get("version_id") == active_version_id
                    self._id_to_meta[vid]["is_active"] = is_active
                    count += 1
            if count > 0:
                self.version += 1
                self.persist()
            return count

    # -------------------------------------------------------------------------
    # Read & Search Operations
    # -------------------------------------------------------------------------
    def dense_search(
        self, query: str, k: int, where: Optional[dict] = None
    ) -> List[Tuple[Document, float]]:
        if self.count() == 0 or k <= 0:
            return []

        qv = _retry(lambda: get_embeddings().embed_query(query))
        qv_np = np.array([qv], dtype=np.float32)
        if qv_np.shape[1] != self.dim:
            raise ValueError(
                f"Query embedding dimension mismatch: expected {self.dim}, got {qv_np.shape[1]}"
            )

        # L2-normalize query vector
        faiss.normalize_L2(qv_np)

        with self._lock:
            total = self.index.ntotal
            if total == 0:
                return []

            # Determine oversampling multiplier for metadata filtering
            oversample = min(total, max(k * 10, 100)) if where else min(k, total)
            distances, indices = self.index.search(qv_np, oversample)

            out: List[Tuple[Document, float]] = []
            matched_ids: Set[int] = set()

            for dist, idx in zip(distances[0], indices[0]):
                if idx == -1 or idx not in self._id_to_meta:
                    continue
                meta = self._id_to_meta[idx]
                if matches_where(meta, where):
                    matched_ids.add(idx)
                    text = self._id_to_text.get(idx, "")
                    # Inner product on L2-normalized vectors is in [-1, 1]
                    sim = round(max(0.0, min(1.0, float(dist))), 4)
                    out.append((Document(page_content=text, metadata=dict(meta)), sim))
                    if len(out) >= k:
                        break

            # If oversampling did not retrieve enough matches due to a strict filter in a large index
            if len(out) < k and total > oversample and where:
                for vid, meta in self._id_to_meta.items():
                    if vid not in matched_ids and matches_where(meta, where):
                        vec = np.zeros((1, self.dim), dtype=np.float32)
                        try:
                            self.index.reconstruct(vid, vec[0])
                            sim = round(max(0.0, min(1.0, float(np.dot(qv_np[0], vec[0])))), 4)
                            text = self._id_to_text.get(vid, "")
                            out.append((Document(page_content=text, metadata=dict(meta)), sim))
                        except Exception:
                            continue
                out.sort(key=lambda x: x[1], reverse=True)
                out = out[:k]

            return out

    def fetch(self, where: Optional[dict] = None, limit: int = 5000) -> List[Document]:
        """Fetch all chunks matching metadata filter (used for BM25 corpus)."""
        docs: List[Document] = []
        with self._lock:
            for vid, meta in self._id_to_meta.items():
                if matches_where(meta, where):
                    text = self._id_to_text.get(vid, "")
                    docs.append(Document(page_content=text, metadata=dict(meta)))
                    if len(docs) >= limit:
                        break
        return docs

    def chunks_of(self, doc_id: str) -> List[Document]:
        with self._lock:
            vids = self._doc_id_to_ids.get(doc_id, set())
            docs = [
                Document(
                    page_content=self._id_to_text.get(vid, ""),
                    metadata=dict(self._id_to_meta.get(vid, {})),
                )
                for vid in vids
                if vid in self._id_to_meta
            ]
        return sorted(docs, key=lambda d: d.metadata.get("chunk_index", 0))

    def count(self) -> int:
        with self._lock:
            return int(self.index.ntotal) if self.index is not None else 0

    def heartbeat(self) -> bool:
        with self._lock:
            return self.index is not None and hasattr(self.index, "ntotal")

    def rebuild_index(self) -> int:
        """Rebuild the FAISS index from stored document metadata and texts."""
        with self._lock:
            if not self._id_to_meta:
                self.index = self._create_empty_index()
                return 0

            log.info("Rebuilding FAISS index from %d stored items...", len(self._id_to_meta))
            docs = [
                Document(page_content=self._id_to_text[vid], metadata=dict(self._id_to_meta[vid]))
                for vid in sorted(self._id_to_meta.keys())
            ]
            self.index = self._create_empty_index()
            self._id_to_meta.clear()
            self._id_to_text.clear()
            self._chunk_id_to_id.clear()
            self._doc_id_to_ids.clear()
            self._next_id = 1
            return self.upsert(docs)
