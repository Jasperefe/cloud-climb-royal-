import type { LanguageCode } from './i18n';

export type ScreenMode = 'title' | 'playing' | 'gameover';
export type GameModeType = 'lobby' | 'mission' | 'daily';

export type DailyModifierId =
  | 'low_gravity'
  | 'turbo_wind'
  | 'lava_rush'
  | 'icy_tiles'
  | 'hyper_dash'
  | 'extra_trampolines';

export interface DailyProgress {
  lastClearedDate: string | null;
  clearedDates: string[];
  totalClears: number;
  currentStreak: number;
  bestStreak: number;
  bestTimeByDate?: Record<string, number>;
}

export const DEFAULT_DAILY_PROGRESS: DailyProgress = {
  lastClearedDate: null,
  clearedDates: [],
  totalClears: 0,
  currentStreak: 0,
  bestStreak: 0,
  bestTimeByDate: {},
};

export const TOTAL_MISSION_LEVELS = 160;
/** Original campaign length; difficulty curve for stages 1..100 is pinned to this. */
export const CLASSIC_MISSION_LEVELS = 100;
export const LEVELS_PER_ARENA = 20;

export type ArenaId =
  | 'golden_cloudlands'
  | 'sunset_citadel'
  | 'neon_lava_spire'
  | 'starlight_observatory'
  | 'cosmic_crown_peak'
  | 'frostbite_glacier'
  | 'thunderstorm_skyway'
  | 'candy_bounce_kingdom';

export type MissionObjectiveType =
  | 'time_trial'
  | 'star_collector'
  | 'rising_lava'
  | 'checkpoint_gauntlet'
  | 'cosmic_crown';

export type AbilityId =
  | 'sky_hop'
  | 'turbo_dash'
  | 'cloud_glide'
  | 'spring_boots'
  | 'star_magnet'
  | 'lava_bounce'
  | 'storm_anchor';

export interface SkinDef {
  id: number;
  name: string;
  bodyColor: string;
  hatPrimary: string;
  hatAccent: string;
  hatIndex: number; // 0..5 matches Hat_0..Hat_5 in climber.glb
  icon: string;
  unlockStars: number; // 0 = unlocked from start
  abilityId: AbilityId;
  abilityIcon: string;
  abilityAccent: string;
  abilityUnlockStage: number; // Mission Stage milestone (1..160)
  /** Reuse another climber's 3D model (index into climber_N.glb). Defaults to the skin id. */
  modelIndex?: number;
  /** Recolor the model's armor/outfit materials for skins that share a model. */
  armorTint?: string;
}

export const SKINS: SkinDef[] = [
  {
    id: 0,
    name: 'Sky Runner',
    bodyColor: '#29b6f6',
    hatPrimary: '#ff5d6c',
    hatAccent: '#ffe066',
    hatIndex: 0,
    icon: '🧢',
    unlockStars: 0,
    abilityId: 'sky_hop',
    abilityIcon: '🪽',
    abilityAccent: '#38bdf8',
    // Double jump: ready for the wide gaps of Starlight Observatory (61-80)
    abilityUnlockStage: 60,
  },
  {
    id: 1,
    name: 'Coral Cozy',
    bodyColor: '#ff6b6b',
    hatPrimary: '#7c3aed',
    hatAccent: '#ffffff',
    hatIndex: 1,
    icon: '🧶',
    unlockStars: 0,
    abilityId: 'turbo_dash',
    abilityIcon: '🚀',
    abilityAccent: '#ff5d6c',
    abilityUnlockStage: 20,
  },
  {
    id: 2,
    name: 'Mint Halo',
    bodyColor: '#10d998',
    hatPrimary: '#ffca28',
    hatAccent: '#fff4c2',
    hatIndex: 2,
    icon: '😇',
    unlockStars: 0,
    abilityId: 'cloud_glide',
    abilityIcon: '☁️',
    abilityAccent: '#34d399',
    abilityUnlockStage: 50,
  },
  {
    id: 3,
    name: 'Sunny Spin',
    bodyColor: '#ffb703',
    hatPrimary: '#0288d1',
    hatAccent: '#ff5d6c',
    hatIndex: 3,
    icon: '🚁',
    unlockStars: 2,
    abilityId: 'spring_boots',
    abilityIcon: '🌀',
    abilityAccent: '#fbbf24',
    // Higher jump: the Sunset Citadel's tall ledges (21-40)
    abilityUnlockStage: 30,
  },
  {
    id: 4,
    name: 'Star Mage',
    bodyColor: '#2563eb',
    hatPrimary: '#1e3a8a',
    hatAccent: '#ffca28',
    hatIndex: 4,
    icon: '🤖',
    unlockStars: 5,
    abilityId: 'star_magnet',
    abilityIcon: '🧲',
    abilityAccent: '#38bdf8',
    abilityUnlockStage: 8,
  },
  {
    id: 5,
    name: 'Royal Peak',
    bodyColor: '#6d28d9',
    hatPrimary: '#1e1633',
    hatAccent: '#ffca28',
    hatIndex: 5,
    icon: '🧙',
    unlockStars: 8,
    abilityId: 'lava_bounce',
    abilityIcon: '🔥',
    abilityAccent: '#fb7185',
    // Lava rescue: unlocked right before the Neon Lava Spire (41-60)
    abilityUnlockStage: 40,
  },
  {
    id: 6,
    name: 'Storm Anchor',
    bodyColor: '#0f766e',
    hatPrimary: '#134e4a',
    hatAccent: '#facc15',
    hatIndex: 1,
    icon: '⚓',
    unlockStars: 150,
    abilityId: 'storm_anchor',
    abilityIcon: '⚓',
    abilityAccent: '#2dd4bf',
    // Knockback resistance: earned by finishing the classic campaign, built for stages 101-160
    abilityUnlockStage: 100,
    modelIndex: 1,
    armorTint: '#14b8a6',
  },
];

