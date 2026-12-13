import {
  AbilityId,
  DailyProgress,
  DEFAULT_DAILY_PROGRESS,
  DEFAULT_SAVE,
  GliderId,
  GLIDERS,
  HatId,
  HATS,
  isValidGliderId,
  isValidHatId,
  SaveData,
  SKINS,
  TOTAL_MISSION_LEVELS,
} from './types';
import { isValidLanguage, LanguageCode } from './i18n';

const SAVE_KEY = 'cloud_climb_royale_save_v1';
const LANG_KEY = 'cloud_climb_royale_lang';
const HAT_STORAGE_KEY = 'cloud_climb_royale_hats_v1';
const GLIDER_STORAGE_KEY = 'cloud_climb_royale_gliders_v1';
const DAILY_STORAGE_KEY = 'cloud_climb_royale_daily_v1';
const memoryFallback = new Map<string, string>();

function readLocalFallback(key: string): unknown | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    const mem = memoryFallback.get(key);
    return mem ? JSON.parse(mem) : null;
  }
}

function writeLocalFallback(key: string, value: unknown): void {
  const serialized = JSON.stringify(value);
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    memoryFallback.set(key, serialized);
  }
}

function readStoredHatState(): { equippedHat?: HatId; unlockedHats?: HatId[] } | null {
  const raw = readLocalFallback(HAT_STORAGE_KEY);
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const equippedHat = isValidHatId(obj.equippedHat) ? obj.equippedHat : undefined;
  const unlockedHats = Array.isArray(obj.unlockedHats)
    ? obj.unlockedHats.filter((h): h is HatId => isValidHatId(h))
    : undefined;
  return { equippedHat, unlockedHats };
}

function writeStoredHatState(equippedHat: HatId, unlockedHats: HatId[]): void {
  writeLocalFallback(HAT_STORAGE_KEY, { equippedHat, unlockedHats });
}

function readStoredGliderState(): { equippedGlider?: GliderId; unlockedGliders?: GliderId[] } | null {
  const raw = readLocalFallback(GLIDER_STORAGE_KEY);
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const equippedGlider = isValidGliderId(obj.equippedGlider) ? obj.equippedGlider : undefined;
  const unlockedGliders = Array.isArray(obj.unlockedGliders)
    ? obj.unlockedGliders.filter((g): g is GliderId => isValidGliderId(g))
    : undefined;
  return { equippedGlider, unlockedGliders };
}

function writeStoredGliderState(equippedGlider: GliderId, unlockedGliders: GliderId[]): void {
  writeLocalFallback(GLIDER_STORAGE_KEY, { equippedGlider, unlockedGliders });
}

function sanitizeDailyProgress(raw: unknown): DailyProgress {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_DAILY_PROGRESS);
  const obj = raw as Record<string, unknown>;
  const isDateKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const lastClearedDate = isDateKey(obj.lastClearedDate) ? obj.lastClearedDate : null;
  const clearedDates = Array.isArray(obj.clearedDates)
    ? Array.from(new Set(obj.clearedDates.filter(isDateKey))).sort().slice(-60)
    : lastClearedDate
      ? [lastClearedDate]
      : [];
  const totalClears =
    typeof obj.totalClears === 'number' && Number.isFinite(obj.totalClears)
      ? Math.max(clearedDates.length, Math.floor(obj.totalClears))
      : clearedDates.length;
  const currentStreak =
    typeof obj.currentStreak === 'number' && Number.isFinite(obj.currentStreak)
      ? Math.max(0, Math.floor(obj.currentStreak))
      : 0;
  const bestStreak =
    typeof obj.bestStreak === 'number' && Number.isFinite(obj.bestStreak)
      ? Math.max(currentStreak, Math.floor(obj.bestStreak))
      : currentStreak;
  const bestTimeByDate: Record<string, number> = {};
  if (obj.bestTimeByDate && typeof obj.bestTimeByDate === 'object') {
    for (const [k, v] of Object.entries(obj.bestTimeByDate as Record<string, unknown>)) {
      if (isDateKey(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        bestTimeByDate[k] = Number(v.toFixed(2));
      }
    }
  }
  return {
    lastClearedDate,
    clearedDates,
    totalClears,
    currentStreak,
    bestStreak,
    bestTimeByDate,
  };
}

