import { siteMetadataBase } from "@/lib/site-brand";

/** Trusted site origins for CSRF checks and absolute links (not request Host spoofing). */
export function canonicalAppOrigins(): string[] {
  const origins = new Set<string>();
  const add = (raw: string | undefined) => {
    const s = raw?.trim();
    if (!s) return;
    try {
      const href = s.includes("://") ? s : `https://${s}`;
      origins.add(new URL(href).origin);
    } catch {
      /* ignore malformed */
    }
  };

  add(process.env.NEXT_PUBLIC_SITE_URL);
  add(process.env.AUTH_URL);
  add(process.env.NEXTAUTH_URL);

  const meta = siteMetadataBase();
  if (meta) origins.add(meta.origin);

  return [...origins];
}