export type SettingsSectionId =
  | "playlists"
  | "account"
  | "playback"
  | "privacy"
  | "help";

export type SettingsNavItem = {
  id: SettingsSectionId;
  label: string;
  description: string;
};

export const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    id: "playlists",
    label: "Playlists",
    description: "Switch provider, add M3U or Xtream login",
  },
  {
    id: "account",
    label: "Account & devices",
    description: "TV pairing and connection status",
  },
  {
    id: "playback",
    label: "Playback & content",
    description: "Categories, parental controls, TV layout",
  },
  {
    id: "privacy",
    label: "Privacy & data",
    description: "Continue watching, email preferences",
  },
  {
    id: "help",
    label: "Help & about",
    description: "Community, legal, release notes",
  },
];

export const DEFAULT_SETTINGS_SECTION: SettingsSectionId = "playlists";

export function parseSettingsSection(
  raw: string | null | undefined
): SettingsSectionId | null {
  if (raw === "playlists") return "playlists";
  if (raw === "account") return "account";
  if (raw === "playback") return "playback";
  if (raw === "privacy") return "privacy";
  if (raw === "help") return "help";
  return null;
}

export function isSettingsSectionId(value: string): value is SettingsSectionId {
  return SETTINGS_NAV_ITEMS.some((item) => item.id === value);
}