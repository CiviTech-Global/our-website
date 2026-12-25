import { describe, expect, it } from 'vitest';

/**
 * The surface scale turns over in the dark theme: 50 is the darkest step and
 * 950 the lightest. `dark:bg-surface-950` therefore paints a pale ground under
 * pale text, which is how the "all sections" menu came to be unreadable.
 */
const sources = import.meta.glob(['./**/*.tsx', '!./**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Ramp steps too dark to read as text on a dark ground, unless the same line gives the dark theme its own. */
const DARK_INK = /(?<![\w:-])text-brand-(?:red|green|lapis)-(?:[5-9]00|950)(?![\w/])/;
const OWN_INK = /dark:(?:[\w-]+:)?text-/;
/** Black on a bright chip is right in both themes. */
const ON_BRIGHT = /bg-brand-(?:green|amber|lapis|red)-(?:50|100|200|300|400)(?![\w/])/;

const lines = (wrong: (line: string) => boolean) =>
  Object.entries(sources).flatMap(([file, text]) => text.split('\n').flatMap((line, i) => (wrong(line) ? [`${file}:${i + 1}`] : [])));

describe('classes that break the dark theme', () => {
  it('never uses the light end of the surface scale as a dark ground', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(200);
    expect(lines((line) => /dark:(?:[\w-]+:)*bg-surface-(?:[6-9]00|950)/.test(line))).toEqual([]);
  });

  it('gives dark brand ink a lighter step at night', () => {
    expect(lines((line) => DARK_INK.test(line) && !OWN_INK.test(line) && !ON_BRIGHT.test(line))).toEqual([]);
  });
});
