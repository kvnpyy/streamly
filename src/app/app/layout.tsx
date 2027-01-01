import { AppScrollRestore } from "@/components/AppScrollRestore";
import { AppShell } from "@/components/AppShell";
import { PoweredByStreamlyLink } from "@/components/PoweredByStreamlyLink";
import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site-brand";

export const metadata: Metadata = {
  title: { default: `Library — ${SITE_NAME}`, template: `%s — ${SITE_NAME}` },
  description: `Signed-in area — ${SITE_NAME} IPTV player.`,
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      footer={
        <footer className="mt-auto pt-6 pb-2 text-center sm:text-left">
          <PoweredByStreamlyLink />
        </footer>
      }
    >
      <AppScrollRestore />
      {children}
    </AppShell>
  );
}
