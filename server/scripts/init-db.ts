import { connectToDatabase } from '../config/db.ts';

async function main() {
  const db = await connectToDatabase();
  const cols = await db.listCollections().toArray();
  console.log(`Initialized MongoDB database: ${db.databaseName}`);
  console.log(`Collections: ${cols.map((c) => c.name).join(', ') || '(none)'}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
