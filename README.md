<div align="center">

```
 ✦  *   .       ˚    ✦     .   *    ˚      ✦   .
    ____  ____    ______           __          ______      __
   |__  // __ \  /_  __/___ ______/ /____     / ____/___ _/ /___ __  ____  __
    /_ </ / / /   / / / __ `/ ___/ __/ _ \   / / __/ __ `/ / __ `/ |/_/ / / /
  ___/ / /_/ /   / / / /_/ (__  ) /_/  __/  / /_/ / /_/ / / /_/ />  </ /_/ /
 /____/_____/   /_/  \__,_/____/\__/\___/   \____/\__,_/_/\__,_/_/|_|\__, /
                                                                    /____/
   .   ˚     ✦   10,497 Real Titles · 384-d Semantic Star-Map   *    .   ✦
```

**An interactive 3D WebGL entertainment discovery & semantic vector-arithmetic engine.**

[![Live Demo](https://img.shields.io/badge/Netlify-Static%203D%20Galaxy-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)](https://app.netlify.com)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.166-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React Three Fiber](https://img.shields.io/badge/Three.js-InstancedMesh-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://docs.pmnd.rs/react-three-fiber)
[![pgvector](https://img.shields.io/badge/pgvector-HNSW%20Cosine-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)

</div>

---

## Celestial Features
- **10,497-Star Instanced WebGL Galaxy**: Renders `7,998` real movies and `2,499` real TV series in a single `InstancedMesh` draw call colored across 14 semantic KMeans clusters.
- **Natural-Language Vibe Search**: Query by mood, theme, or plot (e.g. `"mind-bending time travel sci-fi"`) with smooth `useFrame` camera fly-to transitions.
- **Taste Blender (Vector Arithmetic)**: Combine (`+`) and subtract (`-`) titles in real time (`Inception + Dark - Horror`) to explore hybrid neighborhoods.
- **Glowing Constellations**: Selecting any star illuminates its top-K cosine neighbors with 3D constellation lines and shared semantic themes.
- **Zero-Backend Standalone Mode**: Ships a 10 MB Int8-quantized static bundle (`galaxy_meta.json` + `galaxy_vectors.bin`) for instant Netlify CDN hosting, with optional FastAPI + `pgvector` + Redis locally.

## Architecture
```mermaid
flowchart LR
    DATA["10,497 Real Titles\n(TMDB + TVMaze)"] -->|BAAI/bge-small-en-v1.5| EMB["384-d Unit Vectors"]
    EMB -->|UMAP 3D + KMeans-14| SEED["data/galaxy_seed.json"]
    SEED -->|Int8 Quantize| CDN["Netlify Static Bundle\n(galaxy_meta.json + galaxy_vectors.bin)"]
    SEED -->|Optional| API["FastAPI + pgvector HNSW + Redis"]
    CDN --> UI["React Three Fiber\nInstancedMesh + OrbitControls"]
    API --> UI
```

## Retrieval Benchmark
Evaluated on `10,497` real titles (`n=100` queries, `BAAI/bge-small-en-v1.5`, cosine similarity):

| Metric | Measured Value |
|--------|----------------|
| `Precision@10` | `0.7150` |
| `NDCG@10` | `0.7304` |
| `p50 Latency` | `1.70 ms` |
| `p95 Latency` | `4.24 ms` |

## Quickstart

### 1. Local Full-Stack (FastAPI + Vite)
```bash
# Build 10,000+ real title 3D galaxy seed (zero API keys required)
uv run python scripts/build_galaxy.py --movies 8000 --series 2500 --anime 500

# Start FastAPI backend
uv run uvicorn backend.main:app --reload --port 8000

# Start 3D WebGL frontend
cd frontend && npm install && npm run dev
```

### 2. Optional PostgreSQL (`pgvector`) + Redis
```bash
docker compose up -d
DATABASE_URL=postgresql://galaxy:galaxy_password@localhost:5432/taste_galaxy \
  uv run python scripts/build_galaxy.py --pgvector
```

### 3. Run Evaluation
```bash
uv run python eval/eval_recommendations.py
```
