import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { config } from './config/env.js';
import { seedDatabase } from './seed/seedData.js';

async function start() {
  const { inMemory } = await connectDB();
  console.log(inMemory ? 'Connected to in-memory MongoDB' : `Connected to MongoDB at ${config.mongoUri}`);

  if (config.seedOnStart) {
    const summary = await seedDatabase();
    console.log(`Seeded demo data: ${summary.users} users, ${summary.groups} groups, ${summary.expenses} expenses`);
  }

  const server = createApp().listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}/api`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error('Failed to start server:', error.message);
  console.error('Is MongoDB running? Try `npm run dev:memory` to use an in-memory database instead.');
  process.exit(1);
});
