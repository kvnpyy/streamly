const listeners = new Set<() => void>();

let sessionGate: "loading" | "authenticated" | "unauthenticated" = "loading";
let serverPersonalResolved = false;
let cloudPullSettled = false;
let noProviderAccount = false;
let clientPersonalResolved = false;
let clientHasContinueRow = false;
let clientHasMyListRow = false;
let clientHasContinueMovieRow = false;

export type ClientHomePersonalFlags = {
  resolved: boolean;
  hasContinueRow: boolean;
  hasContinueMovieRow: boolean;
  hasMyListRow: boolean;
};

const CLIENT_PERSONAL_EMPTY: ClientHomePersonalFlags = {
  resolved: false,
  hasContinueRow: false,
  hasContinueMovieRow: false,
  hasMyListRow: false,
};

let clientPersonalSnapshot: ClientHomePersonalFlags = CLIENT_PERSONAL_EMPTY;

function computeCloudPrefsReady(): boolean {
  if (sessionGate === "loading") return false;
  if (sessionGate === "unauthenticated") return true;
  if (noProviderAccount) return true;
  return (
    serverPersonalResolved || cloudPullSettled || clientPersonalResolved
  );
}

export function publishCloudPrefsReady(): void {
  for (const cb of listeners) cb();
}

export function getCloudPrefsReady(): boolean {
  return computeCloudPrefsReady();
}

export function subscribeCloudPrefsReady(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  return () => listeners.delete(onStoreChange);
}

export function resetCloudPrefsReadyForTests(): void {
  sessionGate = "loading";
  serverPersonalResolved = false;
  cloudPullSettled = false;
  noProviderAccount = false;
  clientPersonalResolved = false;
  clientHasContinueRow = false;
  clientHasMyListRow = false;
  clientHasContinueMovieRow = false;
  clientPersonalSnapshot = CLIENT_PERSONAL_EMPTY;
}

export function syncClientHomePersonalFlags(flags: {
  hasContinueRow: boolean;
  hasContinueMovieRow: boolean;
  hasMyListRow: boolean;
}): void {
  clientPersonalResolved = true;
  clientHasContinueRow = flags.hasContinueRow;
  clientHasContinueMovieRow = flags.hasContinueMovieRow;
  clientHasMyListRow = flags.hasMyListRow;
  clientPersonalSnapshot = {
    resolved: true,
    hasContinueRow: clientHasContinueRow,
    hasContinueMovieRow: clientHasContinueMovieRow,
    hasMyListRow: clientHasMyListRow,
  };
  publishCloudPrefsReady();
}

export function getClientHomePersonalFlags(): ClientHomePersonalFlags {
  return clientPersonalSnapshot;
}

export function syncCloudPrefsSessionGate(
  status: "loading" | "authenticated" | "unauthenticated"
): void {
  if (status === "loading") {
    sessionGate = "loading";
    return;
  }
  if (status === "unauthenticated") {
    sessionGate = "unauthenticated";
    return;
  }
  sessionGate = "authenticated";
}

export function syncCloudPrefsNoProviderAccount(active: boolean): void {
  noProviderAccount = active;
}

export function syncServerPersonalPrefsResolved(resolved: boolean): void {
  if (!resolved) return;
  serverPersonalResolved = true;
}

export function markCloudPullSettled(): void {
  cloudPullSettled = true;
  publishCloudPrefsReady();
}