function readStoredDailyState(): DailyProgress | null {
  const raw = readLocalFallback(DAILY_STORAGE_KEY);
  if (!raw || typeof raw !== 'object') return null;
  return sanitizeDailyProgress(raw);
}

function writeStoredDailyState(daily: DailyProgress): void {
  writeLocalFallback(DAILY_STORAGE_KEY, daily);
}

export function readStoredLanguage(): LanguageCode | null {
  try {
    const raw = window.localStorage.getItem(LANG_KEY);
    if (isValidLanguage(raw)) return raw;
  } catch {
    const mem = memoryFallback.get(LANG_KEY);
    if (isValidLanguage(mem)) return mem;
  }
  return null;
}

export function writeStoredLanguage(lang: LanguageCode): void {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    memoryFallback.set(LANG_KEY, lang);
  }
}

export function getTotalStars(save: SaveData): number {
  let sum = 0;
  for (const k of Object.keys(save.stageStars)) {
    const v = save.stageStars[Number(k)];
    if (Number.isFinite(v)) sum += v;
  }
  return sum;
}

export function getArenaStars(save: SaveData, levelStart: number, levelEnd: number): number {
  let sum = 0;
  for (let lv = levelStart; lv <= levelEnd; lv++) {
    const v = save.stageStars[lv];
    if (Number.isFinite(v) && v > 0) sum += v;
  }
  return sum;
}

export function getProgressStars(save: SaveData): number {
  return getTotalStars(save) + save.royaleWins * 2;
}

export function isSkinUnlocked(save: SaveData, skinId: number): boolean {
  const skin = SKINS.find((s) => s.id === skinId);
  if (!skin) return false;
  if (skin.unlockStars <= 0) return true;
  return getProgressStars(save) >= skin.unlockStars;
}

export function getUnlockedHats(save: SaveData): HatId[] {
  const stars = getProgressStars(save);
  const dailyClears = save.daily?.totalClears ?? 0;
  const set = new Set<HatId>(Array.isArray(save.unlockedHats) ? save.unlockedHats : []);
  for (const hat of HATS) {
    if (hat.dailyExclusive && typeof hat.unlockDailyClears === 'number') {
      if (dailyClears >= hat.unlockDailyClears) {
        set.add(hat.id);
      }
    } else if (hat.unlockStars <= 0 || stars >= hat.unlockStars) {
      set.add(hat.id);
    }
  }
  return HATS.filter((h) => set.has(h.id)).map((h) => h.id);
}

export function isHatUnlocked(save: SaveData, hatId: HatId): boolean {
  const hat = HATS.find((h) => h.id === hatId);
  if (!hat) return false;
  if (Array.isArray(save.unlockedHats) && save.unlockedHats.includes(hatId)) return true;
  if (hat.dailyExclusive && typeof hat.unlockDailyClears === 'number') {
    return (save.daily?.totalClears ?? 0) >= hat.unlockDailyClears;
  }
  if (hat.unlockStars <= 0) return true;
  return getProgressStars(save) >= hat.unlockStars;
}

export function getUnlockedGliders(save: SaveData): GliderId[] {
  const stars = getProgressStars(save);
  const effectiveStage = getEffectiveUnlockedStage(save);
  const set = new Set<GliderId>(Array.isArray(save.unlockedGliders) ? save.unlockedGliders : []);
  for (const glider of GLIDERS) {
    if (
      glider.unlockStars <= 0 ||
      stars >= glider.unlockStars ||
      (typeof glider.unlockStage === 'number' && effectiveStage >= glider.unlockStage)
    ) {
      set.add(glider.id);
    }
  }
  return GLIDERS.filter((g) => set.has(g.id)).map((g) => g.id);
}

