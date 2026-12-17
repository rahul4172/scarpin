import { requirePageRole } from "../../auth-guard";

export default async function ConsolePage() {
  await requirePageRole("ADMIN");
  return (
    <main>
      <h1>Admin console</h1>
    </main>
  );
}
