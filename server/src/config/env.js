import 'dotenv/config';

const argv = new Set(process.argv.slice(2));

export const config = Object.freeze({
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/splitease',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  currency: (process.env.CURRENCY || 'INR').toUpperCase(),
  nodeEnv: process.env.NODE_ENV || 'development',
  // `--memory` / `--seed` flags make local demos work without installing MongoDB
  useMemoryDb: argv.has('--memory') || process.env.USE_MEMORY_DB === 'true',
  seedOnStart: argv.has('--seed') || process.env.SEED_ON_START === 'true',
});
