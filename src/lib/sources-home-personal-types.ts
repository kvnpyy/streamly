import type { Favorite, RecentItem } from "@/store/preferences";

export type SourcesHomePersonalPayload =
  | { resolved: false }
  | {
      resolved: true;
      favorites: Favorite[];
      recents: RecentItem[];
      vodResumeSec: Record<string, number>;
      hasContinueRow: boolean;
      hasContinueMovieRow: boolean;
      hasMyListRow: boolean;
    };