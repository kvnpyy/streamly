"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider } from "next-auth/react";
import { useState, type ReactNode } from "react";

const demoSession = {
  user: { id: "demo", email: "demo@example.test", name: "Demo" },
  expires: "2099-01-01T00:00:00.000Z",
};

export function StoreDemoProviders({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient());
  return (
    <SessionProvider session={demoSession}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </SessionProvider>
  );
}