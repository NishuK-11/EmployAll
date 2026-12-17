import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import {Redis} from 'ioredis';

@Injectable()
export class RedisService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly client: Redis;

  private readonly logger = new Logger(
    RedisService.name,
  );

  constructor(config: ConfigService) {
    this.client = new Redis(
      config.getOrThrow<string>('REDIS_URL'),
      {
        lazyConnect: true,
        connectTimeout: 5000,
        maxRetriesPerRequest: 1,
      },
    );

    this.client.on('error', (error) => {
      this.logger.error(error.message);
    });
  }

  async onModuleInit() {
    await this.client.connect();
    this.logger.log('Redis connected successfully');
  }

  getClient(): Redis {
    return this.client;
  }

  async onModuleDestroy() {
    await this.client.quit();
  }
}