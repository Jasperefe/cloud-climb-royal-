import * as THREE from 'three';
import type { ArenaTheme } from './arenas';

export type WeatherId = 'golden_sunset' | 'stormy_rain' | 'starry_night';

export const WEATHER_CYCLE: WeatherId[] = [
  'golden_sunset',
  'stormy_rain',
  'starry_night',
];

export interface WeatherPreset {
  id: WeatherId;
  // Sky dome 5-stop gradient + glow + celestial disc
  skyTop: string;
  skyUpper: string;
  skyMid: string;
  skyHorizon: string;
  skyNadir: string;
  horizonGlow: string;
  sunColor: string;
  sunDir: [number, number, number];
  starIntensity: number;
  sunDiscIntensity: number;
  // Fog
  fogColor: string;
  fogDensity: number;
  // 3-point stylized lighting (balanced for high readability of platforms & climber)
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunLightColor: string;
  sunLightIntensity: number;
  rimLightColor: string;
  rimLightIntensity: number;
  exposure: number;
  // Cloud shading tints
  cloudShadow: string;
  cloudBounce: string;
  cloudTop: string;
  // Atmosphere & weather VFX weights
  dustColor: string;
  dustOpacity: number;
  beamColor: string;
  beamOpacityScale: number;
  rainIntensity: number;
  starfieldOpacity: number;
  lightningChance: number;
  windSpeedMult: number;
}

export const WEATHER_PRESETS: Record<WeatherId, WeatherPreset> = {
  golden_sunset: {
    id: 'golden_sunset',
    skyTop: '#1a4ea8',
    skyUpper: '#507cd6',
    skyMid: '#f49570',
    skyHorizon: '#ffd080',
    skyNadir: '#e8966b',
    horizonGlow: '#ffd98a',
    sunColor: '#fff2bc',
    sunDir: [0.58, 0.25, -0.77],
    starIntensity: 0.0,
    sunDiscIntensity: 1.0,
    fogColor: '#ffbe8a',
    fogDensity: 0.0033,
    hemiSky: '#ffd39e',
    hemiGround: '#f08b5c',
    hemiIntensity: 1.12,
    sunLightColor: '#ffe0ab',
    sunLightIntensity: 2.45,
    rimLightColor: '#7dd3fc',
    rimLightIntensity: 0.96,
    exposure: 0.98,
    cloudShadow: '#c785a6',
    cloudBounce: '#ffaa6e',
    cloudTop: '#fff6e0',
    dustColor: '#ffe59e',
    dustOpacity: 0.78,
    beamColor: '#ffd97d',
    beamOpacityScale: 1.38,
    rainIntensity: 0.0,
    starfieldOpacity: 0.0,
    lightningChance: 0.0,
    windSpeedMult: 1.0,
  },
  stormy_rain: {
    id: 'stormy_rain',
    skyTop: '#162038',
    skyUpper: '#263656',
    skyMid: '#3f5273',
    skyHorizon: '#677c9c',
    skyNadir: '#212d45',
    horizonGlow: '#8ea8c9',
    sunColor: '#cfe2f7',
    sunDir: [-0.36, 0.52, -0.77],
    starIntensity: 0.0,
    sunDiscIntensity: 0.14,
    fogColor: '#4c6080',
    fogDensity: 0.0040,
    hemiSky: '#adc8eb',
    hemiGround: '#7289ad',
    hemiIntensity: 1.24,
    sunLightColor: '#dcecff',
    sunLightIntensity: 2.08,
    rimLightColor: '#7ee8ff',
    rimLightIntensity: 1.32,
    exposure: 0.99,
    cloudShadow: '#2b3852',
    cloudBounce: '#52688c',
    cloudTop: '#9cb2cf',
    dustColor: '#a8cdf5',
    dustOpacity: 0.26,
    beamColor: '#b0c8e8',
    beamOpacityScale: 0.14,
    rainIntensity: 1.0,
    starfieldOpacity: 0.0,
    lightningChance: 1.0,
    windSpeedMult: 1.85,
  },
  starry_night: {
    id: 'starry_night',
    skyTop: '#070b24',
    skyUpper: '#161b4c',
    skyMid: '#2d2b6e',
    skyHorizon: '#5c4ea3',
    skyNadir: '#12153b',
    horizonGlow: '#a18fed',
    sunColor: '#ecf7ff',
    sunDir: [-0.50, 0.46, -0.73],
    starIntensity: 1.0,
    sunDiscIntensity: 0.94,
    fogColor: '#2e306b',
    fogDensity: 0.0033,
    hemiSky: '#a8c7ff',
    hemiGround: '#807ccf',
    hemiIntensity: 1.28,
    sunLightColor: '#d9eeff',
    sunLightIntensity: 2.22,
    rimLightColor: '#8ee8ff',
    rimLightIntensity: 1.46,
    exposure: 1.03,
    cloudShadow: '#2e3169',
    cloudBounce: '#7079bd',
    cloudTop: '#cddcff',
    dustColor: '#c7dcff',
    dustOpacity: 0.62,
    beamColor: '#a0caff',
    beamOpacityScale: 0.42,
    rainIntensity: 0.0,
    starfieldOpacity: 1.0,
    lightningChance: 0.0,
    windSpeedMult: 0.85,
  },
};

