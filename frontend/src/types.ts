export interface GalaxyStar {
  id: number;
  title: string;
  media_type: "movie" | "series" | "anime";
  year: number;
  genres: string[];
  rating: number;
  vibe_tags: string[];
  cluster_id: number;
  cluster_label: string;
  x: number;
  y: number;
  z: number;
  synopsis?: string;
  poster_url?: string;
  similarity?: number;
  shared_themes?: string[];
}
