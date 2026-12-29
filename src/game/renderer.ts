import {
  BiomePalette,
  Coin,
  Enemy,
  FloatingText,
  Goal,
  LevelData,
  Particle,
  Platform,
} from './types';

export interface PlayerVisualState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  scaleX: number;
  scaleY: number;
  runCycle: number;
  invulnTimer: number;
  blinkTimer: number;
  scarfPoints: Array<{ x: number; y: number }>;
}

export interface RenderContextState {
  level: LevelData;
  player: PlayerVisualState;
  particles: Particle[];
  floatingTexts: FloatingText[];
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  time: number;
  width: number;
  height: number;
}

interface Cloud {
  x: number;
  yFrac: number;
  w: number;
  h: number;
  speed: number;
  alpha: number;
}

const CLOUDS: Cloud[] = [
  { x: 0.08, yFrac: 0.14, w: 170, h: 42, speed: 12, alpha: 0.9 },
  { x: 0.34, yFrac: 0.24, w: 220, h: 52, speed: 9, alpha: 0.78 },
  { x: 0.62, yFrac: 0.12, w: 145, h: 36, speed: 15, alpha: 0.85 },
  { x: 0.86, yFrac: 0.29, w: 195, h: 46, speed: 11, alpha: 0.72 },
  { x: 1.18, yFrac: 0.19, w: 165, h: 40, speed: 13, alpha: 0.8 },
];

const STARS = Array.from({ length: 65 }, (_, i) => ({
  x: ((i * 197.3) % 100) / 100,
  y: ((i * 89.7) % 62) / 100,
  r: (i % 3 === 0 ? 1.8 : 1.1),
  twinkleOffset: i * 1.13,
}));

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: RenderContextState
): void {
  const { width, height, level, time, cameraX, cameraY, shakeX, shakeY } = state;
  const biome = level.biome;

  ctx.save();

  // 1. Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.56, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Night stars
  if (biome.isNight || biome.weather === 'stars') {
    const starAlphaBase = biome.weather === 'stars' ? 0.9 : 0.45;
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i];
      const sx = ((s.x * width - cameraX * 0.025) % width + width) % width;
      const sy = s.y * height;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2.1 + s.twinkleOffset);
      ctx.globalAlpha = starAlphaBase * twinkle;
      ctx.fillStyle = i % 7 === 0 ? '#FDE68A' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 3. Sun / Moon disc + soft atmospheric halo
  const sunX = width * 0.78 - (cameraX * 0.015) % (width * 0.25);
  const sunY = height * 0.22;
  const glowGrad = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 175);
  glowGrad.addColorStop(0, biome.sunGlow);
  glowGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 175, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = biome.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 38, 0, Math.PI * 2);
  ctx.fill();

  // 4. Drifting clouds
  drawClouds(ctx, biome, width, height, cameraX, time);

  // 5. Parallax mountains & hills
  drawMountainRange(ctx, width, height, cameraX * 0.08, height * 0.74, 145, 290, biome.farMountain, 1.3);
  drawMountainRange(ctx, width, height, cameraX * 0.16, height * 0.81, 108, 220, biome.midMountain, 2.7);
  drawMountainRange(ctx, width, height, cameraX * 0.28, height * 0.89, 72, 165, biome.nearHill, 4.1);

  // 6. Subtle bottom atmospheric mist
  const mistGrad = ctx.createLinearGradient(0, height * 0.72, 0, height);
  mistGrad.addColorStop(0, 'rgba(255,255,255,0)');
  mistGrad.addColorStop(1, biome.isNight ? 'rgba(10,14,26,0.28)' : 'rgba(255,255,255,0.22)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, height * 0.72, width, height * 0.28);

  // 7. World space transform
  ctx.save();
  ctx.translate(
    Math.round(-cameraX + shakeX),
    Math.round(-cameraY + shakeY)
  );

  // Moving platform track guides
  for (let i = 0; i < level.platforms.length; i++) {
    const p = level.platforms[i];
    if (p.moveAxis === 'none') continue;
    drawMovingTrack(ctx, p, biome);
  }

  // Platforms
  for (let i = 0; i < level.platforms.length; i++) {
    const p = level.platforms[i];
    if (p.x + p.w < cameraX - 100 || p.x > cameraX + width + 100) continue;
    drawPlatform(ctx, p, biome, time);
  }

  // Goal summit gate / pennant
  drawGoal(ctx, level.goal, biome, time);

  // Coins
  for (let i = 0; i < level.coins.length; i++) {
    const c = level.coins[i];
    if (c.collected) continue;
    if (c.x < cameraX - 60 || c.x > cameraX + width + 60) continue;
    drawCoin(ctx, c, biome, time);
  }

  // Enemies
  for (let i = 0; i < level.enemies.length; i++) {
    const e = level.enemies[i];
    if (!e.alive && e.deathTimer <= 0) continue;
    if (e.x + e.w < cameraX - 80 || e.x > cameraX + width + 80) continue;
    drawEnemy(ctx, e, biome, time);
  }

  // Player
  drawPlayer(ctx, state.player, biome, time);

  // Particles
  drawParticles(ctx, state.particles);

  // Floating score/feedback popups
  drawFloatingTexts(ctx, state.floatingTexts);

  ctx.restore();

  // 8. Ambient foreground weather
  if (biome.weather !== 'none') {
    drawWeather(ctx, biome, width, height, time);
  }

  ctx.restore();
}

