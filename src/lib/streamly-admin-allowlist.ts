const DEFAULT_OWNER = "kevin.payoyo96@gmail.com";

/** Comma-separated admin emails; case-insensitive, trimmed. */
export function parseStreamlyAdminEmails(
  raw = process.env.STREAMLY_ADMIN_EMAILS
): Set<string> {
  const source = raw?.trim() ? raw : DEFAULT_OWNER;
  const out = new Set<string>();
  for (const part of source.split(",")) {
    const email = part.trim().toLowerCase();
    if (email) out.add(email);
  }
  if (out.size === 0) out.add(DEFAULT_OWNER);
  return out;
}

export function isStreamlyAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return parseStreamlyAdminEmails().has(email.trim().toLowerCase());
}