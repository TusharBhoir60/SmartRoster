import { database } from "../src/lib/db";
import { cleanupExpiredWorkspaces } from "../src/services/workspace";

const db = database();
try {
  const processed = await cleanupExpiredWorkspaces(db);
  console.log(processed ? "Processed one expired workspace batch." : "No expired workspace was available.");
} finally {
  await db.$disconnect();
}
