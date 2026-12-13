import {
  BumperDef,
  getMissionStageDef,
  JetGeyserDef,
  LevelBlueprint,
  MysteryCrateDef,
  PendulumDef,
  PlatformDef,
  PlatformKind,
  PopUpPadDef,
  PowerUpDef,
  RainbowGateDef,
  ShockwaveEmitterDef,
  StarDef,
  WindmillDef,
  WindRingDef,
} from './types';
import { getArenaTheme } from './arenas';

const ROYALE_PALETTE = [
  '#38bdf8', // Sky Blue
  '#ff6b6b', // Coral
  '#ffd166', // Sunny Gold
  '#10d998', // Mint
  '#a78bfa', // Lavender
  '#fb923c', // Tangerine
];

/**
 * Deterministic seeded PRNG (Mulberry32) so every level 1..100 has a unique, reproducible layout.
 */
function createSeededRng(seed: number): () => number {
  let a = (seed * 0x9e3779b1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePlatform(
  id: number,
  kind: PlatformKind,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
  extra: Partial<PlatformDef> = {},
): PlatformDef {
  return {
    id,
    kind,
    x,
    y,
    z,
    w,
    h,
    d,
    color,
    curX: x,
    curY: y,
    curZ: z,
    velX: 0,
    velY: 0,
    velZ: 0,
    vanishState: kind === 'disappearing' ? 'solid' : undefined,
    vanishTimer: 0,
    dropOffset: 0,
    bounceAnim: 0,
    activated: false,
    ...extra,
  };
}

/**
 * Populates Sky Zip-Rings, Jet-Stream Geysers, and Bumper Pop-Up Pads cleanly
 * along a tower's mid-to-upper platform sequence without crowding early steps
 * or colliding with windmills or checkpoints.
 */
function populateExcitingFeatures(params: {
  mainOnly: PlatformDef[];
  windmills: WindmillDef[];
  windRings: WindRingDef[];
  geysers: JetGeyserDef[];
  popUpPads: PopUpPadDef[];
  zipRingCount: number;
  geyserCount: number;
  popUpPadCount: number;
  rotSpeedBase: number;
  minStep?: number;
}): void {
  const {
    mainOnly,
    windmills,
    windRings,
    geysers,
    popUpPads,
    zipRingCount,
    geyserCount,
    popUpPadCount,
    rotSpeedBase,
    minStep = 5,
  } = params;
  const stepCount = mainOnly.length - 1; // index 0 = base, 1..stepCount = tower steps
  if (stepCount < 6) return;

  const startStep = Math.max(5, Math.min(stepCount - 3, minStep));
  const endStep = Math.max(startStep, stepCount - 2);
  const span = Math.max(1, endStep - startStep);

  const usedGapSteps = new Set<number>();
  const usedPadSteps = new Set<number>();

  const hasWindmillOn = (p: PlatformDef): boolean =>
    windmills.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 1.3 && Math.abs(w.y - (p.y + 1.05)) < 1.2);

  // 1. Sky Zip-Rings suspended in mid-air between mid-to-upper platforms
  for (let r = 0; r < zipRingCount; r++) {
    const frac = zipRingCount === 1 ? 0.5 : r / Math.max(1, zipRingCount - 1);
    const rawStep = Math.max(startStep, Math.min(endStep, Math.round(startStep + frac * span)));
    let chosenStep = rawStep;
    while (usedGapSteps.has(chosenStep) && chosenStep < endStep) chosenStep++;
    if (usedGapSteps.has(chosenStep)) continue;
    const pA = mainOnly[chosenStep];
    const pB = mainOnly[chosenStep + 1];
    if (!pA || !pB) continue;
    usedGapSteps.add(chosenStep);
    const bdx = pB.x - pA.x;
    const bdz = pB.z - pA.z;
    const blen = Math.hypot(bdx, bdz) || 1;
    const dirX = bdx / blen;
    const dirZ = bdz / blen;
    windRings.push({
      id: windRings.length,
      x: (pA.x + pB.x) * 0.5,
      y: Math.max(pA.y, pB.y) + 1.65,
      z: (pA.z + pB.z) * 0.5,
      radius: 1.72,
      rotSpeed: (r % 2 === 0 ? 1 : -1) * Number(rotSpeedBase.toFixed(2)),
      angle: r * 1.15,
      yaw: Math.atan2(dirX, dirZ),
      boostDirX: dirX,
      boostDirZ: dirZ,
      cooldown: 0,
    });
  }

  // 2. Jet-Stream Geysers: swirling cyan-white updraft columns on mid-to-upper platforms & gaps
  for (let g = 0; g < geyserCount; g++) {
    const targetStep = Math.max(
      startStep,
      Math.min(endStep, Math.round(startStep + ((g + 0.55) / geyserCount) * span)),
    );
    let stepIdx = targetStep;
    for (const off of [0, 1, -1, 2, -2]) {
      const cand = targetStep + off;
      if (cand >= startStep && cand <= endStep && !usedGapSteps.has(cand)) {
        stepIdx = cand;
        break;
      }
    }
    const pA = mainOnly[stepIdx];
    const pB = mainOnly[stepIdx + 1];
    if (!pA || !pB) continue;
    usedGapSteps.add(stepIdx);
    const onGap = g % 2 === 0;
    const gx = onGap ? (pA.x + pB.x) * 0.5 : pA.x;
    const gz = onGap ? (pA.z + pB.z) * 0.5 : pA.z;
    const gy = onGap ? Math.min(pA.y, pB.y) - 0.35 : pA.y + pA.h * 0.5;
    if (
      !onGap &&
      (pA.kind === 'checkpoint' ||
        pA.kind === 'trampoline' ||
        pA.kind === 'boost' ||
        pA.kind === 'conveyor' ||
        hasWindmillOn(pA))
    ) {
      geysers.push({
        id: geysers.length,
        x: (pA.x + pB.x) * 0.5,
        y: Math.min(pA.y, pB.y) - 0.35,
        z: (pA.z + pB.z) * 0.5,
        radius: 1.38,
        height: 6.4,
        liftPower: 17.6,
        phase: g * 1.4,
        activeAnim: 0,
      });
    } else {
      geysers.push({
        id: geysers.length,
        x: gx,
        y: gy,
        z: gz,
        radius: 1.35,
        height: 6.2,
        liftPower: 17.4,
        phase: g * 1.4,
        activeAnim: 0,
      });
      if (!onGap) usedPadSteps.add(stepIdx);
    }
  }

  // 3. Bumper Pop-Up Pads: springy pads near platform forward edge launching climbers across gaps!
  for (let b = 0; b < popUpPadCount; b++) {
    const targetStep = Math.max(
      startStep,
      Math.min(endStep, Math.round(startStep + ((b + 0.42) / popUpPadCount) * span)),
    );
    let chosenIdx = -1;
    for (const off of [0, 1, -1, 2, -2, 3]) {
      const idx = targetStep + off;
      if (idx < startStep || idx > endStep || usedPadSteps.has(idx)) continue;
      const cand = mainOnly[idx];
      if (cand && cand.kind === 'normal' && !hasWindmillOn(cand)) {
        chosenIdx = idx;
        break;
      }
    }
    if (chosenIdx < 0) continue;
    const pA = mainOnly[chosenIdx];
    const pB = mainOnly[chosenIdx + 1];
    if (!pA || !pB) continue;
    usedPadSteps.add(chosenIdx);

    const dx = pB.x - pA.x;
    const dz = pB.z - pA.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    const edgeOff = Math.min(0.65, Math.min(pA.w, pA.d) * 0.2);

    popUpPads.push({
      id: popUpPads.length,
      x: pA.x + dirX * edgeOff,
      y: pA.y + pA.h * 0.5,
      z: pA.z + dirZ * edgeOff,
      radius: 0.92,
      upPower: 14.8,
      forwardPower: 11.8,
      dirX,
      dirZ,
      popAnim: 0,
      phase: b * 1.35,
      cooldown: 0,
    });
  }
}

/**
 * Populates Swinging Sky Pendulums and Timed Shockwave Rings on mid-to-upper
 * tower platforms cleanly without overlapping windmills, checkpoints, or pop-up pads.
 */
function populateNewObstacles(params: {
  mainOnly: PlatformDef[];
  windmills: WindmillDef[];
  bumpers: BumperDef[];
  popUpPads: PopUpPadDef[];
  pendulums: PendulumDef[];
  shockwaves: ShockwaveEmitterDef[];
  pendulumCount: number;
  pendulumSpeed: number;
  pendulumKnockback: number;
  shockwaveCount: number;
  shockwavePeriod: number;
  minStep?: number;
}): void {
  const {
    mainOnly,
    windmills,
    bumpers,
    popUpPads,
    pendulums,
    shockwaves,
    pendulumCount,
    pendulumSpeed,
    pendulumKnockback,
    shockwaveCount,
    shockwavePeriod,
    minStep = 6,
  } = params;
  const stepCount = mainOnly.length - 1;
  if (stepCount < 8) return;

  const startStep = Math.max(6, Math.min(stepCount - 3, minStep));
  const endStep = Math.max(startStep, stepCount - 2);
  const span = Math.max(1, endStep - startStep);

  const usedSteps = new Set<number>();
  const isBusyPlatform = (p: PlatformDef): boolean =>
    p.kind === 'checkpoint' ||
    p.kind === 'summit' ||
    p.kind === 'trampoline' ||
    p.kind === 'boost' ||
    p.kind === 'moving' ||
    p.kind === 'swaying_cloud' ||
    p.kind === 'seesaw' ||
    windmills.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 1.5 && Math.abs(w.y - (p.y + 1.05)) < 1.4) ||
    bumpers.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 1.6 && Math.abs(b.y - (p.y + 0.44)) < 1.2) ||
    popUpPads.some((pad) => Math.hypot(pad.x - p.x, pad.z - p.z) < 1.6 && Math.abs(pad.y - (p.y + p.h * 0.5)) < 1.2);

  // 1. Swinging Sky Pendulums: overhead arches with rhythmic swinging mallets
  for (let i = 0; i < pendulumCount; i++) {
    const targetStep = Math.max(
      startStep,
      Math.min(endStep, Math.round(startStep + ((i + 0.5) / pendulumCount) * span)),
    );
    let chosenIdx = -1;
    for (const off of [0, 1, -1, 2, -2, 3, -3]) {
      const idx = targetStep + off;
      if (idx < startStep || idx > endStep || usedSteps.has(idx)) continue;
      const cand = mainOnly[idx];
      if (cand && !isBusyPlatform(cand)) {
        chosenIdx = idx;
        break;
      }
    }
    if (chosenIdx < 0) continue;
    const pA = mainOnly[chosenIdx];
    const pB = mainOnly[chosenIdx + 1];
    if (!pA || !pB) continue;
    usedSteps.add(chosenIdx);

    const dx = pB.x - pA.x;
    const dz = pB.z - pA.z;
    const yaw = Math.atan2(dx, dz); // swing plane sweeps perpendicular to climb vector
    const length = 3.25;
    const pivotY = pA.y + pA.h * 0.5 + length + 0.62;

    pendulums.push({
      id: pendulums.length,
      x: pA.x,
      y: pivotY,
      z: pA.z,
      length,
      bobRadius: 0.54,
      maxAngle: 0.88,
      speed: Number((pendulumSpeed * (0.94 + (i % 3) * 0.08)).toFixed(2)),
      phase: i * 1.65,
      yaw,
      angle: 0,
      knockback: pendulumKnockback,
      bobX: pA.x,
      bobY: pivotY - length,
      bobZ: pA.z,
    });
  }

  // 2. Timed Shockwave Rings: rhythmic glowing deck emitters that send an expanding jumpable ring
  for (let s = 0; s < shockwaveCount; s++) {
    const targetStep = Math.max(
      startStep,
      Math.min(endStep, Math.round(startStep + ((s + 0.35) / shockwaveCount) * span)),
    );
    let chosenIdx = -1;
    for (const off of [0, 1, -1, 2, -2, 3, -3]) {
      const idx = targetStep + off;
      if (idx < startStep || idx > endStep || usedSteps.has(idx)) continue;
      const cand = mainOnly[idx];
      if (cand && (cand.kind === 'normal' || cand.kind === 'conveyor') && !isBusyPlatform(cand)) {
        chosenIdx = idx;
        break;
      }
    }
    if (chosenIdx < 0) continue;
    const p = mainOnly[chosenIdx];
    usedSteps.add(chosenIdx);

    shockwaves.push({
      id: shockwaves.length,
      x: p.x,
      y: p.y + p.h * 0.5,
      z: p.z,
      maxRadius: Math.max(2.35, Math.min(3.15, Math.max(p.w, p.d) * 0.72)),
      cyclePeriod: shockwavePeriod,
      phase: s * 1.15,
      pulseDuration: 0.88,
      currentRadius: 0,
      chargeRatio: 0,
      active: false,
      waveIndex: 0,
    });
  }
}

