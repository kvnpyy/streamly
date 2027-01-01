export type AppShellNoCredsGate =
  | { kind: "loading" }
  | { kind: "onboarding" }
  | { kind: "guest_sign_in" }
  | { kind: "catalog_shell" };

export function resolveAppShellNoCredsGate(input: {
  sessionKnown: boolean;
  streamlySignedIn: boolean;
  sourcesAccessReady: boolean;
  catalogOnlyBrowse: boolean;
}): AppShellNoCredsGate {
  if (!input.sessionKnown) return { kind: "loading" };
  if (input.streamlySignedIn && !input.sourcesAccessReady) return { kind: "loading" };
  if (input.streamlySignedIn && input.catalogOnlyBrowse) return { kind: "catalog_shell" };
  if (input.streamlySignedIn) return { kind: "onboarding" };
  return { kind: "guest_sign_in" };
}