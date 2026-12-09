import json
import os
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "data" / "galaxy_seed.json"

_embedder = None


def get_embedder():
    global _embedder
    if _embedder is None:
        from fastembed import TextEmbedding

        _embedder = TextEmbedding("BAAI/bge-small-en-v1.5")
    return _embedder


def embed_query(text: str) -> np.ndarray:
    vec = next(iter(get_embedder().embed([text])))
    arr = np.array(vec, dtype=np.float32)
    norm = np.linalg.norm(arr) or 1.0
    return arr / norm


class GalaxyStore:
    def __init__(self) -> None:
        self.items: list[dict[str, Any]] = []
        self.by_id: dict[int, dict[str, Any]] = {}
        self.embeddings: np.ndarray | None = None
        self.pg_dsn = os.getenv("DATABASE_URL")
        self.redis_client = self._init_redis()
        self._load_seed()

    def _init_redis(self):
        redis_url = os.getenv("REDIS_URL")
        if not redis_url:
            return None
        try:
            import redis

            client = redis.from_url(redis_url, decode_responses=True)
            client.ping()
            return client
        except Exception:
            return None

    def _load_seed(self) -> None:
        if not SEED_PATH.exists():
            return
        raw = json.loads(SEED_PATH.read_text(encoding="utf-8"))
        self.items = raw
        self.by_id = {item["id"]: item for item in raw}
        vecs = np.array([item["embedding"] for item in raw], dtype=np.float32)
        norms = np.linalg.norm(vecs, axis=1, keepdims=True)
        self.embeddings = vecs / np.clip(norms, 1e-8, None)

    def get_galaxy(self) -> list[dict[str, Any]]:
        return [
            {
                "id": item["id"],
                "title": item["title"],
                "media_type": item["media_type"],
                "year": item["year"],
                "genres": item["genres"],
                "rating": item["rating"],
                "vibe_tags": item["vibe_tags"],
                "cluster_id": item["cluster_id"],
                "cluster_label": item["cluster_label"],
                "x": item["x"],
                "y": item["y"],
                "z": item["z"],
            }
            for item in self.items
        ]

    def _shared_themes(self, a: dict[str, Any], b: dict[str, Any]) -> list[str]:
        themes = set(a.get("genres", [])) & set(b.get("genres", []))
        themes |= set(a.get("vibe_tags", [])) & set(b.get("vibe_tags", []))
        return sorted(themes)

    def search_by_vector(
        self,
        target_vec: np.ndarray,
        top_k: int = 12,
        exclude_ids: set[int] | None = None,
        reference_item: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        if self.embeddings is None or not self.items:
            return []
        norm = np.linalg.norm(target_vec) or 1.0
        q = target_vec / norm
        scores = self.embeddings @ q
        order = np.argsort(-scores)
        exclude = exclude_ids or set()
        results: list[dict[str, Any]] = []
        for idx in order:
            item = self.items[int(idx)]
            if item["id"] in exclude:
                continue
            entry = {
                "id": item["id"],
                "title": item["title"],
                "media_type": item["media_type"],
                "year": item["year"],
                "genres": item["genres"],
                "rating": item["rating"],
                "vibe_tags": item["vibe_tags"],
                "cluster_id": item["cluster_id"],
                "cluster_label": item["cluster_label"],
                "synopsis": item["synopsis"],
                "poster_url": item["poster_url"],
                "x": item["x"],
                "y": item["y"],
                "z": item["z"],
                "similarity": round(float(scores[int(idx)]), 4),
            }
            if reference_item is not None:
                entry["shared_themes"] = self._shared_themes(reference_item, item)
            results.append(entry)
            if len(results) >= top_k:
                break
        return results

    def search(
        self,
        query: str | None = None,
        positive_ids: list[int] | None = None,
        negative_ids: list[int] | None = None,
        top_k: int = 12,
    ) -> list[dict[str, Any]]:
        if self.embeddings is None or not self.items:
            return []
        cache_key = f"search:{query}:{positive_ids}:{negative_ids}:{top_k}"
        if self.redis_client is not None:
            cached = self.redis_client.get(cache_key)
            if cached:
                return json.loads(cached)

        acc = np.zeros(self.embeddings.shape[1], dtype=np.float32)
        has_signal = False

        if query and query.strip():
            acc += embed_query(query.strip())
            has_signal = True

        id_to_idx = {item["id"]: i for i, item in enumerate(self.items)}
        for pid in positive_ids or []:
            if pid in id_to_idx:
                acc += self.embeddings[id_to_idx[pid]]
                has_signal = True
        for nid in negative_ids or []:
            if nid in id_to_idx:
                acc -= 0.65 * self.embeddings[id_to_idx[nid]]
                has_signal = True

        if not has_signal:
            return []

        exclude = set(positive_ids or []) | set(negative_ids or [])
        results = self.search_by_vector(acc, top_k=top_k, exclude_ids=exclude)
        if self.redis_client is not None:
            self.redis_client.setex(cache_key, 300, json.dumps(results))
        return results

    def neighbors(self, title_id: int, top_k: int = 10) -> dict[str, Any] | None:
        item = self.by_id.get(title_id)
        if item is None or self.embeddings is None:
            return None
        idx = next(i for i, x in enumerate(self.items) if x["id"] == title_id)
        vec = self.embeddings[idx]
        nbrs = self.search_by_vector(vec, top_k=top_k, exclude_ids={title_id}, reference_item=item)
        return {"title": item, "neighbors": nbrs}
