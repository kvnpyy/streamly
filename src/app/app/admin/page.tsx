import { AdminPanelClient } from "@/components/admin/AdminPanelClient";
import { auth } from "@/auth";
import { isStreamlyAdminSession } from "@/lib/streamly-admin";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const session = await auth();
  if (!isStreamlyAdminSession(session)) {
    notFound();
  }
  return <AdminPanelClient />;
}