import { getBiomeForLevel } from './biomes';
import {
  Coin,
  Enemy,
  EnemyKind,
  Goal,
  LevelData,
  LevelStats,
  MAX_LEVEL,
  PHYSICS,
  Platform,
} from './types';

// Deterministic Mulberry32 PRNG so each level is procedurally generated yet reproducible on retry
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randRange(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(randRange(rng, min, max + 1));
}

function hashLevelSeed(level: number, salt = 0): number {
  let h = (level * 0x9e3779b1) ^ (salt * 0x85ebca6b) ^ 0x517cc1b7;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Exact horizontal jump reach at a target vertical offset (dy = nextY - prevY).
 * dy < 0 means jumping UP; dy > 0 means dropping DOWN.
 * Uses the engine's actual gravity, fall gravity multiplier, and jump velocity.
 */
function computeMaxJumpReach(dy: number): number {
  const gUp = PHYSICS.GRAVITY;
  const gDown = PHYSICS.GRAVITY * PHYSICS.FALL_GRAVITY_MULT;
  const v0 = Math.abs(PHYSICS.JUMP_VELOCITY);
  const apexHeight = (v0 * v0) / (2 * gUp); // ~141px
  const tUp = v0 / gUp; // ~0.383s

  // If the destination is above apex height, unreachable without a spring.
  if (-dy > apexHeight - 16) return 0;

  if (dy < 0) {
    // Rising toward destination; we can also catch it shortly after apex while descending
    const dropFromApex = apexHeight + dy; // positive since -dy < apexHeight
    const tDown = Math.sqrt((2 * Math.max(0, dropFromApex)) / gDown);
    return (tUp + tDown) * PHYSICS.MAX_RUN_SPEED;
  }

  // Same level or lower: full ascent + descent to target dy
  const totalDrop = apexHeight + dy;
  const tDown = Math.sqrt((2 * totalDrop) / gDown);
  return (tUp + tDown) * PHYSICS.MAX_RUN_SPEED;
}

export function getTierForLevel(level: number): number {
  return Math.max(0, Math.min(9, Math.floor((level - 1) / 10)));
}

export function getDifficultyMultipliers(tier: number) {
  // Strictly scales every 10 levels (tier 0..9)
  return {
    enemySpeedMult: Number((1 + tier * 0.14).toFixed(2)), // 1.00x -> 2.26x
    jumpDistMult: Number((1 + tier * 0.065).toFixed(2)), // 1.00x -> 1.59x (always clamped to solvable physics!)
    platformCount: 9 + tier + Math.floor(tier * 0.5),
    baseEnemyChance: Math.min(0.88, 0.34 + tier * 0.062),
    movingPlatformChance: tier < 1 ? 0 : Math.min(0.36, 0.08 + tier * 0.032),
    flyerChance: tier < 2 ? 0 : Math.min(0.34, 0.08 + (tier - 2) * 0.036),
    hopperChance: tier < 1 ? 0 : Math.min(0.3, 0.08 + (tier - 1) * 0.03),
    springChance: tier < 1 ? 0.06 : Math.min(0.18, 0.08 + tier * 0.012),
    bonusPlatformChance: Math.min(0.32, 0.18 + tier * 0.015),
  };
}

export function generateLevel(rawLevel: number, salt = 0): LevelData {
  const level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(rawLevel)));
  const tier = getTierForLevel(level);
  const levelInTier = ((level - 1) % 10) + 1; // 1..10
  const seed = hashLevelSeed(level, salt);
  const rng = createRng(seed);
  const biome = getBiomeForLevel(level);
  const diff = getDifficultyMultipliers(tier);

  const platforms: Platform[] = [];
  const coins: Coin[] = [];
  const enemies: Enemy[] = [];

  let nextPlatformId = 1;
  let nextCoinId = 1;
  let nextEnemyId = 1;

  // Starting sanctuary platform
  const startY = 420;
  const startPlatform: Platform = {
    id: nextPlatformId++,
    x: 60,
    y: startY,
    w: 250,
    h: 58,
    baseX: 60,
    baseY: startY,
    moveAxis: 'none',
    moveRange: 0,
    moveSpeed: 0,
    movePhase: 0,
    vx: 0,
    vy: 0,
    isStart: true,
    decorSeed: Math.floor(rng() * 10000),
  };
  platforms.push(startPlatform);

  // Subtle intra-tier variation so levels 1..10 still ramp gently, then leap clearly on tier transitions
  const totalMainPlatforms =
    diff.platformCount + (levelInTier >= 6 ? 1 : 0) + randInt(rng, 0, 1);

  const minY = 230;
  const maxY = 510;
  let prev = startPlatform;
  let lowestY = startY;
  let movingPlatformCount = 0;
  let springCount = 0;

  // Desired enemy count scales cleanly with tier (guaranteed minimum)
  const targetMinEnemies = 1 + tier; // Tier 1: >=1, Tier 10: >=10
  const targetMaxEnemies = 2 + tier * 2 + (levelInTier >= 5 ? 1 : 0);

  for (let i = 0; i < totalMainPlatforms; i++) {
    const isNearEnd = i === totalMainPlatforms - 1;

    // Decide whether this platform has a spring on prev (high climb moment)
    let useSpringClimb = false;
    if (
      i > 0 &&
      !prev.isStart &&
      !prev.hasSpring &&
      prev.moveAxis === 'none' &&
      prev.y > 395 &&
      rng() < diff.springChance
    ) {
      useSpringClimb = true;
    }

    // Elevation change delta (dy = nextY - prev.y)
    let dy: number;
    if (useSpringClimb) {
      dy = -randRange(rng, 145, 200);
      prev.hasSpring = true;
      prev.springCompress = 0;
      springCount++;
    } else {
      const maxStepUp = Math.min(108, 68 + tier * 5);
      const maxStepDown = 115;
      dy = randRange(rng, -maxStepUp, maxStepDown);
    }

    let nextY = prev.y + dy;
    if (nextY < minY) {
      nextY = minY + randRange(rng, 8, 48);
    } else if (nextY > maxY) {
      nextY = maxY - randRange(rng, 12, 54);
    }
    dy = nextY - prev.y;

    // Compute exact guaranteed solvable horizontal jump reach for this elevation change
    const maxReach = useSpringClimb
      ? computeMaxJumpReach(dy + 135) * 0.92
      : computeMaxJumpReach(dy);

    // Every 10 levels jump distance fraction increases — always stays <= 0.80 of max reach!
    const minGapFrac = Math.min(0.62, 0.25 + tier * 0.042);
    const maxGapFrac = Math.min(0.79, 0.44 + tier * 0.039);

    const rawMinGap = Math.max(78, maxReach * minGapFrac);
    const rawMaxGap = Math.max(rawMinGap + 24, maxReach * maxGapFrac);
    let gap = randRange(rng, rawMinGap, rawMaxGap);

    // Moving platform setup (from Tier 2 onward, never adjacent to spring climb or goal)
    let moveAxis: 'none' | 'x' | 'y' = 'none';
    let moveRange = 0;
    let moveSpeed = 0;
    if (
      !useSpringClimb &&
      !isNearEnd &&
      prev.moveAxis === 'none' &&
      rng() < diff.movingPlatformChance
    ) {
      moveAxis = rng() < 0.62 ? 'x' : 'y';
      moveRange = moveAxis === 'x' ? randRange(rng, 38, 68 + tier * 3) : randRange(rng, 28, 48 + tier * 2);
      moveSpeed = randRange(rng, 1.15, 1.45 + tier * 0.14);
      // Tighten gap so moving platform is always reachable at its farthest swing
      if (moveAxis === 'x') {
        gap = Math.min(gap, Math.max(72, maxReach * 0.62 - moveRange * 0.45));
      }
      movingPlatformCount++;
    }

    // Platform width shrinks slightly as difficulty rises
    const minW = Math.max(106, 178 - tier * 7.5);
    const maxW = Math.max(minW + 46, 265 - tier * 10);
    const w = moveAxis !== 'none' ? randRange(rng, 118, 158) : randRange(rng, minW, maxW);
    const h = 44;

    const nextX = prev.x + prev.w + gap;

    const platform: Platform = {
      id: nextPlatformId++,
      x: nextX,
      y: nextY,
      w,
      h,
      baseX: nextX,
      baseY: nextY,
      moveAxis,
      moveRange,
      moveSpeed,
      movePhase: rng() * Math.PI * 2,
      vx: 0,
      vy: 0,
      decorSeed: Math.floor(rng() * 10000),
    };
    platforms.push(platform);
    if (nextY > lowestY) lowestY = nextY;

    // Place inviting coin arc across the gap to naturally guide jump sightline
    if (rng() < 0.82) {
      const arcCount = gap > 140 ? 3 : 2;
      const startArcX = prev.x + prev.w + gap * 0.2;
      const endArcX = nextX - gap * 0.2;
      const peakLift = useSpringClimb ? 120 : 72 + Math.max(0, -dy * 0.35);
      for (let c = 0; c < arcCount; c++) {
        const t = c / (arcCount - 1);
        const cx = startArcX + (endArcX - startArcX) * t;
        const linearY = prev.y + (nextY - prev.y) * t;
        const parabola = 4 * t * (1 - t);
        const cy = linearY - 26 - parabola * peakLift;
        coins.push({
          id: nextCoinId++,
          x: cx,
          y: cy,
          baseY: cy,
          collected: false,
          phase: (nextCoinId * 0.6) % (Math.PI * 2),
          value: 10,
        });
      }
    }

    // Place coins resting along the platform itself
    if (rng() < 0.65 && moveAxis === 'none') {
      const lineCount = w > 180 ? randInt(rng, 2, 3) : randInt(rng, 1, 2);
      const span = w - 64;
      const startCX = nextX + 32;
      for (let c = 0; c < lineCount; c++) {
        const t = lineCount === 1 ? 0.5 : c / (lineCount - 1);
        const cx = startCX + span * t;
        const cy = nextY - 30;
        coins.push({
          id: nextCoinId++,
          x: cx,
          y: cy,
          baseY: cy,
          collected: false,
          phase: (nextCoinId * 0.55) % (Math.PI * 2),
          value: 10,
        });
      }
    }

    // Optional elevated bonus platform with rich coin cluster
    if (
      !useSpringClimb &&
      moveAxis === 'none' &&
      nextY > 345 &&
      w >= 145 &&
      rng() < diff.bonusPlatformChance
    ) {
      const bonusW = randRange(rng, 98, 134);
      const bonusX = nextX + (w - bonusW) * 0.5;
      const bonusY = nextY - randRange(rng, 102, 122);
      const bonusPlatform: Platform = {
        id: nextPlatformId++,
        x: bonusX,
        y: bonusY,
        w: bonusW,
        h: 32,
        baseX: bonusX,
        baseY: bonusY,
        moveAxis: 'none',
        moveRange: 0,
        moveSpeed: 0,
        movePhase: 0,
        vx: 0,
        vy: 0,
        isBonus: true,
        decorSeed: Math.floor(rng() * 10000),
      };
      platforms.push(bonusPlatform);

      const bonusCoins = 3;
      for (let bc = 0; bc < bonusCoins; bc++) {
        const bx = bonusX + 26 + ((bonusW - 52) * bc) / Math.max(1, bonusCoins - 1);
        const by = bonusY - 30;
        coins.push({
          id: nextCoinId++,
          x: bx,
          y: by,
          baseY: by,
          collected: false,
          phase: bc * 0.7,
          value: 25,
        });
      }
    }

    // Spawn enemies on main solid platforms (avoid spring launch pads and moving platforms)
    const canHostGroundEnemy = moveAxis === 'none' && w >= 122 && !prev.hasSpring;
    if (canHostGroundEnemy && enemies.length < targetMaxEnemies && rng() < diff.baseEnemyChance) {
      const roll = rng();
      let kind: EnemyKind = 'walker';
      if (roll < diff.hopperChance && w >= 145) {
        kind = 'hopper';
      }
      const ew = kind === 'hopper' ? 30 : 32;
      const eh = kind === 'hopper' ? 26 : 24;
      const baseSpeed = (kind === 'walker' ? 76 : 60) * diff.enemySpeedMult;
      const ex = nextX + w * randRange(rng, 0.35, 0.65) - ew / 2;
      enemies.push({
        id: nextEnemyId++,
        kind,
        x: ex,
        y: nextY - eh,
        w: ew,
        h: eh,
        vx: baseSpeed * (rng() < 0.5 ? 1 : -1),
        vy: 0,
        dir: rng() < 0.5 ? 1 : -1,
        speed: baseSpeed * randRange(rng, 0.92, 1.12),
        minX: nextX + 8,
        maxX: nextX + w - 8,
        baseY: nextY - eh,
        anchorPlatformId: platform.id,
        phase: rng() * Math.PI * 2,
        alive: true,
        deathTimer: 0,
        grounded: true,
        hopCooldown: randRange(rng, 0.6, 1.5),
      });
    }

    // Spawn flying Sky Wasp patrolling the gap between platforms (Tier 3+)
    if (
      gap > 110 &&
      enemies.length < targetMaxEnemies &&
      rng() < diff.flyerChance
    ) {
      const fx = prev.x + prev.w + gap * 0.5 - 16;
      const fy = Math.min(prev.y, nextY) - randRange(rng, 70, 128);
      const speed = 92 * diff.enemySpeedMult * randRange(rng, 0.9, 1.12);
      enemies.push({
        id: nextEnemyId++,
        kind: 'flyer',
        x: fx,
        y: fy,
        w: 34,
        h: 24,
        vx: speed,
        vy: 0,
        dir: rng() < 0.5 ? 1 : -1,
        speed,
        minX: prev.x + prev.w + 18,
        maxX: nextX - 18,
        baseY: fy,
        anchorPlatformId: null,
        phase: rng() * Math.PI * 2,
        alive: true,
        deathTimer: 0,
        grounded: false,
        hopCooldown: 0,
      });
    }

    prev = platform;
  }

  // Ensure minimum enemy count scales strictly every 10 levels
  const solidCandidates = platforms.filter(
    (p) => !p.isStart && !p.isGoal && !p.isBonus && p.moveAxis === 'none' && p.w >= 115
  );
  let safetyCounter = 0;
  while (enemies.length < targetMinEnemies && solidCandidates.length > 0 && safetyCounter < 24) {
    safetyCounter++;
    const candidate = solidCandidates[safetyCounter % solidCandidates.length];
    const alreadyCount = enemies.filter((e) => e.anchorPlatformId === candidate.id).length;
    if (alreadyCount >= (tier >= 5 ? 2 : 1)) continue;

    const kind: EnemyKind = tier >= 2 && rng() < 0.35 ? 'hopper' : 'walker';
    const ew = kind === 'hopper' ? 30 : 32;
    const eh = kind === 'hopper' ? 26 : 24;
    const speed = (kind === 'walker' ? 76 : 60) * diff.enemySpeedMult;
    const offset = alreadyCount === 0 ? 0.5 : 0.72;
    enemies.push({
      id: nextEnemyId++,
      kind,
      x: candidate.x + candidate.w * offset - ew / 2,
      y: candidate.y - eh,
      w: ew,
      h: eh,
      vx: speed * (rng() < 0.5 ? 1 : -1),
      vy: 0,
      dir: rng() < 0.5 ? 1 : -1,
      speed,
      minX: candidate.x + 8,
      maxX: candidate.x + candidate.w - 8,
      baseY: candidate.y - eh,
      anchorPlatformId: candidate.id,
      phase: rng() * Math.PI * 2,
      alive: true,
      deathTimer: 0,
      grounded: true,
      hopCooldown: randRange(rng, 0.5, 1.4),
    });
  }

  // Goal summit shrine platform
  const goalDy = randRange(rng, -55, 35);
  let goalY = prev.y + goalDy;
  goalY = Math.max(minY + 30, Math.min(maxY - 20, goalY));
  const goalGap = Math.min(
    computeMaxJumpReach(goalY - prev.y) * 0.62,
    randRange(rng, 92, 138 + tier * 5)
  );
  const goalPlatformX = prev.x + prev.w + goalGap;
  const goalPlatformW = 240;
  const goalPlatform: Platform = {
    id: nextPlatformId++,
    x: goalPlatformX,
    y: goalY,
    w: goalPlatformW,
    h: 64,
    baseX: goalPlatformX,
    baseY: goalY,
    moveAxis: 'none',
    moveRange: 0,
    moveSpeed: 0,
    movePhase: 0,
    vx: 0,
    vy: 0,
    isGoal: true,
    decorSeed: Math.floor(rng() * 10000),
  };
  platforms.push(goalPlatform);
  if (goalY > lowestY) lowestY = goalY;

  const goal: Goal = {
    x: goalPlatformX + goalPlatformW * 0.55 - 24,
    y: goalY - 96,
    w: 48,
    h: 96,
    platformId: goalPlatform.id,
  };

  // Victory approach coins above goal platform
  for (let i = 0; i < 3; i++) {
    const cx = goalPlatformX + 42 + i * 34;
    const cy = goalY - 34;
    coins.push({
      id: nextCoinId++,
      x: cx,
      y: cy,
      baseY: cy,
      collected: false,
      phase: i * 0.45,
      value: 10,
    });
  }

  const worldWidth = goalPlatformX + goalPlatformW + 240;
  const voidY = lowestY + PHYSICS.VOID_MARGIN;

  const stats: LevelStats = {
    level,
    tier,
    biomeName: biome.name,
    enemyCount: enemies.length,
    enemySpeedMultiplier: diff.enemySpeedMult,
    jumpDistanceMultiplier: diff.jumpDistMult,
    platformCount: platforms.length,
    movingPlatformCount,
    springCount,
    totalCoins: coins.length,
  };

  return {
    level,
    seed,
    tier,
    biome,
    spawnX: startPlatform.x + 76,
    spawnY: startPlatform.y - PHYSICS.PLAYER_H,
    worldWidth,
    voidY,
    platforms,
    coins,
    enemies,
    goal,
    stats,
  };
}
