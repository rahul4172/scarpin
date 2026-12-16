import { openDatabase } from "./index";
import { domains, problemStatements } from "./schema";

const sustainabilityId = "503bd4d1-3d89-4656-a3f1-d63d90654ef1";
const civicTechId = "a5a3b423-e38d-418d-9de6-71385c2879c7";

const sampleDomains = [
  {
    id: sustainabilityId,
    name: "Campus Sustainability",
    slug: "example-campus-sustainability",
    description: "Projects that help campuses use resources more efficiently.",
    isPublished: true,
  },
  {
    id: civicTechId,
    name: "Civic Technology",
    slug: "example-civic-technology",
    description: "Projects that make community services easier to access.",
    isPublished: false,
  },
];

const sampleProblems = [
  {
    id: "c08442e6-b54f-4a03-9fb8-ca63c4dd79de",
    domainId: sustainabilityId,
    title: "Track reusable food containers",
    description: "Design a way to track return rates at campus dining halls.",
    referenceCode: "EXAMPLE-SUS-01",
    isPublished: true,
  },
  {
    id: "37955292-d8b4-40e5-83c9-cb21b0809211",
    domainId: sustainabilityId,
    title: "Reduce water waste in campus labs",
    description: "Identify ways to measure and reduce laboratory water use.",
    referenceCode: "EXAMPLE-SUS-02",
    isPublished: false,
  },
  {
    id: "85ba1312-dddc-4678-94da-b520fd44981a",
    domainId: civicTechId,
    title: "Find accessible community facilities",
    description: "Help residents find facilities that meet their access needs.",
    referenceCode: "EXAMPLE-CIVIC-01",
    isPublished: true,
  },
];

async function seed() {
  const { db, close } = openDatabase();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(domains).values(sampleDomains).onConflictDoNothing({
        target: domains.id,
      });
      await tx
        .insert(problemStatements)
        .values(sampleProblems)
        .onConflictDoNothing({
          target: problemStatements.id,
        });
    });
  } finally {
    await close();
  }

  console.log("Catalogue fixtures are present.");
}

try {
  await seed();
} catch (error) {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  const code =
    cause instanceof Error && "code" in cause ? cause.code : undefined;
  const diagnostic =
    typeof code === "string" && /^[A-Z0-9_]+$/.test(code)
      ? ` (database error ${code})`
      : "";
  console.error(
    `Catalogue seed failed${diagnostic}. Check the database configuration and run just db-migrate.`,
  );
  process.exitCode = 1;
}
