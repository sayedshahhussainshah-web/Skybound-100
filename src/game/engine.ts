import { generateLevel, getDifficultyMultipliers } from './levelGenerator';
import { PlayerVisualState, renderGame } from './renderer';
import { sound } from './sound';
import { clearSaveData, loadSaveData, persistSaveData } from './storage';
import {
  FloatingText,
  GamePhase,
  HudSnapshot,
  LevelData,
  MAX_LEVEL,
  PHYSICS,
  Particle,
  Platform,
  SaveData,
} from './types';

interface InputState {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
}

export class PlatformerEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private hitstopTimer = 0;
  private lastHudEmit = 0;

  private width = 1280;
  private height = 720;
  private dpr = 1;

  private save: SaveData;
  private phase: GamePhase = 'TITLE';
  private levelSalt = 0;
  private levelData: LevelData;

  private player: PlayerVisualState;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private ridingPlatform: Platform | null = null;

  private cameraX = 0;
  private cameraY = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

  private score = 0;
  private coinsCollected = 0;
  private enemiesDefeated = 0;
  private lives: number = PHYSICS.START_LIVES;
  private levelTime = 0;
  private isNewTierFlag = false;
  private lastDeathReason: 'enemy' | 'fall' | null = null;

  private input: InputState = { left: false, right: false, jumpHeld: false };

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundResize: () => void;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    this.save = loadSaveData();
    sound.setMuted(this.save.muted);
    this.score = this.save.totalScore;

    this.levelData = generateLevel(this.save.currentLevel, this.levelSalt);
    this.player = this.createPlayerAtSpawn(this.levelData);
    this.snapCamera();

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundResize = this.handleResize.bind(this);

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('resize', this.boundResize);

    this.handleResize();
    this.emitHud(true);
    this.startLoop();
  }

  destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('resize', this.boundResize);
  }

  private createPlayerAtSpawn(level: LevelData): PlayerVisualState {
    const scarfPoints = Array.from({ length: 6 }, (_, i) => ({
      x: level.spawnX + 10 - i * 5,
      y: level.spawnY + 14,
    }));
    return {
      x: level.spawnX,
      y: level.spawnY,
      w: PHYSICS.PLAYER_W,
      h: PHYSICS.PLAYER_H,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      scaleX: 1,
      scaleY: 1,
      runCycle: 0,
      invulnTimer: 0,
      blinkTimer: Math.random() * 10,
      scarfPoints,
    };
  }

  private handleResize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect?.width ?? window.innerWidth));
    this.height = Math.max(240, Math.floor(rect?.height ?? window.innerHeight));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.snapCamera();
  }

  private startLoop() {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt, now);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  // --- Public UI Controls ---

  startOrContinue() {
    sound.unlock();
    sound.playClick();
    if (this.phase === 'TITLE') {
      this.loadLevel(this.save.currentLevel, false);
      this.phase = 'PLAYING';
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.emitHud(true);
    }
  }

  selectLevel(levelNumber: number) {
    sound.unlock();
    sound.playClick();
    const clamped = Math.max(1, Math.min(MAX_LEVEL, levelNumber));
    if (clamped > this.save.highestUnlockedLevel) return;
    this.save.currentLevel = clamped;
    persistSaveData(this.save);
    this.loadLevel(clamped, false);
    this.phase = 'PLAYING';
    this.emitHud(true);
  }

  nextLevel() {
    sound.unlock();
    sound.playClick();
    if (this.levelData.level >= MAX_LEVEL) {
      this.phase = 'VICTORY';
      this.emitHud(true);
      return;
    }
    const next = this.levelData.level + 1;
    this.save.currentLevel = next;
    if (next > this.save.highestUnlockedLevel) {
      this.save.highestUnlockedLevel = next;
    }
    persistSaveData(this.save);
    this.loadLevel(next, false);
    this.phase = 'PLAYING';
    this.emitHud(true);
  }

  retryLevel() {
    sound.unlock();
    sound.playClick();
    this.loadLevel(this.levelData.level, false);
    this.phase = 'PLAYING';
    this.emitHud(true);
  }

  regenerateLevel() {
    sound.unlock();
    sound.playClick();
    this.levelSalt = (this.levelSalt + 1) % 9999;
    this.loadLevel(this.levelData.level, false);
    this.phase = 'PLAYING';
    this.emitHud(true);
  }

  togglePause() {
    sound.unlock();
    if (this.phase === 'PLAYING') {
      sound.playClick();
      this.phase = 'PAUSED';
      this.clearInputs();
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      sound.playClick();
      this.phase = 'PLAYING';
      this.emitHud(true);
    }
  }

  goToTitle() {
    sound.unlock();
    sound.playClick();
    this.clearInputs();
    this.loadLevel(this.save.currentLevel, false);
    this.phase = 'TITLE';
    this.emitHud(true);
  }

  toggleMute() {
    sound.unlock();
    const next = !sound.isMuted();
    sound.setMuted(next);
    this.save.muted = next;
    persistSaveData(this.save);
    if (!next) sound.playClick();
    this.emitHud(true);
  }

  resetAllProgress() {
    sound.unlock();
    sound.playClick();
    const keepMuted = this.save.muted;
    this.save = clearSaveData();
    this.save.muted = keepMuted;
    persistSaveData(this.save);
    this.score = 0;
    this.levelSalt = 0;
    this.loadLevel(1, false);
    this.phase = 'TITLE';
    this.emitHud(true);
  }

  setTouchInput(control: 'left' | 'right' | 'jump', pressed: boolean) {
    sound.unlock();
    if (control === 'left') this.input.left = pressed;
    if (control === 'right') this.input.right = pressed;
    if (control === 'jump') {
      if (pressed && !this.input.jumpHeld) {
        this.jumpBufferTimer = PHYSICS.JUMP_BUFFER_TIME;
      } else if (!pressed && this.input.jumpHeld && this.player.vy < -180) {
        this.player.vy *= PHYSICS.JUMP_CUT_MULT;
      }
      this.input.jumpHeld = pressed;
    }
  }

  private clearInputs() {
    this.input.left = false;
    this.input.right = false;
    this.input.jumpHeld = false;
  }

  private loadLevel(levelNumber: number, keepLives: boolean) {
    this.levelData = generateLevel(levelNumber, this.levelSalt);
    this.player = this.createPlayerAtSpawn(this.levelData);
    this.particles = [];
    this.floatingTexts = [];
    this.coinsCollected = 0;
    this.enemiesDefeated = 0;
    this.levelTime = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.ridingPlatform = null;
    this.isNewTierFlag = false;
    this.lastDeathReason = null;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    if (!keepLives) {
      this.lives = PHYSICS.START_LIVES;
    }
    this.snapCamera();
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }

    sound.unlock();

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
        this.togglePause();
      }
      return;
    }

    if (e.code === 'KeyR' && !e.repeat) {
      if (this.phase === 'PLAYING' || this.phase === 'GAME_OVER' || this.phase === 'PAUSED') {
        this.retryLevel();
      }
      return;
    }

    if (this.phase === 'TITLE' && (e.code === 'Enter' || e.code === 'Space')) {
      this.startOrContinue();
      return;
    }

    if (this.phase === 'LEVEL_CLEAR' && (e.code === 'Enter' || e.code === 'Space')) {
      this.nextLevel();
      return;
    }

    if (this.phase === 'GAME_OVER' && (e.code === 'Enter' || e.code === 'Space')) {
      this.retryLevel();
      return;
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.input.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.input.right = true;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (!this.input.jumpHeld && this.phase === 'PLAYING') {
        this.jumpBufferTimer = PHYSICS.JUMP_BUFFER_TIME;
      }
      this.input.jumpHeld = true;
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.input.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.input.right = false;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (this.input.jumpHeld && this.player.vy < -180 && this.phase === 'PLAYING') {
        this.player.vy *= PHYSICS.JUMP_CUT_MULT;
      }
      this.input.jumpHeld = false;
    }
  }

  private update(dt: number, now: number) {
    this.elapsedTime += dt;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Animate world elements on title and clear screens so canvas feels alive
    if (this.phase === 'TITLE' || this.phase === 'LEVEL_CLEAR' || this.phase === 'VICTORY') {
      this.updatePlatforms(dt);
      this.updateCoinsVisual(dt);
      this.updateEnemies(dt, false);
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      this.updateScarf();
      if (this.phase === 'TITLE') {
        // Gentle scenic pan
        const sway = Math.sin(this.elapsedTime * 0.25) * 40;
        const targetX = Math.max(0, this.levelData.spawnX - this.width * 0.28 + sway);
        const targetY = this.computeBaseCameraY();
        this.cameraX += (targetX - this.cameraX) * Math.min(1, dt * 3);
        this.cameraY += (targetY - this.cameraY) * Math.min(1, dt * 3);
      }
      return;
    }

    if (this.phase !== 'PLAYING') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt * 0.4);
      return;
    }

    this.levelTime += dt;
    this.updatePlatforms(dt);
    this.updatePlayer(dt);
    this.updateCoins(dt);
    this.updateEnemies(dt, true);
    this.checkGoal();
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateScarf();
    this.updateCamera(dt);

    if (now - this.lastHudEmit > 90) {
      this.emitHud(false);
      this.lastHudEmit = now;
    }
  }

  private updatePlatforms(dt: number) {
    for (const p of this.levelData.platforms) {
      if (p.springCompress && p.springCompress > 0) {
        p.springCompress = Math.max(0, p.springCompress - dt * 5);
      }
      if (p.moveAxis === 'none') {
        p.vx = 0;
        p.vy = 0;
        continue;
      }
      const prevX = p.x;
      const prevY = p.y;
      const offset = Math.sin(this.elapsedTime * p.moveSpeed + p.movePhase) * p.moveRange;
      if (p.moveAxis === 'x') {
        p.x = p.baseX + offset;
      } else {
        p.y = p.baseY + offset;
      }
      p.vx = (p.x - prevX) / dt;
      p.vy = (p.y - prevY) / dt;
    }
  }

  private updatePlayer(dt: number) {
    const pl = this.player;

    if (pl.invulnTimer > 0) {
      pl.invulnTimer = Math.max(0, pl.invulnTimer - dt);
    }

    // Carry player along moving platform
    if (this.ridingPlatform && pl.grounded) {
      pl.x += this.ridingPlatform.vx * dt;
      pl.y += this.ridingPlatform.vy * dt;
    }

    // Horizontal movement with crisp acceleration & deceleration
    const moveDir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    if (moveDir !== 0) {
      pl.facing = moveDir as 1 | -1;
      const accel = pl.grounded ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
      pl.vx += moveDir * accel * dt;
      if (Math.abs(pl.vx) > PHYSICS.MAX_RUN_SPEED) {
        pl.vx = Math.sign(pl.vx) * PHYSICS.MAX_RUN_SPEED;
      }
    } else {
      const decel = pl.grounded ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
      if (Math.abs(pl.vx) <= decel * dt) {
        pl.vx = 0;
      } else {
        pl.vx -= Math.sign(pl.vx) * decel * dt;
      }
    }

    // Timers for coyote time & jump buffer
    if (pl.grounded) {
      this.coyoteTimer = PHYSICS.COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Execute jump
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      pl.vy = PHYSICS.JUMP_VELOCITY;
      pl.grounded = false;
      this.ridingPlatform = null;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      pl.scaleX = 0.78;
      pl.scaleY = 1.24;
      sound.playJump();
      this.spawnDust(pl.x + pl.w * 0.5, pl.y + pl.h, 6);
    }

    // Gravity (slightly heavier while falling for snappy arcade feel)
    const grav = pl.vy > 0 ? PHYSICS.GRAVITY * PHYSICS.FALL_GRAVITY_MULT : PHYSICS.GRAVITY;
    pl.vy = Math.min(PHYSICS.MAX_FALL_SPEED, pl.vy + grav * dt);

    // Move X & resolve horizontal collisions
    pl.x += pl.vx * dt;
    if (pl.x < 12) {
      pl.x = 12;
      pl.vx = Math.max(0, pl.vx);
    }
    if (pl.x + pl.w > this.levelData.worldWidth - 12) {
      pl.x = this.levelData.worldWidth - 12 - pl.w;
      pl.vx = Math.min(0, pl.vx);
    }

    for (const p of this.levelData.platforms) {
      if (this.aabbOverlap(pl.x, pl.y, pl.w, pl.h, p.x, p.y, p.w, p.h)) {
        if (pl.vx > 0 && pl.x + pl.w - pl.vx * dt <= p.x + 4) {
          pl.x = p.x - pl.w;
          pl.vx = 0;
        } else if (pl.vx < 0 && pl.x - pl.vx * dt >= p.x + p.w - 4) {
          pl.x = p.x + p.w;
          pl.vx = 0;
        }
      }
    }

    // Move Y & resolve vertical collisions
    const wasGrounded = pl.grounded;
    const prevBottom = pl.y + pl.h;
    pl.y += pl.vy * dt;
    pl.grounded = false;
    this.ridingPlatform = null;

    for (const p of this.levelData.platforms) {
      if (!this.aabbOverlap(pl.x, pl.y, pl.w, pl.h, p.x, p.y, p.w, p.h)) continue;

      // Landing on top of platform
      if (pl.vy >= 0 && prevBottom <= p.y + 18 + Math.abs(p.vy * dt)) {
        pl.y = p.y - pl.h;
        if (!wasGrounded && pl.vy > 180) {
          pl.scaleX = 1.24;
          pl.scaleY = 0.76;
          this.spawnDust(pl.x + pl.w * 0.5, p.y, 7);
        }
        pl.vy = 0;
        pl.grounded = true;
        this.ridingPlatform = p;
      } else if (pl.vy < 0 && pl.y - pl.vy * dt >= p.y + p.h - 10) {
        // Head bump on underside
        pl.y = p.y + p.h;
        pl.vy = 0;
      }
    }

    // Check spring bounce pads
    for (const p of this.levelData.platforms) {
      if (!p.hasSpring) continue;
      const sx = p.x + p.w * 0.5 - 22;
      const sy = p.y - 20;
      const sw = 44;
      const sh = 20;
      if (
        pl.vy >= -40 &&
        this.aabbOverlap(pl.x, pl.y, pl.w, pl.h, sx, sy, sw, sh)
      ) {
        pl.vy = PHYSICS.SPRING_VELOCITY;
        pl.grounded = false;
        this.ridingPlatform = null;
        p.springCompress = 1;
        pl.scaleX = 0.72;
        pl.scaleY = 1.32;
        sound.playSpring();
        this.spawnBurst(sx + 22, p.y - 8, '#F87171', 10, 170);
      }
    }

    // Spring-back squash/stretch smoothly to 1,1
    pl.scaleX += (1 - pl.scaleX) * Math.min(1, dt * 14);
    pl.scaleY += (1 - pl.scaleY) * Math.min(1, dt * 14);

    if (pl.grounded && Math.abs(pl.vx) > 20) {
      pl.runCycle += dt * (Math.abs(pl.vx) * 0.048);
    }

    // Falling into void
    if (pl.y > this.levelData.voidY) {
      this.handlePlayerHit('fall');
    }
  }

  private updateCoinsVisual(dt: number) {
    for (const c of this.levelData.coins) {
      if (c.collected) continue;
      c.y = c.baseY + Math.sin(this.elapsedTime * 3.1 + c.phase) * 5;
    }
    void dt;
  }

  private updateCoins(dt: number) {
    this.updateCoinsVisual(dt);
    const pl = this.player;
    const pcx = pl.x + pl.w * 0.5;
    const pcy = pl.y + pl.h * 0.5;

    for (const c of this.levelData.coins) {
      if (c.collected) continue;
      const dx = pcx - c.x;
      const dy = pcy - c.y;
      if (dx * dx + dy * dy < 27 * 27) {
        c.collected = true;
        this.coinsCollected++;
        this.score += c.value;
        sound.playCoin();
        this.spawnBurst(c.x, c.y, c.value >= 25 ? '#FEF08A' : '#FBBF24', 8, 130);
        if (c.value >= 25) {
          this.floatingTexts.push({
            x: c.x,
            y: c.y - 8,
            vy: -56,
            text: `+${c.value}`,
            color: '#FEF08A',
            life: 0.65,
            maxLife: 0.65,
          });
        }
      }
    }
  }

  private updateEnemies(dt: number, checkCollision: boolean) {
    const pl = this.player;

    for (const e of this.levelData.enemies) {
      if (!e.alive) {
        e.deathTimer = Math.max(0, e.deathTimer - dt);
        continue;
      }

      if (e.kind === 'walker') {
        e.x += e.dir * e.speed * dt;
        if (e.x <= e.minX) {
          e.x = e.minX;
          e.dir = 1;
        } else if (e.x + e.w >= e.maxX) {
          e.x = e.maxX - e.w;
          e.dir = -1;
        }
      } else if (e.kind === 'hopper') {
        e.x += e.dir * e.speed * 0.65 * dt;
        if (e.x <= e.minX) {
          e.x = e.minX;
          e.dir = 1;
        } else if (e.x + e.w >= e.maxX) {
          e.x = e.maxX - e.w;
          e.dir = -1;
        }

        if (e.grounded) {
          e.hopCooldown -= dt;
          if (e.hopCooldown <= 0) {
            e.vy = -445;
            e.grounded = false;
            e.hopCooldown = 0.85 + Math.random() * 0.65;
          }
        } else {
          e.vy += PHYSICS.GRAVITY * 0.85 * dt;
          e.y += e.vy * dt;
          if (e.y >= e.baseY) {
            e.y = e.baseY;
            e.vy = 0;
            e.grounded = true;
          }
        }
      } else if (e.kind === 'flyer') {
        e.x += e.dir * e.speed * dt;
        if (e.x <= e.minX) {
          e.x = e.minX;
          e.dir = 1;
        } else if (e.x + e.w >= e.maxX) {
          e.x = e.maxX - e.w;
          e.dir = -1;
        }
        e.y = e.baseY + Math.sin(this.elapsedTime * 3.1 + e.phase) * 26;
      }

      if (!checkCollision) continue;

      // Forgiving hitbox shrink for player fairness
      const pad = 4;
      if (
        this.aabbOverlap(
          pl.x + pad,
          pl.y + pad,
          pl.w - pad * 2,
          pl.h - pad,
          e.x + 2,
          e.y + 2,
          e.w - 4,
          e.h - 4
        )
      ) {
        const isStomp = pl.vy > 0 && pl.y + pl.h - pl.vy * dt <= e.y + e.h * 0.56;
        if (isStomp) {
          e.alive = false;
          e.deathTimer = 0.25;
          this.enemiesDefeated++;
          this.score += 100;
          pl.vy = this.input.jumpHeld ? -590 : -455;
          pl.scaleX = 1.2;
          pl.scaleY = 0.8;
          this.hitstopTimer = 0.042;
          this.triggerShake(4.5, 0.14);
          sound.playStomp();
          this.spawnBurst(e.x + e.w * 0.5, e.y + e.h * 0.5, '#F87171', 12, 190);
          this.floatingTexts.push({
            x: e.x + e.w * 0.5,
            y: e.y - 6,
            vy: -68,
            text: '+100',
            color: '#FDE047',
            life: 0.72,
            maxLife: 0.72,
          });
        } else if (pl.invulnTimer <= 0) {
          this.handlePlayerHit('enemy');
        }
      }
    }
  }

  private handlePlayerHit(reason: 'enemy' | 'fall') {
    this.lives--;
    this.lastDeathReason = reason;
    sound.playHurt();
    this.triggerShake(8, 0.26);

    if (this.lives <= 0) {
      this.phase = 'GAME_OVER';
      this.clearInputs();
      sound.playGameOver();
      this.emitHud(true);
      return;
    }

    if (reason === 'fall') {
      // Respawn cleanly at start of current level
      this.player = this.createPlayerAtSpawn(this.levelData);
      this.player.invulnTimer = PHYSICS.INVULN_TIME;
      this.snapCamera();
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + 20, '#94A3B8', 10, 110);
    } else {
      // Bounce back with invulnerability window
      this.player.invulnTimer = PHYSICS.INVULN_TIME;
      this.player.vy = -380;
      this.player.vx = -this.player.facing * 210;
      this.spawnBurst(this.player.x + this.player.w * 0.5, this.player.y + 20, '#EF4444', 10, 150);
    }
    this.emitHud(true);
  }

  private checkGoal() {
    const g = this.levelData.goal;
    const pl = this.player;
    if (this.aabbOverlap(pl.x, pl.y, pl.w, pl.h, g.x - 6, g.y, g.w + 12, g.h)) {
      const completedLevel = this.levelData.level;
      const nextLevel = Math.min(MAX_LEVEL, completedLevel + 1);
      const isNewTier = completedLevel < MAX_LEVEL && completedLevel % 10 === 0;
      this.isNewTierFlag = isNewTier;

      // Bonus score for completing level & collecting all coins
      this.score += 250 + completedLevel * 5;
      if (this.coinsCollected === this.levelData.stats.totalCoins && this.levelData.stats.totalCoins > 0) {
        this.score += 150;
      }

      // Persist progress immediately so player can always resume right where they left off
      const existing = this.save.completedLevels[completedLevel];
      this.save.completedLevels[completedLevel] = {
        bestCoins: Math.max(existing?.bestCoins ?? 0, this.coinsCollected),
        totalCoins: this.levelData.stats.totalCoins,
        bestTime:
          existing && existing.bestTime > 0
            ? Math.min(existing.bestTime, this.levelTime)
            : this.levelTime,
      };
      this.save.totalCoins += this.coinsCollected;
      this.save.totalScore = Math.max(this.save.totalScore, this.score);
      if (completedLevel < MAX_LEVEL) {
        this.save.currentLevel = Math.max(this.save.currentLevel, nextLevel);
        this.save.highestUnlockedLevel = Math.max(this.save.highestUnlockedLevel, nextLevel);
      } else {
        this.save.currentLevel = MAX_LEVEL;
        this.save.highestUnlockedLevel = MAX_LEVEL;
      }
      persistSaveData(this.save);

      this.clearInputs();
      this.spawnConfetti(g.x + g.w * 0.5, g.y + 18, 42);
      sound.playLevelClear(isNewTier);

      this.phase = completedLevel >= MAX_LEVEL ? 'VICTORY' : 'LEVEL_CLEAR';
      this.emitHud(true);
    }
  }

  private updateScarf() {
    const pl = this.player;
    const anchorX = pl.x + pl.w * 0.5 - pl.facing * 4;
    const anchorY = pl.y + 14;
    pl.scarfPoints[0].x = anchorX;
    pl.scarfPoints[0].y = anchorY;
    for (let i = 1; i < pl.scarfPoints.length; i++) {
      const prev = pl.scarfPoints[i - 1];
      const curr = pl.scarfPoints[i];
      const windX = -pl.facing * 3.8 + Math.sin(this.elapsedTime * 8 + i * 0.9) * 1.4;
      const targetX = prev.x + windX;
      const targetY = prev.y + 1.2 + Math.cos(this.elapsedTime * 9 + i) * 1.2;
      curr.x += (targetX - curr.x) * 0.48;
      curr.y += (targetY - curr.y) * 0.48;
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }
  }

  private updateFloatingTexts(dt: number) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  private computeBaseCameraY(): number {
    return 370 - this.height * 0.56;
  }

  private snapCamera() {
    const targetX = this.player.x - this.width * 0.34;
    const maxCamX = Math.max(0, this.levelData.worldWidth - this.width);
    this.cameraX = Math.max(0, Math.min(maxCamX, targetX));
    this.cameraY = this.computeBaseCameraY();
  }

  private updateCamera(dt: number) {
    const lookAhead = this.player.facing * 85;
    const desiredX = this.player.x + lookAhead - this.width * 0.38;
    const maxCamX = Math.max(0, this.levelData.worldWidth - this.width);
    const clampedX = Math.max(0, Math.min(maxCamX, desiredX));
    this.cameraX += (clampedX - this.cameraX) * Math.min(1, dt * 6.2);

    const desiredY = this.player.y - this.height * 0.54;
    const clampedY = Math.max(-120, Math.min(160, desiredY));
    this.cameraY += (clampedY - this.cameraY) * Math.min(1, dt * 4.5);
  }

  private triggerShake(intensity: number, duration: number) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnDust(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 2,
        vx: (Math.random() - 0.5) * 85,
        vy: -20 - Math.random() * 55,
        size: 3 + Math.random() * 3.5,
        color: '#F1F5F9',
        alpha: 0.72,
        life: 0.28 + Math.random() * 0.16,
        maxLife: 0.44,
        gravity: 90,
        shape: 'circle',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const sp = speed * (0.55 + Math.random() * 0.65);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 40,
        size: 3.5 + Math.random() * 3,
        color,
        alpha: 0.95,
        life: 0.36 + Math.random() * 0.18,
        maxLife: 0.54,
        gravity: 420,
        shape: i % 2 === 0 ? 'circle' : 'square',
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 12,
      });
    }
  }

  private spawnConfetti(x: number, y: number, count: number) {
    const colors = ['#FBBF24', '#10B981', '#38BDF8', '#F43F5E', '#A855F7', '#FDE047'];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const sp = 180 + Math.random() * 290;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 80,
        size: 4 + Math.random() * 3,
        color: colors[i % colors.length],
        alpha: 1,
        life: 1.1 + Math.random() * 0.7,
        maxLife: 1.8,
        gravity: 460,
        shape: 'confetti',
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private aabbOverlap(
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  private render() {
    const shakeX =
      this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;
    const shakeY =
      this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;

    renderGame(this.ctx, {
      level: this.levelData,
      player: this.player,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeX,
      shakeY,
      time: this.elapsedTime,
      width: this.width,
      height: this.height,
    });
  }

  private emitHud(force: boolean) {
    void force;
    const g = this.levelData.goal;
    const totalDist = Math.max(1, g.x - this.levelData.spawnX);
    const progress = Math.max(0, Math.min(1, (this.player.x - this.levelData.spawnX) / totalDist));
    const diff = getDifficultyMultipliers(this.levelData.tier);

    this.onHudUpdate({
      phase: this.phase,
      level: this.levelData.level,
      tier: this.levelData.tier + 1,
      biomeName: this.levelData.biome.name,
      isNewTier: this.isNewTierFlag,
      coinsCollected: this.coinsCollected,
      coinsTotal: this.levelData.stats.totalCoins,
      totalCoinsSaved: this.save.totalCoins,
      score: this.score,
      lives: this.lives,
      maxLives: PHYSICS.START_LIVES,
      levelTime: this.levelTime,
      progress,
      enemiesDefeated: this.enemiesDefeated,
      enemiesTotal: this.levelData.stats.enemyCount,
      enemySpeedLabel: `${diff.enemySpeedMult.toFixed(2)}×`,
      jumpStretchLabel: `${diff.jumpDistMult.toFixed(2)}×`,
      highestUnlockedLevel: this.save.highestUnlockedLevel,
      completedCount: Object.keys(this.save.completedLevels).length,
      muted: sound.isMuted(),
      seed: this.levelData.seed,
      tierIsDark: this.levelData.biome.isNight,
      lastDeathReason: this.lastDeathReason,
    });
  }
}