export type HatId =
  | 'none'
  | 'party_hat'
  | 'propeller_cap'
  | 'bunny_ears'
  | 'chef_hat'
  | 'star_halo'
  | 'royal_crown'
  | 'sunburst_visor'
  | 'storm_cloud_cap'
  | 'comet_tiara'
  | 'golden_compass_helm';

export interface HatDef {
  id: HatId;
  icon: string;
  swatchBg: string;
  accentColor: string;
  unlockStars: number;
  dailyExclusive?: boolean;
  unlockDailyClears?: number;
}

export const HATS: HatDef[] = [
  {
    id: 'none',
    icon: '✨',
    swatchBg: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 100%)',
    accentColor: '#64748b',
    unlockStars: 0,
  },
  {
    id: 'party_hat',
    icon: '🎉',
    swatchBg: 'linear-gradient(135deg, #ff8593 0%, #ff5d6c 100%)',
    accentColor: '#ff5d6c',
    unlockStars: 0,
  },
  {
    id: 'propeller_cap',
    icon: '🚁',
    swatchBg: 'linear-gradient(135deg, #56ccf9 0%, #29b6f6 100%)',
    accentColor: '#29b6f6',
    unlockStars: 0,
  },
  {
    id: 'bunny_ears',
    icon: '🐰',
    swatchBg: 'linear-gradient(135deg, #fbcfe8 0%, #f472b6 100%)',
    accentColor: '#ec4899',
    unlockStars: 2,
  },
  {
    id: 'chef_hat',
    icon: '👨‍🍳',
    swatchBg: 'linear-gradient(135deg, #ffffff 0%, #e2e8f0 100%)',
    accentColor: '#f43f5e',
    unlockStars: 4,
  },
  {
    id: 'star_halo',
    icon: '🌟',
    swatchBg: 'linear-gradient(135deg, #c4b5fd 0%, #8b5cf6 100%)',
    accentColor: '#8b5cf6',
    unlockStars: 6,
  },
  {
    id: 'royal_crown',
    icon: '👑',
    swatchBg: 'linear-gradient(135deg, #ffe77a 0%, #f59e0b 100%)',
    accentColor: '#e69d00',
    unlockStars: 10,
  },
  {
    id: 'sunburst_visor',
    icon: '☀️',
    swatchBg: 'linear-gradient(135deg, #ffe066 0%, #fb923c 100%)',
    accentColor: '#f97316',
    unlockStars: 0,
    dailyExclusive: true,
    unlockDailyClears: 1,
  },
  {
    id: 'storm_cloud_cap',
    icon: '⛈️',
    swatchBg: 'linear-gradient(135deg, #60a5fa 0%, #4f46e5 100%)',
    accentColor: '#6366f1',
    unlockStars: 0,
    dailyExclusive: true,
    unlockDailyClears: 3,
  },
  {
    id: 'comet_tiara',
    icon: '☄️',
    swatchBg: 'linear-gradient(135deg, #67e8f9 0%, #a855f7 100%)',
    accentColor: '#a855f7',
    unlockStars: 0,
    dailyExclusive: true,
    unlockDailyClears: 5,
  },
  {
    id: 'golden_compass_helm',
    icon: '🧭',
    swatchBg: 'linear-gradient(135deg, #fde047 0%, #0ea5e9 100%)',
    accentColor: '#eab308',
    unlockStars: 0,
    dailyExclusive: true,
    unlockDailyClears: 7,
  },
];

export const DAILY_EXCLUSIVE_HATS: HatDef[] = HATS.filter((h) => h.dailyExclusive);

export const VALID_HAT_IDS = new Set<HatId>(HATS.map((h) => h.id));

export function isValidHatId(val: unknown): val is HatId {
  return typeof val === 'string' && VALID_HAT_IDS.has(val as HatId);
}

export type GliderId =
  | 'none'
  | 'cloud_feather'
  | 'aero_hang'
  | 'starlight_wings'
  | 'phoenix_gold';

export interface GliderDef {
  id: GliderId;
  icon: string;
  swatchBg: string;
  accentColor: string;
  unlockStars: number;
  unlockStage?: number; // Optional early stage alternative unlock (e.g. Stage 3 OR 3 Mission Stars)
}

export const GLIDERS: GliderDef[] = [
  {
    id: 'none',
    icon: '✖️',
    swatchBg: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 100%)',
    accentColor: '#64748b',
    unlockStars: 0,
  },
  {
    id: 'cloud_feather',
    icon: '🪽',
    swatchBg: 'linear-gradient(135deg, #e0f7ff 0%, #38bdf8 100%)',
    accentColor: '#38bdf8',
    unlockStars: 3,
    unlockStage: 3,
  },
  {
    id: 'aero_hang',
    icon: '🪁',
    swatchBg: 'linear-gradient(135deg, #ff8593 0%, #29b6f6 100%)',
    accentColor: '#ff5d6c',
    unlockStars: 8,
  },
  {
    id: 'starlight_wings',
    icon: '🌌',
    swatchBg: 'linear-gradient(135deg, #c084fc 0%, #38bdf8 100%)',
    accentColor: '#a855f7',
    unlockStars: 16,
  },
  {
    id: 'phoenix_gold',
    icon: '🔥',
    swatchBg: 'linear-gradient(135deg, #ffe066 0%, #ff5d6c 100%)',
    accentColor: '#f59e0b',
    unlockStars: 26,
  },
];

export const VALID_GLIDER_IDS = new Set<GliderId>(GLIDERS.map((g) => g.id));

