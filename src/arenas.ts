import type { ArenaId } from './types';

export interface ArenaTheme {
  id: ArenaId;
  index: number; // 0..4
  levelStart: number;
  levelEnd: number;
  icon: string;
  accentHex: string;
  tabBg: string;
  tabBgActive: string;
  // Sky dome 5-stop gradient + stars
  skyTop: string;
  skyUpper: string;
  skyMid: string;
  skyHorizon: string;
  skyNadir: string;
  horizonGlow: string;
  sunColor: string;
  sunDir: [number, number, number];
  starIntensity: number; // 0 for bright day, 0.85..1.0 for starlight/cosmic
  // Fog
  fogColor: string;
  fogDensity: number;
  // Lighting
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunLightColor: string;
  sunLightIntensity: number;
  rimLightColor: string;
  rimLightIntensity: number;
  // Cloud shading tints
  cloudShadow: string;
  cloudBounce: string;
  cloudTop: string;
  // Distant floating island architecture palette
  islandStyle: 'cloudlands' | 'citadel' | 'lava_spire' | 'observatory' | 'cosmic_peak';
  islandRock: string;
  islandSubRock: string;
  islandCaps: string[];
  islandAccent: string;
  islandPillar: string;
  // Atmosphere
  dustColor: string;
  beamColor: string;
  beamOpacityScale: number;
  // Platform color palette
  platformPalette: string[];
  movingColor: string;
  disappearingColor: string;
  checkpointColor: string;
  summitColor: string;
}

