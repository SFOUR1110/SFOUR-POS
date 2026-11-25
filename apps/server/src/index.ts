import 'dotenv/config';
import app from './app';
import { logger } from './utils/logger';
import { prisma } from './utils/prisma';
import { scheduleNightlyBackup } from './services/backup.service';

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 4000;

async function bootstrap() {
  try {
    // Verify DB connection
    await prisma.$connect();
    logger.info('✅ Database connected');

    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`🚀 SFOUR Server running on port ${PORT}`);
      logger.info(`   Environment : ${process.env.NODE_ENV}`);
      logger.info(`   API Base    : http://localhost:${PORT}/api`);
    });

    // Start nightly backup scheduler
    scheduleNightlyBackup();

    // Graceful shutdown
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received — shutting down gracefully`);
      server.close(async () => {
        await prisma.$disconnect();
        logger.info('Server closed');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

bootstrap();
