import mongoose from 'mongoose';
import { env } from './env';

let listenersRegistered = false;

function registerConnectionListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    if (env.NODE_ENV !== 'test') {
      console.log(`[MongoDB] Connected to database "${mongoose.connection.name}"`);
    }
  });

  mongoose.connection.on('disconnected', () => {
    if (env.NODE_ENV !== 'test') {
      console.warn('[MongoDB] Disconnected from database');
    }
  });

  mongoose.connection.on('reconnected', () => {
    if (env.NODE_ENV !== 'test') {
      console.log(`[MongoDB] Reconnected to database "${mongoose.connection.name}"`);
    }
  });

  mongoose.connection.on('error', (err) => {
    console.error('[MongoDB] Connection error:', err.message);
  });
}

export async function connectDatabase(uriOverride?: string): Promise<typeof mongoose> {
  registerConnectionListeners();

  const uri = uriOverride || env.MONGODB_URI;
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  return mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 20,
  });
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function getDatabaseHealth(): {
  connected: boolean;
  readyState: number;
  stateLabel: string;
  databaseName: string;
} {
  const states: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    readyState,
    stateLabel: states[readyState] || 'unknown',
    databaseName: mongoose.connection.name || '',
  };
}
