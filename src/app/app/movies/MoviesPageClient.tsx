"use client";

import dynamic from "next/dynamic";
import { useSourcesAccessState } from "@/hooks/use-stream-sources-access";
import type { CatalogSourcesShelvesPayload } from "@/lib/sources-home-initial";
import type { SourcesHomePersonalPayload } from "@/lib/sources-home-personal-types";
import { browseAccountKey } from "@/store/preferences";
import { useAuth } from "@/store/auth";
import { useTvSimpleMode } from "@/lib/tv-simple-mode";
import { TvSimpleVodBrowse } from "@/components/tv/TvSimpleVodBrowse";
import { MoviesPageSources } from "./MoviesPageSources";
import { SourcesCatalogBrowseLazy } from "@/components/sources/SourcesCatalogBrowseLazy";
import { useMemo } from "react";

function MoviesBrowseAccessPending() {
  return (
    <div className="space-y-4" aria-busy>
      <div className="min-h-[120px] rounded-2xl skeleton" />
      <div className="min-h-[280px] rounded-2xl skeleton" />
    </div>
  );
}

const MoviesPageIptv = dynamic(
  () =>
    import("./MoviesPageIptv").then((m) => ({
      default: m.MoviesPageIptv,
    })),
  { ssr: false, loading: () => <MoviesBrowseAccessPending /> }
);

export function MoviesPageClient({
  initialSourcesMode = false,
  initialPersonal,
  initialMovieShelves,
}: {
  initialSourcesMode?: boolean;
  initialPersonal?: SourcesHomePersonalPayload;
  initialMovieShelves?: CatalogSourcesShelvesPayload;
}) {
  const access = useSourcesAccessState();
  const creds = useAuth((s) => s.creds);
  const accessReady = access.ready;
  const sourcesMode = accessReady ? access.sourcesMode : initialSourcesMode;
  const accountKey = useMemo(
    () => (creds ? browseAccountKey(creds) : ""),
    [creds]
  );
  const tvSimple = useTvSimpleMode();

  if (!accessReady && initialSourcesMode) {
    return (
      <MoviesPageSources
        initialPersonal={initialPersonal}
        initialMovieShelves={initialMovieShelves}
      />
    );
  }

  if (!accessReady) {
    return <MoviesBrowseAccessPending />;
  }

  if (!creds) {
    if (sourcesMode) {
      return (
        <SourcesCatalogBrowseLazy
          kind="movie"
          initialPersonal={initialPersonal}
        />
      );
    }
    return <MoviesBrowseAccessPending />;
  }

  if (sourcesMode) {
    return (
      <MoviesPageSources
        initialPersonal={initialPersonal}
        initialMovieShelves={initialMovieShelves}
      />
    );
  }

  if (tvSimple) {
    return (
      <TvSimpleVodBrowse kind="movie" creds={creds} accountKey={accountKey} />
    );
  }

  return (
    <MoviesPageIptv
      key={accountKey}
      creds={creds}
      accountKey={accountKey}
    />
  );
}