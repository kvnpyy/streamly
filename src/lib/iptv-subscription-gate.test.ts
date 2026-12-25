import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthResponse } from "@/lib/xtream-types";

const { authenticate } = vi.hoisted(() => ({
  authenticate: vi.fn(),
}));

vi.mock("@/lib/xtream", () => ({
  xtream: { authenticate },
}));

vi.mock("@/store/auth", () => ({
  useAuth: {
    getState: () => ({
      setAccount: vi.fn(),
    }),
  },
}));

import {
  getIptvSubscriptionGateSnapshot,
  recheckIptvSubscriptionNow,
  resetIptvSubscriptionGate,
  syncIptvSubscriptionGateFromAccount,
} from "@/lib/iptv-subscription-gate";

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
    resetIptvSubscriptionGate();
    authenticate.mockReset();
  });

  it("blocks from cached account when status is Expired", () => {
    syncIptvSubscriptionGateFromAccount(expiredAccount);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(true);
    expect(getIptvSubscriptionGateSnapshot().headline).toContain("expired");
  });

  it("clears block when cached account is Active", () => {
    syncIptvSubscriptionGateFromAccount(expiredAccount);
    syncIptvSubscriptionGateFromAccount(activeAccount);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(false);
  });

  it("leaves gate unchanged when authenticate fails", async () => {
    syncIptvSubscriptionGateFromAccount(expiredAccount);
    authenticate.mockRejectedValueOnce(new Error("timeout"));
    await recheckIptvSubscriptionNow({
      server: "https://panel.example",
      username: "u",
      password: "p",
    });
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(true);
    expect(getIptvSubscriptionGateSnapshot().checking).toBe(false);
  });

  it("recovers after renewal when provider returns Active", async () => {
    syncIptvSubscriptionGateFromAccount(expiredAccount);
    authenticate.mockResolvedValueOnce(activeAccount);
    const ok = await recheckIptvSubscriptionNow({
      server: "https://panel.example",
      username: "u",
      password: "p",
    });
    expect(ok).toBe(true);
    expect(getIptvSubscriptionGateSnapshot().blocked).toBe(false);
  });
});