/**
 * Populates Mystery Sky Crates (Stage 6+ / Royale) on mid-to-upper platforms and
 * Rainbow Dash Gates (Stage 10+ / Royale) between distant platforms without colliding
 * with existing Zip-Rings, Geysers, Windmills, or Power-Ups.
 */
function populateFunFeatures(params: {
  mainOnly: PlatformDef[];
  windmills: WindmillDef[];
  bumpers: BumperDef[];
  powerUps: PowerUpDef[];
  windRings: WindRingDef[];
  geysers: JetGeyserDef[];
  popUpPads: PopUpPadDef[];
  pendulums: PendulumDef[];
  shockwaves: ShockwaveEmitterDef[];
  mysteryCrates: MysteryCrateDef[];
  rainbowGates: RainbowGateDef[];
  crateCount: number;
  rainbowGateCount: number;
  minStep?: number;
}): void {
  const {
    mainOnly,
    windmills,
    bumpers,
    powerUps,
    windRings,
    geysers,
    popUpPads,
    pendulums,
    shockwaves,
    mysteryCrates,
    rainbowGates,
    crateCount,
    rainbowGateCount,
    minStep = 5,
  } = params;
  const stepCount = mainOnly.length - 1;
  if (stepCount < 6) return;

  const startStep = Math.max(5, Math.min(stepCount - 3, minStep));
  const endStep = Math.max(startStep, stepCount - 2);
  const span = Math.max(1, endStep - startStep);

  // 1. Mystery Sky Crates: floating golden-trimmed crates on clean mid/upper platforms
  const usedCrateSteps = new Set<number>();
  const isCratePlatformBusy = (p: PlatformDef): boolean =>
    p.kind === 'checkpoint' ||
    p.kind === 'summit' ||
    p.kind === 'disappearing' ||
    p.kind === 'trampoline' ||
    p.kind === 'boost' ||
    p.kind === 'seesaw' ||
    windmills.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 1.6 && Math.abs(w.y - (p.y + 1.05)) < 1.3) ||
    bumpers.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 1.5 && Math.abs(b.y - (p.y + 0.44)) < 1.2) ||
    powerUps.some((pu) => Math.hypot(pu.x - p.x, pu.z - p.z) < 1.5 && Math.abs(pu.y - (p.y + p.h * 0.5 + 1.35)) < 1.2) ||
    popUpPads.some((pad) => Math.hypot(pad.x - p.x, pad.z - p.z) < 1.5 && Math.abs(pad.y - (p.y + p.h * 0.5)) < 1.2) ||
    pendulums.some((pd) => Math.hypot(pd.x - p.x, pd.z - p.z) < 1.6) ||
    shockwaves.some((sw) => Math.hypot(sw.x - p.x, sw.z - p.z) < 1.5 && Math.abs(sw.y - (p.y + p.h * 0.5)) < 1.2);

  for (let c = 0; c < crateCount; c++) {
    const frac = crateCount === 1 ? 0.45 : (c + 0.35) / crateCount;
    const targetStep = Math.max(startStep, Math.min(endStep, Math.round(startStep + frac * span)));
    let chosenIdx = -1;
    for (const off of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const idx = targetStep + off;
      if (idx < startStep || idx > endStep || usedCrateSteps.has(idx)) continue;
      const cand = mainOnly[idx];
      if (cand && !isCratePlatformBusy(cand)) {
        chosenIdx = idx;
        break;
      }
    }
    if (chosenIdx < 0) continue;
    const p = mainOnly[chosenIdx];
    usedCrateSteps.add(chosenIdx);
    mysteryCrates.push({
      id: mysteryCrates.length,
      x: p.x,
      y: p.y + p.h * 0.5 + 1.25,
      z: p.z,
      shattered: false,
      respawnTimer: 0,
      phase: c * 1.45,
    });
  }

  // 2. Rainbow Dash Gates: glowing rainbow archways between distant mid/upper platforms
  const usedGateSteps = new Set<number>();
  const isGapBusy = (mx: number, my: number, mz: number): boolean =>
    windRings.some((wr) => Math.hypot(wr.x - mx, wr.z - mz) < 2.4 && Math.abs(wr.y - my) < 2.4) ||
    geysers.some((g) => Math.hypot(g.x - mx, g.z - mz) < 2.2 && Math.abs(g.y - my) < 3.6);

  for (let r = 0; r < rainbowGateCount; r++) {
    const frac = rainbowGateCount === 1 ? 0.58 : (r + 0.5) / rainbowGateCount;
    const targetStep = Math.max(startStep, Math.min(endStep, Math.round(startStep + frac * span)));
    let chosenIdx = -1;
    for (const off of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
      const idx = targetStep + off;
      if (idx < startStep || idx >= mainOnly.length - 1 || usedGateSteps.has(idx)) continue;
      const pA = mainOnly[idx];
      const pB = mainOnly[idx + 1];
      if (!pA || !pB) continue;
      const mx = (pA.x + pB.x) * 0.5;
      const my = Math.max(pA.y, pB.y) + 1.55;
      const mz = (pA.z + pB.z) * 0.5;
      if (!isGapBusy(mx, my, mz)) {
        chosenIdx = idx;
        break;
      }
    }
    if (chosenIdx < 0) continue;
    const pA = mainOnly[chosenIdx];
    const pB = mainOnly[chosenIdx + 1];
    usedGateSteps.add(chosenIdx);
    const dx = pB.x - pA.x;
    const dz = pB.z - pA.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    rainbowGates.push({
      id: rainbowGates.length,
      x: (pA.x + pB.x) * 0.5,
      y: Math.max(pA.y, pB.y) + 1.45,
      z: (pA.z + pB.z) * 0.5,
      width: 2.8,
      height: 2.45,
      yaw: Math.atan2(dirX, dirZ),
      boostDirX: dirX,
      boostDirZ: dirZ,
      cooldown: 0,
      triggerAnim: 0,
    });
  }
}

