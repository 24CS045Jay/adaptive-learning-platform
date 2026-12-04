"""Modular Vector Store Interface & Metadata Query Evaluation for EduSense AI.

Defines the contract that any vector retrieval backend (FAISS, Chroma, etc.) must fulfill:
- add_document_chunks / upsert
- search_similar_chunks / dense_search
- delete_document_chunks / delete_document
- delete_version
- set_active
- set_active_version
- fetch
- chunks_of
- count
- heartbeat
- persist
- load
- rebuild_index
- get_status
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional, Tuple

from langchain_core.documents import Document


def matches_where(meta: Dict[str, Any], where: Optional[Dict[str, Any]]) -> bool:
    """Evaluate whether a document metadata dictionary satisfies a MongoDB/Chroma-style filter.

    Supports:
    - $and: [cond1, cond2, ...]
    - $or: [cond1, cond2, ...]
    - field: value (exact equality)
    - field: {"$in": [val1, val2]}
    - field: {"$nin": [val1, val2]}
    - field: {"$ne": value}
    - field: {"$eq": value}
    - field: {"$gt": val}, {"$gte": val}, {"$lt": val}, {"$lte": val}
    """
    if not where:
        return True

    for key, condition in where.items():
        if key == "$and":
            if not isinstance(condition, list):
                return False
            if not all(matches_where(meta, c) for c in condition):
                return False
        elif key == "$or":
            if not isinstance(condition, list):
                return False
            if not any(matches_where(meta, c) for c in condition):
                return False
        else:
            val = meta.get(key)
            if isinstance(condition, dict):
                # Operator object e.g. {"$in": ["CS201", "BIO101"]}
                for op, expected in condition.items():
                    if op == "$in":
                        if not isinstance(expected, (list, tuple, set)) or val not in expected:
                            return False
                    elif op == "$nin":
                        if isinstance(expected, (list, tuple, set)) and val in expected:
                            return False
                    elif op == "$ne":
                        if val == expected:
                            return False
                    elif op == "$eq":
                        if val != expected:
                            return False
                    elif op == "$gt":
                        if val is None or val <= expected:
                            return False
                    elif op == "$gte":
                        if val is None or val < expected:
                            return False
                    elif op == "$lt":
                        if val is None or val >= expected:
                            return False
                    elif op == "$lte":
                        if val is None or val > expected:
                            return False
                    else:
                        if val != expected:
                            return False
            else:
                # Direct equality
                if val != condition:
                    return False
    return True


class BaseVectorStore(ABC):
    """Abstract Base Class for Vector Stores in EduSense AI."""

    mode: str
    collection_name: str
    version: int

    @abstractmethod
    def upsert(self, docs: List[Document]) -> int:
        """Add or update document chunks in the vector index."""
        pass

    @abstractmethod
    def dense_search(
        self, query: str, k: int, where: Optional[dict] = None
    ) -> List[Tuple[Document, float]]:
        """Retrieve top-k similar chunks for a query with optional metadata filtering."""
        pass

    @abstractmethod
    def delete_document(self, doc_id: str) -> int:
        """Delete all chunks belonging to a document ID."""
        pass

    @abstractmethod
    def delete_version(self, doc_id: str, version_id: str) -> int:
        """Delete all chunks belonging to a specific version of a document."""
        pass

    @abstractmethod
    def set_active(self, doc_id: str, active: bool) -> int:
        """Update is_active status on all chunks of a document."""
        pass

    @abstractmethod
    def set_active_version(self, doc_id: str, active_version_id: str) -> int:
        """Set is_active=True for active_version_id, False for other versions."""
        pass

    @abstractmethod
    def fetch(self, where: Optional[dict] = None, limit: int = 5000) -> List[Document]:
        """Fetch all chunks matching a filter (used for BM25 and inspection)."""
        pass

    @abstractmethod
    def chunks_of(self, doc_id: str) -> List[Document]:
        """Return all chunks belonging to a document sorted by chunk index."""
        pass

    @abstractmethod
    def count(self) -> int:
        """Return total number of vectors in the store."""
        pass

    @abstractmethod
    def heartbeat(self) -> bool:
        """Check if vector store is healthy and responding."""
        pass

    @abstractmethod
    def persist(self) -> None:
        """Persist index state to disk or remote storage."""
        pass

    @abstractmethod
    def rebuild_index(self) -> int:
        """Rebuild vector index from stored chunks."""
        pass

    def get_status(self) -> Dict[str, Any]:
        """Return status diagnostics about the vector store."""
        return {
            "mode": self.mode,
            "collection_name": self.collection_name,
            "count": self.count(),
            "healthy": self.heartbeat(),
            "version": self.version,
        }
