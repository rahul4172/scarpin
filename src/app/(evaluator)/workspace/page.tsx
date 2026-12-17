import { requirePageRole } from "../../auth-guard";

export default async function WorkspacePage() {
  await requirePageRole("EVALUATOR");
  return (
    <main>
      <h1>Evaluator workspace</h1>
    </main>
  );
}
