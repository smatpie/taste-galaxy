import math
import statistics
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.store import GalaxyStore  # noqa: E402


def percentile(values: list[float], p: float) -> float:
    ordered = sorted(values)
    idx = min(len(ordered) - 1, int(round((p / 100.0) * (len(ordered) - 1))))
    return ordered[idx]


def ndcg_at_k(relevances: list[float], k: int = 10) -> float:
    dcg = sum(rel / math.log2(i + 2) for i, rel in enumerate(relevances[:k]))
    ideal = sum(1.0 / math.log2(i + 2) for i in range(min(k, len(relevances))))
    return dcg / ideal if ideal > 0 else 0.0


def main() -> None:
    store = GalaxyStore()
    sample = store.items[:100]
    precisions: list[float] = []
    ndcgs: list[float] = []
    latencies_ms: list[float] = []

    for item in sample:
        t0 = time.perf_counter()
        res = store.neighbors(item["id"], top_k=10)
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        nbrs = res["neighbors"] if res else []
        rels = [1.0 if n["cluster_label"] == item["cluster_label"] else 0.0 for n in nbrs]
        precisions.append(sum(rels) / max(1, len(rels)))
        ndcgs.append(ndcg_at_k(rels, k=10))

    print("=== 3D Taste Galaxy Retrieval Benchmark (n=100 titles) ===")
    print(f"Precision@10 : {statistics.mean(precisions):.4f}")
    print(f"NDCG@10      : {statistics.mean(ndcgs):.4f}")
    print(f"p50 Latency  : {percentile(latencies_ms, 50):.2f} ms")
    print(f"p95 Latency  : {percentile(latencies_ms, 95):.2f} ms")


if __name__ == "__main__":
    main()
