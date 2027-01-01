import { describe, expect, it } from "vitest";
import {
  getCloudPrefsReady,
  resetCloudPrefsReadyForTests,
  syncCloudPrefsNoProviderAccount,
  syncCloudPrefsSessionGate,
  syncServerPersonalPrefsResolved,
} from "@/lib/cloud-prefs-ready";

describe("cloud prefs ready gate", () => {
  it("stays false while session is loading", () => {
    resetCloudPrefsReadyForTests();
    syncCloudPrefsSessionGate("loading");
    expect(getCloudPrefsReady()).toBe(false);
  });

  it("does not mark ready on authenticated until pull or server personal", () => {
    resetCloudPrefsReadyForTests();
    syncCloudPrefsSessionGate("loading");
    syncCloudPrefsSessionGate("authenticated");
    expect(getCloudPrefsReady()).toBe(false);
  });

  it("marks ready when server personal prefs resolved after session", () => {
    resetCloudPrefsReadyForTests();
    syncCloudPrefsSessionGate("authenticated");
    syncServerPersonalPrefsResolved(true);
    expect(getCloudPrefsReady()).toBe(true);
  });

  it("marks ready when unauthenticated", () => {
    resetCloudPrefsReadyForTests();
    syncCloudPrefsSessionGate("unauthenticated");
    expect(getCloudPrefsReady()).toBe(true);
  });

  it("marks ready when signed in without a provider account", () => {
    resetCloudPrefsReadyForTests();
    syncCloudPrefsSessionGate("authenticated");
    syncCloudPrefsNoProviderAccount(true);
    expect(getCloudPrefsReady()).toBe(true);
  });
});