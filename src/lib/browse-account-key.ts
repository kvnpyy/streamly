export function normalizeBrowseServerUrl(url: string): string {
  let u = url.trim();
  if (!u) return u;
  if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
  return u.replace(/\/+$/, "");
}

export function browseAccountKey(creds: {
  server: string;
  username: string;
}): string {
  const server = normalizeBrowseServerUrl(creds.server).toLowerCase();
  return `${server}|${creds.username.trim()}`;
}