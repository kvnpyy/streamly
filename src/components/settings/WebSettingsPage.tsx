"use client";

import { AdminEntryLink } from "@/components/AdminEntryLink";
import { CategoryVisibilitySection } from "@/components/CategoryVisibilitySection";
import { CommunityDiscordLink } from "@/components/CommunityDiscordLink";
import { CommunityGitHubFeedbackLink } from "@/components/CommunityGitHubFeedbackLink";
import { LiveCategorySortSection } from "@/components/LiveCategorySortSection";
import { MarketingEmailPreferences } from "@/components/MarketingEmailPreferences";
import { ProviderAccountsPanel } from "@/components/ProviderAccountsPanel";
import { SectionHeader } from "@/components/SectionHeader";
import { TvPairingCard } from "@/components/TvPairingCard";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { UserContentDisclaimer } from "@/components/UserContentDisclaimer";
import {
  accountSummaryLines,
  ConnectionDetailsExpander,
  DeleteStreamAccountCard,
  ParentalControls,
  SettingsToggle,
} from "@/components/settings/settings-shared";
import { feedbackFormUrlWithContext } from "@/lib/feedback-url";
import {
  iptvCredsSettingsServerLabel,
  iptvCredsSettingsUsernameLabel,
} from "@/lib/iptv-provider-creds";
import {
  DEFAULT_SETTINGS_SECTION,
  parseSettingsSection,
  SETTINGS_NAV_ITEMS,
  type SettingsSectionId,
} from "@/lib/settings-sections";
import { SITE_NAME } from "@/lib/site-brand";
import { signOutFully } from "@/lib/sign-out-client";
import { formatDate } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { usePrefs } from "@/store/preferences";
import { ChevronLeft, ChevronRight, MonitorPlay, Plus, Radio, Tv } from "lucide-react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

