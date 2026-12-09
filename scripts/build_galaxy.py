import argparse
import csv
import json
import os
import re
import time
from pathlib import Path

import numpy as np
import requests
from dotenv import load_dotenv
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA

load_dotenv()

ROOT = Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "data" / "galaxy_seed.json"

MOVIES_CSV_URL = (
    "https://huggingface.co/datasets/Pablinho/movies-dataset/resolve/main/9000plus.csv"
)
HTML_RE = re.compile(r"<[^>]+>")


def strip_html(text: str) -> str:
    return HTML_RE.sub("", text or "").strip()


def fetch_real_movies(limit: int = 7500) -> list[dict]:
    print("Fetching real movies from Hugging Face Pablinho/movies-dataset...")
    resp = requests.get(MOVIES_CSV_URL, stream=True, timeout=120)
    resp.raise_for_status()
    candidates: list[dict] = []
    lines = (line.decode("utf-8", errors="replace") for line in resp.iter_lines())
    reader = csv.DictReader(lines)
    for row in reader:
        title = (row.get("Title") or row.get("title") or "").strip()
        overview = strip_html(row.get("Overview") or row.get("overview") or "")
        genres_raw = (row.get("Genre") or row.get("genres") or "").strip()
        release_date = (row.get("Release_Date") or row.get("release_date") or "").strip()
        poster = (row.get("Poster_Url") or row.get("poster_path") or "").strip()
        try:
            votes = int(float(row.get("Vote_Count") or row.get("vote_count") or 0))
            rating = float(row.get("Vote_Average") or row.get("vote_average") or 0)
        except ValueError:
            continue
        if not title or len(overview) < 30 or not genres_raw or votes < 20 or rating < 4.5:
            continue
        year = int(release_date[:4]) if len(release_date) >= 4 and release_date[:4].isdigit() else 2000
        genres = [g.strip() for g in genres_raw.split(",") if g.strip()][:4]
        candidates.append({
            "title": title,
            "media_type": "movie",
            "year": year,
            "genres": genres,
            "rating": round(rating, 1),
            "votes": votes,
            "vibe_tags": [g.lower() for g in genres[:3]],
            "synopsis": overview[:400],
            "poster_url": poster,
        })

    candidates.sort(key=lambda x: x["votes"], reverse=True)
    out: list[dict] = []
    for c in candidates[:limit]:
        c.pop("votes", None)
        out.append(c)
    print(f"Fetched {len(out)} real movies.")
    return out


def fetch_real_series(limit: int = 2200) -> list[dict]:
    print("Fetching real TV series from TVMaze (pages 0..25)...")
    out: list[dict] = []
    for page in range(0, 26):
        try:
            r = requests.get(f"https://api.tvmaze.com/shows?page={page}", timeout=30)
            if r.status_code != 200:
                break
            for show in r.json():
                title = (show.get("name") or "").strip()
                summary = strip_html(show.get("summary") or "")
                genres = show.get("genres") or []
                rating = (show.get("rating") or {}).get("average") or 0
                premiered = show.get("premiered") or ""
                if not title or len(summary) < 30 or not genres or float(rating) < 6.0:
                    continue
                year = int(premiered[:4]) if len(premiered) >= 4 and premiered[:4].isdigit() else 2010
                out.append({
                    "title": title,
                    "media_type": "series",
                    "year": year,
                    "genres": genres[:4],
                    "rating": round(float(rating), 1),
                    "vibe_tags": [g.lower() for g in genres[:3]],
                    "synopsis": summary[:400],
                    "poster_url": ((show.get("image") or {}).get("medium") or ""),
                })
                if len(out) >= limit:
                    print(f"Fetched {len(out)} real TV series.")
                    return out
        except Exception:
            break
    print(f"Fetched {len(out)} real TV series.")
    return out


def fetch_real_anime(limit: int = 1000) -> list[dict]:
    print("Fetching real anime from Jikan (MyAnimeList)...")
    out: list[dict] = []
    deadline = time.time() + 20.0
    for page in range(1, 50):
        if time.time() > deadline:
            break
        for attempt in range(2):
            try:
                r = requests.get(f"https://api.jikan.moe/v4/top/anime?page={page}", timeout=5)
                if r.status_code == 429:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                if r.status_code != 200:
                    break
                for a in r.json().get("data", []):
                    title = (a.get("title_english") or a.get("title") or "").strip()
                    synopsis = strip_html(a.get("synopsis") or "")
                    genres = [g["name"] for g in (a.get("genres") or []) if g.get("name")]
                    score = a.get("score") or 0
                    year = a.get("year") or ((a.get("aired") or {}).get("prop") or {}).get("from", {}).get("year") or 2010
                    if not title or len(synopsis) < 30 or not genres or float(score) < 6.5:
                        continue
                    out.append({
                        "title": title,
                        "media_type": "anime",
                        "year": int(year),
                        "genres": genres[:4],
                        "rating": round(float(score), 1),
                        "vibe_tags": [g.lower() for g in genres[:3]],
                        "synopsis": synopsis[:400],
                        "poster_url": (((a.get("images") or {}).get("jpg") or {}).get("image_url") or ""),
                    })
                    if len(out) >= limit:
                        print(f"Fetched {len(out)} real anime.")
                        return out
                break
            except Exception:
                time.sleep(1.0)
        time.sleep(0.5)
    print(f"Fetched {len(out)} real anime.")
    return out


