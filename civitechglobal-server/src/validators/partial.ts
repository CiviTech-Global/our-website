import { z } from 'zod';

/**
 * A create schema, as an update accepts it: every field optional, and an
 * absent field absent.
 *
 * Not the same as `.partial()`. In Zod 4 a field with a `.default()` still
 * fills it in when the key is missing, so a PATCH that named one field arrived
 * at the service carrying the defaults of all the others: marking a catalogue
 * book "verified" also emptied its translators and tags and reset its language
 * and currency. Here the defaults come off first.
 */
export function updateOf<Shape extends z.ZodRawShape>(schema: z.ZodObject<Shape>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [key, field instanceof z.ZodDefault ? field.removeDefault() : field]),
  ) as unknown as { [K in keyof Shape]: Shape[K] extends z.ZodDefault<infer Inner> ? Inner : Shape[K] };
  return z.object(shape).partial();
}
