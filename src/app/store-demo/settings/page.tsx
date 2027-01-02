"use client";

import { StoreDemoProviders } from "@/components/settings/StoreDemoProviders";
import { WebSettingsPage } from "@/components/settings/WebSettingsPage";

export default function StoreDemoSettingsPage() {
  return (
    <StoreDemoProviders>
      <main className="min-h-screen bg-(--bg) p-6 sm:p-10 max-w-6xl mx-auto">
        <WebSettingsPage />
      </main>
    </StoreDemoProviders>
  );
}