import { isTextInputTarget } from "@/lib/is-text-input-target";

export function isTvRemoteBackKey(key: string) {
  return (
    key === "Escape" ||
    key === "Backspace" ||
    key === "BrowserBack" ||
    key === "GoBack"
  );
}

export function shouldHandleTvSettingsBackKey(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return true;
  if (target === document.body || target === document.documentElement) {
    return true;
  }
  return !isTextInputTarget(target);
}