export function isValidGliderId(val: unknown): val is GliderId {
  return typeof val === 'string' && VALID_GLIDER_IDS.has(val as GliderId);
}

export interface MissionStageDef {
  id: number; // 1..100
  arenaId: ArenaId;
  arenaIndex: number; // 0..4
  objectiveType: MissionObjectiveType;
  objectiveIcon: string;
  timeLimit?: number;
  targetStars?: number;
  hasLava: boolean;
  lavaSpeed: number;
  lavaDelay: number;
  hasWindmills: boolean;
  hasDisappearing: boolean;
  hasMoving: boolean;
  hasBoostPads: boolean;
  hasTrampolines: boolean;
  hasBumpers: boolean;
  hasConveyors: boolean;
  conveyorRatio: number;
  conveyorSpeed: number;
  hasPendulums: boolean;
  pendulumCount: number;
  pendulumSpeed: number;
  hasShockwaves: boolean;
  shockwaveCount: number;
  shockwavePeriod: number;
  zipRingCount: number;
  geyserCount: number;
  popUpPadCount: number;
  mysteryCrateCount: number;
  rainbowGateCount: number;
  hasSeesaws: boolean;
  seesawRatio: number;
  comboFeverEnabled: boolean;
  starfallEnabled: boolean;
  noFallCheckpoints: boolean;
  totalSteps: number;
  summitHeight: number;
  checkpointCount: number;
  platformWidth: number;
  stepDy: number;
  minStepDist: number;
  maxStepDist: number;
  movingRatio: number;
  movingSpeed: number;
  movingAmp: number;
  disappearingRatio: number;
  vanishShakeSec: number;
  windmillInterval: number;
  windmillSpeed: number;
  windmillRadius: number;
  bumperInterval: number;
  parTime3Star: number;
  parTime2Star: number;
  isBossLevel: boolean;
  /** Signature rule for the expansion arenas (101+). */
  signature?: ArenaSignature;
  trampolineEvery: number;
}

export type ArenaSignature = 'glacier' | 'storm' | 'candy';

const ARENA_IDS: ArenaId[] = [
  'golden_cloudlands',
  'sunset_citadel',
  'neon_lava_spire',
  'starlight_observatory',
  'cosmic_crown_peak',
  'frostbite_glacier',
  'thunderstorm_skyway',
  'candy_bounce_kingdom',
];

