import mongoose from 'mongoose';
import { config } from './env.js';

let memoryServer = null;

/**
 * Connects Mongoose. When `useMemoryDb` is enabled an ephemeral MongoDB is started
 * with mongodb-memory-server (a dev dependency) so the app can be demoed with zero setup.
 */
export async function connectDB(uri = config.mongoUri, { useMemoryDb = config.useMemoryDb } = {}) {
  let target = uri;

  if (useMemoryDb) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    target = memoryServer.getUri('splitease');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(target, { serverSelectionTimeoutMS: 5000 });
  return { uri: target, inMemory: Boolean(memoryServer) };
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
