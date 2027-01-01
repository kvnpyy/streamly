import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveAppShellNoCredsGate } from "@/lib/app-shell-no-creds-view";

const appShell = readFileSync(
  path.join(process.cwd(), "src/components/AppShell.tsx"),
  "utf8"
);

describe("resolveAppShellNoCredsGate", () => {
  const grantedNoProvider = {
    sessionKnown: true,
    streamlySignedIn: true,
    sourcesAccessReady: true,
    catalogOnlyBrowse: true,
  };

  it("renders the catalog shell for granted Sources mode without provider creds", () => {
    expect(resolveAppShellNoCredsGate(grantedNoProvider)).toEqual({
      kind: "catalog_shell",
    });
  });

  it("keeps provider onboarding for signed-in users without a grant", () => {
    expect(
      resolveAppShellNoCredsGate({
        sessionKnown: true,
        streamlySignedIn: true,
        sourcesAccessReady: true,
        catalogOnlyBrowse: false,
      })
    ).toEqual({ kind: "onboarding" });
  });

  it("shows guest sign-in only when Stream session is absent", () => {
    expect(
      resolveAppShellNoCredsGate({
        sessionKnown: true,
        streamlySignedIn: false,
        sourcesAccessReady: true,
        catalogOnlyBrowse: false,
      })
    ).toEqual({ kind: "guest_sign_in" });
  });

  it("waits for session and sources access before choosing a surface", () => {
    expect(
      resolveAppShellNoCredsGate({
        sessionKnown: false,
        streamlySignedIn: true,
        sourcesAccessReady: true,
        catalogOnlyBrowse: true,
      })
    ).toEqual({ kind: "loading" });
    expect(
      resolveAppShellNoCredsGate({
        sessionKnown: true,
        streamlySignedIn: true,
        sourcesAccessReady: false,
        catalogOnlyBrowse: false,
      })
    ).toEqual({ kind: "loading" });
  });

  it("AppShell uses the gate and only shows guest copy for guest_sign_in", () => {
    expect(appShell).toContain("resolveAppShellNoCredsGate");
    expect(appShell).toContain('noCredsGate.kind === "guest_sign_in"');
    expect(appShell).not.toMatch(
      /if\s*\(\s*!creds\s*\)[\s\S]*Not signed in on this device[\s\S]*catalogOnlyBrowse/
    );
    const guestIdx = appShell.indexOf("Not signed in on this device");
    const guestGateIdx = appShell.indexOf('noCredsGate.kind === "guest_sign_in"');
    expect(guestIdx).toBeGreaterThan(-1);
    expect(guestGateIdx).toBeGreaterThan(-1);
    expect(guestIdx).toBeGreaterThan(guestGateIdx);
  });
});