/**
 * Live 3D Sky Lobby plaza shown behind the title screen.
 */
export function buildLobbyLevel(): LevelBlueprint {
  const platforms: PlatformDef[] = [
    makePlatform(0, 'lobby', 0, 0, 0, 12, 1.4, 12, '#ffffff'),
    makePlatform(1, 'normal', -7.5, 1.8, -5.5, 4.2, 0.9, 4.2, '#38bdf8'),
    makePlatform(2, 'normal', 7.5, 2.5, -5.0, 4.0, 0.9, 4.0, '#ff6b6b'),
    makePlatform(3, 'moving', 0, 4.0, -9.5, 4.6, 0.9, 3.6, '#ffd166', {
      moveAxis: 'x',
      moveAmp: 3.2,
      moveSpeed: 1.1,
      movePhase: 0,
    }),
    makePlatform(4, 'normal', -4.8, 6.0, -13.5, 4.0, 0.9, 4.0, '#10d998'),
    makePlatform(5, 'normal', 4.8, 7.6, -15.5, 4.0, 0.9, 4.0, '#a78bfa'),
    makePlatform(6, 'summit', 0, 9.6, -19.0, 6.2, 1.1, 6.2, '#ffd166'),
  ];

  return {
    mode: 'lobby',
    stageId: 0,
    arenaId: 'golden_cloudlands',
    checkpointCount: 0,
    platforms,
    windmills: [],
    bumpers: [],
    stars: [],
    powerUps: [],
    windRings: [
      {
        id: 0,
        x: 0,
        y: 6.4,
        z: -11.5,
        radius: 1.75,
        rotSpeed: 1.8,
        angle: 0,
        yaw: Math.PI,
        boostDirX: 0,
        boostDirZ: -1,
        cooldown: 0,
      },
    ],
    geysers: [],
    popUpPads: [],
    pendulums: [],
    shockwaves: [],
    mysteryCrates: [],
    rainbowGates: [],
    comboFeverEnabled: false,
    starfallEnabled: false,
    crownPos: { x: 0, y: 11.4, z: -19.0 },
    spawnPoints: [
      { x: 0, y: 1.2, z: 2.0 },
      { x: -3.2, y: 1.2, z: -1.4 },
      { x: 3.4, y: 1.2, z: -1.2 },
      { x: -2.2, y: 1.2, z: -3.6 },
      { x: 2.2, y: 1.2, z: -3.5 },
      { x: 0.0, y: 1.2, z: -4.2 },
    ],
    lavaEnabled: false,
    lavaDelay: 999,
    lavaSpeed: 0,
    summitHeight: 10,
  };
}

/**
 * Computes a Summit Crown platform position that continues cleanly beyond the final
 * stepping platform with guaranteed horizontal and vertical jump clearance (zero overhang).
 */
function computeSummitPlacement(
  platforms: PlatformDef[],
  centerZ: number,
  summitW: number,
  summitH: number,
  summitD: number,
  edgeGap: number,
  topStepDy: number,
  spiralDir = 1,
): { x: number; y: number; z: number } {
  const lastP = platforms[platforms.length - 1];
  const relX = lastP.x;
  const relZ = lastP.z - centerZ;
  const relLen = Math.hypot(relX, relZ);
  const outX = relLen > 0.01 ? relX / relLen : 0;
  const outZ = relLen > 0.01 ? relZ / relLen : -1;
  // Forward tangent follows spiral direction
  const tanX = -outZ * spiralDir;
  const tanZ = outX * spiralDir;

  // Blend forward tangent + outward radial so the summit sits in open sky away from lower steps
  let dirX = tanX * 0.72 + outX * 0.69;
  let dirZ = tanZ * 0.72 + outZ * 0.69;
  const dirLen = Math.hypot(dirX, dirZ) || 1;
  dirX /= dirLen;
  dirZ /= dirLen;

  const boxRayExtent = (w: number, d: number, dx: number, dz: number): number => {
    const ex = Math.abs(dx) > 0.001 ? (w * 0.5) / Math.abs(dx) : Infinity;
    const ez = Math.abs(dz) > 0.001 ? (d * 0.5) / Math.abs(dz) : Infinity;
    return Math.min(ex, ez);
  };

  const rLast = boxRayExtent(lastP.w, lastP.d, dirX, dirZ);
  const rSummit = boxRayExtent(summitW, summitD, dirX, dirZ);
  const centerDist = rLast + rSummit + edgeGap;

  let sx = lastP.x + dirX * centerDist;
  let sz = lastP.z + dirZ * centerDist;

  // Verify zero horizontal AABB overlap against the final 4 stepping platforms
  const recent = platforms.slice(Math.max(0, platforms.length - 4));
  const minClearance = 0.65;
  for (let iter = 0; iter < 12; iter++) {
    let overlapping = false;
    for (const q of recent) {
      const overlapX = (summitW + q.w) * 0.5 + minClearance - Math.abs(sx - q.x);
      const overlapZ = (summitD + q.d) * 0.5 + minClearance - Math.abs(sz - q.z);
      if (overlapX > 0 && overlapZ > 0) {
        overlapping = true;
        break;
      }
    }
    if (!overlapping) break;
    sx += dirX * 0.45;
    sz += dirZ * 0.45;
  }

  // Exact top-to-top vertical step so the final jump is always crisp and forgiving
  const lastTopY = lastP.y + lastP.h * 0.5;
  const sy = lastTopY + topStepDy - summitH * 0.5;

  return { x: sx, y: sy, z: sz };
}

/**
 * Generates a unique, deterministically seeded, progressively harder vertical obstacle
 * tower for Mission Levels 1..100 across 5 distinct 3D Sky Arenas.
 */
