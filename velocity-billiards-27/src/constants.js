/** Championship snooker table, ball, camera, and theme constants for VB27. */

export const TABLE_W = 5.05;
export const TABLE_L = 10.10;
export const R = 0.118;
export const R0 = 0.152;
export const RS = R / R0;
export const HALF_W = TABLE_W / 2;
export const HALF_L = TABLE_L / 2;
export const BAULK_Z = HALF_L - TABLE_L / 5;
export const D_R = TABLE_W * (292 / 1778);

export const RAIL_INSET = 0.048 * RS;
export const CUSHION_CENTER = 0.055 * RS;
export const CUSHION_THICK = 0.11 * RS;
export const CUSHION_NOSE_R = 0.03 * RS;
export const CUSHION_NOSE_SHIFT = 0.42;
export const CUSHION_INNER_INSET = CUSHION_CENTER + CUSHION_THICK * CUSHION_NOSE_SHIFT + CUSHION_NOSE_R;
export const CUSHION_BODY_H = 0.092 * RS;
export const CUSHION_BODY_Y = 0.118 * RS;
export const CUSHION_NOSE_Y = R;
export const RAIL_TOP_Y = 0.295 * RS;
export const RAIL_OUTER = 0.42;
export const CORNER_GAP = 0.46 * RS;
export const MIDDLE_GAP = 0.34 * RS;
export const FLOOR_Y = -1.24;

export const BALL_MASS = 1.18;
export const COLOR_ORDER = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];
export const COLOUR_VALUE = { yellow: 2, green: 3, brown: 4, blue: 5, pink: 6, black: 7 };
export const COLOUR_NAME = { yellow: 'YELLOW', green: 'GREEN', brown: 'BROWN', blue: 'BLUE', pink: 'PINK', black: 'BLACK' };
export const BALL_HEX = {
  cue: 0xf7f1e4,
  yellow: 0xf0c418,
  green: 0x0a7a34,
  brown: 0x7a3814,
  blue: 0x0a3f8c,
  pink: 0xe45a8c,
  black: 0x08080a,
  red: 0xc4121c,
};

export const G = 9.81;
export const A_ROLL = 0.54;
export const A_SLIDE = 2.40;
export const SLIP_EPS = 0.028;
export const STOP_SPEED = 0.018;
export const E_BALL = 0.965;
export const E_RAIL = 0.83;
export const V_MIN = 0.8;
export const V_MAX = 16.5;
export const POWER_EXP = 1.85;
export const STRIKE_MS = 118;
export const FOLLOW_MS = 92;
export const SPIN_RIM = 0.72;

export const ELEV_MIN = 18 * Math.PI / 180;
export const ELEV_MAX = 78 * Math.PI / 180;
export const CUE_LEN = 2.04;
export const CUE_PITCH_MIN = 0.042;
export const CUE_PITCH_MAX = 0.16;
export const CUE_TIP_R = 0.018 * RS;
export const CUE_SHAFT_TIP_R = 0.018 * RS;
export const CUE_SHAFT_BUTT_R = 0.046 * RS;
export const CUE_SPLICE_R = 0.050 * RS;
export const CUE_BUTT_R = 0.062 * RS;
export const TOP_ELEV = 82 * Math.PI / 180;
export const AIM_Y = R;
export const RIBBON_Y = 0.0068;
export const FILL_TARGET = 0.82;
export const FILL_MIN = 0.75;
export const FILL_MAX = 0.88;

export const POCKETS = [
  { id: 'c0', x: -HALF_W, z: -HALF_L, jaw: 0.54 * RS, drop: 0.255 * RS, corner: true, wellR: 0.228 * RS },
  { id: 'c1', x: HALF_W, z: -HALF_L, jaw: 0.54 * RS, drop: 0.255 * RS, corner: true, wellR: 0.228 * RS },
  { id: 'c2', x: -HALF_W, z: HALF_L, jaw: 0.54 * RS, drop: 0.255 * RS, corner: true, wellR: 0.228 * RS },
  { id: 'c3', x: HALF_W, z: HALF_L, jaw: 0.54 * RS, drop: 0.255 * RS, corner: true, wellR: 0.228 * RS },
  { id: 'm0', x: -HALF_W, z: 0, jaw: 0.40 * RS, drop: 0.198 * RS, corner: false, wellR: 0.188 * RS },
  { id: 'm1', x: HALF_W, z: 0, jaw: 0.40 * RS, drop: 0.198 * RS, corner: false, wellR: 0.188 * RS },
];

