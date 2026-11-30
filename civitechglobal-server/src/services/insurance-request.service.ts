import { notifyStaffSafely } from './notifications.service.js';
import { sendSmsSafely } from './sms/dispatch.js';
import { randomInt } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { insuranceProductRepository } from '../database/prisma/repositories/insurance-product.repository.js';
import { insuranceRequestRepository } from '../database/prisma/repositories/insurance-request.repository.js';
import { AppError } from '../middleware/errorHandler.js';
import { logger } from '../config/logger.js';
import { sha256Hex } from '../utils/hash.js';
import { getProduct } from '../insurance/catalog/index.js';
import { CATALOG_VERSION } from '../insurance/catalog/index.js';
import { validateAnswers } from '../insurance/catalog/schema.js';
import { verifyPhoneToken } from './otp.service.js';
import { canSendSms } from './sms/index.js';
import { publishNewRequest } from './notify.service.js';
import { resolveIntakeBusinessId } from './business-overview.service.js';
import { captureAttribution, type AttributionInput } from './attribution.service.js';

/**
 * Tracking-code alphabet: digits and uppercase letters, minus the characters
 * that are ambiguous when read down a phone line — 0/O, 1/I/L, U (heard as
 * "you"), and S/5. Applicants quote this code to a person, so legibility aloud
 * matters more than the two bits of entropy dropped.
 */
const CODE_ALPHABET = '2346789ABCDEFGHJKMNPQRTVWXYZ'; // 28 symbols
const CODE_LENGTH = 10;

export function generateTrackingCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

/** Prisma's unique-constraint violation. */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002';
}

/** Keys the contact block owns, lifted out of `answers` into real columns. */
interface ContactBlock {
  fullName: string;
  organizationName?: string | null;
  province?: string | null;
  city: string;
  preferredContactTime: string;
  notes?: string | null;
}

function extractContact(answers: Record<string, unknown>): ContactBlock {
  const asString = (value: unknown): string | null =>
    typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

  return {
    fullName: asString(answers.fullName) ?? '',
    organizationName: asString(answers.organizationName),
    province: asString(answers.province),
    city: asString(answers.city) ?? '',
    preferredContactTime: asString(answers.preferredContactTime) ?? 'any',
    notes: asString(answers.notes),
  };
}

/**
 * Creates the row, retrying if the generated code happens to be taken.
 *
 * 28^10 makes a collision vanishingly unlikely, but "vanishingly unlikely" and
 * "cannot happen" differ by one very confusing 500 for whoever hits it, and the
 * unique index turns that into a retryable error rather than a duplicate.
 */
async function createWithUniqueTrackingCode(
  build: (trackingCode: string) => Parameters<typeof insuranceRequestRepository.createFromWeb>[0],
) {
  const MAX_ATTEMPTS = 3;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      return await insuranceRequestRepository.createFromWeb(build(generateTrackingCode()));
    } catch (error) {
      if (!isUniqueViolation(error) || attempt === MAX_ATTEMPTS) throw error;
      logger.warn({ attempt }, 'Tracking code collision; regenerating');
    }
  }
  // Unreachable: the loop either returns or throws.
  throw new AppError('ثبت درخواست با خطا مواجه شد.', 500);
}

export interface SubmitRequestInput {
  productSlug: string;
  /** Proof that the applicant controls the phone number — issued by otp.service. */
  phoneToken?: string;
  /** Taken from the form only when there is no gateway to prove it with. */
  phone?: string;
  answers: Record<string, unknown>;
  email?: string | null;
  /** Optional shared-Business link; honoured only for a member/owner — see resolveIntakeBusinessId. */
  businessId?: string;
  /** The signed-in caller, when there is one. Guests have none and their businessId is ignored. */
  userId?: string;
  /** Where the visitor came from (W7); recorded against the created request. */
  attribution?: AttributionInput;
}

export interface SubmitRequestResult {
  id: string;
  trackingCode: string;
  productTitle: string;
  intakeMode: 'SELF_SERVE' | 'CALLBACK';
}

/**
 * Accepts a website submission.
 *
 * Where there is an SMS gateway, the phone number is taken from the verified
 * token and never from the request body — otherwise anyone could verify their
 * own number and then submit a hundred requests naming someone else's. That is
 * the entire point of the token, and it is why `phone` is absent from every
 * product's field list.
 *
 * Where there is no gateway, there is no token to take it from. The number is
 * then read from the form and the row records that nobody proved it
 * (`phoneVerified: false`), which is the honest state and the one the queue
 * needs to see: staff ring these numbers, and "we never checked this" is
 * exactly what they should know before they do. The alternative — refusing
 * every submission — would close the intake altogether.
 */
