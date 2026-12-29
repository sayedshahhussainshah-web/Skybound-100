import { MAX_LEVEL, SaveData } from './types';

const STORAGE_KEY = 'skybound100_save_v1';

export function createDefaultSave(): SaveData {
  return {
    currentLevel: 1,
    highestUnlockedLevel: 1,
    totalCoins: 0,
    totalScore: 0,
    completedLevels: {},
    muted: false,
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const currentLevel = clampLevel(parsed.currentLevel ?? 1);
    const highestUnlockedLevel = Math.max(
      currentLevel,
      clampLevel(parsed.highestUnlockedLevel ?? 1)
    );
    return {
      currentLevel,
      highestUnlockedLevel,
      totalCoins: Number.isFinite(parsed.totalCoins) ? Math.max(0, parsed.totalCoins!) : 0,
      totalScore: Number.isFinite(parsed.totalScore) ? Math.max(0, parsed.totalScore!) : 0,
      completedLevels:
        parsed.completedLevels && typeof parsed.completedLevels === 'object'
          ? parsed.completedLevels
          : {},
      muted: Boolean(parsed.muted),
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota/storage errors in private browsing environments.
  }
}

export function clearSaveData(): SaveData {
  const fresh = createDefaultSave();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
  return fresh;
}

function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
}
