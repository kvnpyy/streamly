import { scheduleWhenIdle } from "@/lib/defer-idle";
import type * as SentryType from "@sentry/nextjs";

type RouterTransitionStart = typeof SentryType.captureRouterTransitionStart;

let routerTransitionStart: RouterTransitionStart = () => {};

if (typeof window !== "undefined") {
  scheduleWhenIdle(() => {
    void import("@/lib/sentry-client-init").then((m) => {
      routerTransitionStart = m.onRouterTransitionStart;
    });
  }, 4_000);
}

export function onRouterTransitionStart(
  ...args: Parameters<RouterTransitionStart>
) {
  return routerTransitionStart(...args);
}