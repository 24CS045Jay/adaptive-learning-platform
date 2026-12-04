"""Comprehensive unit and integration test suite for FAISSStore."""
from __future__ import annotations

import os
import shutil
import tempfile
import threading
from pathlib import Path
import pytest
from langchain_core.documents import Document

from app.faiss_store import FAISSStore
from app.providers import HashEmbeddings, get_embeddings


@pytest.fixture
def tmp_dir():
    d = tempfile.mkdtemp(prefix="faiss_test_unit_")
    yield d
    shutil.rmtree(d, ignore_errors=True)


def test_empty_index_search(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)
    assert store.count() == 0
    assert store.heartbeat() is True
    res = store.dense_search("What is photosynthesis?", k=5)
    assert res == []


def test_dimension_validation(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)
    assert store.dim == 512  # in offline test mode HashEmbeddings is 512

    # Verify query works with valid dimension
    res = store.dense_search("test query", k=3)
    assert res == []


def test_upsert_and_search(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)

    doc1 = Document(
        page_content="The Krebs cycle takes place in the mitochondrial matrix.",
        metadata={
            "chunk_id": "bio-1:c0",
            "document_id": "bio-1",
            "subject_code": "BIO101",
            "department_id": "dept-sci",
            "is_active": True,
            "version_id": "v1",
        },
    )
    doc2 = Document(
        page_content="Newton's second law states that net force equals mass times acceleration.",
        metadata={
            "chunk_id": "phy-1:c0",
            "document_id": "phy-1",
            "subject_code": "PHY101",
            "department_id": "dept-sci",
            "is_active": True,
            "version_id": "v1",
        },
    )
    doc3 = Document(
        page_content="ACID transactions ensure atomicity, consistency, isolation, and durability.",
        metadata={
            "chunk_id": "cs-1:c0",
            "document_id": "cs-1",
            "subject_code": "CS201",
            "department_id": "dept-eng",
            "is_active": False,  # inactive chunk
            "version_id": "v1",
        },
    )

    n = store.upsert([doc1, doc2, doc3])
    assert n == 3
    assert store.count() == 3

    # Exact search
    results = store.dense_search("Krebs cycle mitochondrial matrix", k=1)
    assert len(results) == 1
    top_doc, score = results[0]
    assert "mitochondrial" in top_doc.page_content
    assert top_doc.metadata["document_id"] == "bio-1"
    assert score > 0.5


def test_metadata_filtering(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)

    docs = [
        Document(
            page_content="Photosynthesis occurs in chloroplasts.",
            metadata={"chunk_id": "b1", "document_id": "d1", "subject_code": "BIO101", "is_active": True},
        ),
        Document(
            page_content="Mitochondria produce ATP through respiration.",
            metadata={"chunk_id": "b2", "document_id": "d1", "subject_code": "BIO101", "is_active": False},
        ),
        Document(
            page_content="F = m * a is Newton's law.",
            metadata={"chunk_id": "p1", "document_id": "d2", "subject_code": "PHY101", "is_active": True},
        ),
    ]
    store.upsert(docs)

    # Filter by subject_code
    bio_res = store.dense_search("energy", k=5, where={"subject_code": "BIO101"})
    assert all(d.metadata["subject_code"] == "BIO101" for d, _ in bio_res)

    # Filter by is_active: True
    active_res = store.dense_search("respiration", k=5, where={"is_active": True})
    assert all(d.metadata["is_active"] is True for d, _ in active_res)
    assert not any(d.metadata["chunk_id"] == "b2" for d, _ in active_res)

    # Filter with $and and $in
    and_res = store.dense_search(
        "energy",
        k=5,
        where={"$and": [{"is_active": True}, {"subject_code": {"$in": ["BIO101", "PHY101"]}}]},
    )
    assert len(and_res) == 2
    for d, _ in and_res:
        assert d.metadata["is_active"] is True
        assert d.metadata["subject_code"] in ["BIO101", "PHY101"]


def test_delete_document_and_version(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)

    docs = [
        Document(
            page_content="Version 1 of operating systems text.",
            metadata={"chunk_id": "os:c1", "document_id": "doc-os", "version_id": "v1", "is_active": False},
        ),
        Document(
            page_content="Version 2 of operating systems text with virtual memory.",
            metadata={"chunk_id": "os:c2", "document_id": "doc-os", "version_id": "v2", "is_active": True},
        ),
        Document(
            page_content="Compilers lex and parse source tokens.",
            metadata={"chunk_id": "cmp:c1", "document_id": "doc-cmp", "version_id": "v1", "is_active": True},
        ),
    ]
    store.upsert(docs)
    assert store.count() == 3

    # Delete specific version
    deleted_v1 = store.delete_version("doc-os", "v1")
    assert deleted_v1 == 1
    assert store.count() == 2
    assert len(store.chunks_of("doc-os")) == 1
    assert store.chunks_of("doc-os")[0].metadata["version_id"] == "v2"

    # Delete entire document
    deleted_cmp = store.delete_document("doc-cmp")
    assert deleted_cmp == 1
    assert store.count() == 1
    assert len(store.chunks_of("doc-cmp")) == 0

    # Ensure deleted chunks are no longer returned in search
    res = store.dense_search("compilers lex and parse", k=5)
    assert not any(d.metadata["document_id"] == "doc-cmp" for d, _ in res)


