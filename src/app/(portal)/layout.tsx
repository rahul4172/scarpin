import type { ReactNode } from "react";
import { requirePageRole } from "../auth-guard";

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageRole("PARTICIPANT");
  return children;
}
