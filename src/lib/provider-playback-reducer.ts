export const PROVIDER_LOAD_TIMEOUT_MS = 8_000;

export type ProviderPlaybackPhase =
  | "idle"
  | "loading"
  | "playing"
  | "optimizing"
  | "exhausted";

export type ProviderPlaybackState = {
  phase: ProviderPlaybackPhase;
  serverIndex: number;
  serverTotal: number;
  autoPassExhausted: boolean;
};

export type ProviderPlaybackEvent =
  | { type: "reset"; serverTotal: number }
  | { type: "loading" }
  | { type: "playing" }
  | { type: "optimizing" }
  | { type: "manual_switch"; serverIndex: number }
  | { type: "auto_advanced"; serverIndex: number }
  | { type: "auto_exhausted" };

export function initialProviderPlaybackState(): ProviderPlaybackState {
  return {
    phase: "idle",
    serverIndex: 1,
    serverTotal: 0,
    autoPassExhausted: false,
  };
}

export function providerPlaybackReducer(
  state: ProviderPlaybackState,
  event: ProviderPlaybackEvent
): ProviderPlaybackState {
  switch (event.type) {
    case "reset":
      return {
        phase: "loading",
        serverIndex: 1,
        serverTotal: Math.max(0, event.serverTotal),
        autoPassExhausted: false,
      };
    case "loading":
      return { ...state, phase: "loading" };
    case "playing":
      return { ...state, phase: "playing" };
    case "optimizing":
      return { ...state, phase: "optimizing" };
    case "manual_switch":
      return {
        ...state,
        phase: "loading",
        serverIndex: event.serverIndex,
        autoPassExhausted: false,
      };
    case "auto_advanced":
      return {
        ...state,
        phase: "loading",
        serverIndex: event.serverIndex,
      };
    case "auto_exhausted":
      return { ...state, phase: "exhausted", autoPassExhausted: true };
    default:
      return state;
  }
}

export function providerServerLabel(
  serverIndex: number,
  serverTotal: number
): string | null {
  if (serverTotal < 2) return null;
  return `Server ${serverIndex} of ${serverTotal}`;
}