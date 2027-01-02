"use client";

import type { ProviderCredsConnectMode } from "@/lib/resolve-provider-creds-input";
import { cn } from "@/lib/utils";
import { Eye, EyeOff } from "lucide-react";
import { RefObject } from "react";

type Variant = "settings" | "tv";

type Props = {
  variant: Variant;
  mode: ProviderCredsConnectMode;
  onModeChange: (mode: ProviderCredsConnectMode) => void;
  server: string;
  onServerChange: (value: string) => void;
  username: string;
  onUsernameChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  m3uUrl: string;
  onM3uUrlChange: (value: string) => void;
  disabled?: boolean;
  passwordOptional?: boolean;
  showPassword?: boolean;
  onToggleShowPassword?: () => void;
  firstInputRef?: RefObject<HTMLInputElement | null>;
};

const MODE_OPTIONS: { id: ProviderCredsConnectMode; label: string }[] = [
  { id: "xtream", label: "Server login" },
  { id: "m3u", label: "M3U link" },
];

export function ProviderPlaylistConnectFields({
  variant,
  mode,
  onModeChange,
  server,
  onServerChange,
  username,
  onUsernameChange,
  password,
  onPasswordChange,
  m3uUrl,
  onM3uUrlChange,
  disabled,
  passwordOptional,
  showPassword,
  onToggleShowPassword,
  firstInputRef,
}: Props) {
  const tvRoot = variant === "tv" ? { "data-tv-card-root": true } : {};
  const inputClass =
    variant === "tv"
      ? "tv-settings__input focus-ring"
      : "w-full h-10 px-3 rounded-lg bg-(--bg-3) border border-(--line) text-sm focus:border-(--brand)/50 outline-none disabled:opacity-60";

  const tabWrapClass =
    variant === "tv"
      ? "flex flex-wrap gap-2 mb-4"
      : "flex flex-wrap gap-1 p-1 bg-(--bg-3) rounded-xl mb-3";

  const tabClass = (active: boolean) =>
    variant === "tv"
      ? cn(
          "tv-settings__action focus-ring min-h-11",
          active ? "tv-settings__action--inline" : "tv-settings__ghost"
        )
      : cn(
          "flex-1 min-w-[6.5rem] min-h-10 rounded-lg text-xs font-medium transition-colors px-2 py-2",
          active
            ? "bg-(--bg-1) text-(--text) shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
            : "text-(--text-dim) hover:text-(--text)"
        );

  return (
    <>
      <div
        className={tabWrapClass}
        role="tablist"
        aria-label="How to connect your playlist"
      >
        {MODE_OPTIONS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            disabled={disabled}
            {...tvRoot}
            className={tabClass(mode === id)}
            onClick={() => onModeChange(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "xtream" ? (
        variant === "tv" ? (
          <>
            <label className="tv-settings__field">
              <span>Server URL</span>
              <input
                {...tvRoot}
                ref={firstInputRef}
                value={server}
                onChange={(e) => onServerChange(e.target.value)}
                placeholder="http://provider.example:8080"
                className={inputClass}
                autoComplete="off"
                disabled={disabled}
              />
            </label>
            <label className="tv-settings__field">
              <span>Username</span>
              <input
                {...tvRoot}
                value={username}
                onChange={(e) => onUsernameChange(e.target.value)}
                className={inputClass}
                autoComplete="username"
                disabled={disabled}
              />
            </label>
            <label className="tv-settings__field">
              <span>Password</span>
              <input
                {...tvRoot}
                type="password"
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                className={inputClass}
                autoComplete="current-password"
                disabled={disabled}
              />
            </label>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-(--text-muted) mb-1 font-medium">
                Server URL
              </label>
              <input
                ref={firstInputRef}
                type="text"
                value={server}
                onChange={(e) => onServerChange(e.target.value)}
                placeholder="http://provider.com:8080"
                autoComplete="off"
                disabled={disabled}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs text-(--text-muted) mb-1 font-medium">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => onUsernameChange(e.target.value)}
                placeholder="username"
                autoComplete="username"
                disabled={disabled}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs text-(--text-muted) mb-1 font-medium">
                Password
              </label>
              {onToggleShowPassword ? (
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => onPasswordChange(e.target.value)}
                    placeholder={
                      passwordOptional ? "Leave blank to keep current" : "password"
                    }
                    autoComplete={
                      passwordOptional ? "new-password" : "current-password"
                    }
                    disabled={disabled}
                    className={cn(inputClass, "pr-9")}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={onToggleShowPassword}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text)"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden />
                    ) : (
                      <Eye className="size-4" aria-hidden />
                    )}
                  </button>
                </div>
              ) : (
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  placeholder="password"
                  autoComplete="current-password"
                  disabled={disabled}
                  className={inputClass}
                />
              )}
            </div>
          </div>
        )
      ) : variant === "tv" ? (
        <label className="tv-settings__field">
          <span>M3U link</span>
          <input
            {...tvRoot}
            ref={firstInputRef}
            value={m3uUrl}
            onChange={(e) => onM3uUrlChange(e.target.value)}
            placeholder="http://server/playlist.m3u or get.php?username=…"
            className={inputClass}
            autoComplete="off"
            disabled={disabled}
          />
        </label>
      ) : (
        <div>
          <label className="block text-xs text-(--text-muted) mb-1 font-medium">
            M3U link
          </label>
          <input
            ref={firstInputRef}
            type="text"
            value={m3uUrl}
            onChange={(e) => onM3uUrlChange(e.target.value)}
            placeholder="http://server/playlist.m3u or get.php?username=.."
            autoComplete="off"
            disabled={disabled}
            className={inputClass}
          />
        </div>
      )}
    </>
  );
}