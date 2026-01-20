import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { HealthReport } from '../models/health-report.model';

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private redis: Redis | null = null;
  private readonly ttl = 6 * 60 * 60; // 6 hours in seconds
  private memoryCache = new Map<string, { data: string; expiry: number }>();

  constructor(private configService: ConfigService) {
    this.initRedis();
  }

  private initRedis(): void {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    
    if (!redisUrl) {
      this.logger.warn('REDIS_URL not configured, using in-memory cache');
      return;
    }

    try {
      // Parse URL and pass options separately
      const url = new URL(redisUrl);
      this.redis = new Redis({
        host: url.hostname,
        port: parseInt(url.port) || 6379,
        password: url.password || undefined,
        maxRetriesPerRequest: 1,
        retryStrategy: (times) => {
          // Only retry once, then give up
          if (times > 1) {
            this.logger.warn('Redis unavailable, falling back to in-memory cache');
            return null; // Stop retrying
          }
          return 1000; // Retry after 1 second
        },
        lazyConnect: true,
        enableOfflineQueue: false,
      });

      let hasLogged = false;
      this.redis.on('error', () => {
        // Only log once, then silently switch to memory cache
        if (!hasLogged) {
          hasLogged = true;
          this.logger.warn('Redis connection failed, using in-memory cache');
          this.redis = null;
        }
      });

      this.redis.on('connect', () => {
        this.logger.log('Connected to Redis');
      });

      this.redis.connect().catch(() => {
        this.logger.warn('Redis unavailable, using in-memory cache');
        this.redis = null;
      });
    } catch (error) {
      this.logger.warn(`Failed to initialize Redis: ${(error as Error).message}`);
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit();
    }
  }

  private getCacheKey(owner: string, repo: string): string {
    return `repo-health:${owner}:${repo}`;
  }

  async get(owner: string, repo: string): Promise<HealthReport | null> {
    const key = this.getCacheKey(owner, repo);

    try {
      if (this.redis) {
        const data = await this.redis.get(key);
        if (data) {
          this.logger.debug(`Cache hit for ${owner}/${repo}`);
          return JSON.parse(data);
        }
      } else {
        // Use memory cache
        const cached = this.memoryCache.get(key);
        if (cached && cached.expiry > Date.now()) {
          this.logger.debug(`Memory cache hit for ${owner}/${repo}`);
          return JSON.parse(cached.data);
        } else if (cached) {
          this.memoryCache.delete(key);
        }
      }
    } catch (error) {
      this.logger.error(`Cache get error: ${(error as Error).message}`);
    }

    return null;
  }

  async set(owner: string, repo: string, report: HealthReport): Promise<void> {
    const key = this.getCacheKey(owner, repo);
    const data = JSON.stringify(report);

    try {
      if (this.redis) {
        await this.redis.setex(key, this.ttl, data);
        this.logger.debug(`Cached report for ${owner}/${repo}`);
      } else {
        // Use memory cache
        this.memoryCache.set(key, {
          data,
          expiry: Date.now() + this.ttl * 1000,
        });
        this.logger.debug(`Memory cached report for ${owner}/${repo}`);
      }
    } catch (error) {
      this.logger.error(`Cache set error: ${(error as Error).message}`);
    }
  }

  async invalidate(owner: string, repo: string): Promise<void> {
    const key = this.getCacheKey(owner, repo);

    try {
      if (this.redis) {
        await this.redis.del(key);
      } else {
        this.memoryCache.delete(key);
      }
    } catch (error) {
      this.logger.error(`Cache invalidate error: ${(error as Error).message}`);
    }
  }
}