def test_set_active_and_set_active_version(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)

    docs = [
        Document(
            page_content="Old syllabus chapter 1.",
            metadata={"chunk_id": "s:1", "document_id": "syl", "version_id": "v1", "is_active": True},
        ),
        Document(
            page_content="New syllabus chapter 1.",
            metadata={"chunk_id": "s:2", "document_id": "syl", "version_id": "v2", "is_active": False},
        ),
    ]
    store.upsert(docs)

    # Switch active version to v2
    store.set_active_version("syl", "v2")
    chunks = store.chunks_of("syl")
    v1_chunk = next(c for c in chunks if c.metadata["version_id"] == "v1")
    v2_chunk = next(c for c in chunks if c.metadata["version_id"] == "v2")
    assert v1_chunk.metadata["is_active"] is False
    assert v2_chunk.metadata["is_active"] is True

    # Search with is_active filter only retrieves v2
    res = store.dense_search("syllabus", k=5, where={"is_active": True})
    assert len(res) == 1
    assert res[0][0].metadata["version_id"] == "v2"


def test_persistence_and_recovery(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)

    docs = [
        Document(
            page_content="Data structures: AVL trees maintain log(n) height.",
            metadata={"chunk_id": "ds:1", "document_id": "ds", "subject_code": "CS201", "is_active": True},
        ),
        Document(
            page_content="Algorithms: Dijkstra computes single source shortest paths.",
            metadata={"chunk_id": "ds:2", "document_id": "ds", "subject_code": "CS201", "is_active": True},
        ),
    ]
    store.upsert(docs)
    initial_count = store.count()
    assert initial_count == 2

    # Instantiate a brand new FAISSStore pointing to the same directory (simulating restart)
    store2 = FAISSStore(storage_dir=tmp_dir)
    assert store2.count() == 2
    assert len(store2.chunks_of("ds")) == 2

    # Search works on recovered index
    res = store2.dense_search("Dijkstra shortest path", k=1)
    assert len(res) == 1
    assert "Dijkstra" in res[0][0].page_content
    assert res[0][0].metadata["subject_code"] == "CS201"


def test_corrupted_index_recovery(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)
    store.upsert([
        Document(page_content="test", metadata={"chunk_id": "t1", "document_id": "t", "is_active": True})
    ])
    assert store.count() == 1

    # Corrupt index.faiss by truncating it
    index_file = Path(tmp_dir) / "index.faiss"
    index_file.write_bytes(b"corrupted bytes junk")

    # Restart store - should safely recover without crashing
    recovered_store = FAISSStore(storage_dir=tmp_dir)
    assert recovered_store.heartbeat() is True
    # The corrupted file should have been backed up
    backups = list(Path(tmp_dir).glob("index.faiss.corrupted.*"))
    assert len(backups) >= 1


def test_concurrent_access(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)
    errors: list[Exception] = []

    def writer(thread_id: int):
        try:
            for i in range(5):
                doc = Document(
                    page_content=f"Thread {thread_id} text chunk iteration {i}.",
                    metadata={
                        "chunk_id": f"th-{thread_id}:{i}",
                        "document_id": f"th-{thread_id}",
                        "is_active": True,
                    },
                )
                store.upsert([doc])
        except Exception as e:
            errors.append(e)

    def reader():
        try:
            for _ in range(10):
                store.dense_search("iteration text", k=3)
        except Exception as e:
            errors.append(e)

    threads = [threading.Thread(target=writer, args=(t,)) for t in range(4)]
    threads += [threading.Thread(target=reader) for _ in range(4)]

    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert not errors, f"Concurrent operations caused errors: {errors}"
    assert store.count() == 20  # 4 threads * 5 chunks


def test_fetch_corpus_for_bm25(tmp_dir):
    store = FAISSStore(storage_dir=tmp_dir)
    docs = [
        Document(page_content="Chunk 1", metadata={"chunk_id": "c1", "subject_code": "CS201", "is_active": True}),
        Document(page_content="Chunk 2", metadata={"chunk_id": "c2", "subject_code": "BIO101", "is_active": True}),
        Document(page_content="Chunk 3", metadata={"chunk_id": "c3", "subject_code": "CS201", "is_active": False}),
    ]
    store.upsert(docs)

    fetched = store.fetch(where={"subject_code": "CS201", "is_active": True})
    assert len(fetched) == 1
    assert fetched[0].metadata["chunk_id"] == "c1"
