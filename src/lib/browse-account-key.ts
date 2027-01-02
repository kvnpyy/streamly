import {
  type IptvPlaylistCredentials,
  isPlainM3uPlaylistCredentials,
} from "@/lib/iptv-provider-creds";

export function normalizeBrowseServerUrl(url: string): string {
  let u = url.trim();
  if (!u) return u;
  if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
  return u.replace(/\/+$/, "");
}

export function browseAccountKey(creds: IptvPlaylistCredentials): string {
  if (isPlainM3uPlaylistCredentials(creds)) {
    return `m3u|${creds.playlistUrl.trim().toLowerCase()}`;
  }
  const server = normalizeBrowseServerUrl(creds.server).toLowerCase();
  return `${server}|${creds.username.trim()}`;
}