function buildMissionStageDef(id: number): MissionStageDef {
  const level = Math.max(1, Math.min(TOTAL_MISSION_LEVELS, Math.floor(id)));
  const arenaIndex = Math.min(ARENA_IDS.length - 1, Math.floor((level - 1) / LEVELS_PER_ARENA));
  const arenaId = ARENA_IDS[arenaIndex];
  const signature: ArenaSignature | undefined =
    arenaId === 'frostbite_glacier'
      ? 'glacier'
      : arenaId === 'thunderstorm_skyway'
        ? 'storm'
        : arenaId === 'candy_bounce_kingdom'
          ? 'candy'
          : undefined;
  // Classic stages 1..100 ramp the shared geometry curve from 0 to 1. Expansion stages (101+)
  // start at the classic maximum and keep getting harder through `expansionT`, which raises
  // tower length, hazard speeds and lava pace on top of each arena's signature rule.
  const tNorm = signature ? 1 : (level - 1) / (CLASSIC_MISSION_LEVELS - 1); // 0.0 .. 1.0
  const expansionT = signature
    ? (level - CLASSIC_MISSION_LEVELS - 1) / (TOTAL_MISSION_LEVELS - CLASSIC_MISSION_LEVELS - 1)
    : 0; // 0.0 at stage 101 .. 1.0 at stage 160
  // Brisk early-to-mid difficulty ramp so every stage feels noticeably harder than the previous one
  const tCurve = Math.pow(tNorm, 0.78);
  const isBossLevel = level % 10 === 0;

  // Deterministic objective rotation with milestone stages tailored to each unlockable ability
  let objectiveType: MissionObjectiveType;
  if (level === 1) {
    objectiveType = 'time_trial';
  } else if (level === 2 || level === 8 || level === 101) {
    // Stage 8 unlocks Star Magnet -> Star Collector showcase!
    objectiveType = 'star_collector';
  } else if (level === 3 || level === 40) {
    // Stage 40 unlocks Lava Bounce -> Rising Lava showcase!
    objectiveType = 'rising_lava';
  } else if (level === 4 || level === 30) {
    // Stage 30 unlocks Spring Boots -> High-ledge Checkpoint Gauntlet!
    objectiveType = 'checkpoint_gauntlet';
  } else if (level === 20) {
    // Stage 20 unlocks Turbo Dash -> High-speed Boss Time Trial!
    objectiveType = 'time_trial';
  } else if (level === 5 || level === 50 || level === 60 || isBossLevel || level % 5 === 0) {
    // Stage 50 (Cloud Glide), 60 (Sky Hop) & 100 (Storm Anchor) -> Grand Cosmic Crown climbs!
    objectiveType = 'cosmic_crown';
  } else {
    const cycle: MissionObjectiveType[] = [
      'time_trial',
      'star_collector',
      'rising_lava',
      'checkpoint_gauntlet',
    ];
    objectiveType = cycle[(level + arenaIndex) % cycle.length];
  }

  const objectiveIcon =
    objectiveType === 'time_trial'
      ? '⏱'
      : objectiveType === 'star_collector'
        ? '★'
        : objectiveType === 'rising_lava'
          ? '🔥'
          : objectiveType === 'checkpoint_gauntlet'
            ? '🚩'
            : '👑';

  // Smoothly escalating tower height (18 steps at Lv1 -> 72 steps at Lv100, +3 on boss levels)
  // Tower length never shrinks from one stage to the next: boss stages add +3 steps and the
  // stages after a boss hold that height until the normal curve catches up.
  const rawSteps = (lv: number): number =>
    lv > CLASSIC_MISSION_LEVELS
      ? 69 + Math.round(((lv - CLASSIC_MISSION_LEVELS - 1) / (TOTAL_MISSION_LEVELS - CLASSIC_MISSION_LEVELS - 1)) * 15)
      : Math.round(18 + ((lv - 1) / (CLASSIC_MISSION_LEVELS - 1)) * 51);
  const prevBoss = Math.floor((level - 1) / 10) * 10;
  const baseSteps = isBossLevel
    ? rawSteps(level) + 3
    : Math.max(rawSteps(level), prevBoss >= 10 ? rawSteps(prevBoss) + 3 : 0);
  const stepDy = Number((1.38 + tCurve * 0.56).toFixed(3)); // 1.38 -> 1.94 (max jump is 2.83)
  const summitHeight = Math.round(baseSteps * stepDy);

  // Forgiving checkpoints on early stages (1-4 get 2), then scaled by tower length
  const earlyEase = level <= 4 ? (5 - level) / 4 : 0; // 1.0 at Lv1 -> 0.25 at Lv4 -> 0 at Lv5+
  const checkpointCount = level <= 4 ? 2 : baseSteps < 24 ? 1 : baseSteps < 40 ? 2 : baseSteps < 56 ? 3 : 4;

  // Platform width starts welcoming (4.35u at Lv1) and narrows noticeably every stage down to 2.32u at Lv100
  const platformWidth = Number(Math.max(2.32, 4.10 - tCurve * 1.78 + earlyEase * 0.25).toFixed(2));
  // Horizontal gap distances grow every stage (3.85u -> 5.32u max, 2.70u -> 3.85u min — always jumpable!)
  const minStepDist = Number((2.70 + tCurve * 1.15).toFixed(2));
  const maxStepDist = Number((3.85 + tCurve * 1.47).toFixed(2));

  // Progressive obstacle pacing: Stage 1 is clean platforming + light slow moving tiles
  const hasMoving = true;
  const movingRatio = Number((level === 1 ? 0.14 : 0.17 + tCurve * 0.27).toFixed(3));
  const movingSpeed = Number((1.05 + tCurve * 2.30).toFixed(2)); // 1.05 at Lv1 -> 3.35 at Lv100
  const movingAmp = Number((1.55 + tCurve * 1.80).toFixed(2)); // 1.55 -> 3.35

  // Crumbling / disappearing tiles unlock at Stage 2, decay faster every stage!
  const hasDisappearing = level >= 2;
  const disappearingRatio = hasDisappearing
    ? Number((0.10 + tCurve * 0.26 + (objectiveType === 'cosmic_crown' ? 0.04 : 0)).toFixed(3))
    : 0;
  const vanishShakeSec = Number(Math.max(0.46, 1.18 - tCurve * 0.72).toFixed(2)); // 1.18s at Lv2 -> 0.46s at Lv100

  // Spinning windmill bars unlock at Stage 3 (upper tower first), speed up noticeably every stage!
  const hasWindmills = level >= 3;
  const windmillInterval = Math.max(3, Math.round(7.0 - tCurve * 4.0)); // every 7 steps -> every 3 steps
  const windmillSpeed = Number((1.45 + tCurve * 3.15).toFixed(2)); // 1.45 at Lv3 -> 4.60 at Lv100
  const windmillRadius = Number((2.50 + tCurve * 0.90).toFixed(2));

  // Bouncy bumper pillars unlock at Stage 2
  const hasBumpers = level >= 2;
  const bumperInterval = Math.max(3, Math.round(7.0 - tCurve * 4.0)); // every 7 steps -> every 3 steps

  // Trampolines unlock at Stage 3; Boost Pads appear lightly from Stage 1 (upper half on Stage 1-2)
  const hasTrampolines = level >= 3;
  const hasBoostPads = true;

  // NEW Mechanic #1: Sky Conveyor / Boost-Slide Tiles (unlocks Stage 8+)
  const hasConveyors = level >= 8;
  const conveyorRatio = hasConveyors ? Number((0.10 + Math.min(0.15, (level - 8) * 0.0022)).toFixed(3)) : 0;
  const conveyorSpeed = hasConveyors ? Number((4.2 + Math.min(3.8, (level - 8) * 0.042)).toFixed(2)) : 0;

  // NEW Mechanic #2: Swinging Sky Pendulums (unlocks Stage 12+)
  const hasPendulums = level >= 12;
  const pendulumCount = !hasPendulums ? 0 : level >= 65 ? 5 : level >= 42 ? 4 : level >= 26 ? 3 : level >= 16 ? 2 : 1;
  const pendulumSpeed = hasPendulums ? Number((1.65 + Math.min(1.80, (level - 12) * 0.0205)).toFixed(2)) : 0;

  // NEW Mechanic #3: Timed Shockwave Rings (unlocks Stage 16+)
  const hasShockwaves = level >= 16;
  const shockwaveCount = !hasShockwaves ? 0 : level >= 70 ? 5 : level >= 48 ? 4 : level >= 30 ? 3 : level >= 20 ? 2 : 1;
  const shockwavePeriod = hasShockwaves ? Number(Math.max(1.85, 3.25 - (level - 16) * 0.0165).toFixed(2)) : 3.2;

  // Paced Exciting Feature Unlocks (keep Stages 1-5 clean & uncluttered!)
  const zipRingCount =
    level < 4 ? 0 : level < 6 ? 1 : level < 12 ? 2 : level < 30 ? 3 : level < 60 ? 4 : 5;
  const popUpPadCount =
    level < 6 ? 0 : level < 10 ? 1 : level < 25 ? 2 : level < 50 ? 3 : 4;
  const geyserCount =
    level < 8 ? 0 : level < 14 ? 1 : level < 30 ? 2 : level < 55 ? 3 : 4;
  const mysteryCrateCount =
    level < 6 ? 0 : level < 12 ? 1 : level < 30 ? 2 : level < 60 ? 3 : 4;
  const rainbowGateCount =
    level < 10 ? 0 : level < 20 ? 1 : level < 45 ? 2 : 3;
  const hasSeesaws = level >= 14;
  const seesawRatio = hasSeesaws ? Number((0.09 + Math.min(0.07, (level - 14) * 0.0009)).toFixed(3)) : 0;
  const comboFeverEnabled = level >= 6;
  const starfallEnabled = level >= 10;

  // Rising lava on rising_lava, cosmic_crown, and Neon Lava Spire / high-tier levels
  const hasLava =
    objectiveType === 'rising_lava' ||
    objectiveType === 'cosmic_crown' ||
    (arenaId === 'neon_lava_spire' && level >= 41) ||
    (level >= 60 && level % 2 === 1);
  const lavaDelay = Number(Math.max(1.4, 4.4 - tCurve * 3.0).toFixed(2));
  const lavaSpeed = Number(
    (
      1.05 +
      tCurve * 1.80 +
      (objectiveType === 'rising_lava' ? 0.18 : 0) +
      (isBossLevel ? 0.16 : 0)
    ).toFixed(2),
  );

  // Tighter, more exciting objective targets & par times
  const estClimbSec = baseSteps * (1.42 - tCurve * 0.24);
  const timeLimit =
    objectiveType === 'time_trial'
      ? Math.max(24, Math.round(estClimbSec * (1.72 - tCurve * 0.42)))
      : undefined;

  const targetStars =
    objectiveType === 'star_collector'
      ? Math.min(26, Math.max(7, Math.round(7 + tCurve * 19)))
      : undefined;

  const noFallCheckpoints = objectiveType === 'checkpoint_gauntlet';
  const parTime3Star = Math.round(estClimbSec * 1.02);
  const parTime2Star = Math.round(estClimbSec * 1.42);

  const result: MissionStageDef = {
    id: level,
    arenaId,
    arenaIndex,
    objectiveType,
    objectiveIcon,
    timeLimit,
    targetStars,
    hasLava,
    lavaSpeed,
    lavaDelay,
    hasWindmills,
    hasDisappearing,
    hasMoving,
    hasBoostPads,
    hasTrampolines,
    hasBumpers,
    hasConveyors,
    conveyorRatio,
    conveyorSpeed,
    hasPendulums,
    pendulumCount,
    pendulumSpeed,
    hasShockwaves,
    shockwaveCount,
    shockwavePeriod,
    zipRingCount,
    geyserCount,
    popUpPadCount,
    mysteryCrateCount,
    rainbowGateCount,
    hasSeesaws,
    seesawRatio,
    comboFeverEnabled,
    starfallEnabled,
    noFallCheckpoints,
    totalSteps: baseSteps,
    summitHeight,
    checkpointCount,
    platformWidth,
    stepDy,
    minStepDist,
    maxStepDist,
    movingRatio,
    movingSpeed,
    movingAmp,
    disappearingRatio,
    vanishShakeSec,
    windmillInterval,
    windmillSpeed,
    windmillRadius,
    bumperInterval,
    parTime3Star,
    parTime2Star,
    isBossLevel,
    signature,
    trampolineEvery: 9,
  };
  if (signature) applyArenaSignature(result, expansionT);
  return result;
}

