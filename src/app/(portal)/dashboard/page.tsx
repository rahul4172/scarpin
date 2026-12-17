import { requirePageRole } from "../../auth-guard";

export default async function DashboardPage() {
  await requirePageRole("PARTICIPANT");
  return (
    <main>
      <h1>Participant dashboard</h1>
    </main>
  );
}