export function isGliderUnlocked(save: SaveData, gliderId: GliderId): boolean {
  const glider = GLIDERS.find((g) => g.id === gliderId);
  if (!glider) return false;
  if (glider.unlockStars <= 0) return true;
  if (Array.isArray(save.unlockedGliders) && save.unlockedGliders.includes(gliderId)) return true;
  if (getProgressStars(save) >= glider.unlockStars) return true;
  if (typeof glider.unlockStage === 'number' && getEffectiveUnlockedStage(save) >= glider.unlockStage) return true;
  return false;
}

export function getHighestCompletedStage(save: SaveData): number {
  let highest = 0;
  while (highest < TOTAL_MISSION_LEVELS) {
    const stars = save.stageStars[highest + 1];
    if (typeof stars === 'number' && Number.isFinite(stars) && stars > 0) {
      highest++;
    } else {
      break;
    }
  }
  return highest;
}

export function getEffectiveUnlockedStage(save: SaveData): number {
  const highestCompleted = getHighestCompletedStage(save);
  const rawUnlocked = Number.isFinite(save.unlockedStage) ? Math.floor(save.unlockedStage) : 1;
  return Math.max(1, Math.min(TOTAL_MISSION_LEVELS, Math.min(rawUnlocked, highestCompleted + 1)));
}

export function getUnlockedAbilities(unlockedStage: number): AbilityId[] {
  return SKINS.filter((skin) => unlockedStage >= skin.abilityUnlockStage).map((skin) => skin.abilityId);
}

export function isAbilityUnlocked(save: SaveData, skinId: number): boolean {
  const skin = SKINS.find((s) => s.id === skinId);
  if (!skin) return false;
  return getEffectiveUnlockedStage(save) >= skin.abilityUnlockStage;
}

