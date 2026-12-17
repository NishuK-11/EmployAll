import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

import { PrismaService } from './prisma/prisma.service.js';
import { RedisService } from './redis/redis.service.js';

@Injectable()
export class AppService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  getHello() {
    return 'EmployeeAll API is running';
  }

  async checkHealth() {
    const results = await Promise.allSettled([
      this.prisma.$queryRaw`SELECT 1`,
      this.redis.getClient().ping(),
    ]);

    const database =
      results[0].status === 'fulfilled';

    const redis =
      results[1].status === 'fulfilled' &&
      results[1].value === 'PONG';

    const response = {
      status: database && redis ? 'ok' : 'unhealthy',
      database: database ? 'connected' : 'disconnected',
      redis: redis ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };

    if (!database || !redis) {
      throw new ServiceUnavailableException(response);
    }

    return response;
  }
}