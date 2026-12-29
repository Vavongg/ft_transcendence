import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface HealthCheckResponse {
  status: 'ok' | 'error';
  checks: {
    api: 'up';
    database: 'up' | 'down';
  };
  timestamp: string;
}

const DB_TIMEOUT_MS = 2000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly prisma: PrismaService) {}

  private async isDatabaseUp(): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Database healthcheck timeout')),
        DB_TIMEOUT_MS,
      );
    });

    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        timeoutPromise,
      ]);
      return true;
    } catch (error) {
      this.logger.error(
        'Database healthcheck failed',
        error instanceof Error ? error.message : String(error),
      );
      return false;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async check(): Promise<HealthCheckResponse> {
    const dbUp = await this.isDatabaseUp();
    return {
      status: dbUp ? 'ok' : 'error',
      checks: {
        api: 'up',
        database: dbUp ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };
  }
}