export const ARENAS: ArenaTheme[] = [
  {
    id: 'golden_cloudlands',
    index: 0,
    levelStart: 1,
    levelEnd: 20,
    icon: '☁️',
    accentHex: '#29b6f6',
    tabBg: 'linear-gradient(180deg, #e0f5ff 0%, #bae6fd 100%)',
    tabBgActive: 'linear-gradient(180deg, #56ccf9 0%, #0ea5e9 100%)',
    skyTop: '#1364d6',
    skyUpper: '#3ca4f8',
    skyMid: '#86d4ff',
    skyHorizon: '#ffc484',
    skyNadir: '#ef8e5c',
    horizonGlow: '#ffcc8a',
    sunColor: '#fff4cc',
    sunDir: [0.55, 0.34, -0.76],
    starIntensity: 0.0,
    fogColor: '#ffd6b2',
    fogDensity: 0.0034,
    hemiSky: '#82ceff',
    hemiGround: '#f2a26b',
    hemiIntensity: 0.98,
    sunLightColor: '#ffebc4',
    sunLightIntensity: 2.3,
    rimLightColor: '#74c6ff',
    rimLightIntensity: 0.88,
    cloudShadow: '#dbbfdb',
    cloudBounce: '#ffcc9e',
    cloudTop: '#fffcf2',
    islandStyle: 'cloudlands',
    islandRock: '#dfa985',
    islandSubRock: '#c98e6b',
    islandCaps: ['#5dd39e', '#6cc8ff', '#ffd573', '#fff4e0'],
    islandAccent: '#34d399',
    islandPillar: '#fff6e8',
    dustColor: '#ffe9a8',
    beamColor: '#ffe5a3',
    beamOpacityScale: 1.0,
    platformPalette: ['#38bdf8', '#ff6b6b', '#ffd166', '#10d998', '#a78bfa', '#fb923c'],
    movingColor: '#ffd166',
    disappearingColor: '#f43f5e',
    checkpointColor: '#ffffff',
    summitColor: '#ffd166',
  },
  {
    id: 'sunset_citadel',
    index: 1,
    levelStart: 21,
    levelEnd: 40,
    icon: '🏰',
    accentHex: '#f59e0b',
    tabBg: 'linear-gradient(180deg, #fff3d6 0%, #fed7aa 100%)',
    tabBgActive: 'linear-gradient(180deg, #fb923c 0%, #ea580c 100%)',
    skyTop: '#2b1d5e',
    skyUpper: '#7c2d6e',
    skyMid: '#e85d4a',
    skyHorizon: '#ffb347',
    skyNadir: '#c84b31',
    horizonGlow: '#ff9e5e',
    sunColor: '#ffe082',
    sunDir: [-0.62, 0.24, -0.74],
    starIntensity: 0.22,
    fogColor: '#f4976c',
    fogDensity: 0.0036,
    hemiSky: '#e0aaff',
    hemiGround: '#f08050',
    hemiIntensity: 1.06,
    sunLightColor: '#ffd18c',
    sunLightIntensity: 2.38,
    rimLightColor: '#ff7eb3',
    rimLightIntensity: 0.96,
    cloudShadow: '#a35d8a',
    cloudBounce: '#ff9e6d',
    cloudTop: '#ffedd5',
    islandStyle: 'citadel',
    islandRock: '#c97b5d',
    islandSubRock: '#9c5244',
    islandCaps: ['#fde68a', '#fb923c', '#fda4af', '#f5d0fe'],
    islandAccent: '#ffca28',
    islandPillar: '#fff1dc',
    dustColor: '#ffd166',
    beamColor: '#ffb36b',
    beamOpacityScale: 1.15,
    platformPalette: ['#f59e0b', '#fb7185', '#fde047', '#c084fc', '#fb923c', '#f472b6'],
    movingColor: '#fde047',
    disappearingColor: '#e11d48',
    checkpointColor: '#fffbeb',
    summitColor: '#ffca28',
  },
  {
    id: 'neon_lava_spire',
    index: 2,
    levelStart: 41,
    levelEnd: 60,
    icon: '🌋',
    accentHex: '#ff3d68',
    tabBg: 'linear-gradient(180deg, #ffe4e8 0%, #fecdd3 100%)',
    tabBgActive: 'linear-gradient(180deg, #ff5d6c 0%, #e11d48 100%)',
    skyTop: '#160b29',
    skyUpper: '#46123e',
    skyMid: '#991b3c',
    skyHorizon: '#ff5733',
    skyNadir: '#630d1e',
    horizonGlow: '#ff6d3b',
    sunColor: '#ffad5c',
    sunDir: [0.42, 0.22, -0.88],
    starIntensity: 0.35,
    fogColor: '#8a2238',
    fogDensity: 0.0038,
    hemiSky: '#ff7a9e',
    hemiGround: '#ff823a',
    hemiIntensity: 1.18,
    sunLightColor: '#ffc285',
    sunLightIntensity: 2.42,
    rimLightColor: '#00f5d4',
    rimLightIntensity: 1.15,
    cloudShadow: '#5e2444',
    cloudBounce: '#ff6f47',
    cloudTop: '#ffd0b8',
    islandStyle: 'lava_spire',
    islandRock: '#3d263d',
    islandSubRock: '#26172a',
    islandCaps: ['#ff477e', '#ff8c42', '#522b47', '#00f5d4'],
    islandAccent: '#ff5733',
    islandPillar: '#563656',
    dustColor: '#ff9f43',
    beamColor: '#ff6b6b',
    beamOpacityScale: 0.9,
    platformPalette: ['#ff3d68', '#ff9f1c', '#00f5d4', '#f72585', '#ffbe0b', '#8338ec'],
    movingColor: '#00f5d4',
    disappearingColor: '#ff2e63',
    checkpointColor: '#f8fafc',
    summitColor: '#ffbe0b',
  },
  {
    id: 'starlight_observatory',
    index: 3,
    levelStart: 61,
    levelEnd: 80,
    icon: '🔭',
    accentHex: '#6366f1',
    tabBg: 'linear-gradient(180deg, #e0e7ff 0%, #c7d2fe 100%)',
    tabBgActive: 'linear-gradient(180deg, #818cf8 0%, #4f46e5 100%)',
    skyTop: '#070f2b',
    skyUpper: '#132a63',
    skyMid: '#1f5494',
    skyHorizon: '#6bb8eb',
    skyNadir: '#19305e',
    horizonGlow: '#7dd3fc',
    sunColor: '#e0f4ff',
    sunDir: [-0.48, 0.44, -0.76],
    starIntensity: 0.92,
    fogColor: '#2d5894',
    fogDensity: 0.0034,
    hemiSky: '#93c5fd',
    hemiGround: '#818cf8',
    hemiIntensity: 1.22,
    sunLightColor: '#dff2ff',
    sunLightIntensity: 2.35,
    rimLightColor: '#fde047',
    rimLightIntensity: 1.12,
    cloudShadow: '#3f5a96',
    cloudBounce: '#7dd3fc',
    cloudTop: '#eef6ff',
    islandStyle: 'observatory',
    islandRock: '#3b4c7a',
    islandSubRock: '#263359',
    islandCaps: ['#60a5fa', '#818cf8', '#2dd4bf', '#e2e8f0'],
    islandAccent: '#38bdf8',
    islandPillar: '#e2e8f0',
    dustColor: '#bae6fd',
    beamColor: '#7dd3fc',
    beamOpacityScale: 0.85,
    platformPalette: ['#38bdf8', '#818cf8', '#2dd4bf', '#e879f9', '#facc15', '#60a5fa'],
    movingColor: '#2dd4bf',
    disappearingColor: '#f43f5e',
    checkpointColor: '#f0f9ff',
    summitColor: '#facc15',
  },
  {
    id: 'cosmic_crown_peak',
    index: 4,
    levelStart: 81,
    levelEnd: 100,
    icon: '👑',
    accentHex: '#a855f7',
    tabBg: 'linear-gradient(180deg, #f3e8ff 0%, #e9d5ff 100%)',
    tabBgActive: 'linear-gradient(180deg, #c084fc 0%, #7c3aed 100%)',
    skyTop: '#140633',
    skyUpper: '#3f0e75',
    skyMid: '#7c1fa3',
    skyHorizon: '#ff85c0',
    skyNadir: '#2b0d54',
    horizonGlow: '#f9a8d4',
    sunColor: '#fff5cc',
    sunDir: [0.32, 0.48, -0.82],
    starIntensity: 1.0,
    fogColor: '#66288f',
    fogDensity: 0.0033,
    hemiSky: '#d8b4fe',
    hemiGround: '#fbbf24',
    hemiIntensity: 1.26,
    sunLightColor: '#fff3c9',
    sunLightIntensity: 2.48,
    rimLightColor: '#38f9d7',
    rimLightIntensity: 1.22,
    cloudShadow: '#6d328f',
    cloudBounce: '#f472b6',
    cloudTop: '#fdf4ff',
    islandStyle: 'cosmic_peak',
    islandRock: '#4b2870',
    islandSubRock: '#2e164d',
    islandCaps: ['#ffca28', '#c084fc', '#38f9d7', '#f472b6'],
    islandAccent: '#ffca28',
    islandPillar: '#fef3c7',
    dustColor: '#fde047',
    beamColor: '#e879f9',
    beamOpacityScale: 1.05,
    platformPalette: ['#ffca28', '#c084fc', '#38f9d7', '#ff5d8f', '#60a5fa', '#fde047'],
    movingColor: '#38f9d7',
    disappearingColor: '#ff3d68',
    checkpointColor: '#fffdf5',
    summitColor: '#ffca28',
  },
];

export function getArenaForStage(stageId: number): ArenaTheme {
  const clamped = Math.max(1, Math.min(100, Math.floor(stageId)));
  const idx = Math.min(ARENAS.length - 1, Math.floor((clamped - 1) / 20));
  return ARENAS[idx];
}

export function getArenaTheme(arenaId: ArenaId): ArenaTheme {
  return ARENAS.find((a) => a.id === arenaId) ?? ARENAS[0];
}
