import { useState } from 'react';
import { Check, Lock, RotateCcw, X } from 'lucide-react';
import { BIOMES } from '../game/biomes';
import { getDifficultyMultipliers } from '../game/levelGenerator';
import { MAX_LEVEL } from '../game/types';

interface LevelSelectModalProps {
  currentLevel: number;
  highestUnlockedLevel: number;
  completedCount: number;
  onSelectLevel: (level: number) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function LevelSelectModal({
  currentLevel,
  highestUnlockedLevel,
  completedCount,
  onSelectLevel,
  onResetProgress,
  onClose,
}: LevelSelectModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const tiers = Array.from({ length: 10 }, (_, tierIdx) => {
    const start = tierIdx * 10 + 1;
    const end = start + 9;
    const biome = BIOMES[tierIdx];
    const diff = getDifficultyMultipliers(tierIdx);
    const levels = Array.from({ length: 10 }, (_, i) => start + i);
    return { tierIdx, start, end, biome, diff, levels };
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Level Select"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter relative flex w-full max-w-3xl max-h-[84vh] flex-col rounded-2xl bg-slate-900 border border-white/12 text-slate-50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              All 100 Levels
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {completedCount}/{MAX_LEVEL} cleared · Difficulty climbs every 10 levels
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close level select"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable 10-Tier Grid */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {tiers.map(({ tierIdx, start, end, biome, diff, levels }) => {
            const tierLocked = start > highestUnlockedLevel;
            return (
              <section key={tierIdx} className="space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: biome.platformCap }}
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-sm font-semibold text-white">
                      Tier {tierIdx + 1}: {biome.name}
                    </h3>
                    <span className="text-xs text-slate-400 font-mono tabular-nums">
                      {start}–{end}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    Speed {diff.enemySpeedMult.toFixed(2)}× · Jumps {diff.jumpDistMult.toFixed(2)}×
                    {tierIdx >= 2 ? ' · Flyers' : tierIdx >= 1 ? ' · Hoppers' : ''}
                  </div>
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                  {levels.map((lvl) => {
                    const isUnlocked = lvl <= highestUnlockedLevel;
                    const isCurrent = lvl === currentLevel;
                    const isCleared = lvl < highestUnlockedLevel || (lvl === MAX_LEVEL && completedCount >= MAX_LEVEL);

                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={!isUnlocked}
                        onClick={() => onSelectLevel(lvl)}
                        className={`relative flex h-11 items-center justify-center rounded-lg font-mono text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                          isCurrent
                            ? 'bg-amber-400 text-slate-950 shadow-sm cursor-pointer'
                            : isUnlocked
                              ? isCleared
                                ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/35 hover:bg-emerald-500/30 cursor-pointer'
                                : 'bg-white/10 text-white border border-white/15 hover:bg-white/20 cursor-pointer'
                              : 'bg-slate-800/70 text-slate-600 border border-white/5 cursor-not-allowed'
                        }`}
                        aria-label={
                          isUnlocked
                            ? `Play level ${lvl}${isCleared ? ' (cleared)' : ''}`
                            : `Level ${lvl} locked`
                        }
                      >
                        {tierLocked || !isUnlocked ? (
                          <Lock className="h-3.5 w-3.5 opacity-60" />
                        ) : (
                          <>
                            <span>{lvl}</span>
                            {isCleared && !isCurrent && (
                              <Check
                                className="absolute top-1 right-1 h-2.5 w-2.5 text-emerald-300"
                                aria-hidden="true"
                              />
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Footer with inline Reset Progress confirmation */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-t border-white/10 bg-slate-950/40">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Saved Progress</span>
            </button>
          ) : (
            <div className="flex items-center gap-3 text-xs">
              <span className="text-rose-300 font-medium">
                Reset back to Level 1/100?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                  onClose();
                }}
                className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-slate-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
