import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();
    const app = createApp();
    const server = app.listen(env.PORT, () => {
      console.log(`[Server] Running in ${env.NODE_ENV} mode on http://localhost:${env.PORT}`);
    });

    const shutdown = async (signal: string) => {
      console.log(`[Server] Received ${signal}. Closing gracefully...`);
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
  } catch (err) {
    console.error('[Server] Startup failed:', err);
    process.exit(1);
  }
}

void bootstrap();
