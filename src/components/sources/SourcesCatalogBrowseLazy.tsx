"use client";

import dynamic from "next/dynamic";
import type { CatalogSourcesShelvesPayload } from "@/lib/sources-home-initial";
import type { SourcesHomePersonalPayload } from "@/lib/sources-home-personal-types";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";

function BrowseSkeleton() {
  return (
    <div className="space-y-8" aria-busy>
      <div className="min-h-[56vh] sm:min-h-[70vh] rounded-2xl skeleton" />
      <div className="h-5 w-36 skeleton" />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl skeleton"
          />
        ))}
      </div>
    </div>
  );
}

const SourcesCatalogBrowse = dynamic(
  () =>
    import("@/components/sources/SourcesCatalogBrowse").then((m) => ({
      default: m.SourcesCatalogBrowse,
    })),
  { ssr: false, loading: () => <BrowseSkeleton /> }
);

export function SourcesCatalogBrowseLazy({
  kind,
  initialPersonal,
  initialShelves,
}: {
  kind: VodCatalogKind;
  initialPersonal?: SourcesHomePersonalPayload;
  initialShelves?: CatalogSourcesShelvesPayload;
}) {
  return (
    <SourcesCatalogBrowse
      kind={kind}
      initialPersonal={initialPersonal}
      initialShelves={initialShelves}
    />
  );
}