import { BlockList, isIP } from 'node:net';
import type { Request } from 'express';
import { IRAN_NETWORKS } from '../../catalog/iran-networks.js';
import { AppError } from '../../middleware/errorHandler.js';
import { LOCALES } from '../locale-detect.service.js';
import type { PayMethod } from '../payment/index.js';
import { cryptoIsOn } from './wallets.service.js';

/**
 * Who is shown crypto: a visitor reading the site in another language than
 * Persian, or one whose connection is outside Iran. The owner's rule.
 *
 * The language is what the client says it is, so this decides what is offered
 * and is no proof of where somebody lives.
 */

const iran = new BlockList();
for (const network of IRAN_NETWORKS) {
  const [address, prefix] = network.split('/');
  iran.addSubnet(address, Number(prefix), isIP(address) === 6 ? 'ipv6' : 'ipv4');
}

const PRIVATE = new BlockList();
for (const [address, prefix] of [['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['127.0.0.0', 8], ['100.64.0.0', 10]] as const) {
  PRIVATE.addSubnet(address, prefix, 'ipv4');
}

/** True only when the address is known and is not Iranian. */
export function isOutsideIran(ip: string | undefined): boolean {
  const address = (ip ?? '').replace(/^::ffff:/i, '');
  const family = isIP(address);
  if (family === 0) return false;
  if (family === 4) return !PRIVATE.check(address, 'ipv4') && !iran.check(address, 'ipv4');
  return /^[23]/.test(address) && !iran.check(address, 'ipv6');
}

export function mayUseCrypto(req: Request): boolean {
  const locale = String(req.headers['x-locale'] ?? '');
  const reads = (LOCALES as readonly string[]).includes(locale) ? locale : 'fa';
  return reads !== 'fa' || isOutsideIran(req.ip);
}

export async function canPayInCrypto(req: Request): Promise<boolean> {
  return mayUseCrypto(req) && (await cryptoIsOn());
}

/** The method a payer asked for, refused when it is not theirs to choose. */
export async function allowedMethod(req: Request, method: PayMethod): Promise<PayMethod> {
  if (method === 'crypto' && !(await canPayInCrypto(req))) {
    throw new AppError('پرداخت با رمزارز برای شما در دسترس نیست.', 403, undefined, { code: 'CRYPTO_NOT_OFFERED' });
  }
  return method;
}
