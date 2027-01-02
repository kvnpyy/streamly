import "server-only";

import { getDb } from "@/db";
import { userProviderFavorites, userProviderWatchState } from "@/db/schema";
import { sanitizeFavorites } from "@/lib/favorites-sync";
import {
  parseStoredRecentDismissals,
  parseStoredVodResume,
  sanitizeRecents,
} from "@/lib/watch-state-sync";
import { browseAccountKey } from "@/lib/browse-account-key";
import type { Favorite, RecentItem } from "@/lib/prefs-item-types";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import type { SourcesHomePersonalPayload } from "@/lib/sources-home-personal-types";
import { and, eq } from "drizzle-orm";
import {
  catalogMyListCount,
  catalogContinueCount,
  catalogContinueCountForKind,
} from "@/lib/catalog-personal-rows";

export type { SourcesHomePersonalPayload } from "@/lib/sources-home-personal-types";

export async function loadSourcesHomePersonalPrefs(
  userId: string,
  creds: IptvPlaylistCredentials | null | undefined
): Promise<SourcesHomePersonalPayload> {
  if (!creds) return { resolved: false };
  const accountKey = browseAccountKey(creds);
  const db = getDb();

  const [favRows, watchRows] = await Promise.all([
    db
      .select({ favoritesJson: userProviderFavorites.favoritesJson })
      .from(userProviderFavorites)
      .where(
        and(
          eq(userProviderFavorites.userId, userId),
          eq(userProviderFavorites.providerAccountKey, accountKey)
        )
      )
      .limit(1),
    db
      .select({
        recentsJson: userProviderWatchState.recentsJson,
        vodResumeJson: userProviderWatchState.vodResumeJson,
      })
      .from(userProviderWatchState)
      .where(
        and(
          eq(userProviderWatchState.userId, userId),
          eq(userProviderWatchState.providerAccountKey, accountKey)
        )
      )
      .limit(1),
  ]);

  let favorites: Favorite[] = [];
  const favRow = favRows[0];
  if (favRow) {
    try {
      favorites = sanitizeFavorites(JSON.parse(favRow.favoritesJson));
    } catch {
      favorites = [];
    }
  }

  let recents: RecentItem[] = [];
  let vodResumeSec: Record<string, number> = {};
  const watchRow = watchRows[0];
  if (watchRow) {
    try {
      recents = sanitizeRecents(JSON.parse(watchRow.recentsJson));
    } catch {
      recents = [];
    }
    try {
      const parsed = parseStoredVodResume(JSON.parse(watchRow.vodResumeJson));
      vodResumeSec = parsed.sec;
      void parseStoredRecentDismissals(JSON.parse(watchRow.vodResumeJson));
    } catch {
      vodResumeSec = {};
    }
  }

  const hasContinueRow =
    catalogContinueCount(recents, vodResumeSec, accountKey) > 0;
  const hasContinueMovieRow =
    catalogContinueCountForKind("movie", recents, vodResumeSec, accountKey) > 0;
  const hasMyListRow = catalogMyListCount(favorites) > 0;

  return {
    resolved: true,
    favorites,
    recents,
    vodResumeSec,
    hasContinueRow,
    hasContinueMovieRow,
    hasMyListRow,
  };
}