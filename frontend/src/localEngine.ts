import type { GalaxyStar } from "./types";

let metaCache: GalaxyStar[] | null = null;
let vecCache: Int8Array | null = null;
let metaPromise: Promise<GalaxyStar[]> | null = null;
let vecPromise: Promise<Int8Array> | null = null;
const DIM = 384;

async function fetchWithRetry(url: string, retries = 2): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching ${url}`);
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Failed to fetch ${url}`);
}

async function ensureMetaLoaded(): Promise<GalaxyStar[]> {
  if (metaCache) return metaCache;
  if (!metaPromise) {
    metaPromise = fetchWithRetry("/galaxy_meta.json")
      .then((res) => res.json() as Promise<GalaxyStar[]>)
      .then((data) => {
        metaCache = data;
        return data;
      })
      .catch((err) => {
        metaPromise = null;
        throw err;
      });
  }
  return metaPromise;
}

async function ensureVecsLoaded(): Promise<Int8Array> {
  if (vecCache) return vecCache;
  if (!vecPromise) {
    vecPromise = fetchWithRetry("/galaxy_vectors.bin")
      .then((res) => res.arrayBuffer())
      .then((buf) => {
        vecCache = new Int8Array(buf);
        return vecCache;
      })
      .catch((err) => {
        vecPromise = null;
        throw err;
      });
  }
  return vecPromise;
}

async function ensureLoaded(): Promise<{ meta: GalaxyStar[]; vecs: Int8Array }> {
  const [meta, vecs] = await Promise.all([ensureMetaLoaded(), ensureVecsLoaded()]);
  return { meta, vecs };
}

export async function localGetGalaxy(): Promise<GalaxyStar[]> {
  const meta = await ensureMetaLoaded();
  // Preload vectors in the background so search/neighbors are ready, without blocking star rendering.
  void ensureVecsLoaded().catch(() => {});
  return meta;
}

function sharedThemes(a: GalaxyStar, b: GalaxyStar): string[] {
  const setA = new Set([...a.genres, ...a.vibe_tags]);
  return [...new Set([...b.genres, ...b.vibe_tags].filter((t) => setA.has(t)))];
}

function scoreCosine(vecs: Int8Array, count: number, queryVec: Float32Array): Float32Array {
  let qNorm = 0;
  for (let d = 0; d < DIM; d++) qNorm += queryVec[d] * queryVec[d];
  qNorm = Math.sqrt(qNorm) || 1;

  const scores = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let dot = 0;
    let vNorm = 0;
    const base = i * DIM;
    for (let d = 0; d < DIM; d++) {
      const v = vecs[base + d];
      dot += v * queryVec[d];
      vNorm += v * v;
    }
    scores[i] = dot / ((Math.sqrt(vNorm) || 1) * qNorm);
  }
  return scores;
}

export async function localNeighbors(titleId: number, topK = 8): Promise<{ title: GalaxyStar; neighbors: GalaxyStar[] } | null> {
  const { meta, vecs } = await ensureLoaded();
  const idx = meta.findIndex((m) => m.id === titleId);
  if (idx === -1) return null;

  const qVec = new Float32Array(DIM);
  const base = idx * DIM;
  for (let d = 0; d < DIM; d++) qVec[d] = vecs[base + d];

  const scores = scoreCosine(vecs, meta.length, qVec);
  const order = Array.from({ length: meta.length }, (_, i) => i)
    .filter((i) => i !== idx)
    .sort((a, b) => scores[b] - scores[a])
    .slice(0, topK);

  const ref = meta[idx];
  return {
    title: ref,
    neighbors: order.map((i) => ({
      ...meta[i],
      similarity: Number(scores[i].toFixed(4)),
      shared_themes: sharedThemes(ref, meta[i]),
    })),
  };
}

export async function localSearch(
  query: string | null,
  positiveIds: number[],
  negativeIds: number[],
  topK = 12
): Promise<GalaxyStar[]> {
  const { meta, vecs } = await ensureLoaded();
  const idToIdx = new Map<number, number>();
  meta.forEach((m, i) => idToIdx.set(m.id, i));

  const acc = new Float32Array(DIM);
  let hasSignal = false;

  for (const pid of positiveIds) {
    const idx = idToIdx.get(pid);
    if (idx !== undefined) {
      const base = idx * DIM;
      for (let d = 0; d < DIM; d++) acc[d] += vecs[base + d];
      hasSignal = true;
    }
  }
  for (const nid of negativeIds) {
    const idx = idToIdx.get(nid);
    if (idx !== undefined) {
      const base = idx * DIM;
      for (let d = 0; d < DIM; d++) acc[d] -= 0.65 * vecs[base + d];
      hasSignal = true;
    }
  }

  const terms = (query || "")
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length >= 2);

  if (!hasSignal && terms.length === 0) return [];

  // If text query is present, build a pseudo-query vector from matching titles
  if (terms.length > 0) {
    const textScores = meta.map((m, i) => {
      const hay = `${m.title} ${m.genres.join(" ")} ${m.vibe_tags.join(" ")} ${m.synopsis || ""}`.toLowerCase();
      let hits = 0;
      for (const t of terms) if (hay.includes(t)) hits++;
      return { i, hits };
    });
    textScores.sort((a, b) => b.hits - a.hits);
    const topMatches = textScores.filter((x) => x.hits > 0).slice(0, 12);
    for (const m of topMatches) {
      const base = m.i * DIM;
      for (let d = 0; d < DIM; d++) acc[d] += vecs[base + d] * m.hits;
      hasSignal = true;
    }
  }

  if (!hasSignal) return [];

  const exclude = new Set([...positiveIds, ...negativeIds]);
  const scores = scoreCosine(vecs, meta.length, acc);
  return Array.from({ length: meta.length }, (_, i) => i)
    .filter((i) => !exclude.has(meta[i].id))
    .sort((a, b) => scores[b] - scores[a])
    .slice(0, topK)
    .map((i) => ({ ...meta[i], similarity: Number(scores[i].toFixed(4)) }));
}