/**
 * Expansion arenas each bend the shared tower generator around one signature rule so they
 * play differently from the classic five, not just look different.
 */
function applyArenaSignature(d: MissionStageDef, e: number): void {
  const local = ((d.id - 1) % LEVELS_PER_ARENA) / (LEVELS_PER_ARENA - 1); // 0..1 inside the arena
  // Shared expansion ramp (e: 0 at stage 101 -> 1 at stage 160) so difficulty keeps climbing past 100
  d.movingSpeed = Number((d.movingSpeed * (1 + 0.18 * e)).toFixed(2));
  d.windmillSpeed = Number((d.windmillSpeed * (1 + 0.15 * e)).toFixed(2));
  d.pendulumSpeed = Number((d.pendulumSpeed * (1 + 0.15 * e)).toFixed(2));
  d.vanishShakeSec = Number(Math.max(0.36, d.vanishShakeSec - 0.1 * e).toFixed(2));
  d.lavaSpeed = Number((d.lavaSpeed + 0.45 * e).toFixed(2));
  d.lavaDelay = Number(Math.max(1.1, d.lavaDelay - 0.3 * e).toFixed(2));
  if (d.signature === 'glacier') {
    // FROSTBITE GLACIER: every tile is slick ice. Momentum control is the whole game.
    // No lava (it's frozen!) and no crumbling tiles; instead wider ice slabs, ice slides and tilting floes.
    if (d.objectiveType === 'rising_lava') d.objectiveType = 'star_collector';
    if (d.objectiveType === 'star_collector') {
      d.objectiveIcon = '★';
      d.targetStars = Math.round(10 + local * 10);
    }
    d.hasLava = false;
    d.disappearingRatio = 0;
    d.hasDisappearing = false;
    // Wider ice slabs at first, narrowing as the glacier goes on
    d.platformWidth = Number((d.platformWidth + 0.55 - 0.3 * local).toFixed(2));
    d.conveyorRatio = 0.2;
    d.conveyorSpeed = Number((3.6 + local * 1.6).toFixed(2));
    d.seesawRatio = 0.16;
    d.movingRatio = Number((0.12 + local * 0.08).toFixed(3));
    d.movingSpeed = Number((d.movingSpeed * (0.7 + 0.1 * local)).toFixed(2));
    d.windmillInterval = Math.max(4, d.windmillInterval + 1);
    d.windmillSpeed = Number((d.windmillSpeed * 0.75).toFixed(2));
    d.shockwaveCount = 0;
    d.hasShockwaves = false;
    d.geyserCount = 0;
  } else if (d.signature === 'storm') {
    // THUNDERSTORM SKYWAY: almost nothing stands still. Storm-tossed platforms, thunder
    // shockwaves on a fast beat, and updraft geysers & wind rings to ride between gaps.
    d.movingRatio = Number((0.48 + local * 0.14).toFixed(3));
    d.movingSpeed = Number((d.movingSpeed * 0.85).toFixed(2));
    d.disappearingRatio = Number((d.disappearingRatio * 0.25).toFixed(3));
    d.conveyorRatio = 0.04;
    d.seesawRatio = 0.04;
    d.hasShockwaves = true;
    d.shockwaveCount = 5 + Math.round(local * 3);
    d.shockwavePeriod = Number(Math.max(1.7, 2.6 - local * 0.8).toFixed(2));
    d.geyserCount = 6 + Math.round(local * 3);
    d.zipRingCount = 7;
    d.hasWindmills = false;
    d.platformWidth = Number((d.platformWidth + 0.3 - 0.2 * local).toFixed(2));
    d.hasLava = d.objectiveType === 'rising_lava' || d.objectiveType === 'cosmic_crown';
  } else if (d.signature === 'candy') {
    d.hasLava = d.objectiveType === 'rising_lava' || d.objectiveType === 'cosmic_crown';
    // CANDY BOUNCE KINGDOM: a sugar-rush tower of trampolines, pop-up pads and bumpers.
    // You spend more time in the air than on the ground - aim your landings!
    d.trampolineEvery = 3;
    d.hasTrampolines = true;
    d.popUpPadCount = 6 + Math.round(local * 2);
    d.hasBumpers = true;
    d.bumperInterval = 2;
    d.mysteryCrateCount = 5;
    d.rainbowGateCount = 4;
    d.hasWindmills = false;
    d.hasPendulums = true;
    d.pendulumCount = 4 + Math.round(local * 3);
    d.disappearingRatio = Number((d.disappearingRatio * 0.35).toFixed(3));
    d.conveyorRatio = 0.03;
    d.seesawRatio = 0.08;
    d.movingRatio = Number((d.movingRatio * 0.6).toFixed(3));
    d.comboFeverEnabled = true;
  }
}

