import { FormEvent, useEffect, useMemo, useState } from "react";
import { Plus, Minus, Search, Sparkles, X } from "lucide-react";
import { Starfield } from "./Starfield";
import { localGetGalaxy, localNeighbors, localSearch } from "./localEngine";
import type { GalaxyStar } from "./types";

const API_URL = import.meta.env.VITE_API_URL ?? "";

export function App() {
  const [stars, setStars] = useState<GalaxyStar[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GalaxyStar | null>(null);
  const [neighbors, setNeighbors] = useState<GalaxyStar[]>([]);
  const [results, setResults] = useState<GalaxyStar[]>([]);
  const [positiveIds, setPositiveIds] = useState<number[]>([]);
  const [negativeIds, setNegativeIds] = useState<number[]>([]);
  const [blenderOpen, setBlenderOpen] = useState(false);

  useEffect(() => {
    if (API_URL) {
      fetch(`${API_URL}/api/galaxy`)
        .then((r) => r.json())
        .then((d) => setStars(d.items ?? []))
        .catch(() => {});
    } else {
      localGetGalaxy().then(setStars).catch(() => {});
    }
  }, []);

  const byId = useMemo(() => {
    const map = new Map<number, GalaxyStar>();
    stars.forEach((s) => map.set(s.id, s));
    return map;
  }, [stars]);

  const highlightedIds = useMemo(() => {
    const ids = new Set<number>();
    results.forEach((r) => ids.add(r.id));
    neighbors.forEach((n) => ids.add(n.id));
    return ids;
  }, [results, neighbors]);

  async function selectStar(star: GalaxyStar) {
    setSelected(star);
    if (API_URL) {
      const res = await fetch(`${API_URL}/api/title/${star.id}/neighbors?top_k=8`);
      if (res.ok) {
        const data = await res.json();
        setSelected(data.title);
        setNeighbors(data.neighbors ?? []);
      }
    } else {
      const data = await localNeighbors(star.id, 8);
      if (data) {
        setSelected(data.title);
        setNeighbors(data.neighbors);
      }
    }
  }

  async function runSearch(e?: FormEvent, pos = positiveIds, neg = negativeIds) {
    if (e) e.preventDefault();
    if (API_URL) {
      const res = await fetch(`${API_URL}/api/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: query.trim() || null,
          positive_ids: pos,
          negative_ids: neg,
          top_k: 12,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const hits: GalaxyStar[] = data.results ?? [];
        setResults(hits);
        if (hits.length > 0) selectStar(hits[0]);
      }
    } else {
      const hits = await localSearch(query.trim() || null, pos, neg, 12);
      setResults(hits);
      if (hits.length > 0) await selectStar(hits[0]);
    }
  }

  function toggleBlend(id: number, kind: "pos" | "neg") {
    const nextPos = kind === "pos"
      ? (positiveIds.includes(id) ? positiveIds.filter((x) => x !== id) : [...positiveIds, id])
      : positiveIds.filter((x) => x !== id);
    const nextNeg = kind === "neg"
      ? (negativeIds.includes(id) ? negativeIds.filter((x) => x !== id) : [...negativeIds, id])
      : negativeIds.filter((x) => x !== id);
    setPositiveIds(nextPos);
    setNegativeIds(nextNeg);
    if (nextPos.length > 0 || nextNeg.length > 0 || query.trim()) {
      void runSearch(undefined, nextPos, nextNeg);
    }
  }

  return (
    <div style={{ position: "relative", width: "100vw", height: "100vh" }}>
      <Starfield
        stars={stars}
        selected={selected}
        neighbors={neighbors}
        highlightedIds={highlightedIds}
        onSelect={selectStar}
      />

      {/* Top HUD Search Bar */}
      <div style={{
        position: "absolute", top: 20, left: 20, right: 20,
        display: "flex", gap: 12, alignItems: "center", pointerEvents: "none",
      }}>
        <div style={{
          pointerEvents: "auto", background: "rgba(9,13,24,0.82)",
          backdropFilter: "blur(12px)", border: "1px solid rgba(148,163,184,0.2)",
          borderRadius: 12, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10,
        }}>
          <Sparkles size={18} color="#38bdf8" />
          <span style={{ fontWeight: 700, letterSpacing: "-0.02em" }}>3D Taste Galaxy</span>
          <span style={{ fontSize: 12, color: "#94a3b8" }}>{stars.length} stars</span>
        </div>

        <form onSubmit={(e) => runSearch(e)} style={{
          pointerEvents: "auto", flex: 1, maxWidth: 520, display: "flex", gap: 8,
          background: "rgba(9,13,24,0.82)", backdropFilter: "blur(12px)",
          border: "1px solid rgba(148,163,184,0.2)", borderRadius: 12, padding: 6,
        }}>
          <Search size={18} color="#94a3b8" style={{ margin: "8px 4px 8px 8px" }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Describe a vibe (e.g. rain-soaked cyber-noir, cosmic sci-fi)..."
            style={{
              flex: 1, background: "transparent", border: "none", outline: "none",
              color: "#f8fafc", fontSize: 14,
            }}
          />
          <button type="submit" style={{
            background: "#38bdf8", color: "#020617", border: "none", borderRadius: 8,
            padding: "8px 14px", fontWeight: 600, cursor: "pointer",
          }}>
            Explore
          </button>
        </form>

        <button
          onClick={() => setBlenderOpen((v) => !v)}
          style={{
            pointerEvents: "auto", background: "rgba(9,13,24,0.82)",
            backdropFilter: "blur(12px)", border: "1px solid rgba(56,189,248,0.4)",
            color: "#e2e8f0", borderRadius: 12, padding: "10px 14px", cursor: "pointer",
            fontWeight: 600,
          }}
        >
          Taste Blender ({positiveIds.length + negativeIds.length})
        </button>
      </div>

      {/* Selected Title Card */}
      {selected && (
        <div style={{
          position: "absolute", bottom: 20, left: 20, width: 340,
          background: "rgba(9,13,24,0.88)", backdropFilter: "blur(14px)",
          border: "1px solid rgba(148,163,184,0.22)", borderRadius: 14, padding: 16,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
            <div>
              <div style={{ fontSize: 11, color: "#38bdf8", textTransform: "uppercase", fontWeight: 600 }}>
                {selected.cluster_label} · {selected.media_type} · {selected.year}
              </div>
              <h3 style={{ margin: "4px 0 6px", fontSize: 18 }}>{selected.title}</h3>
            </div>
            <button onClick={() => setSelected(null)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}>
              <X size={16} />
            </button>
          </div>
          <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.45, margin: "0 0 10px" }}>
            {selected.synopsis}
          </p>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <button
              onClick={() => toggleBlend(selected.id, "pos")}
              style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 4,
                padding: "6px 10px", borderRadius: 8, cursor: "pointer", border: "1px solid #34d399",
                background: positiveIds.includes(selected.id) ? "#34d399" : "transparent",
                color: positiveIds.includes(selected.id) ? "#020617" : "#34d399", fontWeight: 600,
              }}
            >
              <Plus size={14} /> Add Vibe
            </button>
            <button
              onClick={() => toggleBlend(selected.id, "neg")}
              style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 4,
                padding: "6px 10px", borderRadius: 8, cursor: "pointer", border: "1px solid #f43f5e",
                background: negativeIds.includes(selected.id) ? "#f43f5e" : "transparent",
                color: negativeIds.includes(selected.id) ? "#020617" : "#f43f5e", fontWeight: 600,
              }}
            >
              <Minus size={14} /> Subtract
            </button>
          </div>
          {neighbors.length > 0 && (
            <div style={{ fontSize: 12, color: "#94a3b8" }}>
              <div style={{ fontWeight: 600, marginBottom: 4, color: "#e2e8f0" }}>Nearest Neighbors</div>
              {neighbors.slice(0, 4).map((n) => (
                <div
                  key={n.id}
                  onClick={() => selectStar(n)}
                  style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", cursor: "pointer" }}
                >
                  <span>{n.title}</span>
                  <span style={{ color: "#38bdf8" }}>{((n.similarity ?? 0) * 100).toFixed(0)}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Taste Blender Drawer */}
      {blenderOpen && (
        <div style={{
          position: "absolute", top: 76, right: 20, width: 300,
          background: "rgba(9,13,24,0.9)", backdropFilter: "blur(14px)",
          border: "1px solid rgba(148,163,184,0.22)", borderRadius: 14, padding: 16,
        }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Taste Blender</div>
          <div style={{ fontSize: 12, color: "#34d399", marginBottom: 4 }}>+ Positive ({positiveIds.length})</div>
          {positiveIds.map((id) => (
            <div key={id} style={{ fontSize: 12, display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
              <span>{byId.get(id)?.title ?? `#${id}`}</span>
              <button onClick={() => toggleBlend(id, "pos")} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}>×</button>
            </div>
          ))}
          <div style={{ fontSize: 12, color: "#f43f5e", marginTop: 8, marginBottom: 4 }}>- Negative ({negativeIds.length})</div>
          {negativeIds.map((id) => (
            <div key={id} style={{ fontSize: 12, display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
              <span>{byId.get(id)?.title ?? `#${id}`}</span>
              <button onClick={() => toggleBlend(id, "neg")} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}>×</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
