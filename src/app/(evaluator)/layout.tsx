import type { ReactNode } from "react";
import { requirePageRole } from "../auth-guard";

export default async function EvaluatorLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageRole("EVALUATOR");
  return children;
}
