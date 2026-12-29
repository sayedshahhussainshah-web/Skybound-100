import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Grid2x2,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LevelSelectModal } from './components/LevelSelectModal';
import { PlatformerEngine } from './game/engine';
import { HudSnapshot, MAX_LEVEL, PHYSICS } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  level: 1,
  tier: 1,
  biomeName: 'Sunlit Meadow',
  isNewTier: false,
  coinsCollected: 0,
  coinsTotal: 0,
  totalCoinsSaved: 0,
  score: 0,
  lives: PHYSICS.START_LIVES,
  maxLives: PHYSICS.START_LIVES,
  levelTime: 0,
  progress: 0,
  enemiesDefeated: 0,
  enemiesTotal: 0,
  enemySpeedLabel: '1.00×',
  jumpStretchLabel: '1.00×',
  highestUnlockedLevel: 1,
  completedCount: 0,
  muted: false,
  seed: 0,
  tierIsDark: false,
  lastDeathReason: null,
};

function formatTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  const tenths = Math.floor((sec % 1) * 10);
  return mins > 0
    ? `${mins}:${String(rem).padStart(2, '0')}.${tenths}`
    : `${rem}.${tenths}s`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PlatformerEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showLevels, setShowLevels] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new PlatformerEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const hasSavedProgress = hud.level > 1 || hud.completedCount > 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 select-none">
      {/* Live Full-Viewport Procedural Game Canvas */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Top HUD Bar — Clean single row with prominent Level X/100 */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col">
        <div className="flex items-center justify-between gap-4 px-4 sm:px-6 h-14 bg-slate-950/55 backdrop-blur-md border-b border-white/12 text-white">
          {/* Brand Wordmark */}
          <div className="pointer-events-auto flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => engineRef.current?.goToTitle()}
              className="font-display text-base sm:text-lg font-bold tracking-tight text-white hover:text-amber-300 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
            >
              Skybound 100
            </button>
          </div>

          {/* Center: Prominent Current Level Number (Level X/100) */}
          <div className="flex flex-col items-center justify-center min-w-0">
            <div className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-amber-300 leading-none tabular-nums whitespace-nowrap">
              Level {hud.level}/{MAX_LEVEL}
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-200/85 mt-0.5 whitespace-nowrap">
              <span>{hud.biomeName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Tier {hud.tier}/10</span>
            </div>
          </div>

          {/* Right: Live Stats & Functional Affordances */}
          <div className="pointer-events-auto flex items-center gap-3 sm:gap-4 shrink-0">
            {/* Coins */}
            <div className="hidden md:flex items-center gap-1.5 text-sm font-mono font-semibold text-amber-200 tabular-nums whitespace-nowrap">
              <Coins className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>
                {hud.coinsCollected}/{hud.coinsTotal}
              </span>
            </div>

            {/* Lives */}
            <div
              className="flex items-center gap-1"
              aria-label={`${hud.lives} of ${hud.maxLives} lives remaining`}
            >
              {Array.from({ length: hud.maxLives }, (_, i) => (
                <Heart
                  key={i}
                  className={`h-4 w-4 transition-opacity ${
                    i < hud.lives
                      ? 'fill-rose-500 text-rose-400'
                      : 'fill-transparent text-slate-500/70 opacity-60'
                  }`}
                />
              ))}
            </div>

            {/* Score */}
            <div className="hidden lg:block font-mono text-sm font-semibold text-slate-100 tabular-nums whitespace-nowrap">
              {hud.score.toLocaleString()}
            </div>

            {/* Functional Action Buttons */}
            <div className="flex items-center gap-1 pl-1 border-l border-white/15">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
                title={hud.muted ? 'Unmute (M)' : 'Mute (M)'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (hud.phase === 'PLAYING') {
                    engineRef.current?.togglePause();
                  }
                  setShowLevels(true);
                }}
                aria-label="Choose level"
                title="Level Select"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Grid2x2 className="h-4 w-4" />
              </button>
              {(hud.phase === 'PLAYING' || hud.phase === 'PAUSED') && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  aria-label={hud.phase === 'PAUSED' ? 'Resume game' : 'Pause game'}
                  title="Pause (P)"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {hud.phase === 'PAUSED' ? (
                    <Play className="h-4 w-4 fill-current" />
                  ) : (
                    <Pause className="h-4 w-4 fill-current" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Hairline Level Distance Progress Track */}
        {hud.phase === 'PLAYING' && (
          <div className="h-[3px] w-full bg-slate-950/40">
            <div
              className="h-full bg-amber-400 transition-transform duration-100 origin-left"
              style={{ transform: `scaleX(${Math.max(0.01, hud.progress)})` }}
            />
          </div>
        )}
      </header>

      {/* Subtle Bottom Desktop Control Key Hint */}
      {hud.phase === 'PLAYING' && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-10 hidden md:flex items-center gap-3 text-[11px] font-medium text-white/80 drop-shadow">
          <span>Move: A / D or Arrows</span>
          <span aria-hidden="true">·</span>
          <span>Jump: Space / W</span>
          <span aria-hidden="true">·</span>
          <span>Restart: R</span>
          <span aria-hidden="true">·</span>
          <span>Speed {hud.enemySpeedLabel} · Jumps {hud.jumpStretchLabel}</span>
        </div>
      )}

      {/* Touch / Mobile Controls */}
      {hud.phase === 'PLAYING' && (
        <div className="fixed inset-x-0 bottom-4 z-20 flex items-end justify-between px-4 sm:px-6 md:hidden pointer-events-none">
          <div className="flex items-center gap-2.5 pointer-events-auto">
            <button
              type="button"
              aria-label="Move left"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.setTouchInput('left', true);
              }}
              onPointerUp={() => engineRef.current?.setTouchInput('left', false)}
              onPointerLeave={() => engineRef.current?.setTouchInput('left', false)}
              onPointerCancel={() => engineRef.current?.setTouchInput('left', false)}
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-950/60 border border-white/20 text-white active:bg-amber-400 active:text-slate-950 backdrop-blur-sm touch-none"
            >
              <ChevronLeft className="h-7 w-7" />
            </button>
            <button
              type="button"
              aria-label="Move right"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.setTouchInput('right', true);
              }}
              onPointerUp={() => engineRef.current?.setTouchInput('right', false)}
              onPointerLeave={() => engineRef.current?.setTouchInput('right', false)}
              onPointerCancel={() => engineRef.current?.setTouchInput('right', false)}
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-950/60 border border-white/20 text-white active:bg-amber-400 active:text-slate-950 backdrop-blur-sm touch-none"
            >
              <ChevronRight className="h-7 w-7" />
            </button>
          </div>
          <button
            type="button"
            aria-label="Jump"
            onPointerDown={(e) => {
              e.preventDefault();
              engineRef.current?.setTouchInput('jump', true);
            }}
            onPointerUp={() => engineRef.current?.setTouchInput('jump', false)}
            onPointerLeave={() => engineRef.current?.setTouchInput('jump', false)}
            onPointerCancel={() => engineRef.current?.setTouchInput('jump', false)}
            className="pointer-events-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400/90 border border-amber-200/50 text-slate-950 shadow-lg active:bg-amber-300 touch-none"
          >
            <ChevronUp className="h-8 w-8 stroke-[2.75]" />
          </button>
        </div>
      )}

      {/* TITLE Overlay */}
      {hud.phase === 'TITLE' && !showLevels && (
        <div className="fixed inset-0 z-10 flex items-center justify-center p-4 pt-16 bg-slate-950/28">
          <div className="animate-modal-enter w-full max-w-md rounded-2xl bg-slate-950/78 backdrop-blur-md border border-white/15 p-7 sm:p-8 text-white shadow-2xl text-center">
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white [text-wrap:balance]">
              Skybound 100
            </h1>
            <p className="mt-2.5 text-sm text-slate-200/90 leading-relaxed max-w-sm mx-auto">
              Every level is procedurally generated with platforms, coins, and enemies. Difficulty scales every 10 levels all the way to the summit.
            </p>

            <div className="mt-5 flex items-center justify-center gap-3 text-xs text-amber-200/90 font-mono tabular-nums border-y border-white/10 py-2.5">
              <span>Saved: Level {hud.level}/{MAX_LEVEL}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.completedCount} cleared</span>
              <span aria-hidden="true">·</span>
              <span>Tier {hud.tier}/10</span>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startOrContinue()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-base font-bold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {hasSavedProgress
                    ? `Continue Level ${hud.level}/${MAX_LEVEL}`
                    : 'Start Level 1/100'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowLevels(true)}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <Grid2x2 className="h-4 w-4" />
                <span>Browse All 100 Levels</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSED Overlay */}
      {hud.phase === 'PAUSED' && !showLevels && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
          <div className="animate-modal-enter w-full max-w-sm rounded-2xl bg-slate-900 border border-white/14 p-6 text-white shadow-2xl text-center">
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Paused
            </h2>
            <p className="mt-1 text-xs text-slate-300 font-mono tabular-nums">
              Level {hud.level}/{MAX_LEVEL} · {hud.biomeName} · Tier {hud.tier}/10
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.retryLevel()}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart Level</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.regenerateLevel()}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <Shuffle className="h-4 w-4" />
                <span>Regenerate Random Layout</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLevels(true)}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <Grid2x2 className="h-4 w-4" />
                <span>Level Select</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.goToTitle()}
                className="mt-1 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer py-1"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL CLEAR Overlay */}
      {hud.phase === 'LEVEL_CLEAR' && !showLevels && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/48 backdrop-blur-[2px]">
          <div className="animate-modal-enter w-full max-w-sm rounded-2xl bg-slate-900/95 border border-white/15 p-6 text-white shadow-2xl text-center">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-white">
              Level {hud.level} Cleared
            </h2>
            <p className="mt-1 text-xs text-slate-300 tabular-nums">
              Progress saved · Next up: Level {hud.level + 1}/{MAX_LEVEL}
            </p>

            {hud.isNewTier && (
              <div className="mt-4 rounded-xl bg-amber-400/15 border border-amber-300/35 px-4 py-2.5 text-xs text-amber-200">
                <div className="font-display font-bold text-sm text-amber-300">
                  Difficulty Tier {hud.tier + 1} Unlocked
                </div>
                <div className="mt-0.5 text-amber-100/90">
                  More enemies, faster patrols, and longer jumps ahead.
                </div>
              </div>
            )}

            <div className="mt-5 grid grid-cols-3 gap-2 border-y border-white/10 py-3.5 text-center">
              <div>
                <div className="text-[11px] text-slate-400">Coins</div>
                <div className="font-mono text-base font-bold text-amber-300 tabular-nums mt-0.5">
                  {hud.coinsCollected}/{hud.coinsTotal}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Defeated</div>
                <div className="font-mono text-base font-bold text-emerald-300 tabular-nums mt-0.5">
                  {hud.enemiesDefeated}/{hud.enemiesTotal}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Time</div>
                <div className="font-mono text-base font-bold text-white tabular-nums mt-0.5">
                  {formatTime(hud.levelTime)}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.nextLevel()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-sm font-bold transition-colors cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Next Level ({hud.level + 1}/{MAX_LEVEL})</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.retryLevel()}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay Level {hud.level}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER Overlay */}
      {hud.phase === 'GAME_OVER' && !showLevels && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="animate-modal-enter w-full max-w-sm rounded-2xl bg-slate-900 border border-white/14 p-6 text-white shadow-2xl text-center">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-rose-300">
              Level {hud.level}/{MAX_LEVEL} Failed
            </h2>
            <p className="mt-1.5 text-xs text-slate-300">
              {hud.lastDeathReason === 'fall'
                ? 'You fell below the islands. Your progress is still saved.'
                : 'Out of lives. Your progress is still saved.'}
            </p>

            <div className="mt-5 flex items-center justify-center gap-4 border-y border-white/10 py-3 font-mono text-xs text-slate-200 tabular-nums">
              <span>Coins {hud.coinsCollected}/{hud.coinsTotal}</span>
              <span aria-hidden="true">·</span>
              <span>Score {hud.score.toLocaleString()}</span>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.retryLevel()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Try Again</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.regenerateLevel()}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Generate New Layout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY (All 100 Levels Completed!) */}
      {hud.phase === 'VICTORY' && !showLevels && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
          <div className="animate-modal-enter w-full max-w-md rounded-2xl bg-slate-900 border border-amber-300/35 p-7 text-white shadow-2xl text-center">
            <Trophy className="h-11 w-11 text-amber-400 mx-auto" />
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-amber-300">
              All 100 Levels Conquered
            </h2>
            <p className="mt-2 text-sm text-slate-200 leading-relaxed">
              You reached the Starlit Summit across every procedural difficulty tier.
            </p>
            <div className="mt-5 flex items-center justify-center gap-4 border-y border-white/10 py-3 font-mono text-sm tabular-nums text-white">
              <span>{hud.totalCoinsSaved} total coins</span>
              <span aria-hidden="true">·</span>
              <span>{hud.score.toLocaleString()} pts</span>
            </div>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setShowLevels(true)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-bold transition-colors cursor-pointer"
              >
                <Grid2x2 className="h-4 w-4" />
                <span>Replay Any Level</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.goToTitle()}
                className="text-xs text-slate-400 hover:text-white py-1.5 transition-colors cursor-pointer"
              >
                Back to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Level Select Modal */}
      {showLevels && (
        <LevelSelectModal
          currentLevel={hud.level}
          highestUnlockedLevel={hud.highestUnlockedLevel}
          completedCount={hud.completedCount}
          onSelectLevel={(lvl) => {
            setShowLevels(false);
            engineRef.current?.selectLevel(lvl);
          }}
          onResetProgress={() => engineRef.current?.resetAllProgress()}
          onClose={() => setShowLevels(false)}
        />
      )}
    </div>
  );
}
