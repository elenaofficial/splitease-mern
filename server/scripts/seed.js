import { connectDB, disconnectDB } from '../src/config/db.js';
import { config } from '../src/config/env.js';
import { seedDatabase } from '../src/seed/seedData.js';

try {
  await connectDB(config.mongoUri, { useMemoryDb: false });
  const summary = await seedDatabase();
  console.log(`Seeded ${config.mongoUri}:`, summary);
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