function drawClouds(
  ctx: CanvasRenderingContext2D,
  biome: BiomePalette,
  width: number,
  height: number,
  cameraX: number,
  time: number
) {
  ctx.fillStyle = biome.cloudColor;
  const wrapW = width + 420;
  for (const c of CLOUDS) {
    const rawX = c.x * width + time * c.speed - cameraX * 0.05;
    const x = (((rawX % wrapW) + wrapW) % wrapW) - 210;
    const y = c.yFrac * height;
    ctx.globalAlpha = c.alpha;

    ctx.beginPath();
    ctx.roundRect(x, y, c.w, c.h * 0.62, c.h * 0.35);
    ctx.arc(x + c.w * 0.28, y + c.h * 0.08, c.h * 0.44, 0, Math.PI * 2);
    ctx.arc(x + c.w * 0.56, y - c.h * 0.06, c.h * 0.54, 0, Math.PI * 2);
    ctx.arc(x + c.w * 0.78, y + c.h * 0.14, c.h * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMountainRange(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  offsetX: number,
  baseY: number,
  amp: number,
  segW: number,
  color: string,
  phase: number
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, height);
  const steps = Math.ceil(width / 28) + 2;
  for (let i = 0; i <= steps; i++) {
    const sx = i * 28;
    const wx = sx + offsetX;
    const ridge =
      Math.sin(wx / segW + phase) * 0.58 +
      Math.sin(wx / (segW * 0.47) + phase * 2.1) * 0.28 +
      Math.cos(wx / (segW * 1.9) - phase) * 0.14;
    const sy = baseY - (ridge * 0.5 + 0.5) * amp;
    ctx.lineTo(sx, sy);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
}

function drawMovingTrack(
  ctx: CanvasRenderingContext2D,
  p: Platform,
  biome: BiomePalette
) {
  ctx.save();
  ctx.strokeStyle = biome.isNight ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.2)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  if (p.moveAxis === 'x') {
    const cy = p.baseY + p.h * 0.5;
    ctx.moveTo(p.baseX - p.moveRange + p.w * 0.5, cy);
    ctx.lineTo(p.baseX + p.moveRange + p.w * 0.5, cy);
  } else {
    const cx = p.baseX + p.w * 0.5;
    ctx.moveTo(cx, p.baseY - p.moveRange + p.h * 0.5);
    ctx.lineTo(cx, p.baseY + p.moveRange + p.h * 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPlatform(
  ctx: CanvasRenderingContext2D,
  p: Platform,
  biome: BiomePalette,
  time: number
) {
  const { x, y, w, h } = p;

  // Soft drop shadow beneath floating island
  ctx.fillStyle = biome.isNight ? 'rgba(0,0,0,0.28)' : 'rgba(15,23,42,0.14)';
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 10, w - 8, h, 10);
  ctx.fill();

  // Main rock body
  ctx.fillStyle = biome.platformBody;
  ctx.beginPath();
  ctx.roundRect(x, y + 6, w, h - 4, 9);
  ctx.fill();

  // Lower beveled shade
  ctx.fillStyle = biome.platformShade;
  ctx.beginPath();
  ctx.roundRect(x, y + h * 0.58, w, h * 0.42 + 2, [0, 0, 9, 9]);
  ctx.fill();

  // Deterministic rock facets for tactile texture
  const facetCount = Math.max(2, Math.floor(w / 56));
  ctx.fillStyle = biome.isNight ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
  for (let i = 0; i < facetCount; i++) {
    const fx = x + 14 + ((p.decorSeed + i * 37) % Math.max(12, Math.floor(w - 36)));
    const fy = y + 18 + (i % 2) * 10;
    const fw = 16 + ((p.decorSeed + i * 13) % 14);
    ctx.beginPath();
    ctx.roundRect(fx, fy, fw, 7, 3);
    ctx.fill();
  }

  // Top surface cap (grass/sandstone/snow/copper/gold)
  ctx.fillStyle = p.isBonus ? '#D97706' : biome.platformCap;
  ctx.beginPath();
  ctx.roundRect(x - 3, y, w + 6, 15, [8, 8, 5, 5]);
  ctx.fill();

  // Crisp top highlight bevel
  ctx.fillStyle = p.isBonus ? '#FCD34D' : biome.platformCapHighlight;
  ctx.beginPath();
  ctx.roundRect(x - 1, y + 1, w + 2, 5, [6, 6, 2, 2]);
  ctx.fill();

  // Bottom lip of cap for crisp edge contrast
  ctx.fillStyle = p.isBonus ? '#92400E' : biome.platformEdge;
  ctx.fillRect(x, y + 13, w, 3);

  // Moving platform side rivet indicator
  if (p.moveAxis !== 'none') {
    ctx.fillStyle = biome.coinFill;
    ctx.beginPath();
    ctx.arc(x + 12, y + h * 0.54, 3.2, 0, Math.PI * 2);
    ctx.arc(x + w - 12, y + h * 0.54, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spring bounce pad on top if present
  if (p.hasSpring) {
    const sx = x + w * 0.5 - 20;
    const compress = p.springCompress ? p.springCompress : 0;
    const springH = 14 - compress * 7;
    const sy = y - springH;

    // Coils
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx + 8, y);
    ctx.lineTo(sx + 32, y - springH * 0.35);
    ctx.lineTo(sx + 10, y - springH * 0.7);
    ctx.lineTo(sx + 30, sy + 2);
    ctx.stroke();

    // Red/Amber bounce cap
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(sx, sy - 6, 40, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#FCA5A5';
    ctx.fillRect(sx + 4, sy - 5, 32, 2.5);
  }

  // Tiny subtle decorative grass tuft / lantern on start/goal platforms
  if (p.isStart) {
    // Small stone milepost marker
    const mx = x + 30;
    ctx.fillStyle = biome.platformShade;
    ctx.fillRect(mx - 3, y - 24, 6, 24);
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(mx + 3, y - 22);
    ctx.lineTo(mx + 18, y - 16);
    ctx.lineTo(mx + 3, y - 10);
    ctx.closePath();
    ctx.fill();
  } else if (!p.isGoal && !p.isBonus && p.moveAxis === 'none' && !biome.isNight && w > 140) {
    const tuftX = x + 18 + (p.decorSeed % Math.floor(w - 36));
    const sway = Math.sin(time * 2.2 + p.decorSeed) * 1.6;
    ctx.strokeStyle = biome.platformCapHighlight;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tuftX, y + 1);
    ctx.lineTo(tuftX - 4 + sway, y - 8);
    ctx.moveTo(tuftX, y + 1);
    ctx.lineTo(tuftX + 3 + sway, y - 10);
    ctx.stroke();
  }
}

function drawGoal(
  ctx: CanvasRenderingContext2D,
  goal: Goal,
  biome: BiomePalette,
  time: number
) {
  const cx = goal.x + goal.w * 0.5;
  const baseY = goal.y + goal.h;

  // Soft vertical beacon aura so the goal reads from afar
  const auraGrad = ctx.createRadialGradient(cx, baseY - 54, 12, cx, baseY - 54, 92);
  auraGrad.addColorStop(0, biome.isNight ? 'rgba(253, 224, 71, 0.36)' : 'rgba(16, 185, 129, 0.28)');
  auraGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(cx, baseY - 54, 92, 0, Math.PI * 2);
  ctx.fill();

  // Pedestal base
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(cx - 24, baseY - 12, 48, 12, [4, 4, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#64748B';
  ctx.fillRect(cx - 20, baseY - 10, 40, 3);

  // Flagpole
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(cx - 3.5, goal.y, 7, goal.h - 10);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(cx + 0.5, goal.y, 3, goal.h - 10);

  // Finial orb
  ctx.fillStyle = '#FBBF24';
  ctx.beginPath();
  ctx.arc(cx, goal.y - 2, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.arc(cx - 2, goal.y - 4, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Waving pennant flag
  const wave1 = Math.sin(time * 5.2) * 5;
  const wave2 = Math.sin(time * 5.2 + 1.4) * 7;
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.moveTo(cx + 3, goal.y + 8);
  ctx.quadraticCurveTo(cx + 26, goal.y + 10 + wave1, cx + 50, goal.y + 20 + wave2);
  ctx.quadraticCurveTo(cx + 26, goal.y + 34 + wave1 * 0.7, cx + 3, goal.y + 42);
  ctx.closePath();
  ctx.fill();

  // Gold chevron emblem on flag
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx + 15, goal.y + 19);
  ctx.lineTo(cx + 24, goal.y + 24 + wave1 * 0.35);
  ctx.lineTo(cx + 15, goal.y + 30);
  ctx.stroke();
}

function drawCoin(
  ctx: CanvasRenderingContext2D,
  coin: Coin,
  biome: BiomePalette,
  time: number
) {
  const spin = Math.cos(time * 3.8 + coin.phase);
  const scaleX = Math.max(0.24, Math.abs(spin));
  const isBonus = coin.value >= 25;
  const r = isBonus ? 13 : 11;

  ctx.save();
  ctx.translate(coin.x, coin.y);

  // Outer glow for bonus coins
  if (isBonus) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.scale(scaleX, 1);

  // Coin rim
  ctx.fillStyle = isBonus ? '#B45309' : biome.coinRim;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Coin face
  ctx.fillStyle = isBonus ? '#FEF08A' : biome.coinFill;
  ctx.beginPath();
  ctx.arc(0, 0, r - 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Inner embossed slot / diamond
  ctx.fillStyle = isBonus ? '#D97706' : biome.coinRim;
  if (isBonus) {
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, 5);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(-1.5, -5, 3, 10);
  }

  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  _biome: BiomePalette,
  time: number
) {
  ctx.save();
  const cx = e.x + e.w * 0.5;
  const cy = e.y + e.h * 0.5;
  ctx.translate(cx, cy);

  if (!e.alive) {
    const t = Math.max(0, e.deathTimer / 0.25);
    ctx.scale(1 + (1 - t) * 0.45, Math.max(0.15, t * 0.35));
    ctx.globalAlpha = t;
  }

  if (e.kind === 'walker') {
    // Ground shadow
    if (e.alive) {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(0, e.h * 0.5, e.w * 0.46, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const legSwing = Math.sin(time * 16 + e.phase) * 3.5;
    ctx.strokeStyle = '#1E1B4B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-8, e.h * 0.28);
    ctx.lineTo(-10 + legSwing, e.h * 0.5);
    ctx.moveTo(0, e.h * 0.28);
    ctx.lineTo(-legSwing * 0.6, e.h * 0.5);
    ctx.moveTo(8, e.h * 0.28);
    ctx.lineTo(10 + legSwing, e.h * 0.5);
    ctx.stroke();

    // Carapace dome
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, 4, e.w * 0.48, Math.PI, 0, false);
    ctx.lineTo(e.w * 0.48, e.h * 0.38);
    ctx.lineTo(-e.w * 0.48, e.h * 0.38);
    ctx.closePath();
    ctx.fill();

    // Dark belly stripe
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(-e.w * 0.48, 3, e.w * 0.96, 6, 3);
    ctx.fill();

    // Shell highlight & spots
    ctx.fillStyle = '#FCA5A5';
    ctx.beginPath();
    ctx.ellipse(-5, -5, 4.5, 2.5, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Eyes facing direction
    const ex = e.dir * 6;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 3, -1, 3.6, 0, Math.PI * 2);
    ctx.arc(ex + 3, -1, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(ex - 3 + e.dir, -1, 1.8, 0, Math.PI * 2);
    ctx.arc(ex + 3 + e.dir, -1, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Determined brow
    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ex - 6, -5.5);
    ctx.lineTo(ex, -3.5);
    ctx.lineTo(ex + 6, -5.5);
    ctx.stroke();
  } else if (e.kind === 'hopper') {
    const stretch = e.grounded ? 1 + Math.sin(time * 9 + e.phase) * 0.08 : 1.15;
    ctx.scale(1 / stretch, stretch);

    // Body blob
    ctx.fillStyle = '#7C3AED';
    ctx.beginPath();
    ctx.moveTo(-e.w * 0.5, e.h * 0.46);
    ctx.quadraticCurveTo(-e.w * 0.54, -e.h * 0.52, 0, -e.h * 0.5);
    ctx.quadraticCurveTo(e.w * 0.54, -e.h * 0.52, e.w * 0.5, e.h * 0.46);
    ctx.closePath();
    ctx.fill();

    // Bottom darker rim
    ctx.fillStyle = '#5B21B6';
    ctx.beginPath();
    ctx.roundRect(-e.w * 0.48, e.h * 0.24, e.w * 0.96, 6, 3);
    ctx.fill();

    // Specular shine
    ctx.fillStyle = 'rgba(233, 213, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-6, -6, 4, 2.5, -0.45, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    const ex = e.dir * 3.5;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 5, 0, 3.8, 0, Math.PI * 2);
    ctx.arc(ex + 5, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E1B4B';
    ctx.beginPath();
    ctx.arc(ex - 5 + e.dir, 0, 1.9, 0, Math.PI * 2);
    ctx.arc(ex + 5 + e.dir, 0, 1.9, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Flying Sky Wasp
    const flap = Math.sin(time * 32 + e.phase) * 0.65;
    ctx.scale(e.dir, 1);

    // Translucent flapping wings
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.save();
    ctx.translate(-2, -6);
    ctx.rotate(-0.4 + flap);
    ctx.beginPath();
    ctx.ellipse(-6, -5, 10, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(2, -6);
    ctx.rotate(0.4 - flap);
    ctx.beginPath();
    ctx.ellipse(5, -5, 9, 4.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Stinger tail
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(-14, 1);
    ctx.lineTo(-22, 4);
    ctx.lineTo(-14, 6);
    ctx.closePath();
    ctx.fill();

    // Striped body
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(0, 1, 15, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-7, -8, 4.5, 18);
    ctx.fillRect(1, -8, 4.5, 18);

    // Determined eye
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(10, -2, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(11.2, -2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  player: PlayerVisualState,
  _biome: BiomePalette,
  time: number
) {
  // Flashing during post-hit invulnerability
  if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 18) % 2 === 0) {
    return;
  }

  // Trailing flowing scarf rendered in world space behind player
  if (player.scarfPoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#EF4444';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < player.scarfPoints.length - 1; i++) {
      ctx.lineWidth = Math.max(2.5, 7 - i * 0.9);
      ctx.beginPath();
      ctx.moveTo(player.scarfPoints[i].x, player.scarfPoints[i].y);
      ctx.lineTo(player.scarfPoints[i + 1].x, player.scarfPoints[i + 1].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  const cx = player.x + player.w * 0.5;
  const bottomY = player.y + player.h;

  ctx.save();
  ctx.translate(cx, bottomY);
  ctx.scale(player.facing * player.scaleX, player.scaleY);

  const running = player.grounded && Math.abs(player.vx) > 22;
  const legA = running ? Math.sin(player.runCycle) * 7 : player.grounded ? 0 : 5;
  const legB = running ? Math.sin(player.runCycle + Math.PI) * 7 : player.grounded ? 0 : -4;

  // Boots / legs
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -12);
  ctx.lineTo(-4 + legA, -2);
  ctx.moveTo(4, -12);
  ctx.lineTo(4 + legB, -2);
  ctx.stroke();

  // Warm explorer coat / torso
  ctx.fillStyle = '#0F766E';
  ctx.beginPath();
  ctx.roundRect(-11, -27, 22, 18, 6);
  ctx.fill();

  // Jacket belt / trim
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(-10, -14, 20, 3);

  // Scarf collar
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.roundRect(-10, -29, 20, 6, 3);
  ctx.fill();

  // Head
  ctx.fillStyle = '#FDE6C4';
  ctx.beginPath();
  ctx.arc(0, -35, 11, 0, Math.PI * 2);
  ctx.fill();

  // Explorer cap / hair dome
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(-1, -37, 11.4, Math.PI * 0.96, Math.PI * 2.02, false);
  ctx.closePath();
  ctx.fill();

  // Cap visor pointing forward
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(1, -39, 13, 4.5, 2.5);
  ctx.fill();

  // Expressive blinking eye
  const isBlinking = Math.sin(time * 0.9 + player.blinkTimer) > 0.985;
  ctx.fillStyle = '#0F172A';
  if (isBlinking) {
    ctx.fillRect(3, -34, 4, 1.5);
  } else {
    ctx.beginPath();
    ctx.ellipse(5, -33.5, 2.2, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(5.6, -34.5, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const t = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = p.alpha * t;
    ctx.fillStyle = p.color;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'confetti') {
      ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
    } else {
      ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
    }
    ctx.restore();
  }
}

function drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]) {
  ctx.save();
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  for (const ft of texts) {
    const t = Math.max(0, ft.life / ft.maxLife);
    ctx.globalAlpha = t;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();
}

function drawWeather(
  ctx: CanvasRenderingContext2D,
  biome: BiomePalette,
  width: number,
  height: number,
  time: number
) {
  ctx.save();
  if (biome.weather === 'rain') {
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 97 + time * 190) % (width + 120)) - 60;
      const ry = ((i * 61 + time * 580) % (height + 80)) - 40;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7, ry + 18);
    }
    ctx.stroke();
  } else if (biome.weather === 'snow') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    for (let i = 0; i < 34; i++) {
      const sx = ((i * 113 + Math.sin(time * 0.9 + i) * 32) % width + width) % width;
      const sy = (i * 79 + time * (42 + (i % 4) * 14)) % height;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.8 + (i % 3) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome.weather === 'embers') {
    for (let i = 0; i < 24; i++) {
      const ex = ((i * 127 + Math.sin(time * 1.4 + i) * 28) % width + width) % width;
      const ey = height - ((i * 83 + time * (38 + (i % 3) * 18)) % height);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 146, 60, 0.58)' : 'rgba(253, 224, 71, 0.5)';
      ctx.beginPath();
      ctx.arc(ex, ey, 1.8 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome.weather === 'dust' || biome.weather === 'leaves') {
    ctx.fillStyle =
      biome.weather === 'leaves'
        ? 'rgba(134, 239, 172, 0.4)'
        : 'rgba(254, 215, 170, 0.35)';
    for (let i = 0; i < 18; i++) {
      const dx = ((i * 139 + time * (26 + (i % 4) * 8)) % (width + 40)) - 20;
      const dy = (i * 97 + Math.sin(time * 1.2 + i) * 26) % height;
      ctx.beginPath();
      ctx.ellipse(dx, dy, biome.weather === 'leaves' ? 4 : 2.2, 2, time + i, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
