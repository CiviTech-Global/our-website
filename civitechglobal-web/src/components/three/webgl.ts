/**
 * One WebGL capability check, shared.
 *
 * Its own module because the check must run *before* the heavy three.js
 * module is imported: the world hero calls it to decide whether to load the
 * live emblem at all, so importing it from the emblem's own module would drag
 * three into the landing bundle by the back door.
 */
export function isWebGLAvailable(): boolean {
  // No window, or no WebGL rendering context class at all (jsdom, where the
  // route tests run, and browsers so old they lack WebGL entirely): skip the
  // canvas dance — calling getContext there only logs console noise.
  if (typeof window === 'undefined' || typeof window.WebGLRenderingContext === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
