import layout from './world-layout.json';

/**
 * The two framings of the Blender scene behind the home hero (world-scene/ at
 * the repo root), as its build script measured them.
 */
export type FrameKey = 'wide' | 'tall';

export interface FrameLayout {
  width: number;
  height: number;
  /** The camera's vertical field of view for this frame, in radians. */
  yfov: number;
  /** The emblem's screen box: the live 3D emblem renders into this region. */
  emblem: { x0: number; x1: number; y0: number; y1: number };
}

export const FRAMES = layout.frames as Record<FrameKey, FrameLayout>;
