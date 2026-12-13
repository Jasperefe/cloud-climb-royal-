import type { ArenaId, DailyModifierId, DailyProgress } from './types';
import type { WeatherId } from './weather';

export interface DailyModifierDef {
  id: DailyModifierId;
  icon: string;
  accentHex: string;
  bgGradient: string;
}

export const DAILY_MODIFIERS: DailyModifierDef[] = [
  {
    id: 'low_gravity',
    icon: '🪶',
    accentHex: '#38bdf8',
    bgGradient: 'linear-gradient(135deg, #e0f7ff 0%, #bae6fd 100%)',
  },
  {
    id: 'turbo_wind',
    icon: '💨',
    accentHex: '#10d998',
    bgGradient: 'linear-gradient(135deg, #dcfce7 0%, #a7f3d0 100%)',
  },
  {
    id: 'lava_rush',
    icon: '🔥',
    accentHex: '#ff4f62',
    bgGradient: 'linear-gradient(135deg, #ffe4e6 0%, #fecdd3 100%)',
  },
  {
    id: 'icy_tiles',
    icon: '❄️',
    accentHex: '#06b6d4',
    bgGradient: 'linear-gradient(135deg, #ecfeff 0%, #cffafe 100%)',
  },
  {
    id: 'hyper_dash',
    icon: '⚡',
    accentHex: '#f59e0b',
    bgGradient: 'linear-gradient(135deg, #fef9c3 0%, #fde68a 100%)',
  },
  {
    id: 'extra_trampolines',
    icon: '🦘',
    accentHex: '#ec4899',
    bgGradient: 'linear-gradient(135deg, #fce7f3 0%, #fbcfe8 100%)',
  },
];

export interface DailyChallengeDef {
  dateKey: string; // YYYY-MM-DD in local time
  seed: number;
  titleIndex: number; // 0..9
  arenaId: ArenaId;
  arenaIndex: number;
  weather: WeatherId;
  modifiers: DailyModifierId[]; // 1..2 active modifiers
  totalSteps: number;
  parTime3Star: number;
  parTime2Star: number;
}

const ARENA_POOL: ArenaId[] = [
  'golden_cloudlands',
  'sunset_citadel',
  'neon_lava_spire',
  'starlight_observatory',
  'cosmic_crown_peak',
];

const WEATHER_POOL: WeatherId[] = ['golden_sunset', 'stormy_rain', 'starry_night'];

/**
 * Returns local calendar date formatted as YYYY-MM-DD.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes the previous local calendar day (YYYY-MM-DD) for a given YYYY-MM-DD key.
 */
export function getYesterdayDateKey(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getLocalDateKey(d);
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateKey(dt);
}

/**
 * Deterministic 32-bit FNV-1a hash from YYYY-MM-DD string.
 */
export function dateKeyToSeed(dateKey: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeDateRng(seed: number): () => number {
  let a = (seed ^ 0x9e3779b1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically builds today's Daily Rotating Sky Challenge from the local YYYY-MM-DD date.
 */
export function getDailyChallenge(dateKey: string = getLocalDateKey()): DailyChallengeDef {
  const seed = dateKeyToSeed(dateKey);
  const rng = makeDateRng(seed);

  const titleIndex = Math.floor(rng() * 10);
  const arenaIndex = Math.floor(rng() * ARENA_POOL.length);
  const arenaId = ARENA_POOL[arenaIndex];
  const weather = WEATHER_POOL[Math.floor(rng() * WEATHER_POOL.length)];

  // Choose 2 distinct modifiers on ~75% of days and 1 focused modifier on ~25% of days
  const modCount = rng() < 0.75 ? 2 : 1;
  const available = DAILY_MODIFIERS.map((m) => m.id);
  const modifiers: DailyModifierId[] = [];
  for (let i = 0; i < modCount && available.length > 0; i++) {
    const idx = Math.floor(rng() * available.length);
    modifiers.push(available.splice(idx, 1)[0]);
  }

  // Brisk, replayable daily spire (26..34 steps)
  const totalSteps = 26 + Math.floor(rng() * 9);
  const parTime3Star = Math.round(totalSteps * 1.15);
  const parTime2Star = Math.round(totalSteps * 1.65);

  return {
    dateKey,
    seed,
    titleIndex,
    arenaId,
    arenaIndex,
    weather,
    modifiers,
    totalSteps,
    parTime3Star,
    parTime2Star,
  };
}

export function getDailyModifierDef(id: DailyModifierId): DailyModifierDef {
  return DAILY_MODIFIERS.find((m) => m.id === id) ?? DAILY_MODIFIERS[0];
}

export function isDailyClearedToday(daily: DailyProgress, todayKey: string = getLocalDateKey()): boolean {
  return daily.lastClearedDate === todayKey || daily.clearedDates.includes(todayKey);
}

export function getEffectiveDailyStreak(daily: DailyProgress, todayKey: string = getLocalDateKey()): number {
  if (!daily.lastClearedDate) return 0;
  if (daily.lastClearedDate === todayKey) return Math.max(1, daily.currentStreak);
  const yesterday = getYesterdayDateKey(todayKey);
  if (daily.lastClearedDate === yesterday) return Math.max(0, daily.currentStreak);
  return 0;
}

export function recordDailyClear(
  daily: DailyProgress,
  todayKey: string,
  timeSec: number,
): { updated: DailyProgress; isFirstClearToday: boolean } {
  const alreadyCleared = isDailyClearedToday(daily, todayKey);
  const nextBestTimes: Record<string, number> = { ...(daily.bestTimeByDate ?? {}) };
  const roundedTime = Number(timeSec.toFixed(2));
  const prevBest = nextBestTimes[todayKey];
  if (prevBest === undefined || roundedTime < prevBest) {
    nextBestTimes[todayKey] = roundedTime;
  }
  // Keep only the 14 most recent time records to stay lean
  const timeKeys = Object.keys(nextBestTimes).sort();
  while (timeKeys.length > 14) {
    const oldest = timeKeys.shift();
    if (oldest) delete nextBestTimes[oldest];
  }

  if (alreadyCleared) {
    return {
      isFirstClearToday: false,
      updated: {
        ...daily,
        bestTimeByDate: nextBestTimes,
      },
    };
  }

  const yesterday = getYesterdayDateKey(todayKey);
  const nextStreak =
    daily.lastClearedDate === yesterday ? Math.max(1, daily.currentStreak + 1) : 1;
  const nextClearedDates = Array.from(new Set([...daily.clearedDates, todayKey])).sort().slice(-60);

  return {
    isFirstClearToday: true,
    updated: {
      lastClearedDate: todayKey,
      clearedDates: nextClearedDates,
      totalClears: daily.totalClears + 1,
      currentStreak: nextStreak,
      bestStreak: Math.max(daily.bestStreak, nextStreak),
      bestTimeByDate: nextBestTimes,
    },
  };
}