export function sanitizeSave(raw: unknown): SaveData {
  const storedLang = readStoredLanguage();
  const storedHats = readStoredHatState();
  const storedGliders = readStoredGliderState();
  const storedDaily = readStoredDailyState();
  if (!raw || typeof raw !== 'object') {
    const base = structuredClone(DEFAULT_SAVE);
    if (storedLang) base.language = storedLang;
    if (storedDaily) base.daily = storedDaily;
    if (storedHats?.unlockedHats) {
      const merged = new Set<HatId>([...base.unlockedHats, ...storedHats.unlockedHats]);
      base.unlockedHats = HATS.filter((h) => merged.has(h.id)).map((h) => h.id);
    }
    base.unlockedHats = getUnlockedHats(base);
    if (storedHats?.equippedHat && isHatUnlocked(base, storedHats.equippedHat)) {
      base.equippedHat = storedHats.equippedHat;
    }
    if (storedGliders?.unlockedGliders) {
      const mergedG = new Set<GliderId>([...base.unlockedGliders, ...storedGliders.unlockedGliders]);
      base.unlockedGliders = GLIDERS.filter((g) => mergedG.has(g.id)).map((g) => g.id);
    }
    if (storedGliders?.equippedGlider && isGliderUnlocked(base, storedGliders.equippedGlider)) {
      base.equippedGlider = storedGliders.equippedGlider;
    }
    return base;
  }
  const r = raw as Record<string, unknown>;

  const rawStageStars: Record<number, number> = {};
  if (r.stageStars && typeof r.stageStars === 'object') {
    for (const [k, v] of Object.entries(r.stageStars as Record<string, unknown>)) {
      const idx = Number(k);
      if (
        Number.isInteger(idx) &&
        idx >= 1 &&
        idx <= TOTAL_MISSION_LEVELS &&
        typeof v === 'number' &&
        Number.isFinite(v)
      ) {
        const clamped = Math.max(0, Math.min(3, Math.floor(v)));
        if (clamped > 0) {
          rawStageStars[idx] = clamped;
        }
      }
    }
  }

  // Strictly require contiguous Mission Stage completion from Stage 1 so no stale,
  // corrupted, or skipped-stage save can bypass stage/ability progression.
  const stageStars: Record<number, number> = {};
  let highestCompleted = 0;
  while (highestCompleted < TOTAL_MISSION_LEVELS) {
    const nextStars = rawStageStars[highestCompleted + 1];
    if (nextStars && nextStars > 0) {
      highestCompleted++;
      stageStars[highestCompleted] = nextStars;
    } else {
      break;
    }
  }

  const unlockedStage = Math.max(1, Math.min(TOTAL_MISSION_LEVELS, highestCompleted + 1));

  const nickname =
    typeof r.nickname === 'string' && r.nickname.trim().length > 0
      ? r.nickname.trim().slice(0, 14)
      : DEFAULT_SAVE.nickname;

  const language: LanguageCode = isValidLanguage(r.language)
    ? r.language
    : storedLang ?? DEFAULT_SAVE.language;

  const royaleWins =
    typeof r.royaleWins === 'number' && Number.isFinite(r.royaleWins)
      ? Math.max(0, Math.floor(r.royaleWins))
      : 0;

  // Strictly derive unlocked abilities from Mission Stage milestones so no
  // ability can ever be active before reaching its required stage.
  const unlockedAbilities = getUnlockedAbilities(unlockedStage);

  const rawUnlockedHats = Array.isArray(r.unlockedHats)
    ? r.unlockedHats.filter((h): h is HatId => isValidHatId(h))
    : [];
  const mergedHats = new Set<HatId>([...rawUnlockedHats, ...(storedHats?.unlockedHats ?? [])]);

  const rawUnlockedGliders = Array.isArray(r.unlockedGliders)
    ? r.unlockedGliders.filter((g): g is GliderId => isValidGliderId(g))
    : [];
  const mergedGliders = new Set<GliderId>([...rawUnlockedGliders, ...(storedGliders?.unlockedGliders ?? [])]);

  const rawDaily = sanitizeDailyProgress(r.daily);
  const daily: DailyProgress = storedDaily
    ? {
        lastClearedDate:
          storedDaily.lastClearedDate &&
          (!rawDaily.lastClearedDate || storedDaily.lastClearedDate > rawDaily.lastClearedDate)
            ? storedDaily.lastClearedDate
            : rawDaily.lastClearedDate,
        clearedDates: Array.from(new Set([...rawDaily.clearedDates, ...storedDaily.clearedDates])).sort().slice(-60),
        totalClears: Math.max(rawDaily.totalClears, storedDaily.totalClears),
        currentStreak:
          storedDaily.lastClearedDate &&
          (!rawDaily.lastClearedDate || storedDaily.lastClearedDate >= rawDaily.lastClearedDate)
            ? Math.max(rawDaily.currentStreak, storedDaily.currentStreak)
            : rawDaily.currentStreak,
        bestStreak: Math.max(rawDaily.bestStreak, storedDaily.bestStreak),
        bestTimeByDate: { ...(rawDaily.bestTimeByDate ?? {}), ...(storedDaily.bestTimeByDate ?? {}) },
      }
    : rawDaily;

  const sanitized: SaveData = {
    schemaVersion: 10,
    nickname,
    selectedSkin: 0,
    equippedHat: 'none',
    unlockedHats: Array.from(mergedHats),
    equippedGlider: 'none',
    unlockedGliders: Array.from(mergedGliders),
    unlockedStage,
    stageStars,
    royaleWins,
    muted: Boolean(r.muted),
    language,
    unlockedAbilities,
    daily,
    // Players who already progressed past stage 1 skip the first-time welcome
    seenGuide: r.seenGuide === true || unlockedStage > 1,
  };

  sanitized.unlockedHats = getUnlockedHats(sanitized);
  sanitized.unlockedGliders = getUnlockedGliders(sanitized);

  const candidateSkin =
    typeof r.selectedSkin === 'number' && Number.isFinite(r.selectedSkin)
      ? Math.max(0, Math.min(SKINS.length - 1, Math.floor(r.selectedSkin)))
      : 0;
  sanitized.selectedSkin = isSkinUnlocked(sanitized, candidateSkin) ? candidateSkin : 0;

  const candidateHat = isValidHatId(r.equippedHat)
    ? r.equippedHat
    : storedHats?.equippedHat ?? 'none';
  sanitized.equippedHat = isHatUnlocked(sanitized, candidateHat) ? candidateHat : 'none';

  const candidateGlider = isValidGliderId(r.equippedGlider)
    ? r.equippedGlider
    : storedGliders?.equippedGlider ?? 'none';
  sanitized.equippedGlider = isGliderUnlocked(sanitized, candidateGlider) ? candidateGlider : 'none';

  return sanitized;
}

