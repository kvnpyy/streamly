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
  manualChecking: boolean;
  checkAgainAvailable: boolean;
};

const EMPTY_GATE: IptvSubscriptionGateSnapshot = {
  blocked: false,
  headline: "",
  expDate: null,
  manualChecking: false,
  checkAgainAvailable: true,
};

export const IPTV_SUBSCRIPTION_RECHECK_INTERVAL_MS = 120_000;
const AUTH_TIMEOUT_MS = 12_000;

type Listener = () => void;

let snapshot: IptvSubscriptionGateSnapshot = { ...EMPTY_GATE };
const listeners = new Set<Listener>();

let trackedCredsKey: string | null = null;
let lastCheckAttemptAt = 0;
let inFlight: Promise<void> | null = null;
let lastScheduledPlaybackKey: string | null = null;

function credsKey(creds: XtreamCredentials): string {
  return `${creds.server}\0${creds.username}`;
}

function emit(): void {
  for (const l of listeners) l();
}

function applyUserInfo(userInfo: AuthResponse["user_info"]): void {
  const blocked = isProviderSubscriptionExpired(userInfo);
  snapshot = {
    blocked,
    headline: blocked ? subscriptionExpiredHeadline(userInfo.exp_date) : "",
    expDate:
      userInfo.exp_date != null && String(userInfo.exp_date).trim()
        ? String(userInfo.exp_date)
        : null,
    manualChecking: false,
    checkAgainAvailable: blocked ? snapshot.checkAgainAvailable : true,
  };
  emit();
}

function clearBlockedGate(): void {
  snapshot = {
    ...EMPTY_GATE,
    checkAgainAvailable: true,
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
  trackedCredsKey = null;
  lastCheckAttemptAt = 0;
  inFlight = null;
  lastScheduledPlaybackKey = null;
  emit();
}

/**
 * Reconcile gate from auth store (subscribe in gate bootstrap — never during render).
 */
export function notifyIptvAuthStateChanged(
  creds: XtreamCredentials | null,
  account: AuthResponse | null
): void {
  const nextKey = creds ? credsKey(creds) : null;
  if (nextKey !== trackedCredsKey) {
    trackedCredsKey = nextKey;
    lastCheckAttemptAt = 0;
    lastScheduledPlaybackKey = null;
    snapshot = {
      ...snapshot,
      checkAgainAvailable: true,
      manualChecking: false,
    };
  }

  if (!creds) {
    resetIptvSubscriptionGate();
    return;
  }

  if (!account?.user_info) {
    if (snapshot.blocked || snapshot.headline) {
      clearBlockedGate();
    }
    return;
  }

  const nextBlocked = isProviderSubscriptionExpired(account.user_info);
  const nextHeadline = nextBlocked
    ? subscriptionExpiredHeadline(account.user_info.exp_date)
    : "";
  if (
    snapshot.blocked === nextBlocked &&
    snapshot.headline === nextHeadline &&
    !snapshot.manualChecking
  ) {
    return;
  }
  applyUserInfo(account.user_info);
}

/** @deprecated Use notifyIptvAuthStateChanged from auth subscription. */
export function syncIptvSubscriptionGateFromAccount(
  account: AuthResponse | null | undefined
): void {
  const creds = useAuth.getState().creds;
  notifyIptvAuthStateChanged(creds, account ?? null);
}

async function runAccountCheck(
  creds: XtreamCredentials,
  opts: { force: boolean; manual: boolean }
): Promise<void> {
  if (!supportsXtreamAccountApi(creds.server)) return;

  const key = credsKey(creds);
  const now = Date.now();
  if (
    !opts.force &&
    key === trackedCredsKey &&
    now - lastCheckAttemptAt < IPTV_SUBSCRIPTION_RECHECK_INTERVAL_MS
  ) {
    return;
  }

  if (opts.manual) {
    snapshot = {
      ...snapshot,
      checkAgainAvailable: false,
      manualChecking: true,
    };
    emit();
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), AUTH_TIMEOUT_MS);
  try {
    const account = await xtream.authenticate(creds, { signal: ac.signal });
    useAuth.getState().setAccount(account);
    applyUserInfo(account.user_info);
  } catch {
    if (opts.manual) {
      snapshot = { ...snapshot, manualChecking: false };
      emit();
    }
  } finally {
    clearTimeout(timer);
    trackedCredsKey = key;
    lastCheckAttemptAt = Date.now();
    if (opts.manual) {
      snapshot = { ...snapshot, manualChecking: false };
      emit();
    }
  }
}

export function scheduleIptvSubscriptionPlaybackRecheck(
  creds: XtreamCredentials,
  sourceKey: string
): void {
  if (!supportsXtreamAccountApi(creds.server)) return;
  if (inFlight && lastScheduledPlaybackKey === sourceKey) return;
  lastScheduledPlaybackKey = sourceKey;

  if (inFlight) return;
  inFlight = runAccountCheck(creds, { force: false, manual: false }).finally(
    () => {
      inFlight = null;
    }
  );
}

export async function beginManualSubscriptionRecheck(
  creds: XtreamCredentials
): Promise<boolean> {
  if (!supportsXtreamAccountApi(creds.server)) return false;
  if (!snapshot.checkAgainAvailable || snapshot.manualChecking) {
    return !snapshot.blocked;
  }
  await runAccountCheck(creds, { force: true, manual: true });
  return !getIptvSubscriptionGateSnapshot().blocked;
}

/** @deprecated Use beginManualSubscriptionRecheck */
export async function recheckIptvSubscriptionNow(
  creds: XtreamCredentials
): Promise<boolean> {
  return beginManualSubscriptionRecheck(creds);
}

export function __testResetSubscriptionCheckSchedule(): void {
  lastCheckAttemptAt = 0;
  trackedCredsKey = null;
  inFlight = null;
  lastScheduledPlaybackKey = null;
}