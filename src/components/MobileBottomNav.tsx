"use client";

import { CommunityDiscordSidebarLink } from "@/components/CommunityDiscordSidebarLink";
import { CommunityGitHubLink } from "@/components/CommunityGitHubLink";
import { CommunityKofiSidebarLink } from "@/components/CommunityKofiSidebarLink";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { MOBILE_NAV_MORE, MOBILE_NAV_PRIMARY } from "@/lib/nav-config";
import { feedbackFormUrlWithContext } from "@/lib/feedback-url";
import { MOBILE_BOTTOM_NAV_CLEARANCE } from "@/lib/shell-layout";
import { cn } from "@/lib/utils";
import { signOutFully } from "@/lib/sign-out-client";
import { usePlayer } from "@/store/player";
import { ListMusic, LogOut, Menu, MessageSquare, Settings, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";

const SHEET_DISMISS_PX = 72;

function subscribeNoop() {
  return () => {};
}

function navItemActive(pathname: string, href: string): boolean {
  return href === "/app" ? pathname === "/app" : pathname.startsWith(href);
}

function MobileNavTab({
  href,
  label,
  icon: Icon,
  active,
  pending,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  pending: boolean;
  onNavigate: (href: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(href)}
      aria-current={active ? "page" : undefined}
      aria-busy={pending || undefined}
      className={cn(
        "relative flex flex-col items-center justify-center gap-1 min-w-0 flex-1 min-h-12 py-2 rounded-xl text-[10px] font-medium transition-colors touch-manipulation select-none",
        active || pending
          ? "text-(--brand) bg-(--brand)/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
          : "text-(--text-muted) active:bg-(--bg-2)"
      )}
    >
      <Icon
        className={cn(
          "size-6 shrink-0 pointer-events-none",
          (active || pending) && "stroke-[2.5px]"
        )}
      />
      <span className="truncate max-w-full px-0.5 pointer-events-none">
        {label.replace(" TV", "")}
      </span>
    </button>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const tv = useTvBrowser();
  const playerOpen = usePlayer((s) => s.open);
  const [isPending, startTransition] = useTransition();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const sheetDragYRef = useRef(0);
  const handleRef = useRef<HTMLDivElement>(null);

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    setSheetDragY(0);
    sheetDragYRef.current = 0;
  }, []);

  const navigate = useCallback(
    (href: string) => {
      if (navItemActive(pathname, href)) return;
      setPendingHref(href);
      startTransition(() => {
        router.push(href);
      });
    },
    [pathname, router]
  );

  useEffect(() => {
    if (!sheetOpen) return;
    const el = handleRef.current;
    if (!el) return;

    let startY = 0;

    const onStart = (e: TouchEvent) => {
      startY = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      const dy = e.touches[0].clientY - startY;
      if (dy > 0) {
        e.preventDefault();
        sheetDragYRef.current = dy;
        setSheetDragY(dy);
      }
    };
    const onEnd = () => {
      if (sheetDragYRef.current > SHEET_DISMISS_PX) {
        closeSheet();
      } else {
        sheetDragYRef.current = 0;
        setSheetDragY(0);
      }
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);

    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [sheetOpen, closeSheet]);

  const showSheet = sheetOpen && !playerOpen;

  if (playerOpen) return null;

  if (!mounted) {
    if (typeof document === "undefined") return null;
    return createPortal(
      <div
        data-mobile-bottom-nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-[100] pointer-events-none border-t border-transparent"
        style={{ height: MOBILE_BOTTOM_NAV_CLEARANCE }}
        aria-hidden
      />,
      document.body
    );
  }

  return createPortal(
    <>
      <nav
        data-mobile-bottom-nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-[100] pointer-events-auto touch-manipulation border-t border-(--line) bg-(--bg-1)/95 backdrop-blur-md pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 px-1 shadow-[0_-8px_32px_rgba(0,0,0,0.35)]"
        style={{ WebkitTransform: "translateZ(0)" }}
        aria-label="Main navigation"
      >
        <div className="relative z-10 flex items-stretch justify-around gap-0.5 max-w-lg mx-auto">
          {MOBILE_NAV_PRIMARY.map(({ href, label, icon: Icon }) => {
            const active = navItemActive(pathname, href);
            const pending =
              isPending && pendingHref === href && !active;
            return (
              <MobileNavTab
                key={href}
                href={href}
                label={label}
                icon={Icon}
                active={active}
                pending={pending}
                onNavigate={navigate}
              />
            );
          })}
          <button
            type="button"
            onClick={() => {
              sheetDragYRef.current = 0;
              setSheetDragY(0);
              setSheetOpen(true);
            }}
            className={cn(
              "relative flex flex-col items-center justify-center gap-1 min-w-0 flex-1 min-h-12 py-2 rounded-xl text-[10px] font-medium transition-colors touch-manipulation select-none",
              sheetOpen || MOBILE_NAV_MORE.some((x) => navItemActive(pathname, x.href))
                ? "text-(--brand) bg-(--brand)/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
                : "text-(--text-muted) active:bg-(--bg-2)"
            )}
            aria-expanded={showSheet}
            aria-haspopup="dialog"
          >
            <Menu className="size-6 shrink-0 pointer-events-none" />
            <span className="truncate pointer-events-none">More</span>
          </button>
        </div>
      </nav>

      {showSheet && (
        <div
          className="lg:hidden fixed inset-0 z-[110] touch-manipulation"
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            aria-label="Close menu"
            onClick={closeSheet}
          />
          <div
            className="absolute bottom-0 inset-x-0 rounded-t-2xl border border-(--line) border-b-0 bg-(--bg-1) shadow-[0_-12px_48px_rgba(0,0,0,0.45)] pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 px-4 max-h-[min(70dvh,420px)] flex flex-col will-change-transform"
            style={{
              transform: sheetDragY ? `translateY(${sheetDragY}px)` : undefined,
              transition:
                sheetDragY === 0 ? "transform 0.2s ease-out" : undefined,
              marginBottom: MOBILE_BOTTOM_NAV_CLEARANCE,
            }}
          >
            <div
              ref={handleRef}
              className="flex flex-col items-center gap-2 pb-2 -mx-4 px-4 shrink-0 touch-none cursor-grab active:cursor-grabbing"
              aria-label="Drag down to close"
            >
              <div className="h-1 w-10 rounded-full bg-(--line-2)" />
              <span className="sr-only">Drag down to close</span>
            </div>
            <div className="text-[11px] uppercase tracking-wider text-(--text-muted) px-1 mb-2">
              Library &amp; tools
            </div>
            <div className="space-y-1 overflow-y-auto flex-1 min-h-0 touch-pan-y">
              {MOBILE_NAV_MORE.map(({ href, label, icon: Icon }) => {
                const active = navItemActive(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={(e) => {
                      e.preventDefault();
                      closeSheet();
                      if (navItemActive(pathname, href)) return;
                      setPendingHref(href);
                      startTransition(() => {
                        router.push(href);
                      });
                    }}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors touch-manipulation",
                      active
                        ? "bg-(--bg-3) text-(--text)"
                        : "text-(--text-dim) active:bg-(--bg-2)"
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-[18px]",
                        active ? "text-(--brand)" : "text-(--text-muted)"
                      )}
                    />
                    {label}
                  </Link>
                );
              })}
              <Link
                href="/app/settings#playlists"
                onClick={closeSheet}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-(--text-dim) active:bg-(--bg-2)"
              >
                <ListMusic className="size-[18px] text-(--brand)" />
                Playlists
              </Link>
              <CommunityGitHubLink
                label="GitHub"
                onNavigate={closeSheet}
                className="w-full rounded-xl px-3 py-3 text-sm text-(--text-dim) active:bg-(--bg-2)"
              />
              <CommunityKofiSidebarLink
                onNavigate={closeSheet}
                className="rounded-xl px-3 py-3 text-sm text-(--text-dim) active:bg-(--bg-2)"
              />
              <CommunityDiscordSidebarLink
                className="rounded-xl px-3 py-3 text-sm text-(--text-dim) active:bg-(--bg-2)"
                onNavigate={closeSheet}
              />
              <a
                href={feedbackFormUrlWithContext({
                  surface: "mobile_sheet",
                  pathname,
                  tvBrowser: tv,
                })}
                target="_blank"
                rel="noopener noreferrer"
                onClick={closeSheet}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-(--text-dim) active:bg-(--bg-2)"
              >
                <MessageSquare className="size-[18px] text-(--text-muted)" />
                Feedback
              </a>
              <Link
                href="/app/settings"
                onClick={closeSheet}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-(--text-dim) active:bg-(--bg-2)"
              >
                <Settings className="size-[18px] text-(--text-muted)" />
                Settings
              </Link>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-(--text-dim) active:bg-(--bg-2) text-left touch-manipulation"
                onClick={() => {
                  closeSheet();
                  void signOutFully().then(() => router.replace("/login"));
                }}
              >
                <LogOut className="size-[18px] text-(--danger)" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
