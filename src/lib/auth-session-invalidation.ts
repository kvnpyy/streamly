/** True when a JWT issued before `passwordChangedAt` must be rejected. */
export function sessionInvalidatedByPasswordChange(opts: {
  tokenIatSec: number | undefined | string;
  passwordChangedAtMs: number | null | undefined;
}): boolean {
  if (!opts.passwordChangedAtMs || !Number.isFinite(opts.passwordChangedAtMs)) {
    return false;
  }
  const iatSec =
    typeof opts.tokenIatSec === "number" ? opts.tokenIatSec
    : typeof opts.tokenIatSec === "string" ? Number.parseInt(opts.tokenIatSec, 10)
    : 0;
  if (!Number.isFinite(iatSec) || iatSec <= 0) return false;
  return iatSec * 1000 < opts.passwordChangedAtMs;
}