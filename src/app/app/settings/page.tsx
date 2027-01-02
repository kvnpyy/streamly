"use client";

import { WebSettingsPage } from "@/components/settings/WebSettingsPage";
import { TvSimpleSettings } from "@/components/tv/TvSimpleSettings";
import { useTvBrowser, useNativeTvUa } from "@/components/TvBrowserProvider";
import { useTvSimpleMode } from "@/lib/tv-simple-mode";
import { isAmazonSilkUserAgent } from "@/lib/tv-user-agent";
import { useMemo } from "react";

export default function SettingsPage() {
  const tv = useTvBrowser();
  const nativeTv = useNativeTvUa();
  const tvSimple = useTvSimpleMode();
  const useTvSettingsShell = useMemo(() => {
    if (typeof navigator === "undefined") return tvSimple;
    const ua = navigator.userAgent ?? "";
    return tvSimple && (nativeTv || isAmazonSilkUserAgent(ua));
  }, [tvSimple, nativeTv]);

  if (useTvSettingsShell) {
    return <TvSimpleSettings />;
  }

  return <WebSettingsPage />;
}