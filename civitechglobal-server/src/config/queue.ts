import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

/**
 * A Redis connection for BullMQ, which cannot share the one next door.
 *
 * config/redis.ts serves the rate limiter and the OTP store, and its options
 * are chosen for that job: `maxRetriesPerRequest: 3` fails a command fast so
 * a request never hangs behind a sick Redis. BullMQ requires exactly the
 * opposite — `maxRetriesPerRequest: null` — because a worker's blocking wait
 * for the next job is meant to last forever, and a per-request cap turns that
 * wait into a thrown error instead.
 *
 * Nothing here is a singleton on purpose: BullMQ wants one connection per
 * Queue/Worker (it duplicates blocking connections on its own schedule), so
 * this is a factory and each caller owns — and closes — what it created.
 */
export function createQueueConnection(): Redis {
  const connection = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    retryStrategy(times) {
      return Math.min(times * 50, 2000);
    },
  });

  connection.on('error', (err) => {
    logger.error({ err }, 'Queue Redis connection error');
  });

  return connection;
}
