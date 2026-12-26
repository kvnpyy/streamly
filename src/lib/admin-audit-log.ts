import "server-only";

export function logAdminAction(opts: {
  email: string;
  userId: string;
  action: string;
  detail?: Record<string, unknown>;
}): void {
  console.info(
    "[streamly:admin]",
    JSON.stringify({
      ts: new Date().toISOString(),
      email: opts.email,
      userId: opts.userId,
      action: opts.action,
      ...opts.detail,
    })
  );
}