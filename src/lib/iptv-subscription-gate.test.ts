import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthResponse, XtreamCredentials } from "@/lib/xtream-types";
import { IPTV_SUBSCRIPTION_RECHECK_INTERVAL_MS } from "@/lib/iptv-subscription-gate";

const { authenticate } = vi.hoisted(() => ({
  authenticate: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  creds: null as XtreamCredentials | null,
  account: null as AuthResponse | null,
  setAccount: vi.fn((account: AuthResponse) => {
    authState.account = account;
  }),
}));

vi.mock("@/lib/xtream", () => ({
  xtream: { authenticate },
}));

vi.mock("@/store/auth", () => ({
  useAuth: {
    getState: () => authState,
  },
}));

import {
  __testResetSubscriptionCheckSchedule,
  beginManualSubscriptionRecheck,
  getIptvSubscriptionGateSnapshot,
  notifyIptvAuthStateChanged,
  resetIptvSubscriptionGate,
  scheduleIptvSubscriptionPlaybackRecheck,
} from "@/lib/iptv-subscription-gate";

const creds = {
  server: "https://panel.example",
  username: "u",
  password: "p",
};

const activeAccount: AuthResponse = {
  user_info: {
    username: "u",
    password: "p",
    auth: 1,
    status: "Active",
    exp_date: String(Math.floor(Date.now() / 1000) + 86400),
  },
  server_info: {
    url: "panel.example",
    port: "443",
    server_protocol: "https",
  },
};

const expiredAccount: AuthResponse = {
  user_info: {
    username: "u",
    password: "p",
    auth: 1,
    status: "Expired",
    exp_date: "1000",
  },
  server_info: activeAccount.server_info,
};

describe("iptv subscription gate", () => {
  beforeEach(() => {
    vi.useRealTimers();
    resetIptvSubscriptionGate();
    __testResetSubscriptionCheckSchedule();
    authenticate.mockReset();
    authState.creds = null;
    authState.account = null;
    authState.setAccount.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks from cached account when status is Expired", () => {
    notifyIptvAuthStateChanged(creds, expiredAccount);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(true);
    expect(getIptvSubscriptionGateSnapshot().headline).toContain("expired");
  });

  it("clears block when cached account is Active", () => {
    notifyIptvAuthStateChanged(creds, expiredAccount);
    notifyIptvAuthStateChanged(creds, activeAccount);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(false);
  });

  it("clears blocked state when account has no user_info after switch", () => {
    notifyIptvAuthStateChanged(creds, expiredAccount);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(true);
    notifyIptvAuthStateChanged(creds, null);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(false);
  });

  it("ignores stale in-flight authenticate after account switch", async () => {
    let resolveSlow!: (value: AuthResponse) => void;
    authenticate.mockImplementation(
      () => new Promise((resolve) => { resolveSlow = resolve; })
    );

    const expiredCreds = {
      server: "https://exp.example",
      username: "expired",
      password: "p",
    };
    const healthyCreds = {
      server: "https://ok.example",
      username: "healthy",
      password: "p",
    };

    authState.creds = expiredCreds;
    notifyIptvAuthStateChanged(expiredCreds, expiredAccount);
    scheduleIptvSubscriptionPlaybackRecheck(expiredCreds, "live:1");
    await Promise.resolve();

    authState.creds = healthyCreds;
    notifyIptvAuthStateChanged(healthyCreds, activeAccount);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(false);

    resolveSlow(expiredAccount);
    await Promise.resolve();
    await Promise.resolve();

    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(false);
    expect(authState.setAccount).not.toHaveBeenCalled();
  });

  it("leaves gate unchanged when authenticate fails", async () => {
    authState.creds = creds;
    notifyIptvAuthStateChanged(creds, expiredAccount);
    authenticate.mockRejectedValueOnce(new Error("timeout"));
    await beginManualSubscriptionRecheck(creds);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(true);
    expect(getIptvSubscriptionGateSnapshot().manualChecking).toBe(false);
    expect(getIptvSubscriptionGateSnapshot().checkAgainAvailable).toBe(false);
  });

  it("recovers after renewal when provider returns Active", async () => {
    authState.creds = creds;
    notifyIptvAuthStateChanged(creds, expiredAccount);
    authenticate.mockResolvedValueOnce(activeAccount);
    const ok = await beginManualSubscriptionRecheck(creds);
    expect(ok).toBe(true);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(false);
  });

  it("allows manual Check again only once until account changes", async () => {
    authState.creds = creds;
    notifyIptvAuthStateChanged(creds, expiredAccount);
    authenticate.mockRejectedValue(new Error("still down"));
    await beginManualSubscriptionRecheck(creds);
    expect(getIptvSubscriptionGateSnapshot().checkAgainAvailable).toBe(false);
    const callsAfterFirst = authenticate.mock.calls.length;
    await beginManualSubscriptionRecheck(creds);
    expect(authenticate.mock.calls.length).toBe(callsAfterFirst);
  });

  it("limits automatic checks to one per interval across many channel opens", async () => {
    vi.useFakeTimers();
    authState.creds = creds;
    notifyIptvAuthStateChanged(creds, expiredAccount);
    authenticate.mockRejectedValue(new Error("fail"));

    for (let i = 0; i < 40; i++) {
      scheduleIptvSubscriptionPlaybackRecheck(creds, `live:${i}`);
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(authenticate).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(IPTV_SUBSCRIPTION_RECHECK_INTERVAL_MS + 1);
    scheduleIptvSubscriptionPlaybackRecheck(creds, "live:next");
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(authenticate).toHaveBeenCalledTimes(2);
  });
});