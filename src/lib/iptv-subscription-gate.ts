"use client";

import {
  isProviderSubscriptionExpired,
  subscriptionExpiredHeadline,
  supportsXtreamAccountApi,
} from "@/lib/iptv-subscription-expired";
import type { AuthResponse, XtreamCredentials } from "@/lib/xtream-types";
import { xtream } from "@/lib/xtream";
import { useAuth } from "@/store/auth";

export type IptvSubscriptionGateSnapshot = {
  blocked: boolean;
  headline: string;
  expDate: string | null;
  checking: boolean;
};

const EMPTY_GATE: IptvSubscriptionGateSnapshot = {
  blocked: false,
  headline: "",
  expDate: null,
  checking: false,
};

const RECHECK_MIN_INTERVAL_MS = 120_000;
const AUTH_TIMEOUT_MS = 12_000;

type Listener = () => void;

let snapshot: IptvSubscriptionGateSnapshot = { ...EMPTY_GATE };
const listeners = new Set<Listener>();

let lastCredsKey: string | null = null;
let lastSuccessfulCheckAt = 0;
let inFlight: Promise<void> | null = null;
let playbackRecheckKey: string | null = null;

function credsKey(creds: XtreamCredentials): string {
  return `${creds.server}\0${creds.username}`;
}

function emit(): void {
  for (const l of listeners) l();
}

function applyUserInfo(
  userInfo: AuthResponse["user_info"] | null | undefined
): void {
  if (!userInfo) {
    snapshot = { ...EMPTY_GATE, checking: snapshot.checking };
    emit();
    return;
  }
  const blocked = isProviderSubscriptionExpired(userInfo);
  snapshot = {
    blocked,
    headline: blocked ? subscriptionExpiredHeadline(userInfo.exp_date) : "",
    expDate:
      userInfo.exp_date != null && String(userInfo.exp_date).trim()
        ? String(userInfo.exp_date)
        : null,
    checking: false,
  };
  emit();
}

export function subscribeIptvSubscriptionGate(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getIptvSubscriptionGateSnapshot(): IptvSubscriptionGateSnapshot {
  return snapshot;
}

export function resetIptvSubscriptionGate(): void {
  snapshot = { ...EMPTY_GATE };
  lastCredsKey = null;
  lastSuccessfulCheckAt = 0;
  inFlight = null;
  playbackRecheckKey = null;
  emit();
}

export function syncIptvSubscriptionGateFromAccount(
  account: AuthResponse | null | undefined
): void {
  if (!account?.user_info) return;
  const nextBlocked = isProviderSubscriptionExpired(account.user_info);
  if (
    snapshot.blocked === nextBlocked &&
    snapshot.headline ===
      (nextBlocked
        ? subscriptionExpiredHeadline(account.user_info.exp_date)
        : "") &&
    !snapshot.checking
  ) {
    return;
  }
  applyUserInfo(account.user_info);
}

async function runAccountCheck(
  creds: XtreamCredentials,
  opts: { force: boolean }
): Promise<void> {
  if (!supportsXtreamAccountApi(creds.server)) return;

  const key = credsKey(creds);
  const now = Date.now();
  if (!opts.force && key === lastCredsKey && now - lastSuccessfulCheckAt < RECHECK_MIN_INTERVAL_MS) {
    return;
  }

  snapshot = { ...snapshot, checking: true };
  emit();

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), AUTH_TIMEOUT_MS);
  try {
    const account = await xtream.authenticate(creds, { signal: ac.signal });
    lastCredsKey = key;
    lastSuccessfulCheckAt = Date.now();
    useAuth.getState().setAccount(account);
    applyUserInfo(account.user_info);
  } catch {
    snapshot = { ...snapshot, checking: false };
    emit();
  } finally {
    clearTimeout(timer);
  }
}

export function scheduleIptvSubscriptionPlaybackRecheck(
  creds: XtreamCredentials,
  sourceKey: string
): void {
  if (!supportsXtreamAccountApi(creds.server)) return;
  if (playbackRecheckKey === sourceKey && inFlight) return;
  playbackRecheckKey = sourceKey;

  if (inFlight) return;
  inFlight = runAccountCheck(creds, { force: false }).finally(() => {
    inFlight = null;
  });
}

export async function recheckIptvSubscriptionNow(
  creds: XtreamCredentials
): Promise<boolean> {
  if (!supportsXtreamAccountApi(creds.server)) return false;
  await runAccountCheck(creds, { force: true });
  return !getIptvSubscriptionGateSnapshot().blocked;
}