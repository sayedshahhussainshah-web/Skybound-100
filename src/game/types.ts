export const MAX_LEVEL = 100;

export const PHYSICS = {
  GRAVITY: 1920,
  FALL_GRAVITY_MULT: 1.24,
  JUMP_VELOCITY: -735,
  SPRING_VELOCITY: -1020,
  JUMP_CUT_MULT: 0.48,
  MAX_RUN_SPEED: 340,
  GROUND_ACCEL: 2700,
  GROUND_DECEL: 3200,
  AIR_ACCEL: 2050,
  AIR_DECEL: 820,
  MAX_FALL_SPEED: 980,
  COYOTE_TIME: 0.115,
  JUMP_BUFFER_TIME: 0.125,
  PLAYER_W: 28,
  PLAYER_H: 40,
  INVULN_TIME: 1.35,
  START_LIVES: 3,
  VOID_MARGIN: 320,
} as const;

export type GamePhase =
  | 'TITLE'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_CLEAR'
  | 'GAME_OVER'
  | 'VICTORY';

export type EnemyKind = 'walker' | 'hopper' | 'flyer';

export interface BiomePalette {
  tierIndex: number;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  isNight: boolean;
  cloudColor: string;
  farMountain: string;
  midMountain: string;
  nearHill: string;
  platformBody: string;
  platformShade: string;
  platformCap: string;
  platformCapHighlight: string;
  platformEdge: string;
  accent: string;
  coinFill: string;
  coinRim: string;
  hudSurface: string;
  hudText: string;
  hudMuted: string;
  hudBorder: string;
  weather: 'none' | 'dust' | 'leaves' | 'snow' | 'embers' | 'rain' | 'stars';
}

export interface Platform {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  moveAxis: 'none' | 'x' | 'y';
  moveRange: number;
  moveSpeed: number;
  movePhase: number;
  vx: number;
  vy: number;
  isStart?: boolean;
  isGoal?: boolean;
  isBonus?: boolean;
  hasSpring?: boolean;
  springCompress?: number;
  decorSeed: number;
}

export interface Coin {
  id: number;
  x: number;
  y: number;
  baseY: number;
  collected: boolean;
  phase: number;
  value: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  dir: 1 | -1;
  speed: number;
  minX: number;
  maxX: number;
  baseY: number;
  anchorPlatformId: number | null;
  phase: number;
  alive: boolean;
  deathTimer: number;
  grounded: boolean;
  hopCooldown: number;
}

export interface Goal {
  x: number;
  y: number;
  w: number;
  h: number;
  platformId: number;
}

export interface LevelStats {
  level: number;
  tier: number;
  biomeName: string;
  enemyCount: number;
  enemySpeedMultiplier: number;
  jumpDistanceMultiplier: number;
  platformCount: number;
  movingPlatformCount: number;
  springCount: number;
  totalCoins: number;
}

export interface LevelData {
  level: number;
  seed: number;
  tier: number; // 0..9
  biome: BiomePalette;
  spawnX: number;
  spawnY: number;
  worldWidth: number;
  voidY: number;
  platforms: Platform[];
  coins: Coin[];
  enemies: Enemy[];
  goal: Goal;
  stats: LevelStats;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'circle' | 'square' | 'spark' | 'confetti';
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  level: number;
  tier: number;
  biomeName: string;
  isNewTier: boolean;
  coinsCollected: number;
  coinsTotal: number;
  totalCoinsSaved: number;
  score: number;
  lives: number;
  maxLives: number;
  levelTime: number;
  progress: number; // 0..1
  enemiesDefeated: number;
  enemiesTotal: number;
  enemySpeedLabel: string;
  jumpStretchLabel: string;
  highestUnlockedLevel: number;
  completedCount: number;
  muted: boolean;
  seed: number;
  tierIsDark: boolean;
  lastDeathReason: 'enemy' | 'fall' | null;
}

export interface SaveData {
  currentLevel: number;
  highestUnlockedLevel: number;
  totalCoins: number;
  totalScore: number;
  completedLevels: Record<number, { bestCoins: number; totalCoins: number; bestTime: number }>;
  muted: boolean;
}
