/**
 * Script-aware type helpers.
 *
 * Persian and Latin read at different metrics from the same type scale, so a
 * component that hardcodes one leading tracks differently per locale. The
 * rules applied here:
 *
 *  - Persian (Estedad) wants tall leading — its words carry tall ascenders
 *    and no capitals — and zero tracking, because tightening breaks the
 *    script's joining.
 *  - Latin display wants the opposite: tight leading and slight negative
 *    tracking, which is what makes a large headline read as display type.
 *
 * The landing components pull their display classes from here, so switching
 * the locale re-sizes type the same way everywhere. Body copy follows the
 * same split: `leading-loose` for Persian, `leading-relaxed` for Latin.
 */
export function displayHeadingClass(locale: string): string {
  return locale === 'fa'
    ? 'text-3xl font-extrabold leading-[1.45] sm:text-4xl'
    : 'text-3xl font-extrabold leading-[1.15] tracking-tight sm:text-4xl';
}

export function displayHeroClass(locale: string): string {
  return locale === 'fa'
    ? 'text-[clamp(1.9rem,1.2rem+1.9vw,2.9rem)] leading-[1.45]'
    : 'text-[clamp(2rem,1.3rem+2vw,3.2rem)] leading-[1.15] tracking-tight';
}

export function bodyClass(locale: string): string {
  return locale === 'fa' ? 'leading-loose' : 'leading-relaxed';
}