export const MISSION_STAGES: MissionStageDef[] = Array.from(
  { length: TOTAL_MISSION_LEVELS },
  (_, idx) => buildMissionStageDef(idx + 1),
);

// Ratchet pass: hazard speeds never drop from one stage to the next, so every stage is at
// least as fast and punishing as the one before it (objective/boss bonuses carry forward).
for (let i = 1; i < MISSION_STAGES.length; i++) {
  const prev = MISSION_STAGES[i - 1];
  const cur = MISSION_STAGES[i];
  cur.lavaSpeed = Math.max(cur.lavaSpeed, prev.lavaSpeed);
  cur.lavaDelay = Math.min(cur.lavaDelay, prev.lavaDelay);
  cur.movingSpeed = Math.max(cur.movingSpeed, prev.movingSpeed);
  cur.windmillSpeed = Math.max(cur.windmillSpeed, prev.windmillSpeed);
  cur.pendulumSpeed = Math.max(cur.pendulumSpeed, prev.pendulumSpeed);
  cur.vanishShakeSec = Math.min(cur.vanishShakeSec, prev.vanishShakeSec);
}

export function getMissionStageDef(stageId: number): MissionStageDef {
  const clamped = Math.max(1, Math.min(TOTAL_MISSION_LEVELS, Math.floor(stageId)));
  return MISSION_STAGES[clamped - 1];
}

export interface SaveData {
  schemaVersion: number;
  nickname: string;
  selectedSkin: number;
  equippedHat: HatId;
  unlockedHats: HatId[];
  equippedGlider: GliderId;
  unlockedGliders: GliderId[];
  unlockedStage: number; // 1..100
  stageStars: Record<number, number>; // stageId (1..100) -> 0..3
  royaleWins: number;
  muted: boolean;
  language: LanguageCode;
  unlockedAbilities: AbilityId[];
  daily: DailyProgress;
  /** True once the first-time How to Play welcome has been shown. */
  seenGuide?: boolean;
}

export const DEFAULT_SAVE: SaveData = {
  schemaVersion: 10,
  nickname: 'SkyHopper',
  selectedSkin: 0,
  equippedHat: 'none',
  unlockedHats: ['none', 'party_hat', 'propeller_cap'],
  equippedGlider: 'none',
  unlockedGliders: ['none'],
  unlockedStage: 1,
  stageStars: {},
  royaleWins: 0,
  muted: false,
  language: 'en',
  unlockedAbilities: [],
  daily: structuredClone(DEFAULT_DAILY_PROGRESS),
};

export type PlatformKind =
  | 'normal'
  | 'moving'
  | 'disappearing'
  | 'boost'
  | 'trampoline'
  | 'swaying_cloud'
  | 'conveyor'
  | 'seesaw'
  | 'checkpoint'
  | 'summit'
  | 'lobby';