def deduplicate(items: list[dict]) -> list[dict]:
    seen: set[tuple[str, int, str]] = set()
    out: list[dict] = []
    for item in items:
        key = (item["title"].strip().lower(), int(item["year"]), item["media_type"])
        if key in seen:
            continue
        seen.add(key)
        out.append(item)
    return out


def embed_items(items: list[dict], use_openai: bool = False) -> np.ndarray:
    texts = [
        f"{x['title']} ({x['media_type']}, {x['year']}). Genres: {', '.join(x['genres'])}. {x['synopsis']}"
        for x in items
    ]
    if use_openai and os.getenv("OPENAI_API_KEY"):
        from openai import OpenAI

        client = OpenAI()
        vecs: list[list[float]] = []
        for start in range(0, len(texts), 128):
            resp = client.embeddings.create(
                input=texts[start : start + 128],
                model="text-embedding-3-small",
            )
            vecs.extend([d.embedding for d in resp.data])
        arr = np.array(vecs, dtype=np.float32)
    else:
        from fastembed import TextEmbedding

        model = TextEmbedding("BAAI/bge-small-en-v1.5")
        arr = np.array([v.tolist() for v in model.embed(texts, batch_size=256)], dtype=np.float32)

    norms = np.linalg.norm(arr, axis=1, keepdims=True)
    return arr / np.clip(norms, 1e-8, None)


def project_3d(embeddings: np.ndarray, items: list[dict], n_clusters: int = 14) -> tuple[np.ndarray, np.ndarray, list[str]]:
    try:
        import umap

        reducer = umap.UMAP(n_components=3, n_neighbors=20, min_dist=0.15, metric="cosine", random_state=42)
        coords = reducer.fit_transform(embeddings)
    except Exception:
        coords = PCA(n_components=3, random_state=42).fit_transform(embeddings)

    coords = coords - coords.mean(axis=0, keepdims=True)
    max_abs = np.max(np.abs(coords)) or 1.0
    coords = (coords / max_abs) * 60.0

    clusters = KMeans(n_clusters=n_clusters, random_state=42, n_init="auto").fit_predict(embeddings)
    cluster_labels: list[str] = []
    for cid in range(n_clusters):
        genre_counts: dict[str, int] = {}
        for idx, c in enumerate(clusters):
            if c == cid:
                for g in items[idx]["genres"][:2]:
                    genre_counts[g] = genre_counts.get(g, 0) + 1
        top_g = max(genre_counts, key=genre_counts.get) if genre_counts else f"Cluster {cid}"
        cluster_labels.append(top_g)
    return coords.astype(np.float32), clusters.astype(int), cluster_labels


def main() -> None:
    parser = argparse.ArgumentParser(description="Build 10,000+ 3D Taste Galaxy real dataset.")
    parser.add_argument("--movies", type=int, default=7500)
    parser.add_argument("--series", type=int, default=2200)
    parser.add_argument("--anime", type=int, default=1000)
    parser.add_argument("--openai", action="store_true")
    args = parser.parse_args()

    raw = fetch_real_movies(args.movies) + fetch_real_series(args.series) + fetch_real_anime(args.anime)
    items = deduplicate(raw)
    for idx, item in enumerate(items, start=1):
        item["id"] = idx

    print(f"Total deduplicated real titles: {len(items)}. Computing embeddings...")
    embeddings = embed_items(items, use_openai=args.openai)
    coords, clusters, cluster_labels = project_3d(embeddings, items, n_clusters=14)

    for idx, item in enumerate(items):
        cid = int(clusters[idx])
        item["x"] = round(float(coords[idx, 0]), 4)
        item["y"] = round(float(coords[idx, 1]), 4)
        item["z"] = round(float(coords[idx, 2]), 4)
        item["cluster_id"] = cid
        item["cluster_label"] = cluster_labels[cid]
        item["embedding"] = [round(float(v), 4) for v in embeddings[idx]]

    SEED_PATH.parent.mkdir(parents=True, exist_ok=True)
    SEED_PATH.write_text(json.dumps(items, separators=(",", ":")), encoding="utf-8")
    print(f"Exported {len(items)} real titles ({embeddings.shape[1]}-d) -> {SEED_PATH}")


if __name__ == "__main__":
    main()
