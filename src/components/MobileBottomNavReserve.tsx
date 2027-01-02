import { MOBILE_BOTTOM_NAV_CLEARANCE } from "@/lib/shell-layout";

export function MobileBottomNavReserve() {
  return (
    <div
      className="lg:hidden fixed bottom-0 inset-x-0 z-[90] pointer-events-none"
      style={{ height: MOBILE_BOTTOM_NAV_CLEARANCE }}
      aria-hidden
      data-mobile-bottom-nav-reserve
    />
  );
}