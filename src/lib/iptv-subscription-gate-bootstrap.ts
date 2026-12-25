"use client";

import { notifyIptvAuthStateChanged } from "@/lib/iptv-subscription-gate";
import { useAuth } from "@/store/auth";

let wired = false;

/** Subscribe to auth changes once — keeps gate off the render path. */
export function ensureIptvSubscriptionGateBootstrap(): void {
  if (wired || typeof window === "undefined") return;
  wired = true;

  const push = () => {
    const { creds, account } = useAuth.getState();
    notifyIptvAuthStateChanged(creds, account);
  };

  push();
  useAuth.subscribe(push);
}