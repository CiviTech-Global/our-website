import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Briefcase,
  FolderKanban,
  HardHat,
  LayoutGrid,
  MessagesSquare,
  Rocket,
  ShieldCheck,
  Smartphone,
  Store,
} from 'lucide-react';
import layout from './world-layout.json';

/**
 * The world hero's map pins.
 *
 * The scene is rendered in Blender (world-scene/ at the repo root); its build
 * script projects every pin of the 3D city through the hero and phone cameras
 * and writes the screen positions to world-layout.json. This module pairs
 * those positions with what each pin means on the site: an interactive pin
 * opens a card that leads into one of the platform's sections, a decorative
 * pin only glows, so the city reads as busy without twenty tab stops.
 */

export type FrameKey = 'wide' | 'tall';

export interface PinPoint {
  /** Centre of the pin's bulb, as a fraction of the frame (top-left origin). */
  x: number;
  y: number;
  /** Bulb diameter, as a fraction of the frame height. */
  size: number;
  /** Distance from the camera, in scene metres: picks the parallax layer. */
  depth: number;
}

export interface FrameLayout {
  width: number;
  height: number;
  /** The camera's vertical field of view for this frame, in radians. */
  yfov: number;
  /** The emblem's screen box: the live 3D emblem renders into this region. */
  emblem: { x0: number; x1: number; y0: number; y1: number };
  pins: Record<string, PinPoint>;
}

export const FRAMES = layout.frames as Record<FrameKey, FrameLayout>;

/** Pin colours, as rendered in the scene (Blender's PIN_COLORS). */
export const PIN_COLORS = {
  orange: '#ff8a1f',
  purple: '#b04dff',
  green: '#3dff7a',
  blue: '#2f7dff',
  red: '#ff3b4e',
  gold: '#ffc23a',
  teal: '#19f0cf',
} as const;
export type PinColor = keyof typeof PIN_COLORS;

/** The sections a pin can open. The card's copy lives in `home.world.places`. */
export type PlaceKey =
  | 'market'
  | 'join'
  | 'startProject'
  | 'portfolio'
  | 'jobs'
  | 'insurance'
  | 'freelance'
  | 'consult'
  | 'books'
  | 'experts'
  | 'app';

export interface Place {
  to: string;
  icon: LucideIcon;
}

export const PLACES: Record<PlaceKey, Place> = {
  market: { to: '/marketplace', icon: Store },
  join: { to: '/marketplace/join', icon: Rocket },
  startProject: { to: '/start-project', icon: Rocket },
  portfolio: { to: '/portfolio', icon: LayoutGrid },
  jobs: { to: '/jobs', icon: Briefcase },
  insurance: { to: '/insurance', icon: ShieldCheck },
  freelance: { to: '/projects', icon: FolderKanban },
  consult: { to: '/consult', icon: MessagesSquare },
  books: { to: '/books', icon: BookOpen },
  experts: { to: '/experts', icon: HardHat },
  app: { to: '/app', icon: Smartphone },
};

export interface PinDef {
  /** Object name in the Blender scene (the key in world-layout.json). */
  id: string;
  color: PinColor;
  /** Absent for decorative pins. */
  place?: PlaceKey;
}

/**
 * Every pin of the scene. The colour is the one the scene gave it; the place
 * is chosen so that the colour, the icon and the destination agree and so
 * that no section appears twice in one frame.
 */
export const PINS: PinDef[] = [
  // The plaza, in front of the emblem: the marketplace's doors.
  { id: 'Plaza_Pin_0', color: 'orange', place: 'market' },
  { id: 'Plaza_Pin_3', color: 'gold', place: 'join' },
  { id: 'Plaza_Pin_4', color: 'blue', place: 'startProject' },
  { id: 'Plaza_Pin_5', color: 'red', place: 'portfolio' },
  { id: 'Plaza_Pin_6', color: 'purple', place: 'app' },
  { id: 'Plaza_Pin_7', color: 'teal', place: 'books' },
  // Web-only anchors on the buildings around the emblem (see world-scene/).
  { id: 'Web_Sky_L', color: 'gold', place: 'jobs' },
  { id: 'Web_Sky_R', color: 'green', place: 'insurance' },
  { id: 'Web_Col_L', color: 'red', place: 'freelance' },
  { id: 'Web_Col_R', color: 'orange', place: 'consult' },
  { id: 'Web_Crystal', color: 'teal', place: 'experts' },
  // The rest of the city's pins glow without a card.
  { id: 'Plaza_Pin_1', color: 'green' },
  { id: 'Plaza_Pin_2', color: 'purple' },
  { id: 'Shop_Engineer_pin', color: 'green' },
  { id: 'Shop_Cafe_pin', color: 'gold' },
  { id: 'Sky_Pin_0', color: 'gold' },
  { id: 'Sky_Pin_1', color: 'green' },
  { id: 'Sky_Pin_2', color: 'red' },
  { id: 'Sky_Pin_3', color: 'orange' },
  { id: 'Sky_Pin_5', color: 'blue' },
  { id: 'Sky_Pin_7', color: 'gold' },
  { id: 'Sky_Pin_8', color: 'teal' },
  { id: 'Sky_Pin_9', color: 'orange' },
  { id: 'Sky_Pin_10', color: 'blue' },
  { id: 'Sky_Pin_11', color: 'purple' },
];

/** Parallax depth bands, nearest last. Pins ride the band of the layer they stand in. */
export type Band = 'back' | 'mid' | 'front';

export function bandOf(depth: number): Band {
  if (depth > 100) return 'back';
  if (depth < 34) return 'front';
  return 'mid';
}