export function buildMissionLevel(stageId: number): LevelBlueprint {
  const def = getMissionStageDef(stageId);
  const arena = getArenaTheme(def.arenaId);
  const rng = createSeededRng(def.id * 7919 + def.arenaIndex * 131 + 17);

  const platforms: PlatformDef[] = [];
  const windmills: WindmillDef[] = [];
  const bumpers: BumperDef[] = [];
  const stars: StarDef[] = [];
  const powerUps: PowerUpDef[] = [];
  const windRings: WindRingDef[] = [];

  let nextId = 0;
  // Base start plaza
  platforms.push(makePlatform(nextId++, 'normal', 0, 0, 0, 9.5, 1.2, 9.5, arena.checkpointColor));

  const totalSteps = def.totalSteps;
  const spiralDir = def.id % 2 === 1 ? 1 : -1;
  const layoutPattern = def.id % 4; // 0: classic spiral, 1: wave helix, 2: expanding spire, 3: tight corkscrew
  const baseRadius = layoutPattern === 3 ? 6.8 : layoutPattern === 2 ? 7.2 : 7.8;
  const centerZ = -2.0;

  // Pre-compute evenly spaced checkpoint step indices
  const checkpointSteps = new Set<number>();
  for (let c = 1; c <= def.checkpointCount; c++) {
    const stepIdx = Math.round((totalSteps * c) / (def.checkpointCount + 1));
    if (stepIdx > 2 && stepIdx < totalSteps - 2) {
      checkpointSteps.add(stepIdx);
    }
  }

  let angle = -Math.PI * 0.5; // Always start heading forward (-Z) for clean opening sightline
  let curY = 0;
  let cpCounter = 0;
  let prevX = 0;
  let prevZ = -4.2;
  let prevWasDisappearing = false;
  let firstWindmillStepIdx = -1;

  for (let i = 1; i <= totalSteps; i++) {
    const progress = i / totalSteps;
    // Slight deterministic per-step vertical modulation while staying strictly within safe jump height
    const dyJitter = (rng() - 0.5) * 0.14;
    const stepDy = Math.max(1.36, Math.min(1.88, def.stepDy + dyJitter));
    curY += stepDy;

    let px: number;
    let pz: number;
    if (i === 1) {
      px = 0;
      pz = -6.7;
      angle = -Math.PI * 0.5;
    } else {
      const baseAngleStep =
        layoutPattern === 3
          ? 0.52
          : layoutPattern === 1
            ? 0.42 + Math.sin(i * 0.55) * 0.12
            : 0.44;
      angle += spiralDir * (baseAngleStep + (rng() - 0.5) * 0.08);

      let r = baseRadius;
      if (layoutPattern === 1) {
        r = baseRadius + Math.sin(i * 0.75 + def.id) * 1.65;
      } else if (layoutPattern === 2) {
        r = baseRadius + progress * 2.2 + Math.cos(i * 0.9) * 0.85;
      } else if (layoutPattern === 3) {
        r = baseRadius + Math.sin(i * 1.1 + def.id * 0.5) * 0.9;
      } else {
        r = baseRadius + Math.sin(i * 0.8 + def.id) * 1.05;
      }

      px = Math.cos(angle) * r;
      pz = Math.sin(angle) * r + centerZ;
    }

    const isCheckpoint = checkpointSteps.has(i);
    const isFinalStep = i === totalSteps;

    // Enforce guaranteed horizontal jumpability AND progressive gap scaling so higher stages feel noticeably wider
    let dx = px - prevX;
    let dz = pz - prevZ;
    let dist = Math.hypot(dx, dz);
    const maxStepDist = isCheckpoint ? Math.min(5.2, def.maxStepDist + 0.15) : def.maxStepDist;
    const minStepDist = def.minStepDist;

    if (dist < 0.01) {
      dx = -Math.sin(angle) * spiralDir;
      dz = Math.cos(angle) * spiralDir;
      dist = 1;
    }
    if (dist > maxStepDist) {
      const scale = maxStepDist / dist;
      px = prevX + dx * scale;
      pz = prevZ + dz * scale;
    } else if (dist < minStepDist) {
      const scale = minStepDist / dist;
      px = prevX + dx * scale;
      pz = prevZ + dz * scale;
    }

    let kind: PlatformKind = 'normal';
    let w = def.platformWidth;
    let d = def.platformWidth;
    let color = arena.platformPalette[(i + def.id) % arena.platformPalette.length];
    const extra: Partial<PlatformDef> = {};

    const roll = rng();
    const canPlaceHazard = !isFinalStep && !isCheckpoint && i > 1;
    const isUpperStage = def.id >= 15;
    const movingStartStep = def.id === 1 ? 4 : 3;
    const disappearStartStep = def.id <= 4 ? 5 : 4;
    const boostStartStep = def.id <= 3 ? 9 : 6;
    const trampolineStartStep = def.id <= 5 ? 8 : 6;

    if (isFinalStep) {
      // Keep the final launch pad before the Summit Crown stable and roomy
      kind = 'normal';
      w = Math.max(3.5, def.platformWidth + 0.45);
      d = w;
      prevWasDisappearing = false;
    } else if (isCheckpoint) {
      cpCounter++;
      kind = 'checkpoint';
      w = 5.4;
      d = 5.4;
      color = arena.checkpointColor;
      extra.checkpointIndex = cpCounter;
      prevWasDisappearing = false;
    } else if (
      canPlaceHazard &&
      def.hasTrampolines &&
      !prevWasDisappearing &&
      i >= trampolineStartStep &&
      i < totalSteps - 2 &&
      i % 9 === 3
    ) {
      // Bright, unmistakable Bouncy Spring Trampoline pad (Stage 3+, mid-upper tower)
      kind = 'trampoline';
      w = Math.max(3.2, def.platformWidth + 0.15);
      d = w;
      color = '#ff4d94';
      extra.boostPower = 18.2;
      prevWasDisappearing = false;
    } else if (
      canPlaceHazard &&
      def.hasBoostPads &&
      !prevWasDisappearing &&
      i >= boostStartStep &&
      i < totalSteps - 2 &&
      i % (def.objectiveType === 'time_trial' ? 7 : 8) === 0
    ) {
      // Golden Launch Boost Pad — vaults climbers upward cleanly!
      kind = 'boost';
      w = Math.max(3.05, def.platformWidth + 0.12);
      d = w;
      color = '#ffca28';
      extra.boostPower = 16.8;
      prevWasDisappearing = false;
    } else if (
      canPlaceHazard &&
      def.hasDisappearing &&
      !prevWasDisappearing &&
      i >= disappearStartStep &&
      roll < def.disappearingRatio
    ) {
      kind = 'disappearing';
      w = Math.max(2.35, def.platformWidth - 0.12);
      d = w;
      color = arena.disappearingColor;
      extra.vanishShakeSec = def.vanishShakeSec;
      prevWasDisappearing = true;
    } else if (
      canPlaceHazard &&
      def.hasConveyors &&
      i >= 5 &&
      roll < def.disappearingRatio + def.conveyorRatio
    ) {
      // NEW Mechanic: Sky Conveyor / Boost-Slide Tile (Stage 8+, oriented accurately in post-pass!)
      kind = 'conveyor';
      w = Math.max(2.6, def.platformWidth + 0.14);
      d = Math.max(2.6, def.platformWidth + 0.14);
      color = '#22d3ee';
      extra.conveyorSpeed = def.conveyorSpeed;
      extra.conveyorDirX = 0;
      extra.conveyorDirZ = -1;
      prevWasDisappearing = false;
    } else if (
      canPlaceHazard &&
      def.hasSeesaws &&
      i >= 6 &&
      roll < def.disappearingRatio + def.conveyorRatio + def.seesawRatio
    ) {
      // Tilting Seesaw Plank (Stage 14+): balanced sky plank that smoothly tilts under climbers!
      kind = 'seesaw';
      const axis: 'x' | 'z' = i % 2 === 0 ? 'x' : 'z';
      const longSpan = Math.max(4.4, def.platformWidth + 1.15);
      const shortSpan = Math.max(2.6, def.platformWidth * 0.86);
      w = axis === 'x' ? longSpan : shortSpan;
      d = axis === 'z' ? longSpan : shortSpan;
      color = '#ff9f1c';
      extra.seesawAxis = axis;
      extra.seesawAngle = 0;
      extra.seesawVel = 0;
      extra.seesawMaxAngle = 0.42;
      extra.seesawTorque = 0;
      prevWasDisappearing = false;
    } else if (
      canPlaceHazard &&
      isUpperStage &&
      i >= 5 &&
      roll < def.disappearingRatio + def.conveyorRatio + def.seesawRatio + 0.16
    ) {
      // Upper Mission Stages (15+): Swaying Cloud Platforms that sway side-to-side & bob!
      kind = 'swaying_cloud';
      w = Math.max(2.8, def.platformWidth + 0.12);
      d = Math.max(2.8, def.platformWidth + 0.12);
      color = '#ffffff';
      extra.moveAxis = i % 2 === 0 ? 'x' : 'z';
      extra.moveAmp = Number((1.75 + Math.min(1.25, (def.id - 15) * 0.016)).toFixed(2));
      extra.moveSpeed = Number((1.30 + Math.min(1.15, (def.id - 15) * 0.014) + rng() * 0.25).toFixed(2));
      extra.movePhase = rng() * Math.PI * 2;
      prevWasDisappearing = false;
    } else if (
      canPlaceHazard &&
      def.hasMoving &&
      i >= movingStartStep &&
      roll < def.disappearingRatio + def.conveyorRatio + def.seesawRatio + (isUpperStage ? 0.16 : 0) + def.movingRatio
    ) {
      kind = 'moving';
      w = Math.max(2.6, def.platformWidth + 0.08);
      d = Math.max(2.55, def.platformWidth - 0.05);
      color = arena.movingColor;
      // Add vertical bobbing platforms occasionally in Arena 2+ (Levels 21+)
      const axisRoll = rng();
      if (def.arenaIndex >= 1 && axisRoll < 0.24) {
        extra.moveAxis = 'y';
        extra.moveAmp = Math.min(1.15, def.movingAmp * 0.42);
      } else {
        extra.moveAxis = i % 2 === 0 ? 'x' : 'z';
        extra.moveAmp = def.movingAmp;
      }
      extra.moveSpeed = Number((def.movingSpeed * (0.92 + rng() * 0.26)).toFixed(2));
      extra.movePhase = rng() * Math.PI * 2;
      prevWasDisappearing = false;
    } else {
      // Subtle organic size variation on normal platforms
      const sizeVar = (rng() - 0.5) * 0.30;
      w = Math.max(2.25, def.platformWidth + sizeVar);
      d = Math.max(2.25, def.platformWidth + (rng() - 0.5) * 0.30);
      prevWasDisappearing = false;
    }

    platforms.push(makePlatform(nextId++, kind, px, curY, pz, w, 0.88, d, color, extra));

    // Windmill sweeper hazards on qualifying steps (Stage 3+, upper tower first, never on special tiles)
    const windmillStartStep = def.id <= 4 ? 8 : def.id <= 9 ? 6 : 5;
    const hasWindmillHere =
      def.hasWindmills &&
      !isCheckpoint &&
      !isFinalStep &&
      kind !== 'moving' &&
      kind !== 'swaying_cloud' &&
      kind !== 'boost' &&
      kind !== 'trampoline' &&
      kind !== 'conveyor' &&
      kind !== 'seesaw' &&
      i >= windmillStartStep &&
      i < totalSteps - 1 &&
      i % def.windmillInterval === 0;

    const bumperStartStep = def.id <= 4 ? 6 : 5;
    if (hasWindmillHere) {
      if (firstWindmillStepIdx < 0) firstWindmillStepIdx = i;
      const knockback = def.id <= 6 ? Number((9.5 + (def.id - 3) * 0.95).toFixed(2)) : Number(Math.min(16.2, 13.0 + (def.id - 6) * 0.035).toFixed(2));
      windmills.push({
        id: windmills.length,
        x: px,
        y: curY + 1.05,
        z: pz,
        radius: def.windmillRadius,
        speed: (i % 2 === 0 ? 1 : -1) * Number((def.windmillSpeed * (0.92 + rng() * 0.2)).toFixed(2)),
        angle: rng() * Math.PI * 2,
        knockback,
      });
    } else if (
      def.hasBumpers &&
      !isCheckpoint &&
      !isFinalStep &&
      kind === 'normal' &&
      i >= bumperStartStep &&
      i < totalSteps - 1 &&
      i % def.bumperInterval === 0
    ) {
      // Bouncy Bumper Pillar offset slightly from platform center so players can weave around or risk a boing!
      const offAng = angle + (i % 2 === 0 ? 0.9 : -0.9);
      const offR = Math.min(0.85, w * 0.24);
      bumpers.push({
        id: bumpers.length,
        x: px + Math.cos(offAng) * offR,
        y: curY + 0.44,
        z: pz + Math.sin(offAng) * offR,
        radius: 0.56,
        height: 1.35,
        bouncePower: 12.6,
        color: i % 2 === 0 ? '#ff3d7f' : '#00e5ff',
        hitAnim: 0,
      });
    }

    prevX = px;
    prevZ = pz;
  }

  // Orient every Sky Conveyor tile cleanly toward the next platform (or crosswise on Stage 18+ for extra skill!)
  for (let idx = 1; idx < platforms.length - 1; idx++) {
    const p = platforms[idx];
    if (p.kind !== 'conveyor') continue;
    const pNext = platforms[idx + 1];
    if (!pNext) continue;
    const cdx = pNext.x - p.x;
    const cdz = pNext.z - p.z;
    const clen = Math.hypot(cdx, cdz) || 1;
    const fwdX = cdx / clen;
    const fwdZ = cdz / clen;
    if (def.id >= 18 && idx % 2 === 1) {
      // Crosswise conveyor push on Stage 18+!
      const sign = idx % 4 === 1 ? 1 : -1;
      p.conveyorDirX = -fwdZ * sign;
      p.conveyorDirZ = fwdX * sign;
    } else {
      p.conveyorDirX = fwdX;
      p.conveyorDirZ = fwdZ;
    }
  }

  // Guarantee at least 1 Tilting Seesaw on Stage 14+ (2 on Stage 25+) even if RNG rolled other tiles
  if (def.hasSeesaws) {
    const minSeesaws = def.id >= 25 ? 2 : 1;
    let curSeesaws = platforms.filter((p) => p.kind === 'seesaw').length;
    if (curSeesaws < minSeesaws) {
      const startIdx = Math.max(6, Math.round(totalSteps * 0.35));
      const endIdx = Math.max(startIdx, totalSteps - 2);
      for (let idx = startIdx; idx <= endIdx && curSeesaws < minSeesaws; idx += 3) {
        const p = platforms[idx];
        if (!p || p.kind !== 'normal') continue;
        const busy =
          windmills.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 1.5 && Math.abs(w.y - (p.y + 1.05)) < 1.3) ||
          bumpers.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 1.5 && Math.abs(b.y - (p.y + 0.44)) < 1.2);
        if (busy) continue;
        const axis: 'x' | 'z' = idx % 2 === 0 ? 'x' : 'z';
        const longSpan = Math.max(4.4, def.platformWidth + 1.15);
        const shortSpan = Math.max(2.6, def.platformWidth * 0.86);
        p.kind = 'seesaw';
        p.color = '#ff9f1c';
        p.w = axis === 'x' ? longSpan : shortSpan;
        p.d = axis === 'z' ? longSpan : shortSpan;
        p.seesawAxis = axis;
        p.seesawAngle = 0;
        p.seesawVel = 0;
        p.seesawMaxAngle = 0.42;
        p.seesawTorque = 0;
        curSeesaws++;
      }
    }
  }

  // Risk-Reward Inner-Chord Shortcut Pads (unlock Stage 4+, starting mid-tower at step 7+)
  const shortcutPlatforms: PlatformDef[] = [];
  const mainCount = platforms.length; // 0 = base, 1..totalSteps = main steps
  if (def.id >= 4) {
    for (let sIdx = 7; sIdx <= mainCount - 4; sIdx += 8) {
      const pFrom = platforms[sIdx];
      const pTo = platforms[sIdx + 2];
      if (!pFrom || !pTo) continue;
      // Place shortcut pad slightly inward along the chord between sIdx and sIdx+2
      const midX = (pFrom.x + pTo.x) * 0.5;
      const midZ = (pFrom.z + pTo.z) * 0.5;
      const inLen = Math.hypot(midX, midZ - centerZ) || 1;
      const sx = midX - (midX / inLen) * 2.15;
      const sz = midZ - ((midZ - centerZ) / inLen) * 2.15;
      const sy = (pFrom.y + pTo.y) * 0.5 + 0.15;

      // Verify clean clearance from all main platforms
      let clear = true;
      for (const q of platforms) {
        if (Math.abs(q.y - sy) < 2.2) {
          const sdx = Math.abs(sx - q.x);
          const sdz = Math.abs(sz - q.z);
          if (sdx < (q.w + 2.35) * 0.5 + 0.45 && sdz < (q.d + 2.35) * 0.5 + 0.45) {
            clear = false;
            break;
          }
        }
      }
      if (!clear) continue;

      const useBoost = shortcutPlatforms.length % 2 === 0;
      shortcutPlatforms.push(
        makePlatform(
          nextId++,
          useBoost ? 'boost' : 'moving',
          sx,
          sy,
          sz,
          2.35,
          0.78,
          2.35,
          useBoost ? '#ffca28' : '#06b6d4',
          useBoost
            ? { isShortcut: true, boostPower: 17.6 }
            : {
                isShortcut: true,
                moveAxis: shortcutPlatforms.length % 2 === 0 ? 'x' : 'z',
                moveAmp: 1.35,
                moveSpeed: 1.75,
                movePhase: sIdx * 0.7,
              },
        ),
      );
    }
  }

  // Insert shortcuts right BEFORE the final launch step so platforms[length - 2] stays finalStep!
  if (shortcutPlatforms.length > 0 && platforms.length >= 2) {
    platforms.splice(platforms.length - 1, 0, ...shortcutPlatforms);
  }

  const mainOnly = platforms.filter((p) => !p.isShortcut);

  // Evenly place target stars along the climbing path for Star Collector levels
  // (plus extra floating arc stars on Stage 8+ so Star Magnet feels awesome!)
  if (def.targetStars && def.targetStars > 0) {
    const count = def.targetStars;
    for (let s = 0; s < count; s++) {
      const idx = Math.max(
        1,
        Math.min(mainOnly.length - 1, Math.round(((s + 1) * (mainOnly.length - 1)) / (count + 1))),
      );
      const p = mainOnly[idx];
      let chosen = p;
      if (stars.some((st) => Math.hypot(st.x - chosen.x, st.z - chosen.z) < 0.8 && Math.abs(st.y - (chosen.y + 1.45)) < 0.6)) {
        for (let alt = idx + 1; alt < mainOnly.length; alt++) {
          const cand = mainOnly[alt];
          if (!stars.some((st) => Math.hypot(st.x - cand.x, st.z - cand.z) < 0.8 && Math.abs(st.y - (cand.y + 1.45)) < 0.6)) {
            chosen = cand;
            break;
          }
        }
      }
      stars.push({
        id: stars.length,
        x: chosen.x,
        y: chosen.y + 1.45,
        z: chosen.z,
        collected: false,
      });
    }
    // Add 3 bonus floating mid-air arc stars between steps on Stage 8+ (reachable normally, magnetized effortlessly!)
    if (def.id >= 8) {
      for (let b = 0; b < 3; b++) {
        const stepA = Math.min(mainOnly.length - 2, Math.max(3, Math.round(((b + 1) * (mainOnly.length - 2)) / 4)));
        const pA = mainOnly[stepA];
        const pB = mainOnly[stepA + 1];
        if (pA && pB) {
          stars.push({
            id: stars.length,
            x: (pA.x + pB.x) * 0.5,
            y: Math.max(pA.y, pB.y) + 1.85,
            z: (pA.z + pB.z) * 0.5,
            collected: false,
          });
        }
      }
    }
  }

  // Playful Mid-Course Power-Up Pickups (Shield Bubble & Rainbow Speed Fizz — separate from locked abilities!)
  const hasHazardAt = (p: PlatformDef): boolean =>
    windmills.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 1.2 && Math.abs(w.y - (p.y + 1.05)) < 1.0) ||
    stars.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 1.0 && Math.abs(s.y - (p.y + 1.45)) < 0.9);

  // Place first Shield Bubble mid-tower or right before the first spinning bar (never crowding step 2)
  const introShieldIdx = Math.max(5, Math.min(mainOnly.length - 2, firstWindmillStepIdx > 5 ? firstWindmillStepIdx - 1 : 6));
  const placedPowerUpSteps = new Set<number>();
  const tryPlacePowerUp = (stepIdx: number, kind: 'shield_bubble' | 'rainbow_fizz') => {
    for (const off of [0, -1, 1, 2]) {
      const idx = stepIdx + off;
      if (idx < 4 || idx >= mainOnly.length - 1 || placedPowerUpSteps.has(idx)) continue;
      const cand = mainOnly[idx];
      if (!cand || cand.kind === 'checkpoint' || cand.kind === 'disappearing' || hasHazardAt(cand)) continue;
      placedPowerUpSteps.add(idx);
      powerUps.push({
        id: powerUps.length,
        kind,
        x: cand.x,
        y: cand.y + cand.h * 0.5 + 1.35,
        z: cand.z,
        collected: false,
        respawnTimer: 0,
      });
      return;
    }
  };
  if (def.id >= 2) {
    tryPlacePowerUp(introShieldIdx, 'shield_bubble');
  }
  let nextPuKind: 'shield_bubble' | 'rainbow_fizz' = 'rainbow_fizz';
  for (let pStep = introShieldIdx + 7; pStep <= mainOnly.length - 3; pStep += 8) {
    tryPlacePowerUp(pStep, nextPuKind);
    nextPuKind = nextPuKind === 'rainbow_fizz' ? 'shield_bubble' : 'rainbow_fizz';
  }

  // Paced Sky Zip-Rings (Stage 4+), Bumper Pop-Up Pads (Stage 6+), & Jet-Stream Geysers (Stage 8+)
  const geysers: JetGeyserDef[] = [];
  const popUpPads: PopUpPadDef[] = [];
  const excitingMinStep =
    def.id < 10
      ? Math.max(6, Math.round(totalSteps * 0.35))
      : def.id < 25
        ? Math.max(6, Math.round(totalSteps * 0.25))
        : 5;
  populateExcitingFeatures({
    mainOnly,
    windmills,
    windRings,
    geysers,
    popUpPads,
    zipRingCount: def.zipRingCount,
    geyserCount: def.geyserCount,
    popUpPadCount: def.popUpPadCount,
    rotSpeedBase: 2.2 + def.arenaIndex * 0.38,
    minStep: excitingMinStep,
  });

  // NEW Mid-to-Late Obstacles: Swinging Sky Pendulums (Stage 12+) & Timed Shockwave Rings (Stage 16+)
  const pendulums: PendulumDef[] = [];
  const shockwaves: ShockwaveEmitterDef[] = [];
  if (def.hasPendulums || def.hasShockwaves) {
    populateNewObstacles({
      mainOnly,
      windmills,
      bumpers,
      popUpPads,
      pendulums,
      shockwaves,
      pendulumCount: def.pendulumCount,
      pendulumSpeed: def.pendulumSpeed,
      pendulumKnockback: Number((11.6 + Math.min(4.8, (def.id - 12) * 0.055)).toFixed(2)),
      shockwaveCount: def.shockwaveCount,
      shockwavePeriod: def.shockwavePeriod,
      minStep: Math.max(6, Math.round(totalSteps * 0.28)),
    });
  }

  // Mystery Sky Crates (Stage 6+) & Rainbow Dash Gates (Stage 10+)
  const mysteryCrates: MysteryCrateDef[] = [];
  const rainbowGates: RainbowGateDef[] = [];
  if (def.mysteryCrateCount > 0 || def.rainbowGateCount > 0) {
    populateFunFeatures({
      mainOnly,
      windmills,
      bumpers,
      powerUps,
      windRings,
      geysers,
      popUpPads,
      pendulums,
      shockwaves,
      mysteryCrates,
      rainbowGates,
      crateCount: def.mysteryCrateCount,
      rainbowGateCount: def.rainbowGateCount,
      minStep: Math.max(5, Math.round(totalSteps * 0.24)),
    });
  }

  // Summit Crown Platform — placed with clean horizontal & vertical jump clearance
  const summitW = 7.4;
  const summitH = 1.15;
  const summitD = 7.4;
  const summitPos = computeSummitPlacement(
    platforms,
    centerZ,
    summitW,
    summitH,
    summitD,
    1.15,
    1.35,
    spiralDir,
  );
  platforms.push(
    makePlatform(
      nextId++,
      'summit',
      summitPos.x,
      summitPos.y,
      summitPos.z,
      summitW,
      summitH,
      summitD,
      arena.summitColor,
    ),
  );

  return {
    mode: 'mission',
    stageId: def.id,
    arenaId: def.arenaId,
    checkpointCount: cpCounter,
    platforms,
    windmills,
    bumpers,
    stars,
    powerUps,
    windRings,
    geysers,
    popUpPads,
    pendulums,
    shockwaves,
    mysteryCrates,
    rainbowGates,
    comboFeverEnabled: def.comboFeverEnabled,
    starfallEnabled: def.starfallEnabled,
    crownPos: { x: summitPos.x, y: summitPos.y + 2.05, z: summitPos.z },
    spawnPoints: [{ x: 0, y: 1.2, z: 1.5 }],
    lavaEnabled: def.hasLava,
    lavaDelay: def.lavaDelay,
    lavaSpeed: def.lavaSpeed,
    summitHeight: summitPos.y,
  };
}

