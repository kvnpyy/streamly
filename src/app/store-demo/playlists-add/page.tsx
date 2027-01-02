"use client";

import { ProviderAccountsPanel } from "@/components/ProviderAccountsPanel";
import { SessionProvider } from "next-auth/react";

const demoSession = {
  user: { id: "demo", email: "demo@example.test", name: "Demo" },
  expires: "2099-01-01T00:00:00.000Z",
};

export default function StoreDemoPlaylistsAddPage() {
  return (
    <SessionProvider session={demoSession}>
      <main className="min-h-screen bg-(--bg) p-6 sm:p-10 max-w-3xl mx-auto">
        <ProviderAccountsPanel demoOpenAdd demoQuiet />
      </main>
    </SessionProvider>
  );
}