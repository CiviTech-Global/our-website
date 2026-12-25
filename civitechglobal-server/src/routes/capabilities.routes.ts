import { Router } from 'express';
import { publicCache } from '../middleware/cacheControl.js';
import { successResponse } from '../utils/apiResponse.js';
import { canSendEmail } from '../services/email/index.js';
import { canSendSms } from '../services/sms/index.js';
import { webPushKey } from '../services/push/index.js';
import { features } from '../config/features.js';

/**
 * The mobile app's version floor and the current release.
 *
 * An installed app cannot be redeployed: the only way to retire a build that
 * no longer works against the API is to ask its owner to update. Below
 * `minVersion` the app shows an update screen and nothing else; below
 * `latestVersion` it suggests an update once. Read from the environment
 * directly, like config/features.ts, so a release can raise the floor without
 * a code change.
 */
function mobileVersions() {
  const read = (key: string) => {
    const value = process.env[key]?.trim();
    return value && /^[0-9]+[.][0-9]+[.][0-9]+$/.test(value) ? value : '1.0.0';
  };
  return {
    minVersion: read('MOBILE_MIN_VERSION'),
    latestVersion: read('MOBILE_LATEST_VERSION'),
    downloads: mobileDownloads(),
  };
}

/**
 * Where the app can be had: the stores and the signed APKs on this site.
 *
 * From the environment too, so a release puts its files and store pages live
 * without a code change. Only an https address or a path on this site is
 * passed on; anything else is left out rather than linked.
 */
function mobileDownloads() {
  const link = (key: string) => {
    const value = process.env[key]?.trim();
    if (!value) return null;
    // A path on this site, but never "//host", which leaves it.
    if (/^\/[^/]/.test(value)) return value;
    try {
      return new URL(value).protocol === 'https:' ? value : null;
    } catch {
      return null;
    }
  };
  return {
    bazaar: link('MOBILE_BAZAAR_URL'),
    myket: link('MOBILE_MYKET_URL'),
    play: link('MOBILE_PLAY_URL'),
    apkArm64: link('MOBILE_APK_ARM64_URL'),
    apkArmV7: link('MOBILE_APK_ARMV7_URL'),
  };
}

/**
 * What this deployment can actually do.
 *
 * The page needs to know before it offers something. There is no email or SMS
 * provider here: account recovery, address verification and phone OTP all end
 * in a 501 that explains itself, which is correct but arrives too late — the
 * person has already typed their address into a form that was never going to
 * work.
 *
 * So the capability is published, and the affordance is not drawn when it is
 * false. When a provider is configured the flags flip and the forms come back
 * without a redeploy of the front end, which is the point of asking rather
 * than hard-coding "we have no email" into the bundle.
 *
 * Deliberately boolean and deliberately public: which provider, and any of its
 * settings, are nobody's business outside the server.
 */
/**
 * A provider that cannot even be constructed certainly cannot deliver.
 *
 * Building one throws on a misconfiguration — a real provider with no API key,
 * or the console provider in production, which is refused so that live reset
 * links are never written to a log. Those are all honest "no"s, and none of
 * them should turn asking what this deployment can do into a 500.
 */
function safely(check: () => boolean): boolean {
  try {
    return check();
  } catch {
    return false;
  }
}

/** The same rule for something published by value rather than as a yes. */
function orNull(read: () => string | null): string | null {
  try {
    return read();
  } catch {
    return null;
  }
}

const router = Router();

router.get(
  '/',
  // Long enough to cost nothing on a page load, short enough that turning a
  // provider on shows up the same day.
  publicCache({ maxAgeSeconds: 300, staleWhileRevalidateSeconds: 3600 }),
  (_req, res) => {
    successResponse(res, {
      email: safely(canSendEmail),
      sms: safely(canSendSms),
      // The app's phones fetch their own notices, whatever the provider.
      push: true,
      // What a browser subscribes with; null while none can be reached.
      webPushKey: orNull(webPushKey),
      // The module switches, so the app follows production's without a new
      // release; the web reads the same switches at build time.
      features: { ...features },
      mobile: mobileVersions(),
    });
  },
);

export default router;