function needsSaveMigration(raw: unknown, sanitized: SaveData): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  if (r.schemaVersion !== sanitized.schemaVersion) return true;
  if (r.unlockedStage !== sanitized.unlockedStage) return true;
  if (r.equippedHat !== sanitized.equippedHat) return true;
  if (r.equippedGlider !== sanitized.equippedGlider) return true;
  const rawAbilities = Array.isArray(r.unlockedAbilities) ? r.unlockedAbilities : [];
  if (rawAbilities.length !== sanitized.unlockedAbilities.length) return true;
  return sanitized.unlockedAbilities.some((id, idx) => rawAbilities[idx] !== id);
}

export async function loadSaveData(): Promise<SaveData> {
  const pfStorage = window.pillowfort?.storage;
  let raw: unknown = null;
  if (pfStorage) {
    try {
      raw = await Promise.race([
        pfStorage.get<SaveData>(SAVE_KEY, undefined),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
      ]);
    } catch {
      raw = readLocalFallback(SAVE_KEY);
    }
  } else {
    raw = readLocalFallback(SAVE_KEY);
  }
  const sanitized = sanitizeSave(raw);
  if (needsSaveMigration(raw, sanitized)) {
    void persistSaveData(sanitized);
  }
  return sanitized;
}

export async function persistSaveData(save: SaveData): Promise<void> {
  save.unlockedHats = getUnlockedHats(save);
  save.unlockedGliders = getUnlockedGliders(save);
  writeStoredLanguage(save.language);
  writeStoredHatState(save.equippedHat, save.unlockedHats);
  writeStoredGliderState(save.equippedGlider, save.unlockedGliders);
  writeStoredDailyState(save.daily);
  const pfStorage = window.pillowfort?.storage;
  if (pfStorage) {
    try {
      await pfStorage.set(SAVE_KEY, save);
      return;
    } catch {
      // fall through
    }
  }
  writeLocalFallback(SAVE_KEY, save);
}

export function registerAutoSave(getSave: () => SaveData): () => void {
  const pfStorage = window.pillowfort?.storage;
  if (pfStorage?.onAutoSave) {
    return pfStorage.onAutoSave(() => ({ [SAVE_KEY]: getSave() }), { intervalMs: 12000 });
  }
  return () => {};
}

export function setTouchGamepad(
  active: boolean,
  onLook?: (dx: number, dy: number) => void,
  labels?: { jump: string; dash: string; emote?: string },
): void {
  if (!active) {
    window.pillowfort?.gamepad?.setControls(null);
    return;
  }
  window.pillowfort?.gamepad?.setControls({
    dpad: 'wasd',
    a: { label: labels?.jump ?? 'Jump', key: 'Space' },
    b: { label: labels?.dash ?? 'Dash', key: 'Shift' },
    x: { label: labels?.emote ?? 'Emote', key: 'KeyC' },
    look: onLook,
  });
}

export function hasPlatformGamepad(): boolean {
  return Boolean(window.pillowfort?.gamepad);
}