export const CLOTHS = {
  emerald: {
    name: 'Emerald', cloth: '#117a3b', dark: '#0a4e26', nap: '#7fe078', cushion: 0x128044,
    wood: 0x6e2c16, woodDark: 0x3d1508,
  },
  sapphire: {
    name: 'Sapphire', cloth: '#1a4f78', dark: '#0e314c', nap: '#9ee0ea', cushion: 0x164868,
    wood: 0x5a4034, woodDark: 0x2c1c18,
  },
  amethyst: {
    name: 'Amethyst', cloth: '#4a2868', dark: '#2c1642', nap: '#e0c4f0', cushion: 0x3e2258,
    wood: 0x5a3a48, woodDark: 0x2a1824,
  },
  burgundy: {
    name: 'Burgundy', cloth: '#6a2438', dark: '#431624', nap: '#f0d8b8', cushion: 0x5a1e30,
    wood: 0x7a4030, woodDark: 0x3a1c18,
  },
  forest: {
    name: 'Forest', cloth: '#0c4a32', dark: '#07281c', nap: '#c8e8a8', cushion: 0x0e5a3c,
    wood: 0x5a3018, woodDark: 0x2e180c,
  },
  slate: {
    name: 'Slate', cloth: '#2a3038', dark: '#161a20', nap: '#d0d8ea', cushion: 0x222830,
    wood: 0x3a3230, woodDark: 0x1c1816,
  },
};

export const CUES = {
  ash: {
    name: 'Classic Ash',
    butt: 0x1a120e, splice: 0x1a1410, shaft: 0xe8d2a8, ferrule: 0xd4b072, tip: 0x3a78c4, ring: 0xc4a46a,
    metal: 0.10, rough: 0.18, iridescence: 0.08, iridescenceIOR: 1.3, clearcoat: 0.90,
  },
  ebony: {
    name: 'Studio Ebony',
    butt: 0x121014, splice: 0x2a2420, shaft: 0xd8c8a4, ferrule: 0xc8b070, tip: 0x2a6aaa, ring: 0xb8a060,
    metal: 0.18, rough: 0.16, iridescence: 0.12, iridescenceIOR: 1.32, clearcoat: 0.92,
  },
  maple: {
    name: 'Honey Maple',
    butt: 0x8a5a28, splice: 0xc48a40, shaft: 0xe8c888, ferrule: 0xd4a050, tip: 0x3a78c4, ring: 0xc49040,
    metal: 0.22, rough: 0.16, iridescence: 0.28, iridescenceIOR: 1.34, clearcoat: 0.88,
  },
  rosewood: {
    name: 'Rosewood',
    butt: 0x5a2018, splice: 0x8a4030, shaft: 0xe0c8a0, ferrule: 0xc87850, tip: 0x8a4050, ring: 0xc07050,
    metal: 0.20, rough: 0.18, iridescence: 0.22, iridescenceIOR: 1.33, clearcoat: 0.86,
  },
  ivory: {
    name: 'Ivory Pearl',
    butt: 0xf2e6d4, splice: 0xe8d090, shaft: 0xf4ead8, ferrule: 0xf0d48a, tip: 0x6aa8d8, ring: 0xe8c878,
    metal: 0.22, rough: 0.12, iridescence: 0.72, iridescenceIOR: 1.42, clearcoat: 0.96,
  },
  carbon: {
    name: 'Carbon Night',
    butt: 0x121418, splice: 0x3a4048, shaft: 0x2a3038, ferrule: 0xa8b0b8, tip: 0x4a88c0, ring: 0x889098,
    metal: 0.48, rough: 0.22, iridescence: 0.40, iridescenceIOR: 1.38, clearcoat: 0.72,
  },
};

export const AUDIO_URLS = {
  ball_clack: './audio/ball_clack.mp3',
  ball_clack_2: './audio/ball_clack_2.mp3',
  cue_hit: './audio/cue_hit.mp3',
  cushion_thud: './audio/cushion_thud.mp3',
  pocket_drop_1: './audio/pocket_drop_1.mp3',
  pocket_drop_2: './audio/pocket_drop_2.mp3',
  pocket_drop_3: './audio/pocket_drop_3.mp3',
};

export const MODES = {
  practice: { id: 'practice', label: 'Practice', duel: false, cpu: false, twoP: false },
  cpu: { id: 'cpu', label: 'VS CPU', duel: true, cpu: true, twoP: false },
  pass: { id: 'pass', label: 'Pass & Play', duel: true, cpu: false, twoP: true },
};

export function limX() {
  return HALF_W - CUSHION_INNER_INSET - R;
}
export function limZ() {
  return HALF_L - CUSHION_INNER_INSET - R;
}

export function forceRatio(power) {
  const p = Math.max(0, Math.min(1, power || 0));
  return Math.pow(p, POWER_EXP);
}

export function shotSpeed(power) {
  return V_MIN + (V_MAX - V_MIN) * forceRatio(power);
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function wrapAngle(a) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}