export interface PlatformDef {
  id: number;
  kind: PlatformKind;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  // Moving / Swaying cloud params
  moveAxis?: 'x' | 'y' | 'z';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  // Boost / Trampoline pad launch strength
  boostPower?: number;
  // Sky Conveyor / Boost-Slide directional push params
  conveyorDirX?: number;
  conveyorDirZ?: number;
  conveyorSpeed?: number;
  // Tilting Seesaw Plank params & runtime state
  seesawAxis?: 'x' | 'z';
  seesawAngle?: number; // radians; positive = +axis side dips down
  seesawVel?: number;
  seesawMaxAngle?: number;
  seesawTorque?: number;
  // Checkpoint index
  checkpointIndex?: number;
  // Disappearing timing override
  vanishShakeSec?: number;
  // Risk-reward shortcut pad marker
  isShortcut?: boolean;
  // Frosted icy slippery surface (Daily Challenge modifier)
  isIcy?: boolean;
  // Runtime state (mutated during sim)
  curX: number;
  curY: number;
  curZ: number;
  velX: number;
  velY: number;
  velZ: number;
  vanishState?: 'solid' | 'shaking' | 'gone';
  vanishTimer?: number;
  dropOffset?: number;
  bounceAnim?: number; // 0..1 spring compression animation for trampoline pads
  activated?: boolean;
}

export interface WindmillDef {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  speed: number;
  angle: number;
  knockback?: number;
}

export interface BumperDef {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  bouncePower: number;
  color: string;
  hitAnim: number; // 0..1 squash-pop pulse
}

export interface StarDef {
  id: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  isStarfall?: boolean;
  targetY?: number;
  fallSpeed?: number;
}

export type PowerUpKind = 'shield_bubble' | 'rainbow_fizz';

export interface PowerUpDef {
  id: number;
  kind: PowerUpKind;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  respawnTimer: number;
}

export interface WindRingDef {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  rotSpeed: number;
  angle: number;
  yaw: number;
  boostDirX: number;
  boostDirZ: number;
  cooldown: number;
}

export interface JetGeyserDef {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  liftPower: number;
  phase: number;
  activeAnim: number; // 0..1 burst pulse when a climber launches
}

export interface PopUpPadDef {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  upPower: number;
  forwardPower: number;
  dirX: number;
  dirZ: number;
  popAnim: number; // 0..1 squash-and-stretch spring pop animation
  phase: number;
  cooldown: number;
}

export interface PendulumDef {
  id: number;
  x: number;
  y: number; // overhead pivot Y
  z: number;
  length: number;
  bobRadius: number;
  maxAngle: number;
  speed: number;
  phase: number;
  yaw: number; // swing plane orientation around Y
  angle: number;
  knockback: number;
  bobX: number;
  bobY: number;
  bobZ: number;
}

export interface ShockwaveEmitterDef {
  id: number;
  x: number;
  y: number; // platform top surface Y
  z: number;
  maxRadius: number;
  cyclePeriod: number;
  phase: number;
  pulseDuration: number;
  currentRadius: number;
  chargeRatio: number; // 0..1 telegraph right before firing
  active: boolean;
  waveIndex: number;
}

export type MysteryCratePerk = 'super_jump' | 'star_magnet' | 'shield_bubble' | 'bonus_stars';

export interface MysteryCrateDef {
  id: number;
  x: number;
  y: number;
  z: number;
  shattered: boolean;
  respawnTimer: number;
  phase: number;
}

export interface RainbowGateDef {
  id: number;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  yaw: number;
  boostDirX: number;
  boostDirZ: number;
  cooldown: number;
  triggerAnim: number; // 0..1 celebratory glow pulse when passed through
}

export type EmoteKind = 'spin_jump' | 'wave' | 'confetti_pop';

export interface LevelBlueprint {
  mode: GameModeType;
  stageId: number;
  arenaId: ArenaId;
  checkpointCount: number;
  platforms: PlatformDef[];
  windmills: WindmillDef[];
  bumpers: BumperDef[];
  stars: StarDef[];
  powerUps: PowerUpDef[];
  windRings: WindRingDef[];
  geysers: JetGeyserDef[];
  popUpPads: PopUpPadDef[];
  pendulums: PendulumDef[];
  shockwaves: ShockwaveEmitterDef[];
  mysteryCrates: MysteryCrateDef[];
  rainbowGates: RainbowGateDef[];
  comboFeverEnabled?: boolean;
  starfallEnabled?: boolean;
  crownPos: { x: number; y: number; z: number };
  spawnPoints: { x: number; y: number; z: number }[];
  lavaEnabled: boolean;
  lavaDelay: number;
  lavaSpeed: number;
  summitHeight: number;
  dailyModifiers?: DailyModifierId[];
  dailyDateKey?: string;
}

export function isAbilityStageSynergy(abilityId: AbilityId, level: LevelBlueprint): boolean {
  if (level.mode === 'lobby') return false;
  if (level.mode === 'daily') {
    const mods = level.dailyModifiers ?? [];
    if (abilityId === 'lava_bounce' && (level.lavaEnabled || mods.includes('lava_rush'))) return true;
    if (abilityId === 'turbo_dash' && mods.includes('hyper_dash')) return true;
    if (abilityId === 'sky_hop' && mods.includes('low_gravity')) return true;
    if (abilityId === 'cloud_glide' && (mods.includes('turbo_wind') || mods.includes('icy_tiles'))) return true;
    if (abilityId === 'spring_boots' && mods.includes('extra_trampolines')) return true;
    return false;
  }
  const def = getMissionStageDef(level.stageId);
  switch (abilityId) {
    case 'star_magnet':
      return def.objectiveType === 'star_collector' || level.stars.length > 0;
    case 'turbo_dash':
      return def.objectiveType === 'time_trial' || def.objectiveType === 'checkpoint_gauntlet' || def.signature === 'storm';
    case 'spring_boots':
      return def.arenaId === 'sunset_citadel' || def.signature === 'candy' || def.objectiveType === 'checkpoint_gauntlet' || def.stepDy >= 1.6;
    case 'cloud_glide':
      return def.signature === 'glacier' || def.hasDisappearing || def.hasMoving || def.arenaId === 'neon_lava_spire';
    case 'sky_hop':
      return def.arenaId === 'starlight_observatory' || def.arenaId === 'cosmic_crown_peak' || def.objectiveType === 'cosmic_crown';
    case 'lava_bounce':
      return def.hasLava || def.arenaId === 'neon_lava_spire';
    case 'storm_anchor':
      return def.signature === 'storm' || def.signature === 'candy' || def.hasShockwaves && def.shockwaveCount >= 4;
  }
}