export function WebSettingsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tv = useTvBrowser();
  const { data: streamSession, status: streamSessionStatus } = useSession();
  const streamSignedIn =
    streamSessionStatus === "authenticated" && !!streamSession?.user?.id;
  const { creds, account } = useAuth();
  const prefs = usePrefs();
  const {
    favorites,
    recents,
    clearRecents,
    hideAdult,
    setHideAdult,
    parentalPin,
    setParentalPin,
    parentalUnlocked,
    unlockParental,
    lockParental,
    comfortTvBrowsing,
    setComfortTvBrowsing,
    resetAllPrefs,
  } = prefs;

  const sectionFromUrl = parseSettingsSection(searchParams.get("section"));
  const section = sectionFromUrl ?? DEFAULT_SETTINGS_SECTION;
  const mobileInDetail = sectionFromUrl !== null;
  const openAdd = searchParams.get("add") === "1";

  const navigateSection = useCallback(
    (next: SettingsSectionId, opts?: { add?: boolean }) => {
      const params = new URLSearchParams();
      params.set("section", next);
      if (opts?.add) params.set("add", "1");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router]
  );

  const clearAddParam = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("add");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  const summary = useMemo(
    () => accountSummaryLines(creds, account),
    [creds, account]
  );

  const sectionPanel = (
    <div className="settings-panel min-w-0 flex-1 space-y-5">
      {section === "playlists" ? (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigateSection("playlists", { add: true })}
              className="min-h-11 px-4 rounded-lg btn-brand text-sm font-medium inline-flex items-center gap-2"
            >
              <Plus className="size-4" aria-hidden />
              Add playlist
            </button>
          </div>
          <ProviderAccountsPanel
            demoOpenAdd={false}
            openAddForm={openAdd}
            onAddFormOpenChange={(open) => {
              if (!open) clearAddParam();
            }}
          />
        </>
      ) : null}

      {section === "account" ? (
        <>
          <section className="card p-5">
            <h3 className="text-base font-semibold mb-2">Your connection</h3>
            <p className="text-sm text-(--text) leading-relaxed">
              Signed in as{" "}
              <span className="font-medium">{summary.username}</span>
              {summary.serverHost !== "—" ? (
                <>
                  {" "}
                  via{" "}
                  <span className="font-medium">{summary.serverHost}</span>
                </>
              ) : null}
              .
            </p>
            <ul className="mt-3 text-sm text-(--text-dim) space-y-1">
              <li>Provider status: {summary.status}</li>
              <li>{summary.trial}</li>
              <li>Subscription ends: {summary.expires}</li>
            </ul>
            <ConnectionDetailsExpander
              server={
                creds ? iptvCredsSettingsServerLabel(creds) : "—"
              }
              username={
                creds ? iptvCredsSettingsUsernameLabel(creds) : "—"
              }
              status={account?.user_info.status || "—"}
              maxConnections={account?.user_info.max_connections || "—"}
              trial={account?.user_info.is_trial === "1" ? "Yes" : "No"}
              expires={
                account?.user_info.exp_date
                  ? formatDate(account.user_info.exp_date)
                  : "Never / Unknown"
              }
              serverTime={account?.server_info.time_now || "—"}
              allowedFormats={
                account?.user_info.allowed_output_formats?.join(", ") || "—"
              }
            />
          </section>
          <TvPairingCard />
        </>
      ) : null}

      {section === "playback" ? (
        <>
          <CategoryVisibilitySection />
          <LiveCategorySortSection />
          <section className="card p-5">
            <h3 className="text-base font-semibold mb-1 flex items-center gap-2">
              <MonitorPlay className="size-4 text-(--brand)" />
              TV & couch layout
            </h3>
            <p className="text-sm text-(--text-dim) mb-4">
              Larger text and tiles when you browse from the couch or a projector.
            </p>
            <SettingsToggle
              label="Comfort layout"
              description="TV-style home hub and roomier browse grids."
              value={comfortTvBrowsing}
              onChange={setComfortTvBrowsing}
            />
          </section>
          <ParentalControls
            hideAdult={hideAdult}
            setHideAdult={setHideAdult}
            parentalPin={parentalPin}
            setParentalPin={setParentalPin}
            parentalUnlocked={parentalUnlocked}
            unlockParental={unlockParental}
            lockParental={lockParental}
          />
        </>
      ) : null}

      {section === "privacy" ? (
        <>
          {streamSignedIn ? <MarketingEmailPreferences /> : null}
          <section className="card p-5">
            <h3 className="text-base font-semibold mb-3">Continue watching</h3>
            <div className="text-sm text-(--text-dim)">
              {favorites.length} in My List · {recents.length} in continue watching
            </div>
            <p className="text-xs text-(--text-muted) mt-2 leading-relaxed">
              Clearing continue watching removes those titles from this account on
              your other devices.
            </p>
            <button
              type="button"
              onClick={clearRecents}
              className="min-h-11 px-4 rounded-lg bg-(--bg-3) border border-(--line) hover:border-(--line-2) text-sm inline-flex items-center justify-center mt-4"
            >
              Clear continue watching
            </button>
          </section>
        </>
      ) : null}

      {section === "help" ? (
        <>
          <section className="card p-5">
            <h3 className="text-base font-semibold mb-2">Community</h3>
            <p className="text-sm text-(--text-dim) mb-4 leading-relaxed">
              Join the {SITE_NAME} Discord for setup help and release notes. Share
              ideas on GitHub Discussions — email is best for account and privacy
              requests.
            </p>
            <div className="flex flex-wrap gap-2">
              <CommunityDiscordLink
                label="Join Discord"
                className="min-h-11 px-4 rounded-lg bg-[#5865F2]/15 border border-[#5865F2]/35 hover:border-[#5865F2]/55 text-sm font-medium text-[#c7ceff]"
              />
              <CommunityGitHubFeedbackLink
                label="Feedback & Ideas"
                className="min-h-11 px-4 rounded-lg bg-(--bg-3) border border-(--line) hover:border-(--line-2) text-sm font-medium inline-flex items-center"
              />
              <a
                href={feedbackFormUrlWithContext({
                  surface: "settings",
                  pathname,
                  tvBrowser: tv,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-11 px-4 rounded-lg bg-(--bg-3) border border-(--line) hover:border-(--line-2) text-sm inline-flex items-center"
              >
                Send feedback
              </a>
            </div>
          </section>
          {streamSignedIn ? (
            <section className="card p-5">
              <h3 className="text-base font-semibold mb-2">Owner</h3>
              <p className="text-sm text-(--text-dim) mb-3">
                Operational tools for the site operator.
              </p>
              <AdminEntryLink className="font-medium text-(--brand)" />
            </section>
          ) : null}
          <section className="card p-5">
            <h3 className="text-base font-semibold mb-2">Legal</h3>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/legal/terms"
                className="min-h-11 px-4 rounded-lg bg-(--bg-3) border border-(--line) hover:border-(--line-2) text-sm inline-flex items-center"
              >
                Terms of Service
              </Link>
              <Link
                href="/legal/privacy"
                className="min-h-11 px-4 rounded-lg bg-(--bg-3) border border-(--line) hover:border-(--line-2) text-sm inline-flex items-center"
              >
                Privacy Policy
              </Link>
            </div>
          </section>
          <section className="card p-5">
            <h3 className="text-base font-semibold mb-2">About</h3>
            <p className="text-sm text-(--text-dim) leading-relaxed">
              {SITE_NAME} is a fast IPTV client for Xtream-style providers. Optional
              accounts store credentials encrypted on this server; playback goes
              through our proxy to avoid CORS issues.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href="/changelog"
                className="min-h-11 px-4 rounded-lg bg-(--bg-3) border border-(--line) hover:border-(--line-2) text-sm inline-flex items-center"
              >
                What&apos;s new
              </Link>
              <Link
                href="/blog"
                className="min-h-11 px-4 rounded-lg bg-(--bg-3) border border-(--line) hover:border-(--line-2) text-sm inline-flex items-center"
              >
                Guides &amp; blog
              </Link>
            </div>
            <UserContentDisclaimer className="mt-4" />
          </section>
        </>
      ) : null}

      <section className="settings-danger card p-5 border border-(--line)">
        <h3 className="text-base font-semibold mb-3">Session</h3>
        <button
          type="button"
          onClick={async () => {
            await signOutFully();
            router.replace("/login");
          }}
          className="min-h-11 px-4 rounded-lg bg-(--danger)/15 border border-(--danger)/30 text-(--danger) text-sm hover:bg-(--danger)/20 inline-flex items-center justify-center"
        >
          Sign out
        </button>
      </section>

      {streamSignedIn ? (
        <DeleteStreamAccountCard
          onSuccess={async () => {
            await signOutFully();
            try {
              usePrefs.persist.clearStorage();
            } catch {
              /* noop */
            }
            resetAllPrefs();
            router.replace("/login");
          }}
        />
      ) : null}
    </div>
  );

  return (
    <div className="settings-shell max-w-5xl">
      <SectionHeader
        eyebrow="Preferences"
        title="Settings"
        description="Playlists, devices, playback filters, and privacy — grouped so you can find things quickly."
      />

      <div
        className={
          "settings-layout " +
          (mobileInDetail ? "settings-layout--mobile-detail" : "")
        }
      >
        <nav
          className="settings-nav"
          aria-label="Settings sections"
        >
          <ul className="settings-nav__list">
            {SETTINGS_NAV_ITEMS.map((item) => {
              const active = section === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigateSection(item.id)}
                    className={
                      "settings-nav__item " +
                      (active ? "settings-nav__item--active" : "")
                    }
                    aria-current={active ? "page" : undefined}
                  >
                    <span className="settings-nav__label">{item.label}</span>
                    <span className="settings-nav__desc">{item.description}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="settings-nav__quick hidden lg:flex flex-col gap-2 pt-4 mt-4 border-t border-(--line)">
            <span className="text-xs font-medium text-(--text-muted) uppercase tracking-wide">
              Quick actions
            </span>
            <button
              type="button"
              onClick={() => navigateSection("playlists", { add: true })}
              className="settings-nav__quick-btn"
            >
              <Plus className="size-4 shrink-0" aria-hidden />
              Add playlist
            </button>
            <button
              type="button"
              onClick={() => navigateSection("account")}
              className="settings-nav__quick-btn"
            >
              <Tv className="size-4 shrink-0" aria-hidden />
              Link a TV
            </button>
            <button
              type="button"
              onClick={() => navigateSection("playlists")}
              className="settings-nav__quick-btn"
            >
              <Radio className="size-4 shrink-0" aria-hidden />
              Switch playlist
            </button>
          </div>
        </nav>

        <div className="settings-mobile-list lg:hidden">
          <ul className="settings-mobile-list__items">
            {SETTINGS_NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="settings-mobile-row"
                  onClick={() => navigateSection(item.id)}
                >
                  <span>
                    <span className="settings-mobile-row__label">{item.label}</span>
                    <span className="settings-mobile-row__desc">
                      {item.description}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-(--text-muted)" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="settings-detail lg:block">
          <div className="settings-detail__mobile-bar lg:hidden">
            <button
              type="button"
              className="settings-detail__back"
              onClick={() => {
                router.replace(pathname, { scroll: false });
              }}
            >
              <ChevronLeft className="size-5" aria-hidden />
              All settings
            </button>
            <span className="settings-detail__mobile-title">
              {SETTINGS_NAV_ITEMS.find((i) => i.id === section)?.label}
            </span>
          </div>
          {sectionPanel}
        </div>
      </div>
    </div>
  );
}