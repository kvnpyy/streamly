"use client";

import { IptvProviderEmptyState } from "@/components/IptvProviderEmptyState";
import { LiveShelfBrowsePage } from "@/components/LiveShelfBrowsePage";
import { LiveGridPageInner } from "@/components/LiveGridPageInner";
import { SectionHeader } from "@/components/SectionHeader";
import { useCatalogOnlyBrowse } from "@/hooks/use-catalog-only-browse";
import { useLivePageShell } from "@/hooks/use-live-page-shell";
import { useAuth } from "@/store/auth";
import type { XtreamCredentials } from "@/lib/xtream-types";
import { browseAccountKey } from "@/store/preferences";
import { Suspense, useMemo } from "react";

export default function LivePage() {
  const { active: catalogOnly } = useCatalogOnlyBrowse();
  const creds = useAuth((s) => s.creds);
  const accountKey = useMemo(
    () => (creds ? browseAccountKey(creds) : ""),
    [creds]
  );

  if (!creds) {
    if (catalogOnly) {
      return (
        <div className="space-y-6">
          <SectionHeader
            eyebrow="Guide"
            title="Live TV"
            description="Live channels and the program guide come from your IPTV provider."
          />
          <IptvProviderEmptyState />
        </div>
      );
    }
    return (
      <div className="text-(--text-muted) text-sm py-8" aria-busy>
        Loading Live TV…
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="text-(--text-muted) text-sm py-8">Loading Live TV…</div>
      }
    >
      <LivePageInner key={accountKey} creds={creds} accountKey={accountKey} />
    </Suspense>
  );
}

function LivePageInner({
  creds,
  accountKey,
}: {
  creds: XtreamCredentials;
  accountKey: string;
}) {
  const shell = useLivePageShell(creds, accountKey);

  if (shell.shelfBrowseActive) {
    return (
      <LiveShelfBrowsePage
        creds={shell.creds}
        accountKey={accountKey}
        catalog={shell.catalog}
        sortedFilteredCats={shell.sortedFilteredCats}
        countById={shell.countById}
        categoryNameById={shell.categoryNameById}
        selected={shell.selected}
        setCategory={shell.setCategory}
        view={shell.view}
        setViewMode={shell.setViewMode}
        viewSwitchPending={shell.viewSwitchPending}
        q={shell.q}
        setQ={shell.setQ}
        clearLiveSearch={shell.clearLiveSearch}
        deferredQLower={shell.deferredQLower}
        tvLivingRoom={shell.tvLivingRoom}
        tvBrowser={shell.tvBrowser}
        hideAdult={shell.hideAdult}
        parentalUnlocked={shell.parentalUnlocked}
        liveSearchRef={shell.liveSearchRef}
      />
    );
  }

  return <LiveGridPageInner shell={shell} />;
}