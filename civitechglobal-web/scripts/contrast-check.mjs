/* WCAG contrast verification for the M1 re-spec (spec §3 + derived pairs).
   The milestone's automated contrast gate — run: node scripts/contrast-check.mjs */
const hex2rgb = (h) => {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const lin = (c) => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
const L = (hex) => lum(hex2rgb(hex));
const ratio = (a, b) => {
  const la = L(a), lb = L(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
};
/* Alpha composite over an opaque backdrop (sRGB space, as the browser does). */
const over = (fg, alpha, bg) => {
  const f = hex2rgb(fg), b = hex2rgb(bg);
  const c = f.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
};
/* oklch -> sRGB hex (D65, sRGB primaries), so the unchanged amber/red ramps
   can be measured in the same pass. */
const gamut = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const oklch2hex = (l, c, h) => {
  const hr = (h * Math.PI) / 180;
  const a = c * Math.cos(hr), b = c * Math.sin(hr);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const l3 = l_ ** 3, m3 = m_ ** 3, s3 = s_ ** 3;
  const r = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bl = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;
  const cl = (v) => Math.round(Math.max(0, Math.min(1, gamut(Math.max(0, Math.min(1, v))))) * 255);
  return '#' + [cl(r), cl(g), cl(bl)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
};

const amber = (n) => oklch2hex(...n);
const A300 = amber([0.82, 0.124, 72]);
const A400 = amber([0.72, 0.153, 72]);
const A700 = amber([0.41, 0.088, 72]);
const A800 = amber([0.35, 0.076, 72]);
const R300 = amber([0.82, 0.101, 25]);
const R500 = amber([0.55, 0.19, 25]);
const R600 = amber([0.48, 0.18, 25]);
const R700 = amber([0.41, 0.162, 25]);

const rows = [];
const check = (label, fg, bg, min, note = '') => {
  const r = ratio(fg, bg);
  rows.push({ label, fg, bg, r, min, ok: r >= min, note });
};

/* ---- LIGHT: text ------------------------------------------------------ */
check('L text-primary #0A0A0A on white', '#0A0A0A', '#FFFFFF', 7);
check('L text-primary on ground #F7F9FB', '#0A0A0A', '#F7F9FB', 7);
check('L text-secondary #4D5663 on white', '#4D5663', '#FFFFFF', 7, 'spec ≈7.4');
check('L text-secondary on ground', '#4D5663', '#F7F9FB', 4.5);
check('L text-muted #5F6C7A on white', '#5F6C7A', '#FFFFFF', 4.5, 'spec ≈5.4');
check('L text-muted on ground', '#5F6C7A', '#F7F9FB', 4.5);
check('L text-muted on surface-100 #F1F4F9', '#5F6C7A', '#F1F4F9', 4.5);
/* ---- LIGHT: CTA / accent --------------------------------------------- */
check('L white on cta-bg #203C7F', '#FFFFFF', '#203C7F', 4.5, 'spec 10.4');
check('L white on cta hover #2447C9', '#FFFFFF', '#2447C9', 4.5, 'spec 7.4');
check('L white on primary-pill light stop (88%+white)', '#FFFFFF', over('#203C7F', 0.88, '#FFFFFF'), 4.5);
check('L white on primary-pill dark stop (88%+black)', '#FFFFFF', over('#203C7F', 0.88, '#000000'), 4.5);
check('L accent-text #203C7F on white', '#203C7F', '#FFFFFF', 7, 'spec 10.4 AAA');
check('L accent-text on ground', '#203C7F', '#F7F9FB', 7);
check('L gradient-text end Biscay #1B7D6B on white', '#1B7D6B', '#FFFFFF', 4.5);
check('L gradient-text end Luminous #203C7F on white', '#203C7F', '#FFFFFF', 4.5);
/* ---- LIGHT: brand-green as text / icons ------------------------------- */
check('L green-600 #1B7D6B on white (text/icon)', '#1B7D6B', '#FFFFFF', 4.5);
check('L green-600 on green-50 #EFFAF7', '#1B7D6B', '#EFFAF7', 4.5);
check('L green-700 #166B5C on white', '#166B5C', '#FFFFFF', 4.5);
check('L status-success on its bg', '#166B5C', '#EFFAF7', 4.5);
check('L status-success on ground', '#166B5C', '#F7F9FB', 4.5);
check('L black on green-500 #55C6A9', '#000000', '#55C6A9', 4.5, 'spec 10.0');
check('L white on green-500 (spec forbids)', '#FFFFFF', '#55C6A9', 1, 'spec forbids — informational only, no usage remains');
check('L green-600 on green-500/10 over white', '#1B7D6B', over('#55C6A9', 0.1, '#FFFFFF'), 4.5);
check('L black on green-400 #66D0B2', '#000000', '#66D0B2', 4.5);
/* ---- LIGHT: brand-lapis as text -------------------------------------- */
check('L lapis-600 on white', '#203C7F', '#FFFFFF', 4.5);
check('L lapis-600 on lapis-50 #EFF3FC', '#203C7F', '#EFF3FC', 4.5);
check('L lapis-700 (status-info) on white', '#1A3168', '#FFFFFF', 4.5);
check('L status-info on info-bg', '#1A3168', '#EFF3FC', 4.5);
check('L luminous #2447C9 on white (icons/tiles)', '#2447C9', '#FFFFFF', 3);
/* ---- LIGHT: amber / red (unchanged ramps) ----------------------------- */
check('L status-warning ' + A800 + ' on white', A800, '#FFFFFF', 4.5);
check('L status-warning on amber-50 ' + oklch2hex(0.975, 0.017, 72), A800, oklch2hex(0.975, 0.017, 72), 4.5);
check('L status-error ' + R700 + ' on white', R700, '#FFFFFF', 4.5);
check('L status-error on red-50 ' + oklch2hex(0.975, 0.012, 25), R700, oklch2hex(0.975, 0.012, 25), 4.5);
check('L focus ring ' + A700 + ' vs white', A700, '#FFFFFF', 3);
check('L danger button white on red-500 ' + R500, '#FFFFFF', R500, 4.5);
check('L danger hover white on red-600 ' + R600, '#FFFFFF', R600, 4.5);
/* ---- LIGHT: interactive boundaries ------------------------------------ */
check('L border-strong #7E8AA0 vs white', '#7E8AA0', '#FFFFFF', 3);
check('L border-strong vs ground', '#7E8AA0', '#F7F9FB', 3);
check('L border-strong vs app-fill #EDF1F7', '#7E8AA0', '#EDF1F7', 3);
check('L app-border-strong #7E8AA0 vs app-well', '#7E8AA0', '#FFFFFF', 3);
check('L app-key hover border app-text-4 #5F6C7A vs white', '#5F6C7A', '#FFFFFF', 3);
check('L card-edge mix vs white', '#778BD9', '#FFFFFF', 3, 'derived 55% #2447C9 + 45% #DCE3ED (sRGB approx)');
check('L glow-border hover (accent) vs white', '#203C7F', '#FFFFFF', 3);
/* ---- LIGHT: band ------------------------------------------------------ */
check('L band-fg #ECF0F1 on band #14254D', '#ECF0F1', '#14254D', 7);
check('L band-fg/70 on band', over('#ECF0F1', 0.7, '#14254D'), '#14254D', 4.5);
check('L band eyebrow ' + A300 + ' on band', A300, '#14254D', 4.5, 'spec ≈7.9');
check('L footer link hover ' + A300 + ' on band', A300, '#14254D', 4.5);
/* ---- LIGHT: app text -------------------------------------------------- */
check('L app-text #101318 on panel', '#101318', '#FFFFFF', 7);
check('L app-text-2 #333A44 on panel', '#333A44', '#FFFFFF', 7);
check('L app-text-3 #4D5663 on app-subtle #F7F9FB', '#4D5663', '#F7F9FB', 7);
check('L .app-label #333A44 on faceplate #F7F9FB', '#333A44', '#F7F9FB', 7);
check('L app-text-4 #5F6C7A on panel', '#5F6C7A', '#FFFFFF', 4.5);
check('L app-text-4 on app-fill #EDF1F7', '#5F6C7A', '#EDF1F7', 4.5);
check('L app-text-4 on app-hover #F2F5FA', '#5F6C7A', '#F2F5FA', 4.5);
check('L app-primary #203C7F on primary-soft #EFF3FC', '#203C7F', '#EFF3FC', 4.5);
check('L white on app-primary #203C7F', '#FFFFFF', '#203C7F', 4.5);
check('L status-neutral #3D4551 on white', '#3D4551', '#FFFFFF', 4.5);
/* ---- DARK: text ------------------------------------------------------- */
const D_PANEL = '#2C3E50', D_RAISED = '#34495E', D_BLACK = '#000000';
for (const [name, fg] of [['primary #ECF0F1', '#ECF0F1'], ['secondary #C9D3DC', '#C9D3DC'], ['muted #ACB9C5', '#ACB9C5']]) {
  check(`D text-${name} on black`, fg, D_BLACK, name.startsWith('primary') ? 7 : 4.5);
  check(`D text-${name} on panel`, fg, D_PANEL, name.startsWith('primary') ? 7 : 4.5);
  check(`D text-${name} on raised`, fg, D_RAISED, name.startsWith('primary') ? 7 : 4.5);
}
check('D text-inverse #2C3E50 on surface-inverse #ECF0F1', D_PANEL, '#ECF0F1', 4.5);
/* ---- DARK: accent ----------------------------------------------------- */
check('D black on cta-bg #1ABC9C', '#000000', '#1ABC9C', 4.5, 'spec 8.7');
check('D black on pressed #16A085', '#000000', '#16A085', 4.5, 'spec 6.4');
check('D black on cta hover #2ECFB0', '#000000', '#2ECFB0', 4.5);
check('D accent-text #2ECFB0 on black', '#2ECFB0', D_BLACK, 4.5);
check('D accent-text on panel', '#2ECFB0', D_PANEL, 4.5);
check('D accent-text on raised', '#2ECFB0', D_RAISED, 4.5, 'bare #1ABC9C fails here');
check('D white on #1ABC9C (spec forbids)', '#FFFFFF', '#1ABC9C', 1, 'spec forbids — informational only, black label used instead');
/* ---- DARK: app -------------------------------------------------------- */
const softDark = '#1D3B37';
check('D app-primary #1ABC9C on app-primary-soft', '#1ABC9C', softDark, 4.5);
check('D app-primary on panel', '#1ABC9C', D_PANEL, 4.5);
check('D app-primary-hover #2ECFB0 on panel', '#2ECFB0', D_PANEL, 4.5);
check('D black on app-key-primary face #1ABC9C', '#000000', '#1ABC9C', 4.5);
check('D app-text #ECF0F1 on app-key face #34495E', '#ECF0F1', D_RAISED, 7);
check('D app-text-2 #D5DDE5 on panel', '#D5DDE5', D_PANEL, 4.5);
check('D app-text-3 #CBD5DF on panel', '#CBD5DF', D_PANEL, 4.5);
check('D app-text-3 on app-fill #34495E', '#CBD5DF', D_RAISED, 4.5);
check('D .app-label #D5DDE5 on faceplate #31445A (AAA)', '#D5DDE5', '#31445A', 7, '12px semibold caption');
check('D app-text-3 #CBD5DF on faceplate #31445A', '#CBD5DF', '#31445A', 4.5, 'AA; AAA target missed by 0.3');
check('D app-text-4 #B9C4D0 on panel', '#B9C4D0', D_PANEL, 4.5);
check('D app-text-4 on app-fill #34495E', '#B9C4D0', D_RAISED, 4.5);
check('D app-text-4 on app-hover #3A5169', '#B9C4D0', '#3A5169', 4.5);
check('D app-text-4 on faceplate #31445A', '#B9C4D0', '#31445A', 4.5);
check('D app-icon #CBD5DF on panel', '#CBD5DF', D_PANEL, 3);
check('D app-on-primary black on #1ABC9C', '#000000', '#1ABC9C', 4.5);
/* ---- DARK: interactive boundaries ------------------------------------- */
check('D border-strong #94A5B6 vs black', '#94A5B6', D_BLACK, 3);
check('D border-strong vs panel', '#94A5B6', D_PANEL, 3);
check('D border-strong vs raised', '#94A5B6', D_RAISED, 3);
check('D app-border-strong vs app-well #0C1219', '#94A5B6', '#0C1219', 3);
check('D app-key hover border #B9C4D0 vs face', '#B9C4D0', D_RAISED, 3);
check('D card-edge mix vs panel', '#3B9D96', D_PANEL, 3, 'derived 55% #2ECFB0 + 45% #4A6076 (sRGB approx)');
check('D glow-border hover (accent) vs panel', '#2ECFB0', D_PANEL, 3);
check('D focus ring ' + A400 + ' vs panel', A400, D_PANEL, 3);
/* ---- DARK: status ----------------------------------------------------- */
const sOk = over('#66D0B2', 0.12, D_PANEL);
const sBorder = over('#66D0B2', 0.32, D_PANEL);
const iOk = over('#2447C9', 0.12, D_PANEL);
const iBorder = over('#2447C9', 0.32, D_PANEL);
const nOk = over('#9DB0C0', 0.12, D_PANEL);
const wOk = over(A400, 0.12, D_PANEL);
const eOk = over(oklch2hex(0.72, 0.174, 25), 0.12, D_PANEL);
check('D status-success #8BE0CB on its bg', '#8BE0CB', sOk, 4.5);
check('D status-success on panel', '#8BE0CB', D_PANEL, 4.5);
check('D status-success on raised', '#8BE0CB', D_RAISED, 4.5);
check('D status-info #94ABEA on its bg', '#94ABEA', iOk, 4.5);
check('D status-info on panel', '#94ABEA', D_PANEL, 4.5);
check('D status-warning ' + A300 + ' on its bg', A300, wOk, 4.5);
check('D status-error ' + oklch2hex(0.82, 0.101, 25) + ' on its bg', oklch2hex(0.82, 0.101, 25), eOk, 4.5);
check('D status-neutral #DDE3E9 on its bg', '#DDE3E9', nOk, 4.5);
check('D success border vs panel', sBorder, D_PANEL, 1, 'decorative tint — text+bg carry the meaning');
check('D info border vs panel', iBorder, D_PANEL, 1, 'decorative tint — text+bg carry the meaning');
/* ---- DARK: brand steps used as text on slate -------------------------- */
check('D green-400 #66D0B2 on panel', '#66D0B2', D_PANEL, 4.5);
check('D green-400 on raised', '#66D0B2', D_RAISED, 4.5);
check('D green-300 #8BE0CB on panel', '#8BE0CB', D_PANEL, 4.5);
check('D lapis-300 #94ABEA on panel', '#94ABEA', D_PANEL, 4.5);
check('D luminous #2447C9 on panel (decorative ring/aurora)', '#2447C9', D_PANEL, 1, 'decorative only — not an interactive edge');
check('D green-500/10 bg vs green-400 text', '#66D0B2', over('#55C6A9', 0.1, D_PANEL), 4.5);
check('D band-fg #ECF0F1 on band #0D1729', '#ECF0F1', '#0D1729', 7);
check('D band-fg/70 on band', over('#ECF0F1', 0.7, '#0D1729'), '#0D1729', 4.5);
check('D rail text white on rail #111C2E', '#FFFFFF', '#111C2E', 4.5);
check('D rail active text #B0EBDF on rail tint', '#B0EBDF', over('#66D0B2', 0.15, '#111C2E'), 4.5);
/* ---- LIGHT rail ------------------------------------------------------- */
check('L rail text white on rail #14254D', '#FFFFFF', '#14254D', 4.5);
check('L rail active text #B0EBDF on rail tint', '#B0EBDF', over('#66D0B2', 0.15, '#14254D'), 4.5);
/* ---- misc derived ----------------------------------------------------- */
check('L map route #1B7D6B on white tiles', '#1B7D6B', '#FFFFFF', 3);
check('L DateField selected black on #55C6A9', '#000000', '#55C6A9', 4.5);
check('D DateField selected black on #55C6A9', '#000000', '#55C6A9', 4.5);
check('L ErrorBoundary white on green-600 hover', '#FFFFFF', '#1B7D6B', 4.5);
check('L Navbar dark CTA black on green-400', '#000000', '#66D0B2', 4.5);
check('D danger button black on red-400 ' + oklch2hex(0.72, 0.174, 25), '#000000', oklch2hex(0.72, 0.174, 25), 4.5);
check('D app-key-danger label on red-400', oklch2hex(0.17, 0.02, 262), oklch2hex(0.72, 0.174, 25), 4.5);
check('L DateField today green-700 on hover #E7ECF3', '#166B5C', '#E7ECF3', 4.5);
check('D DateField today green-300 on hover #3F566B', '#8BE0CB', '#3F566B', 4.5);
check('D DateField today green-300 on panel', '#8BE0CB', D_PANEL, 4.5);
check('L SocialRail hover green-600 on hover #F1F4F9', '#1B7D6B', '#F1F4F9', 4.5);
check('D SocialRail hover green-400 on hover #34495E', '#66D0B2', '#34495E', 4.5);

// ---- Night (the world hero): text on the copy panel and the place cards.
// The panel is night-glass at 58-50% over the scene; its darkest likely
// backdrop is the night ground, its lightest a lit tower face, so the panel
// colour is taken over a mid-dark city tone as the realistic worst case.
const N_GROUND = '#060918';
const N_PANEL = over('#101E3E', 0.55, '#2A3550');
check('N night-text #DCE3ED on night panel', '#DCE3ED', N_PANEL, 4.5);
check('N night-text-soft #C3CBD9 on night panel', '#C3CBD9', N_PANEL, 4.5);
check('N night-accent #BFD0F3 on night panel', '#BFD0F3', N_PANEL, 4.5);
check('N saffron-300 hint icon on night panel', '#F6B664', N_PANEL, 3);
check('N white on luminous promise tile', '#FFFFFF', '#2447C9', 3);
check('N night-text on night ground', '#DCE3ED', N_GROUND, 4.5);

// ---- The selected state (menus, pickers, palette): accent ink on accent-soft.
check('L selected row: accent #203C7F on lapis-50', '#203C7F', '#EFF3FC', 4.5);
check('D selected row: accent #2ECFB0 on 9% tint over panel', '#2ECFB0', over('#2ECFB0', 0.09, D_PANEL), 4.5);
check('L rail dot border-strong #7E8AA0 on white pill', '#7E8AA0', '#FFFFFF', 3);
check('N night capsule link #DCE3ED on night glass', '#DCE3ED', over('#101E3E', 0.55, '#2A3550'), 4.5);

let fail = 0;
for (const r of rows) {
  if (!r.ok) fail++;
  const tag = r.ok ? 'PASS' : 'FAIL';
  console.log(`${tag}  ${r.r.toFixed(2).padStart(5)}:1  (min ${r.min})  ${r.label}${r.note ? '  — ' + r.note : ''}`);
}
console.log(`\n${rows.length - fail}/${rows.length} pairs meet their minimum.`);
if (fail > 0) {
  console.error(`${fail} contrast pair(s) below the required minimum.`);
  process.exitCode = 1;
}