export interface BlendedWeatherState {
  dominantWeather: WeatherId;
  skyTop: THREE.Color;
  skyUpper: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  skyNadir: THREE.Color;
  horizonGlow: THREE.Color;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
  starIntensity: number;
  sunDiscIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunLightColor: THREE.Color;
  sunLightIntensity: number;
  rimLightColor: THREE.Color;
  rimLightIntensity: number;
  exposure: number;
  cloudShadow: THREE.Color;
  cloudBounce: THREE.Color;
  cloudTop: THREE.Color;
  dustColor: THREE.Color;
  dustOpacity: number;
  beamColor: THREE.Color;
  beamOpacityScale: number;
  rainIntensity: number;
  starfieldOpacity: number;
  lightningChance: number;
  windSpeedMult: number;
}

export function createBlendedWeatherState(): BlendedWeatherState {
  const p = WEATHER_PRESETS.golden_sunset;
  return {
    dominantWeather: 'golden_sunset',
    skyTop: new THREE.Color(p.skyTop),
    skyUpper: new THREE.Color(p.skyUpper),
    skyMid: new THREE.Color(p.skyMid),
    skyHorizon: new THREE.Color(p.skyHorizon),
    skyNadir: new THREE.Color(p.skyNadir),
    horizonGlow: new THREE.Color(p.horizonGlow),
    sunColor: new THREE.Color(p.sunColor),
    sunDir: new THREE.Vector3(...p.sunDir).normalize(),
    starIntensity: p.starIntensity,
    sunDiscIntensity: p.sunDiscIntensity,
    fogColor: new THREE.Color(p.fogColor),
    fogDensity: p.fogDensity,
    hemiSky: new THREE.Color(p.hemiSky),
    hemiGround: new THREE.Color(p.hemiGround),
    hemiIntensity: p.hemiIntensity,
    sunLightColor: new THREE.Color(p.sunLightColor),
    sunLightIntensity: p.sunLightIntensity,
    rimLightColor: new THREE.Color(p.rimLightColor),
    rimLightIntensity: p.rimLightIntensity,
    exposure: p.exposure,
    cloudShadow: new THREE.Color(p.cloudShadow),
    cloudBounce: new THREE.Color(p.cloudBounce),
    cloudTop: new THREE.Color(p.cloudTop),
    dustColor: new THREE.Color(p.dustColor),
    dustOpacity: p.dustOpacity,
    beamColor: new THREE.Color(p.beamColor),
    beamOpacityScale: p.beamOpacityScale,
    rainIntensity: p.rainIntensity,
    starfieldOpacity: p.starfieldOpacity,
    lightningChance: p.lightningChance,
    windSpeedMult: p.windSpeedMult,
  };
}

