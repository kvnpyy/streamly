import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import {
  isAnonymousScriptFrame,
  isThirdPartyScriptFrame,
  shouldDropSentryClientEvent,
  shouldDropSentryException,
} from "./sentry-noise-filter";

describe("isThirdPartyScriptFrame", () => {
  it("detects userscript and extension URLs", () => {
    expect(isThirdPartyScriptFrame("app:///videoplayer.user.js")).toBe(true);
    expect(isThirdPartyScriptFrame("chrome-extension://abc/content.js")).toBe(
      true
    );
    expect(isThirdPartyScriptFrame("moz-extension://abc/script.js")).toBe(true);
  });

  it("allows first-party app frames", () => {
    expect(
      isThirdPartyScriptFrame("https://iptvwebplayer.org/_next/static/chunks/app.js")
    ).toBe(false);
    expect(
      isThirdPartyScriptFrame("./src/app/login/page.tsx")
    ).toBe(false);
  });
});

describe("shouldDropSentryClientEvent", () => {
  it("drops errors with only third-party stack frames", () => {
    const drop = shouldDropSentryClientEvent({
      exception: {
        values: [
          {
            stacktrace: {
              frames: [
                {
                  filename: "app:///videoplayer.user.js",
                  lineno: 42,
                  in_app: false,
                },
              ],
            },
          },
        ],
      },
    } as ErrorEvent);
    expect(drop).toBe(true);
  });

  it("keeps errors that include in-app frames", () => {
    const drop = shouldDropSentryClientEvent({
      exception: {
        values: [
          {
            stacktrace: {
              frames: [
                {
                  filename: "app:///videoplayer.user.js",
                  in_app: false,
                },
                {
                  filename: "https://iptvwebplayer.org/_next/static/chunks/123.js",
                  in_app: true,
                },
              ],
            },
          },
        ],
      },
    } as ErrorEvent);
    expect(drop).toBe(false);
  });

  it("drops Next.js RSC client-manifest mismatches after a deploy", () => {
    expect(
      shouldDropSentryException(
        "Error",
        'Could not find the module "/opt/stream/iptv-player/node_modules/next/dist/lib/framework/boundary-components.js#ViewportBoundary" in the React Client Manifest. This is probably a bug in the React Server Components bundler.'
      )
    ).toBe(true);
    expect(
      shouldDropSentryException(
        "Error",
        'Could not find the module "/opt/stream/iptv-player/node_modules/next/dist/lib/metadata/generate/icon-mark.js#IconMark" in the React Client Manifest.'
      )
    ).toBe(true);
  });

  it("drops injected anonymous DOM reads and keeps the same error from app code", () => {
    expect(isAnonymousScriptFrame("<anonymous>")).toBe(true);
    expect(isAnonymousScriptFrame("")).toBe(true);
    const injected = shouldDropSentryClientEvent({
      exception: {
        values: [
          {
            type: "TypeError",
            value: "Cannot read properties of undefined (reading 'style')",
            stacktrace: {
              frames: [{ filename: "<anonymous>", in_app: false }],
            },
          },
        ],
      },
    } as ErrorEvent);
    expect(injected).toBe(true);
    const paused = shouldDropSentryClientEvent({
      exception: {
        values: [
          {
            type: "TypeError",
            value: "Cannot read properties of undefined (reading 'paused')",
            stacktrace: {
              frames: [{ filename: "<anonymous>", lineno: 1 }],
            },
          },
        ],
      },
    } as ErrorEvent);
    expect(paused).toBe(true);
    const inApp = shouldDropSentryClientEvent({
      exception: {
        values: [
          {
            type: "TypeError",
            value: "Cannot read properties of undefined (reading 'paused')",
            stacktrace: {
              frames: [
                {
                  filename: "https://iptvwebplayer.org/_next/static/chunks/player.js",
                  in_app: true,
                },
              ],
            },
          },
        ],
      },
    } as ErrorEvent);
    expect(inApp).toBe(false);
  });

  it("drops browser-extension removeChild races and Safari network Load failed", () => {
    expect(
      shouldDropSentryException(
        "NotFoundError",
        "Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node."
      )
    ).toBe(true);
    expect(
      shouldDropSentryException(
        "NotFoundError",
        "The object can not be found here."
      )
    ).toBe(true);
    expect(
      shouldDropSentryException(
        "TypeError",
        "Cannot read properties of null (reading 'removeChild')"
      )
    ).toBe(true);
    expect(
      shouldDropSentryException("TypeError", "Load failed (iptvwebplayer.org)")
    ).toBe(true);
  });

  it("drops client-disconnect noise from stream and image proxies", () => {
    expect(shouldDropSentryException("ResponseAborted", "")).toBe(true);
    expect(shouldDropSentryException("AbortError", "The operation was aborted.")).toBe(
      true
    );
    expect(shouldDropSentryException("Error", "failed to pipe response")).toBe(
      true
    );
    expect(shouldDropSentryException("TypeError", "terminated")).toBe(true);
    expect(shouldDropSentryException("SocketError", "other side closed")).toBe(
      true
    );
  });

  it("drops incomplete window.ethereum emit TypeErrors from wallet injectors", () => {
    expect(
      shouldDropSentryException(
        "TypeError",
        "window.ethereum?.emit is not a function. (In 'window.ethereum?.emit(\"connect\")', 'window.ethereum?.emit' is undefined)"
      )
    ).toBe(true);
    expect(
      shouldDropSentryException(
        "TypeError",
        "ethereum.emit is not a function"
      )
    ).toBe(true);
  });

  it("keeps application errors", () => {
    expect(
      shouldDropSentryException(
        "Error",
        "Maximum update depth exceeded. This can happen when a component repeatedly calls setState"
      )
    ).toBe(false);
  });
});
