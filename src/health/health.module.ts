import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RedisService } from '../redis/redis.module';

@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DataSource,
    private readonly redis: RedisService,
  ) {}

  /** Returns 503 if a service the gateway cannot work without is down. */
  @Get()
  async check() {
    const [database, redis] = await Promise.all([
      isUp(() => this.db.query('SELECT 1')),
      isUp(() => this.redis.client.ping()),
    ]);
    const health = {
      status: database && redis ? 'ok' : 'unavailable',
      database: database ? 'up' : 'down',
      redis: redis ? 'up' : 'down',
    };
    if (health.status !== 'ok') {
      throw new ServiceUnavailableException(health);
    }
    return health;
  }
}

/** A service that does not answer within two seconds counts as down. */
async function isUp(ping: () => Promise<unknown>): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timed out')), 2_000);
  });
  try {
    await Promise.race([ping(), timeout]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
