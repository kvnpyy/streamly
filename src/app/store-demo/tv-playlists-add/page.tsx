"use client";

import { TvSimpleSettings } from "@/components/tv/TvSimpleSettings";
import { SessionProvider } from "next-auth/react";

const demoSession = {
  user: { id: "demo", email: "demo@example.test", name: "Demo" },
  expires: "2099-01-01T00:00:00.000Z",
};

export default function StoreDemoTvPlaylistsAddPage() {
  return (
    <SessionProvider session={demoSession}>
      <main className="min-h-screen bg-(--bg) p-8 tv-settings">
        <TvSimpleSettings demoInitialView="add-playlist" demoQuiet />
      </main>
    </SessionProvider>
  );
}