/**
 * Grand 15-Climber Battle Royale Sky Tower
 */
export function buildRoyaleLevel(): LevelBlueprint {
  const platforms: PlatformDef[] = [];
  const windmills: WindmillDef[] = [];
  const bumpers: BumperDef[] = [];
  const powerUps: PowerUpDef[] = [];
  const windRings: WindRingDef[] = [];
  let nextId = 0;

  // Big circular-ish starting deck for 15 climbers
  platforms.push(makePlatform(nextId++, 'normal', 0, 0, 0, 14, 1.3, 14, '#ffffff'));

  const totalSteps = 32;
  const spiralRadius = 8.4;
  let angle = -Math.PI * 0.5;
  let curY = 0;
  let prevX = 0;
  let prevZ = -5.5;

  for (let i = 1; i <= totalSteps; i++) {
    curY += 1.58;
    let px: number;
    let pz: number;

    if (i === 1) {
      px = 0;
      pz = -8.2;
    } else {
      angle += 0.42;
      const r = spiralRadius + Math.cos(i * 0.7) * 1.15;
      px = Math.cos(angle) * r;
      pz = Math.sin(angle) * r - 1.5;
    }

    const isCheckpoint = i === 11 || i === 22;
    const isFinalStep = i === totalSteps;

    const dx = px - prevX;
    const dz = pz - prevZ;
    const dist = Math.hypot(dx, dz);
    const maxStepDist = isCheckpoint ? 4.65 : 4.28;
    if (dist > maxStepDist) {
      const s = maxStepDist / dist;
      px = prevX + dx * s;
      pz = prevZ + dz * s;
    }

    let kind: PlatformKind = 'normal';
    let w = 4.15;
    let d = 4.15;
    let color = ROYALE_PALETTE[i % ROYALE_PALETTE.length];
    const extra: Partial<PlatformDef> = {};

    if (isFinalStep) {
      kind = 'normal';
      w = 4.6;
      d = 4.6;
    } else if (isCheckpoint) {
      kind = 'checkpoint';
      w = 6.0;
      d = 6.0;
      color = '#ffffff';
      extra.checkpointIndex = i === 11 ? 1 : 2;
    } else if (i === 13 || i === 28) {
      // Tilting Seesaw Planks in Battle Royale!
      kind = 'seesaw';
      const axis: 'x' | 'z' = i === 13 ? 'x' : 'z';
      w = axis === 'x' ? 5.2 : 3.6;
      d = axis === 'z' ? 5.2 : 3.6;
      color = '#ff9f1c';
      extra.seesawAxis = axis;
      extra.seesawAngle = 0;
      extra.seesawVel = 0;
      extra.seesawMaxAngle = 0.42;
      extra.seesawTorque = 0;
    } else if (i === 7 || i === 18 || i === 25) {
      // Bright Bouncy Spring Trampolines in Royale!
      kind = 'trampoline';
      w = 4.35;
      d = 4.35;
      color = '#ff4d94';
      extra.boostPower = 18.2;
    } else if (i === 6 || i === 14 || i === 20 || i === 27) {
      kind = 'boost';
      w = 4.3;
      d = 4.3;
      color = '#ffca28';
      extra.boostPower = 16.9;
    } else if (i > 3 && (i % 5 === 0 || i === 16 || i === 26)) {
      kind = 'disappearing';
      w = 3.85;
      d = 3.85;
      color = '#f43f5e';
      extra.vanishShakeSec = 0.78;
    } else if (i > 1 && i % 3 === 0) {
      kind = 'moving';
      w = 4.0;
      d = 3.85;
      color = '#ffd166';
      extra.moveAxis = i % 2 === 0 ? 'x' : 'z';
      extra.moveAmp = 2.35;
      extra.moveSpeed = 1.55;
      extra.movePhase = i * 0.8;
    }

    platforms.push(makePlatform(nextId++, kind, px, curY, pz, w, 0.9, d, color, extra));

    // Active rotating sweeper beams on key decks
    if (i === 5 || i === 12 || i === 17 || i === 23 || i === 29) {
      windmills.push({
        id: windmills.length,
        x: px,
        y: curY + 1.05,
        z: pz,
        radius: 2.95,
        speed: (i % 2 === 0 ? 1 : -1) * (2.25 + (i / totalSteps) * 0.75),
        angle: i,
        knockback: 13.0,
      });
    } else if (
      kind === 'normal' &&
      !isFinalStep &&
      (i === 3 || i === 8 || i === 13 || i === 19 || i === 28 || i === 30)
    ) {
      const offAng = angle + (i % 2 === 0 ? 0.9 : -0.9);
      bumpers.push({
        id: bumpers.length,
        x: px + Math.cos(offAng) * 0.92,
        y: curY + 0.45,
        z: pz + Math.sin(offAng) * 0.92,
        radius: 0.58,
        height: 1.38,
        bouncePower: 13.4,
        color: i % 2 === 0 ? '#ff3d7f' : '#00e5ff',
        hitAnim: 0,
      });
    }

    // Playful Royale Power-Up Pickups (Shield Bubble & Rainbow Speed Fizz)
    if (i === 4 || i === 10 || i === 15 || i === 21 || i === 28) {
      powerUps.push({
        id: powerUps.length,
        kind: powerUps.length % 2 === 0 ? 'shield_bubble' : 'rainbow_fizz',
        x: px,
        y: curY + 0.45 + 1.35,
        z: pz,
        collected: false,
        respawnTimer: 0,
      });
    }

    prevX = px;
    prevZ = pz;
  }

  // 3 Risk-Reward Inner-Chord Shortcut Pads in Battle Royale!
  const royaleShortcuts: PlatformDef[] = [];
  for (const sIdx of [4, 13, 23]) {
    const pFrom = platforms[sIdx];
    const pTo = platforms[sIdx + 2];
    if (!pFrom || !pTo) continue;
    const midX = (pFrom.x + pTo.x) * 0.5;
    const midZ = (pFrom.z + pTo.z) * 0.5;
    const inLen = Math.hypot(midX, midZ + 1.5) || 1;
    const sx = midX - (midX / inLen) * 2.3;
    const sz = midZ - ((midZ + 1.5) / inLen) * 2.3;
    const sy = (pFrom.y + pTo.y) * 0.5 + 0.18;
    const isBoost = sIdx !== 13;
    royaleShortcuts.push(
      makePlatform(
        nextId++,
        isBoost ? 'boost' : 'moving',
        sx,
        sy,
        sz,
        2.5,
        0.8,
        2.5,
        isBoost ? '#ffca28' : '#06b6d4',
        isBoost
          ? { isShortcut: true, boostPower: 17.8 }
          : {
              isShortcut: true,
              moveAxis: 'x',
              moveAmp: 1.45,
              moveSpeed: 1.85,
              movePhase: sIdx,
            },
      ),
    );
  }
  if (royaleShortcuts.length > 0 && platforms.length >= 2) {
    platforms.splice(platforms.length - 1, 0, ...royaleShortcuts);
  }

  const geysers: JetGeyserDef[] = [];
  const popUpPads: PopUpPadDef[] = [];
  const pendulums: PendulumDef[] = [];
  const shockwaves: ShockwaveEmitterDef[] = [];
  const royaleMainOnly = platforms.filter((p) => !p.isShortcut);
  // Turn 2 mid-upper normal platforms into Sky Conveyors pointing along the climb path!
  for (const cIdx of [9, 21]) {
    const cp = royaleMainOnly[cIdx];
    const cpNext = royaleMainOnly[cIdx + 1];
    if (cp && cpNext && cp.kind === 'normal') {
      const cdx = cpNext.x - cp.x;
      const cdz = cpNext.z - cp.z;
      const clen = Math.hypot(cdx, cdz) || 1;
      cp.kind = 'conveyor';
      cp.color = '#22d3ee';
      cp.conveyorDirX = cdx / clen;
      cp.conveyorDirZ = cdz / clen;
      cp.conveyorSpeed = 5.4;
    }
  }
  populateExcitingFeatures({
    mainOnly: royaleMainOnly,
    windmills,
    windRings,
    geysers,
    popUpPads,
    zipRingCount: 4,
    geyserCount: 3,
    popUpPadCount: 3,
    rotSpeedBase: 2.5,
    minStep: 5,
  });
  populateNewObstacles({
    mainOnly: royaleMainOnly,
    windmills,
    bumpers,
    popUpPads,
    pendulums,
    shockwaves,
    pendulumCount: 2,
    pendulumSpeed: 2.15,
    pendulumKnockback: 13.0,
    shockwaveCount: 2,
    shockwavePeriod: 2.65,
    minStep: 8,
  });
  const mysteryCrates: MysteryCrateDef[] = [];
  const rainbowGates: RainbowGateDef[] = [];
  populateFunFeatures({
    mainOnly: royaleMainOnly,
    windmills,
    bumpers,
    powerUps,
    windRings,
    geysers,
    popUpPads,
    pendulums,
    shockwaves,
    mysteryCrates,
    rainbowGates,
    crateCount: 3,
    rainbowGateCount: 3,
    minStep: 6,
  });

  const summitW = 8.0;
  const summitH = 1.2;
  const summitD = 8.0;
  const summitPos = computeSummitPlacement(platforms, -1.5, summitW, summitH, summitD, 1.2, 1.38, 1);
  platforms.push(
    makePlatform(nextId++, 'summit', summitPos.x, summitPos.y, summitPos.z, summitW, summitH, summitD, '#ffd166'),
  );

  // 15 spawn slots arranged neatly on the starting deck facing -Z
  const spawnPoints: { x: number; y: number; z: number }[] = [];
  // Local player in front-center with clear sightline!
  spawnPoints.push({ x: 0, y: 1.25, z: -1.8 });
  for (let i = 1; i < 15; i++) {
    const row = Math.floor((i - 1) / 5);
    const col = (i - 1) % 5;
    spawnPoints.push({
      x: (col - 2) * 2.2 + (row % 2 === 0 ? 0.35 : -0.35),
      y: 1.25,
      z: 0.6 + row * 2.1,
    });
  }

  return {
    mode: 'royale',
    stageId: 0,
    arenaId: 'golden_cloudlands',
    checkpointCount: 2,
    platforms,
    windmills,
    bumpers,
    stars: [],
    powerUps,
    windRings,
    geysers,
    popUpPads,
    pendulums,
    shockwaves,
    mysteryCrates,
    rainbowGates,
    comboFeverEnabled: true,
    starfallEnabled: true,
    crownPos: { x: summitPos.x, y: summitPos.y + 2.1, z: summitPos.z },
    spawnPoints,
    lavaEnabled: true,
    lavaDelay: 3.4,
    lavaSpeed: 1.62,
    summitHeight: summitPos.y,
  };
}