// Reusable scratch colors/vectors to guarantee zero per-frame GC allocations
const tmpColA = new THREE.Color();
const tmpColB = new THREE.Color();
const tmpColArena = new THREE.Color();
const tmpVecA = new THREE.Vector3();
const tmpVecB = new THREE.Vector3();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerpColorWithArena(
  out: THREE.Color,
  hexA: string,
  hexB: string,
  blend: number,
  arenaHex: string,
  arenaWeight: number,
): void {
  tmpColA.set(hexA);
  tmpColB.set(hexB);
  out.copy(tmpColA).lerp(tmpColB, blend);
  if (arenaWeight > 0.001) {
    tmpColArena.set(arenaHex);
    out.lerp(tmpColArena, arenaWeight);
  }
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes the target blended weather state for the current stage, mode, altitude, and time.
 *
 * - Lobby stays in iconic Golden Hour Sunset for a welcoming title screen.
 * - Mission stages & Battle Royale smoothly cycle through all 3 weather variants as the
 *   climber ascends in altitude (and gently over time), with each stage starting at a
 *   deterministic weather phase so consecutive stages feel immediately varied.
 */
export function computeTargetWeatherState(
  out: BlendedWeatherState,
  arena: ArenaTheme,
  mode: 'lobby' | 'mission' | 'daily',
  stageId: number,
  altitudeRatio: number,
  elapsed: number,
  forcedWeather: WeatherId | null = null,
): void {
  let presetA: WeatherPreset;
  let presetB: WeatherPreset;
  let blend = 0;

  // Expansion arenas own their sky: Thunderstorm Skyway is always stormy,
  // Frostbite Glacier and Candy Bounce Kingdom keep clear skies tinted by their own palette.
  const signatureWeather: WeatherId | null =
    arena.islandStyle === 'storm'
      ? 'stormy_rain'
      : arena.islandStyle === 'glacier' || arena.islandStyle === 'candy'
        ? 'golden_sunset'
        : null;

  if (forcedWeather || (signatureWeather && mode !== 'lobby')) {
    presetA = WEATHER_PRESETS[(forcedWeather ?? signatureWeather)!];
    presetB = presetA;
    blend = 0;
  } else if (mode === 'lobby') {
    presetA = WEATHER_PRESETS.golden_sunset;
    presetB = presetA;
    blend = 0;
  } else {
    // Stage-seeded starting weather (Stage 1 -> Golden Sunset, Stage 2 -> Stormy Rain, Stage 3 -> Starry Night)
    // Battle Royale always starts in Golden Hour Sunset and ascends through Storm -> Starry Night.
    const startOffset = (Math.max(1, stageId) - 1) % WEATHER_CYCLE.length;
    const altClamped = Math.max(0, Math.min(1, altitudeRatio));
    // Climbing from 0% -> 100% altitude traverses 2 full weather transitions (all 3 variants!),
    // plus a gentle slow time drift (~1 full weather step every 42s) so the sky feels alive even if paused mid-tower.
    const rawPhase = startOffset + altClamped * 2.15 + elapsed * 0.016;
    const wrapped = ((rawPhase % WEATHER_CYCLE.length) + WEATHER_CYCLE.length) % WEATHER_CYCLE.length;
    const idxA = Math.floor(wrapped) % WEATHER_CYCLE.length;
    const idxB = (idxA + 1) % WEATHER_CYCLE.length;
    const frac = wrapped - Math.floor(wrapped);

    // Hold each weather variant clearly for the first 52% of its segment, then crossfade smoothly over the remaining 48%
    blend = smoothstep(0.52, 1.0, frac);
    presetA = WEATHER_PRESETS[WEATHER_CYCLE[idxA]];
    presetB = WEATHER_PRESETS[WEATHER_CYCLE[idxB]];
  }

  out.dominantWeather = blend >= 0.5 ? presetB.id : presetA.id;

  // Keep subtle arena tint influence (~14%) on sky/clouds so high-tier arenas retain personality
  // while keeping each weather variant unmistakable.
  const ownsSky = signatureWeather !== null && mode !== 'lobby';
  const arenaSkyWeight = ownsSky ? (arena.islandStyle === 'storm' ? 0.55 : 0.88) : mode === 'lobby' ? 0.16 : 0.14;
  const arenaLightWeight = ownsSky ? (arena.islandStyle === 'storm' ? 0.4 : 0.7) : 0.10;

  lerpColorWithArena(out.skyTop, presetA.skyTop, presetB.skyTop, blend, arena.skyTop, arenaSkyWeight);
  lerpColorWithArena(out.skyUpper, presetA.skyUpper, presetB.skyUpper, blend, arena.skyUpper, arenaSkyWeight);
  lerpColorWithArena(out.skyMid, presetA.skyMid, presetB.skyMid, blend, arena.skyMid, arenaSkyWeight);
  lerpColorWithArena(out.skyHorizon, presetA.skyHorizon, presetB.skyHorizon, blend, arena.skyHorizon, arenaSkyWeight);
  lerpColorWithArena(out.skyNadir, presetA.skyNadir, presetB.skyNadir, blend, arena.skyNadir, arenaSkyWeight);
  lerpColorWithArena(out.horizonGlow, presetA.horizonGlow, presetB.horizonGlow, blend, arena.horizonGlow, arenaSkyWeight);
  lerpColorWithArena(out.sunColor, presetA.sunColor, presetB.sunColor, blend, arena.sunColor, arenaLightWeight);

  tmpVecA.set(...presetA.sunDir).normalize();
  tmpVecB.set(...presetB.sunDir).normalize();
  out.sunDir.copy(tmpVecA).lerp(tmpVecB, blend).normalize();

  out.starIntensity = lerpNum(presetA.starIntensity, presetB.starIntensity, blend);
  out.sunDiscIntensity = lerpNum(presetA.sunDiscIntensity, presetB.sunDiscIntensity, blend);

  lerpColorWithArena(out.fogColor, presetA.fogColor, presetB.fogColor, blend, arena.fogColor, arenaSkyWeight);
  out.fogDensity = lerpNum(presetA.fogDensity, presetB.fogDensity, blend);

  lerpColorWithArena(out.hemiSky, presetA.hemiSky, presetB.hemiSky, blend, arena.hemiSky, arenaLightWeight);
  lerpColorWithArena(out.hemiGround, presetA.hemiGround, presetB.hemiGround, blend, arena.hemiGround, arenaLightWeight);
  out.hemiIntensity = lerpNum(presetA.hemiIntensity, presetB.hemiIntensity, blend);

  lerpColorWithArena(out.sunLightColor, presetA.sunLightColor, presetB.sunLightColor, blend, arena.sunLightColor, arenaLightWeight);
  out.sunLightIntensity = lerpNum(presetA.sunLightIntensity, presetB.sunLightIntensity, blend);

  lerpColorWithArena(out.rimLightColor, presetA.rimLightColor, presetB.rimLightColor, blend, arena.rimLightColor, arenaLightWeight);
  out.rimLightIntensity = lerpNum(presetA.rimLightIntensity, presetB.rimLightIntensity, blend);
  out.exposure = lerpNum(presetA.exposure, presetB.exposure, blend);

  lerpColorWithArena(out.cloudShadow, presetA.cloudShadow, presetB.cloudShadow, blend, arena.cloudShadow, arenaSkyWeight);
  lerpColorWithArena(out.cloudBounce, presetA.cloudBounce, presetB.cloudBounce, blend, arena.cloudBounce, arenaSkyWeight);
  lerpColorWithArena(out.cloudTop, presetA.cloudTop, presetB.cloudTop, blend, arena.cloudTop, arenaSkyWeight);

  lerpColorWithArena(out.dustColor, presetA.dustColor, presetB.dustColor, blend, arena.dustColor, arenaLightWeight);
  out.dustOpacity = lerpNum(presetA.dustOpacity, presetB.dustOpacity, blend);
  lerpColorWithArena(out.beamColor, presetA.beamColor, presetB.beamColor, blend, arena.beamColor, arenaLightWeight);
  out.beamOpacityScale = lerpNum(presetA.beamOpacityScale, presetB.beamOpacityScale, blend);

  out.rainIntensity = lerpNum(presetA.rainIntensity, presetB.rainIntensity, blend);
  out.starfieldOpacity = lerpNum(presetA.starfieldOpacity, presetB.starfieldOpacity, blend);
  out.lightningChance = lerpNum(presetA.lightningChance, presetB.lightningChance, blend);
  out.windSpeedMult = lerpNum(presetA.windSpeedMult, presetB.windSpeedMult, blend);
}
