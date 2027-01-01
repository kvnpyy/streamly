import {
  SESSION_COOKIE_NAME,
  decodeSessionCookiePayload,
} from "@/lib/auth-session-cookie";
import {
  readTvLivingRoomFromHeaderGetter,
  resolveHomeRouteSurface,
} from "@/lib/home-route-surface";
import { loadSourcesHomeInitial } from "@/lib/sources-home-initial";
import { SourcesHomeServerPreview } from "@/components/sources/SourcesHomeServerPreview";
import { cookies, headers } from "next/headers";
import HomePageClient from "./HomePageClient";

export default async function HomePage() {
  const [initial, jar, h] = await Promise.all([
    loadSourcesHomeInitial(),
    cookies(),
    headers(),
  ]);
  const heroPreload = initial?.heroPreload;
  const hasProvider =
    decodeSessionCookiePayload(jar.get(SESSION_COOKIE_NAME)?.value ?? "") !=
    null;
  const tvLivingRoom = readTvLivingRoomFromHeaderGetter((name) =>
    h.get(name)
  );
  const sourcesHomeActive = initial != null;
  const homeSurface = resolveHomeRouteSurface({
    tvLivingRoom,
    sourcesHomeActive,
    hasSessionCreds: hasProvider,
  });
  const sourcesServerPreview =
    (homeSurface === "tv-sources-home" ||
      homeSurface === "sources-home") &&
    initial != null;

  return (
    <div className="home-route">
      {heroPreload ? (
        <link
          rel="preload"
          as="image"
          href={heroPreload.href}
          imageSrcSet={heroPreload.imageSrcSet}
          imageSizes={heroPreload.imageSizes}
          fetchPriority="high"
        />
      ) : null}
      <HomePageClient
        initial={initial}
        homeSurface={homeSurface}
        hasProvider={hasProvider}
        sourcesHomeActive={sourcesHomeActive}
        tvLivingRoom={tvLivingRoom}
      />
      {sourcesServerPreview ? (
        <SourcesHomeServerPreview initial={initial} />
      ) : null}
    </div>
  );
}