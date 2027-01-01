export type FavoriteKind = "live" | "movie" | "series";

export type Favorite = {
  kind: FavoriteKind;
  id: number;
  name: string;
  icon?: string;
  meta?: Record<string, string | number | undefined>;
  addedAt: number;
};

export type RecentItem = Favorite & { lastAt: number };