/**
 * Date-seeded Daily Rotating Sky Challenge tower with custom hazard layouts
 * tailored to today's active modifiers.
 */
export function buildDailyChallengeLevel(challenge: {
  dateKey: string;
  seed: number;
  arenaId: LevelBlueprint['arenaId'];
  modifiers: NonNullable<LevelBlueprint['dailyModifiers']>;
  totalSteps: number;
}): LevelBlueprint {
  const arena = getArenaTheme(challenge.arenaId);
  const rng = createSeededRng(challenge.seed ^ 0x51f15e);
  const mods = challenge.modifiers;
  const hasExtraTrampolines = mods.includes('extra_trampolines');
  const hasLavaRush = mods.includes('lava_rush');
  const hasTurboWind = mods.includes('turbo_wind');
  const hasIcyTiles = mods.includes('icy_tiles');
  const hasLowGravity = mods.includes('low_gravity');

  const platforms: PlatformDef[] = [];
  const windmills: WindmillDef[] = [];
  const bumpers: BumperDef[] = [];
  const stars: StarDef[] = [];
  const powerUps: PowerUpDef[] = [];
  const windRings: WindRingDef[] = [];

  let nextId = 0;
  platforms.push(makePlatform(nextId++, 'normal', 0, 0, 0, 10.0, 1.25, 10.0, arena.checkpointColor));

  const totalSteps = challenge.totalSteps;
  const spiralDir = challenge.seed % 2 === 0 ? 1 : -1;
  const layoutPattern = challenge.seed % 4;
  const baseRadius = layoutPattern === 3 ? 7.2 : 8.0;
  const centerZ = -2.0;

  const checkpointSteps = new Set<number>([
    Math.round(totalSteps * 0.36),
    Math.round(totalSteps * 0.70),
  ]);

  let angle = -Math.PI * 0.5;
  let curY = 0;
  let cpCounter = 0;
  let prevX = 0;
  let prevZ = -4.5;
  let prevWasDisappearing = false;

  for (let i = 1; i <= totalSteps; i++) {
    const progress = i / totalSteps;
    const baseStepDy = hasLowGravity ? 1.72 : 1.58;
    const stepDy = Math.max(1.42, Math.min(1.88, baseStepDy + (rng() - 0.5) * 0.14));
    curY += stepDy;

    let px: number;
    let pz: number;
    if (i === 1) {
      px = 0;
      pz = -7.0;
      angle = -Math.PI * 0.5;
    } else {
      const baseAngleStep = layoutPattern === 1 ? 0.45 + Math.sin(i * 0.55) * 0.1 : 0.44;
      angle += spiralDir * (baseAngleStep + (rng() - 0.5) * 0.08);
      const r =
        layoutPattern === 2
          ? baseRadius + progress * 1.9 + Math.cos(i * 0.85) * 0.8
          : baseRadius + Math.sin(i * 0.8 + (challenge.seed % 11)) * 1.25;
      px = Math.cos(angle) * r;
      pz = Math.sin(angle) * r + centerZ;
    }

    const isCheckpoint = checkpointSteps.has(i);
    const isFinalStep = i === totalSteps;

    let dx = px - prevX;
    let dz = pz - prevZ;
    let dist = Math.hypot(dx, dz);
    const maxStepDist = isCheckpoint ? 4.68 : hasLowGravity ? 4.65 : 4.42;
    const minStepDist = 2.85;
    if (dist < 0.01) {
      dx = -Math.sin(angle) * spiralDir;
      dz = Math.cos(angle) * spiralDir;
      dist = 1;
    }
    if (dist > maxStepDist) {
      const sc = maxStepDist / dist;
      px = prevX + dx * sc;
      pz = prevZ + dz * sc;
    } else if (dist < minStepDist) {
      const sc = minStepDist / dist;
      px = prevX + dx * sc;
      pz = prevZ + dz * sc;
    }

    let kind: PlatformKind = 'normal';
    let w = 3.55;
    let d = 3.55;
    let color = arena.platformPalette[(i + (challenge.seed % 7)) % arena.platformPalette.length];
    const extra: Partial<PlatformDef> = {};

    const roll = rng();
    const canPlaceHazard = !isFinalStep && !isCheckpoint && i > 1;

    if (isFinalStep) {
      kind = 'normal';
      w = 4.2;
      d = 4.2;
      prevWasDisappearing = false;
    } else if (isCheckpoint) {
      cpCounter++;
      kind = 'checkpoint';
      w = 5.6;
      d = 5.6;
      color = arena.checkpointColor;
      extra.checkpointIndex = cpCounter;
      prevWasDisappearing = false;
    } else if (
      canPlaceHazard &&
      !prevWasDisappearing &&
      i > 4 &&
      i < totalSteps - 2 &&
      (hasExtraTrampolines ? i % 4 === 2 : i % 8 === 3)
    ) {
      kind = 'trampoline';
      w = 3.7;
      d = 3.7;
      color = '#ff4d94';
      extra.boostPower = hasExtraTrampolines ? 19.2 : 18.2;
      prevWasDisappearing = false;
    } else if (
      canPlaceHazard &&
      !prevWasDisappearing &&
      i > 4 &&
      i < totalSteps - 2 &&
      i % (hasExtraTrampolines ? 5 : 7) === 0
    ) {
      kind = 'boost';
      w = 3.5;
      d = 3.5;
      color = '#ffca28';
      extra.boostPower = 17.0;
      prevWasDisappearing = false;
    } else if (canPlaceHazard && !prevWasDisappearing && i >= 4 && roll < 0.2) {
      kind = 'disappearing';
      w = 3.25;
      d = 3.25;
      color = arena.disappearingColor;
      extra.vanishShakeSec = 0.78;
      prevWasDisappearing = true;
    } else if (canPlaceHazard && i >= 5 && roll < 0.31) {
      kind = 'conveyor';
      w = 3.6;
      d = 3.6;
      color = '#22d3ee';
      extra.conveyorSpeed = 5.6;
      extra.conveyorDirX = 0;
      extra.conveyorDirZ = -1;
      prevWasDisappearing = false;
    } else if (canPlaceHazard && i >= 4 && roll < 0.44) {
      kind = 'swaying_cloud';
      w = 3.5;
      d = 3.5;
      color = '#ffffff';
      extra.moveAxis = i % 2 === 0 ? 'x' : 'z';
      extra.moveAmp = 2.05;
      extra.moveSpeed = 1.45 + rng() * 0.3;
      extra.movePhase = rng() * Math.PI * 2;
      prevWasDisappearing = false;
    } else if (canPlaceHazard && i >= 3 && roll < 0.62) {
      kind = 'moving';
      w = 3.45;
      d = 3.35;
      color = arena.movingColor;
      extra.moveAxis = i % 2 === 0 ? 'x' : 'z';
      extra.moveAmp = 2.25;
      extra.moveSpeed = 1.55 + rng() * 0.35;
      extra.movePhase = rng() * Math.PI * 2;
      prevWasDisappearing = false;
    } else {
      prevWasDisappearing = false;
    }

    if (hasIcyTiles && (kind === 'normal' || kind === 'moving')) {
      extra.isIcy = true;
      color = '#bae6fd';
    }

    platforms.push(makePlatform(nextId++, kind, px, curY, pz, w, 0.88, d, color, extra));

    // Windmill & bumper placement tailored to daily hazard rhythm
    const windmillInterval = hasLavaRush ? 5 : 4;
    if (
      !isCheckpoint &&
      !isFinalStep &&
      kind === 'normal' &&
      i >= 5 &&
      i < totalSteps - 1 &&
      i % windmillInterval === 0
    ) {
      windmills.push({
        id: windmills.length,
        x: px,
        y: curY + 1.05,
        z: pz,
        radius: 2.85,
        speed: (i % 2 === 0 ? 1 : -1) * (2.35 + rng() * 0.55),
        angle: rng() * Math.PI * 2,
        knockback: 12.8,
      });
    } else if (
      !isCheckpoint &&
      !isFinalStep &&
      kind === 'normal' &&
      i >= 5 &&
      i < totalSteps - 1 &&
      i % 5 === 0
    ) {
      const offAng = angle + (i % 2 === 0 ? 0.9 : -0.9);
      bumpers.push({
        id: bumpers.length,
        x: px + Math.cos(offAng) * 0.85,
        y: curY + 0.44,
        z: pz + Math.sin(offAng) * 0.85,
        radius: 0.56,
        height: 1.35,
        bouncePower: 12.6,
        color: i % 2 === 0 ? '#ff3d7f' : '#00e5ff',
        hitAnim: 0,
      });
    }

    prevX = px;
    prevZ = pz;
  }

  // Orient Daily Challenge Sky Conveyors toward next step
  for (let idx = 1; idx < platforms.length - 1; idx++) {
    const p = platforms[idx];
    if (p.kind !== 'conveyor') continue;
    const pNext = platforms[idx + 1];
    if (!pNext) continue;
    const cdx = pNext.x - p.x;
    const cdz = pNext.z - p.z;
    const clen = Math.hypot(cdx, cdz) || 1;
    p.conveyorDirX = cdx / clen;
    p.conveyorDirZ = cdz / clen;
  }

  // Place playful power-ups
  for (let pStep = 5; pStep <= totalSteps - 3; pStep += 8) {
    const cand = platforms[pStep];
    if (!cand || cand.kind === 'checkpoint' || cand.kind === 'disappearing') continue;
    powerUps.push({
      id: powerUps.length,
      kind: powerUps.length % 2 === 0 ? 'shield_bubble' : 'rainbow_fizz',
      x: cand.x,
      y: cand.y + cand.h * 0.5 + 1.35,
      z: cand.z,
      collected: false,
      respawnTimer: 0,
    });
  }

  // Sky Zip-Rings, Jet-Stream Geysers & Bumper Pop-Up Pads (starting mid-tower, extra plentiful with matching modifiers!)
  const geysers: JetGeyserDef[] = [];
  const popUpPads: PopUpPadDef[] = [];
  const pendulums: PendulumDef[] = [];
  const shockwaves: ShockwaveEmitterDef[] = [];
  const ringCount = hasTurboWind ? 5 : 3;
  const geyserCount = hasTurboWind || hasLowGravity ? 4 : 2;
  const popUpPadCount = hasExtraTrampolines ? 4 : 2;
  // Turn 2 mid-upper normal platforms into Tilting Seesaw Planks in Daily Challenge!
  for (const sIdx of [Math.round(totalSteps * 0.45), Math.round(totalSteps * 0.78)]) {
    const sp = platforms[sIdx];
    if (sp && sp.kind === 'normal') {
      const axis: 'x' | 'z' = sIdx % 2 === 0 ? 'x' : 'z';
      sp.kind = 'seesaw';
      sp.color = '#ff9f1c';
      sp.w = axis === 'x' ? 4.8 : 3.4;
      sp.d = axis === 'z' ? 4.8 : 3.4;
      sp.seesawAxis = axis;
      sp.seesawAngle = 0;
      sp.seesawVel = 0;
      sp.seesawMaxAngle = 0.42;
      sp.seesawTorque = 0;
    }
  }

  populateExcitingFeatures({
    mainOnly: platforms,
    windmills,
    windRings,
    geysers,
    popUpPads,
    zipRingCount: ringCount,
    geyserCount,
    popUpPadCount,
    rotSpeedBase: hasTurboWind ? 3.2 : 2.4,
    minStep: 5,
  });
  populateNewObstacles({
    mainOnly: platforms,
    windmills,
    bumpers,
    popUpPads,
    pendulums,
    shockwaves,
    pendulumCount: 2,
    pendulumSpeed: 2.2,
    pendulumKnockback: 13.0,
    shockwaveCount: 2,
    shockwavePeriod: 2.55,
    minStep: 7,
  });
  const mysteryCrates: MysteryCrateDef[] = [];
  const rainbowGates: RainbowGateDef[] = [];
  populateFunFeatures({
    mainOnly: platforms,
    windmills,
    bumpers,
    powerUps,
    windRings,
    geysers,
    popUpPads,
    pendulums,
    shockwaves,
    mysteryCrates,
    rainbowGates,
    crateCount: 2,
    rainbowGateCount: 2,
    minStep: 6,
  });

  // Summit Crown Platform
  const summitW = 7.4;
  const summitH = 1.15;
  const summitD = 7.4;
  const summitPos = computeSummitPlacement(
    platforms,
    centerZ,
    summitW,
    summitH,
    summitD,
    1.15,
    1.35,
    spiralDir,
  );
  platforms.push(
    makePlatform(
      nextId++,
      'summit',
      summitPos.x,
      summitPos.y,
      summitPos.z,
      summitW,
      summitH,
      summitD,
      arena.summitColor,
    ),
  );

  return {
    mode: 'daily',
    stageId: 0,
    arenaId: challenge.arenaId,
    checkpointCount: cpCounter,
    platforms,
    windmills,
    bumpers,
    stars,
    powerUps,
    windRings,
    geysers,
    popUpPads,
    pendulums,
    shockwaves,
    mysteryCrates,
    rainbowGates,
    comboFeverEnabled: true,
    starfallEnabled: true,
    crownPos: { x: summitPos.x, y: summitPos.y + 2.05, z: summitPos.z },
    spawnPoints: [{ x: 0, y: 1.2, z: 1.5 }],
    lavaEnabled: hasLavaRush || challenge.seed % 3 === 0,
    lavaDelay: hasLavaRush ? 1.8 : 3.2,
    lavaSpeed: hasLavaRush ? 2.15 : 1.48,
    summitHeight: summitPos.y,
    dailyModifiers: [...challenge.modifiers],
    dailyDateKey: challenge.dateKey,
  };
}
