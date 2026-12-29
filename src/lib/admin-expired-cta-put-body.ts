/** JSON body shape for PUT /api/admin/expired-cta (must match AdminPanelClient). */
export type AdminExpiredCtaPutPayload = {
  enabled: boolean;
  ctaHeadline: string;
  ctaSubtext: string;
  buttonLabel: string;
  url: string;
  buttonBadge: string;
};

export function buildAdminExpiredCtaPutBody(payload: AdminExpiredCtaPutPayload): string {
  return JSON.stringify(payload);
}