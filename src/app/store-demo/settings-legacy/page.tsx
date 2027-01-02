"use client";

import { StoreDemoProviders } from "@/components/settings/StoreDemoProviders";
import { WebSettingsLegacyScroll } from "@/components/settings/WebSettingsLegacyScroll";

export default function StoreDemoSettingsLegacyPage() {
  return (
    <StoreDemoProviders>
      <main className="min-h-screen bg-(--bg) p-6 sm:p-10 max-w-6xl mx-auto">
        <WebSettingsLegacyScroll />
      </main>
    </StoreDemoProviders>
  );
}