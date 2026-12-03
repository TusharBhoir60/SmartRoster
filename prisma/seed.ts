import { database } from "../src/lib/db";
import { createWorkspace, readWorkspace } from "../src/services/workspace";
import { readConfiguration } from "../src/services/config-store";

const db = database();
try {
  const workspace = await createWorkspace(db);
  const config = await readWorkspace(db, workspace.token, readConfiguration);
  console.log(`Initialized one isolated demo dataset with ${config.employees.length} employees, ${config.brands.length} brands and ${config.brandProcesses.length} responsibilities.`);
} finally {
  await db.$disconnect();
}