export async function submitRequest(input: SubmitRequestInput): Promise<SubmitRequestResult> {
  const gateway = canSendSms();
  if (gateway && !input.phoneToken) {
    throw new AppError('تأیید شماره تماس الزامی است.', 400);
  }
  if (!gateway && !input.phone) {
    throw new AppError('شمارهٔ تماس الزامی است.', 400);
  }

  // A token still wins when one was sent: a deployment that gained a gateway
  // between the code being issued and the form being submitted should honour
  // the proof it already has.
  const phone = input.phoneToken ? verifyPhoneToken(input.phoneToken) : input.phone!;
  const phoneVerified = Boolean(input.phoneToken);

  // The catalog module holds the validation rules; the database row holds the
  // id we need for the foreign key. Both must recognise the slug — a product
  // present in one but not the other means the seed has not been run.
  const catalogProduct = getProduct(input.productSlug);
  const productRow = await insuranceProductRepository.findBySlug(input.productSlug);

  if (!catalogProduct || !productRow) {
    throw new AppError('محصول بیمه‌ای یافت نشد.', 404);
  }

  const validation = validateAnswers(catalogProduct, input.answers);
  if (!validation.ok) {
    throw new AppError('اطلاعات فرم کامل یا معتبر نیست.', 400, validation.errors);
  }

  const contact = extractContact(validation.answers);
  if (!contact.fullName || !contact.city) {
    // validateAnswers already enforces these as required, so reaching here
    // means the contact block was edited without updating this extraction.
    throw new AppError('اطلاعات تماس ناقص است.', 400);
  }

  const businessId = await resolveIntakeBusinessId(input.userId, input.businessId);

  const created = await createWithUniqueTrackingCode((trackingCode) => ({
    trackingCode,
    productId: productRow.id,
    answers: validation.answers as Prisma.InputJsonValue,
    catalogVersion: CATALOG_VERSION,
    fullName: contact.fullName,
    phoneNumber: phone,
    phoneNumberHash: sha256Hex(phone),
    phoneVerified,
    email: input.email ?? null,
    organizationName: contact.organizationName,
    province: contact.province,
    city: contact.city,
    preferredContactTime: contact.preferredContactTime,
    notes: contact.notes,
    businessId,
  }));

  logger.info(
    {
      requestId: created.id,
      productSlug: productRow.slug,
      source: 'WEB',
      // No name, phone, city or answers: this log is shipped off-host and an
      // insurance enquiry is sensitive by nature. The id is enough to find the
      // row for anyone with a reason to.
    },
    'Insurance request submitted',
  );

  await publishNewRequest({
    requestId: created.id,
    trackingCode: created.trackingCode,
    productTitle: productRow.title,
    categoryTitle: productRow.category.title,
    createdAt: created.createdAt.toISOString(),
  });

  notifyStaffSafely('insurance', {
    type: 'insurance.lead',
    title: 'درخواست بیمهٔ تازه',
    body: `${productRow.title} — کد ${created.trackingCode}`,
    link: '/admin/requests',
  });

  // Where this lead came from (W7). After the request exists so the row can
  // point at it; non-fatal by design — see captureAttribution.
  await captureAttribution(input.attribution, { insuranceRequestId: created.id }, input.userId);

  // The tracking code is the applicant's only way back; a text keeps it.
  sendSmsSafely('received', { phone }, { token: created.trackingCode, token2: 'بیمه' });

  return {
    id: created.id,
    trackingCode: created.trackingCode,
    productTitle: productRow.title,
    intakeMode: productRow.intakeMode,
  };
}

export interface TrackedRequest {
  trackingCode: string;
  status: string;
  productTitle: string | null;
  productTitleEn: string | null;
  submittedAt: string;
  updatedAt: string;
  callbackScheduledAt: string | null;
}

/**
 * Public status lookup by tracking code.
 *
 * Returns progress and nothing else. The code is not a secret — people paste it
 * into chats and read it aloud — so this endpoint must stay useless to anyone
 * who finds one: no name, no phone number, no answers, nothing that would turn
 * a guessed code into a disclosure.
 */
export async function trackRequest(trackingCode: string): Promise<TrackedRequest> {
  const row = await insuranceRequestRepository.findStatusByTrackingCode(trackingCode.toUpperCase());
  if (!row) throw new AppError('درخواستی با این کد پیگیری یافت نشد.', 404);

  return {
    trackingCode: row.trackingCode,
    status: row.status,
    productTitle: row.product?.title ?? null,
    productTitleEn: row.product?.titleEn ?? null,
    submittedAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    callbackScheduledAt: row.callbackScheduledAt?.toISOString() ?? null,
  };
}

