import { FormEvent, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Minus, Plus, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { Starfield } from "./Starfield";
import { localGetGalaxy, localNeighbors, localSearch } from "./localEngine";
import type { GalaxyStar } from "./types";

const API_URL = import.meta.env.VITE_API_URL ?? "";

export function App() {
  const [stars, setStars] = useState<GalaxyStar[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GalaxyStar | null>(null);
  const [neighbors, setNeighbors] = useState<GalaxyStar[]>([]);
  const [results, setResults] = useState<GalaxyStar[]>([]);
  const [positiveIds, setPositiveIds] = useState<number[]>([]);
  const [negativeIds, setNegativeIds] = useState<number[]>([]);
  const [blenderOpen, setBlenderOpen] = useState(false);
  const [cardExpanded, setCardExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 767px)").matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  async function loadGalaxy() {
    setLoading(true);
    setLoadError(null);
    try {
      if (API_URL) {
        const r = await fetch(`${API_URL}/api/galaxy`);
        if (!r.ok) throw new Error(`HTTP ${r.status} loading galaxy`);
        const d = await r.json();
        setStars(d.items ?? []);
      } else {
        const data = await localGetGalaxy();
        setStars(data);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load galaxy data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadGalaxy();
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
    <div style={{ position: "relative", width: "100%", height: "100dvh", overflow: "hidden" }}>
      <Starfield
        stars={stars}
        selected={selected}
        neighbors={neighbors}
        highlightedIds={highlightedIds}
        onSelect={(star) => {
          void selectStar(star);
          if (isMobile) setCardExpanded(false);
        }}
      />

      {/* Top HUD Search Bar */}
      {loadError && (
        <div style={{
          position: "absolute",
          top: "max(72px, calc(env(safe-area-inset-top) + 60px))",
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 30,
          background: "rgba(127, 29, 29, 0.92)",
          border: "1px solid rgba(248, 113, 113, 0.5)",
          color: "#fecaca",
          borderRadius: 12,
          padding: "10px 16px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          fontSize: 13,
          backdropFilter: "blur(12px)",
        }}>
          <span>Failed to load galaxy: {loadError}</span>
          <button
            onClick={() => void loadGalaxy()}
            style={{
              background: "#ef4444",
              color: "#fff",
              border: "none",
              borderRadius: 8,
              padding: "6px 12px",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: 12,
            }}
          >
            Retry
          </button>
        </div>
      )}
      <div style={{
        position: "absolute",
        top: "max(12px, env(safe-area-inset-top))",
        left: "max(12px, env(safe-area-inset-left))",
        right: "max(12px, env(safe-area-inset-right))",
        display: "flex",
        flexDirection: isMobile ? "column" : "row",
        gap: isMobile ? 8 : 12,
        alignItems: isMobile ? "stretch" : "center",
        pointerEvents: "none",
      }}>
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          pointerEvents: "none",
        }}>
          <div style={{
            pointerEvents: "auto", background: "rgba(9,13,24,0.82)",
            backdropFilter: "blur(12px)", border: "1px solid rgba(148,163,184,0.2)",
            borderRadius: 12, padding: isMobile ? "8px 12px" : "10px 14px",
            display: "flex", alignItems: "center", gap: 8, minHeight: 44,
          }}>
            <Sparkles size={18} color="#38bdf8" />
            <span style={{ fontWeight: 700, letterSpacing: "-0.02em", fontSize: isMobile ? 14 : 15 }}>
              3D Taste Galaxy
            </span>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>
              {loading ? "Loading..." : `${stars.length} stars`}
            </span>
          </div>

          {isMobile && (
            <button
              onClick={() => setBlenderOpen((v) => !v)}
              aria-label="Toggle Taste Blender"
              style={{
                pointerEvents: "auto", background: "rgba(9,13,24,0.82)",
                backdropFilter: "blur(12px)", border: "1px solid rgba(56,189,248,0.4)",
                color: "#e2e8f0", borderRadius: 12, padding: "0 14px", cursor: "pointer",
                fontWeight: 600, minHeight: 44, display: "flex", alignItems: "center", gap: 6,
                fontSize: 13,
              }}
            >
              <SlidersHorizontal size={16} color="#38bdf8" />
              <span>({positiveIds.length + negativeIds.length})</span>
            </button>
          )}
        </div>

        <form onSubmit={(e) => runSearch(e)} style={{
          pointerEvents: "auto", flex: 1, maxWidth: isMobile ? "100%" : 520, display: "flex", gap: 6,
          background: "rgba(9,13,24,0.82)", backdropFilter: "blur(12px)",
          border: "1px solid rgba(148,163,184,0.2)", borderRadius: 12, padding: 4,
          minHeight: 44, alignItems: "center",
        }}>
          <Search size={18} color="#94a3b8" style={{ margin: "0 4px 0 8px", flexShrink: 0 }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isMobile ? "Describe a vibe..." : "Describe a vibe (e.g. rain-soaked cyber-noir, cosmic sci-fi)..."}
            style={{
              flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none",
              color: "#f8fafc", fontSize: 16,
            }}
          />
          <button type="submit" style={{
            background: "#38bdf8", color: "#020617", border: "none", borderRadius: 8,
            padding: "0 14px", fontWeight: 600, cursor: "pointer", minHeight: 36,
          }}>
            Explore
          </button>
        </form>

        {!isMobile && (
          <button
            onClick={() => setBlenderOpen((v) => !v)}
            style={{
              pointerEvents: "auto", background: "rgba(9,13,24,0.82)",
              backdropFilter: "blur(12px)", border: "1px solid rgba(56,189,248,0.4)",
              color: "#e2e8f0", borderRadius: 12, padding: "10px 14px", cursor: "pointer",
              fontWeight: 600, minHeight: 44,
            }}
          >
            Taste Blender ({positiveIds.length + negativeIds.length})
          </button>
        )}
      </div>

      {/* Selected Title Card / Mobile Collapsible Bottom Sheet */}
      {selected && (
        <div style={{
          position: "absolute",
          bottom: isMobile ? "max(10px, env(safe-area-inset-bottom))" : 20,
          left: isMobile ? "max(12px, env(safe-area-inset-left))" : 20,
          right: isMobile ? "max(12px, env(safe-area-inset-right))" : "auto",
          width: isMobile ? "auto" : 340,
          maxHeight: isMobile ? (cardExpanded ? "62dvh" : "auto") : "calc(100dvh - 110px)",
          overflowY: "auto",
          background: "rgba(9,13,24,0.9)", backdropFilter: "blur(14px)",
          border: "1px solid rgba(148,163,184,0.22)", borderRadius: 14, padding: isMobile ? 12 : 16,
          zIndex: 20,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 8 }}>
            <div
              onClick={() => isMobile && setCardExpanded((v) => !v)}
              style={{ flex: 1, cursor: isMobile ? "pointer" : "default" }}
            >
              <div style={{ fontSize: 11, color: "#38bdf8", textTransform: "uppercase", fontWeight: 600 }}>
                {selected.cluster_label} · {selected.media_type} · {selected.year}
              </div>
              <h3 style={{ margin: "4px 0 4px", fontSize: isMobile ? 16 : 18 }}>{selected.title}</h3>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
              {isMobile && (
                <button
                  onClick={() => setCardExpanded((v) => !v)}
                  aria-label={cardExpanded ? "Collapse details" : "Expand details"}
                  style={{
                    background: "none", border: "none", color: "#94a3b8", cursor: "pointer",
                    minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  {cardExpanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
                </button>
              )}
              <button
                onClick={() => setSelected(null)}
                aria-label="Close details"
                style={{
                  background: "none", border: "none", color: "#94a3b8", cursor: "pointer",
                  minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {(!isMobile || cardExpanded) && (
            <>
              <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.45, margin: "4px 0 10px" }}>
                {selected.synopsis}
              </p>
              <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                <button
                  onClick={() => toggleBlend(selected.id, "pos")}
                  style={{
                    flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 4,
                    padding: "8px 10px", minHeight: 44, borderRadius: 8, cursor: "pointer", border: "1px solid #34d399",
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
                    padding: "8px 10px", minHeight: 44, borderRadius: 8, cursor: "pointer", border: "1px solid #f43f5e",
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
                      style={{
                        display: "flex", justifyContent: "space-between", alignItems: "center",
                        minHeight: 44, padding: "4px 0", cursor: "pointer",
                        borderBottom: "1px solid rgba(148,163,184,0.1)",
                      }}
                    >
                      <span>{n.title}</span>
                      <span style={{ color: "#38bdf8" }}>{((n.similarity ?? 0) * 100).toFixed(0)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Taste Blender Drawer */}
      {blenderOpen && (
        <div style={{
          position: "absolute",
          top: isMobile ? "auto" : 76,
          bottom: isMobile ? "max(10px, env(safe-area-inset-bottom))" : "auto",
          left: isMobile ? "max(12px, env(safe-area-inset-left))" : "auto",
          right: isMobile ? "max(12px, env(safe-area-inset-right))" : 20,
          width: isMobile ? "auto" : 300,
          maxHeight: isMobile ? "55dvh" : "calc(100dvh - 100px)",
          overflowY: "auto",
          background: "rgba(9,13,24,0.94)", backdropFilter: "blur(14px)",
          border: "1px solid rgba(148,163,184,0.22)", borderRadius: 14, padding: 16,
          zIndex: 30,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ fontWeight: 700 }}>Taste Blender</div>
            {isMobile && (
              <button
                onClick={() => setBlenderOpen(false)}
                aria-label="Close Taste Blender"
                style={{
                  background: "none", border: "none", color: "#94a3b8", cursor: "pointer",
                  minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                <X size={18} />
              </button>
            )}
          </div>
          <div style={{ fontSize: 12, color: "#34d399", marginBottom: 4 }}>+ Positive ({positiveIds.length})</div>
          {positiveIds.map((id) => (
            <div key={id} style={{ fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}>
              <span>{byId.get(id)?.title ?? `#${id}`}</span>
              <button
                onClick={() => toggleBlend(id, "pos")}
                aria-label="Remove positive vibe"
                style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", minWidth: 44, minHeight: 44, fontSize: 18 }}
              >×</button>
            </div>
          ))}
          <div style={{ fontSize: 12, color: "#f43f5e", marginTop: 8, marginBottom: 4 }}>- Negative ({negativeIds.length})</div>
          {negativeIds.map((id) => (
            <div key={id} style={{ fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}>
              <span>{byId.get(id)?.title ?? `#${id}`}</span>
              <button
                onClick={() => toggleBlend(id, "neg")}
                aria-label="Remove negative vibe"
                style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", minWidth: 44, minHeight: 44, fontSize: 18 }}
              >×</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