export interface ClimberEntity {
  id: string;
  name: string;
  skinId: number;
  hatId: HatId;
  gliderId: GliderId;
  isLocal: boolean;
  isBot: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBuffer: number;
  dashTimer: number;
  dashCooldown: number;
  stunTimer: number;
  alive: boolean;
  finished: boolean;
  placement: number; // 0 until finished or eliminated
  eliminatedAt: number;
  checkpointY: number;
  checkpointPos: { x: number; y: number; z: number };
  checkpointIndex: number;
  fallsBelowCp: number;
  starsCollected: number;
  walkPhase: number;
  // Unique Character Ability runtime state
  abilityId: AbilityId;
  abilityUnlocked: boolean;
  abilitySynergy: boolean;
  doubleJumpUsed: boolean;
  isGliding: boolean;
  isGliderActive: boolean;
  glideTime: number;
  lavaBounceReady: boolean;
  lavaBounceInvuln: number;
  abilityFlashTimer: number;
  shockwaveCooldown: number;
  // Mid-course all-ages Power-Ups & Mystery Crate perks
  hasShieldBubble: boolean;
  shieldPopInvuln: number;
  rainbowFizzTimer: number;
  rainbowScoreAccum: number;
  superJumpTimer: number;
  tempMagnetTimer: number;
  rainbowGateTrailTimer: number;
  // Playful 3D Climber Emote state
  emoteKind: EmoteKind | null;
  emoteTimer: number;
  emoteDuration: number;
  emoteCycleIndex: number;
  // Exciting Climb Streak, Combo Fever, Boost Pad & Near-Miss runtime state
  climbStreak: number;
  streakTimer: number;
  comboCount: number;
  comboTimer: number;
  comboFever: boolean;
  highestPlatformId: number;
  boostPadCooldown: number;
  geyserCooldown: number;
  popUpPadCooldown: number;
  zipRingTrailTimer: number;
  nearMissCooldown: number;
  lastStandingPlatformId: number;
  lastConveyorPlatformId: number;
  lastShockwaveKey: string;
  // Bot AI
  botTargetPlatformId: number;
  botSkill: number;
  botJumpDelay: number;
  botDashDelay: number;
  botWobbleSeed: number;
}

export interface RoomParticipant {
  id: string;
  name: string;
  skinId: number;
  isBot: boolean;
  isLocal: boolean;
}

export interface GameHandle {
  state: {
    screen: ScreenMode;
    mode: GameModeType;
    stageId: number;
    arenaId: ArenaId;
    weather?: 'golden_sunset' | 'stormy_rain' | 'starry_night';
    score: number;
    lives: number;
    aliveCount: number;
    starsCollected: number;
    elapsed: number;
    lavaY: number;
    equippedHat?: HatId;
    equippedGlider?: GliderId;
    isGliding?: boolean;
    gliderReady?: boolean;
    streak?: number;
    comboCount?: number;
    comboFever?: boolean;
    skyEvent?: string | null;
    zipRingCount?: number;
    geyserCount?: number;
    popUpPadCount?: number;
    conveyorCount?: number;
    pendulumCount?: number;
    shockwaveCount?: number;
    mysteryCrateCount?: number;
    rainbowGateCount?: number;
    seesawCount?: number;
    superJumpTimer?: number;
    tempMagnetTimer?: number;
    activeEmote?: EmoteKind | null;
    summitRush?: boolean;
    lavaDanger?: boolean;
    hasShieldBubble?: boolean;
    rainbowFizzTimer?: number;
    daily?: {
      dateKey: string;
      titleIndex: number;
      weather: 'golden_sunset' | 'stormy_rain' | 'starry_night';
      modifiers: DailyModifierId[];
      clearedToday: boolean;
      totalClears: number;
      streak: number;
    };
    player: { x: number; y: number; z: number; grounded: boolean; alive: boolean };
    ability?: {
      id: AbilityId;
      unlocked: boolean;
      synergy?: boolean;
      ready: boolean;
      active: boolean;
      cooldownRatio: number;
    };
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startMission(stageId: number): void;
  startDailyChallenge?(): void;
  teleportToSummit(): void;
  teleportToFinalStep?(): void;
  equipHat?(hatId: HatId): void;
  equipGlider?(gliderId: GliderId): void;
  setWeather?(weather: 'golden_sunset' | 'stormy_rain' | 'starry_night' | null): void;
  triggerStarfallFrenzy?(): void;
  triggerComboFever?(): void;
  triggerEmote?(kind?: EmoteKind): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave?(
          cb: (reason: string) => Record<string, unknown> | void,
          opts?: { intervalMs?: number; key?: string },
        ): () => void;
      };
      gamepad?: {
        setControls(controls: {
          dpad?: true | 'arrows' | 'wasd';
          a?: true | string | { label: string; key: string };
          b?: true | string | { label: string; key: string };
          x?: true | string | { label: string; key: string };
          y?: true | string | { label: string; key: string };
          look?: (dx: number, dy: number) => void;
          zoom?: true;
        } | null): void;
      };
    };
  }
}
