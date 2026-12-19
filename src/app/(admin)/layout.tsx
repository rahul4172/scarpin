import type { ReactNode } from "react";
import { requirePageRole } from "../auth-guard";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageRole("ADMIN");
  return children;
}
