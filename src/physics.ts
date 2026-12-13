import {
  AbilityId,
  BumperDef,
  ClimberEntity,
  GliderId,
  HatId,
  JetGeyserDef,
  LevelBlueprint,
  MysteryCrateDef,
  MysteryCratePerk,
  PendulumDef,
  PlatformDef,
  PopUpPadDef,
  PowerUpDef,
  RainbowGateDef,
  ShockwaveEmitterDef,
  SKINS,
  WindRingDef,
} from './types';

export interface PlayerInputState {
  moveX: number; // -1..1 camera-relative right
  moveZ: number; // -1..1 camera-relative forward (positive = away from camera)
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
  cameraYaw: number;
}

export interface PhysicsEvents {
  onJump: (c: ClimberEntity) => void;
  onDoubleJump?: (c: ClimberEntity) => void;
  onGliderDeploy?: (c: ClimberEntity) => void;
  onGliderWindPuff?: (c: ClimberEntity) => void;
  onDash: (c: ClimberEntity) => void;
  onBump: (attacker: ClimberEntity, target: ClimberEntity, ix: number, iy: number, iz: number) => void;
  onBumperHit?: (c: ClimberEntity, bumper: BumperDef) => void;
  onNearMiss?: (c: ClimberEntity, kind: 'spinner' | 'crumble') => void;
  onConveyorBoost?: (c: ClimberEntity, p: PlatformDef) => void;
  onPendulumDodge?: (c: ClimberEntity, pd: PendulumDef) => void;
  onShockwaveHit?: (c: ClimberEntity, sw: ShockwaveEmitterDef) => void;
  onShockwaveDodge?: (c: ClimberEntity, sw: ShockwaveEmitterDef) => void;
  onSpringShockwave?: (c: ClimberEntity) => void;
  onLavaBounce?: (c: ClimberEntity) => void;
  onLavaBounceRecharge?: (c: ClimberEntity) => void;
  onBoostPad?: (c: ClimberEntity, p: PlatformDef) => void;
  onTrampolineBounce?: (c: ClimberEntity, p: PlatformDef) => void;
  onPowerUpCollect?: (c: ClimberEntity, pu: PowerUpDef) => void;
  onMysteryCrateShatter?: (c: ClimberEntity, crate: MysteryCrateDef, perk: MysteryCratePerk) => void;
  onRainbowGateBoost?: (c: ClimberEntity, gate: RainbowGateDef) => void;
  onShieldPop?: (c: ClimberEntity) => void;
  onRainbowScoreTick?: (c: ClimberEntity, pts: number) => void;
  onWindRingBoost?: (c: ClimberEntity, wr: WindRingDef) => void;
  onGeyserLift?: (c: ClimberEntity, g: JetGeyserDef) => void;
  onPopUpPadBounce?: (c: ClimberEntity, pad: PopUpPadDef) => void;
  onComboFever?: (c: ClimberEntity, comboCount: number, justActivated: boolean) => void;
  onCloudLand?: (c: ClimberEntity, p: PlatformDef, impactSpeed: number) => void;
  onCloudSway?: (c: ClimberEntity, p: PlatformDef, swaySpeed: number) => void;
  onClimbStreak?: (c: ClimberEntity, streak: number) => void;
  onStarCollect: (c: ClimberEntity, starId: number) => void;
  onCheckpoint: (c: ClimberEntity, cpIndex: number) => void;
  onEliminated: (c: ClimberEntity, reason: 'lava' | 'void') => void;
  onSummitReached: (c: ClimberEntity) => void;
  onFallBelowCheckpoint: (c: ClimberEntity) => void;
}

const GRAVITY = 28.0;
const MOVE_SPEED = 8.4;
const AIR_CONTROL = 0.82;
const JUMP_VEL = 12.6;
const DOUBLE_JUMP_VEL = 11.4;
const DASH_SPEED = 15.6;
const DASH_DURATION = 0.25;
const DASH_COOLDOWN = 1.2;
const TURBO_DASH_SPEED = 19.0;
const TURBO_DASH_DURATION = 0.30;
const TURBO_DASH_COOLDOWN = 0.85;
const TURBO_DASH_SYNERGY_COOLDOWN = 0.70;
const CLIMBER_RADIUS = 0.44;
const CLIMBER_HEIGHT = 1.45;

export function getPlatformTopY(p: PlatformDef, x: number, z: number): number {
  const baseTop = p.curY + p.h * 0.5;
  if (p.kind !== 'seesaw' || !p.seesawAngle) return baseTop;
  const offset = p.seesawAxis === 'z' ? z - p.curZ : x - p.curX;
  const halfSpan = (p.seesawAxis === 'z' ? p.d : p.w) * 0.5;
  const clampedOffset = Math.max(-halfSpan, Math.min(halfSpan, offset));
  return baseTop - clampedOffset * Math.sin(p.seesawAngle);
}

export function getActiveAbility(c: ClimberEntity): AbilityId | null {
  return c.abilityUnlocked ? c.abilityId : null;
}

export function hasActiveAbility(c: ClimberEntity, id: AbilityId): boolean {
  return getActiveAbility(c) === id;
}

/**
 * Storm Anchor: hazard knockback multiplier (bumpers, windmills, pendulums, shockwaves) and
 * stun multiplier. Flashes the ability badge when it helps.
 */
function anchorScale(c: ClimberEntity): { kb: number; stun: number } {
  if (!hasActiveAbility(c, 'storm_anchor')) return { kb: 1, stun: 1 };
  c.abilityFlashTimer = Math.max(c.abilityFlashTimer, 0.45);
  return c.abilitySynergy ? { kb: 0.4, stun: 0.4 } : { kb: 0.55, stun: 0.5 };
}

export function getDashCooldownMax(c: ClimberEntity, level?: LevelBlueprint): number {
  const base = !hasActiveAbility(c, 'turbo_dash')
    ? DASH_COOLDOWN
    : c.abilitySynergy
      ? TURBO_DASH_SYNERGY_COOLDOWN
      : TURBO_DASH_COOLDOWN;
  const hasHyperDash = Boolean(level?.dailyModifiers?.includes('hyper_dash'));
  return hasHyperDash ? base * 0.58 : base;
}

export function createClimber(
  id: string,
  name: string,
  skinId: number,
  isLocal: boolean,
  isBot: boolean,
  spawn: { x: number; y: number; z: number },
  seedIndex: number,
  abilityUnlocked = false,
  hatId: HatId = 'none',
  gliderId: GliderId = 'none',
): ClimberEntity {
  const skin = SKINS[skinId % SKINS.length] ?? SKINS[0];
  const unlocked = Boolean(abilityUnlocked);
  return {
    id,
    name,
    skinId,
    hatId,
    gliderId,
    isLocal,
    isBot,
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI, // Facing -Z (toward tower!)
    grounded: false,
    coyoteTimer: 0,
    jumpBuffer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    stunTimer: 0,
    alive: true,
    finished: false,
    placement: 0,
    eliminatedAt: 0,
    checkpointY: spawn.y - 1.0,
    checkpointPos: { ...spawn },
    checkpointIndex: 0,
    fallsBelowCp: 0,
    starsCollected: 0,
    walkPhase: 0,
    abilityId: skin.abilityId,
    abilityUnlocked: unlocked,
    abilitySynergy: false,
    doubleJumpUsed: false,
    isGliding: false,
    isGliderActive: false,
    glideTime: 0,
    lavaBounceReady: unlocked && skin.abilityId === 'lava_bounce',
    lavaBounceInvuln: 0,
    abilityFlashTimer: 0,
    shockwaveCooldown: 0,
    hasShieldBubble: false,
    shieldPopInvuln: 0,
    rainbowFizzTimer: 0,
    rainbowScoreAccum: 0,
    superJumpTimer: 0,
    tempMagnetTimer: 0,
    rainbowGateTrailTimer: 0,
    emoteKind: null,
    emoteTimer: 0,
    emoteDuration: 1.15,
    emoteCycleIndex: 0,
    climbStreak: 0,
    streakTimer: 0,
    comboCount: 0,
    comboTimer: 0,
    comboFever: false,
    highestPlatformId: 0,
    boostPadCooldown: 0,
    geyserCooldown: 0,
    popUpPadCooldown: 0,
    zipRingTrailTimer: 0,
    nearMissCooldown: 0,
    lastStandingPlatformId: -1,
    lastConveyorPlatformId: -1,
    lastShockwaveKey: '',
    botTargetPlatformId: 1,
    botSkill: 0.78 + ((seedIndex * 37) % 22) / 100, // 0.78..0.99 competitive racers
    botJumpDelay: 0,
    botDashDelay: 1.0 + (seedIndex % 5) * 0.35,
    botWobbleSeed: seedIndex * 1.73,
  };
}

export function updateLevelPlatforms(level: LevelBlueprint, elapsed: number, dt: number): void {
  for (const p of level.platforms) {
    const oldX = p.curX;
    const oldY = p.curY;
    const oldZ = p.curZ;

    if (p.kind === 'moving' && p.moveAxis && p.moveAmp && p.moveSpeed) {
      const offset = Math.sin(elapsed * p.moveSpeed + (p.movePhase ?? 0)) * p.moveAmp;
      p.curX = p.x + (p.moveAxis === 'x' ? offset : 0);
      p.curY = p.y + (p.moveAxis === 'y' ? offset : 0);
      p.curZ = p.z + (p.moveAxis === 'z' ? offset : 0);
    } else if (p.kind === 'swaying_cloud' && p.moveAmp && p.moveSpeed) {
      // Gentle pendulum-like horizontal sway + buoyant vertical bob
      const phase = elapsed * p.moveSpeed + (p.movePhase ?? 0);
      const sway = Math.sin(phase) * p.moveAmp;
      const bob = Math.cos(phase * 2.0) * 0.28;
      p.curX = p.x + (p.moveAxis === 'z' ? 0 : sway);
      p.curY = p.y + bob;
      p.curZ = p.z + (p.moveAxis === 'z' ? sway : 0);
    } else {
      p.curX = p.x;
      p.curY = p.y;
      p.curZ = p.z;
    }

    p.velX = dt > 0 ? (p.curX - oldX) / dt : 0;
    p.velY = dt > 0 ? (p.curY - oldY) / dt : 0;
    p.velZ = dt > 0 ? (p.curZ - oldZ) / dt : 0;

    if (p.bounceAnim && p.bounceAnim > 0) {
      p.bounceAnim = Math.max(0, p.bounceAnim - dt * 3.2);
    }

    if (p.kind === 'seesaw') {
      const maxAng = p.seesawMaxAngle ?? 0.42;
      const curAng = p.seesawAngle ?? 0;
      let vel = p.seesawVel ?? 0;
      const torque = p.seesawTorque ?? 0;
      // Smooth spring return to level when empty, smooth tilt toward weighted side
      const stiffness = Math.abs(torque) > 0.01 ? 3.2 : 8.5;
      vel += (torque - curAng * stiffness) * dt;
      vel *= Math.exp(-4.6 * dt);
      let nextAng = curAng + vel * dt;
      if (nextAng > maxAng) {
        nextAng = maxAng;
        if (vel > 0) vel = 0;
      } else if (nextAng < -maxAng) {
        nextAng = -maxAng;
        if (vel < 0) vel = 0;
      }
      if (Math.abs(torque) < 0.001 && Math.abs(nextAng) < 0.002 && Math.abs(vel) < 0.005) {
        nextAng = 0;
        vel = 0;
      }
      p.seesawAngle = nextAng;
      p.seesawVel = vel;
      p.seesawTorque = 0;
    }

    if (p.kind === 'disappearing') {
      if (p.vanishState === 'shaking') {
        p.vanishTimer = (p.vanishTimer ?? 0) + dt;
        const shakeLimit = p.vanishShakeSec ?? 0.85;
        const frac = Math.min(1, p.vanishTimer / Math.max(0.1, shakeLimit));
        p.dropOffset = frac > 0.65 ? ((frac - 0.65) / 0.35) * 0.28 : 0;
        if (p.vanishTimer >= shakeLimit) {
          p.vanishState = 'gone';
          p.vanishTimer = 0;
          p.dropOffset = 0.28;
        }
      } else if (p.vanishState === 'gone') {
        p.vanishTimer = (p.vanishTimer ?? 0) + dt;
        // Animate tile falling downward for the first 0.45s before disappearing
        p.dropOffset = Math.min(5.0, 0.28 + p.vanishTimer * p.vanishTimer * 22.0);
        if (p.vanishTimer >= 2.2) {
          p.vanishState = 'solid';
          p.vanishTimer = 0;
          p.dropOffset = 0;
        }
      } else {
        p.dropOffset = 0;
      }
    }
  }

  for (const wm of level.windmills) {
    wm.angle += wm.speed * dt;
  }

  for (const b of level.bumpers) {
    if (b.hitAnim > 0) {
      b.hitAnim = Math.max(0, b.hitAnim - dt * 3.8);
    }
  }

  for (const pu of level.powerUps) {
    if (pu.collected && pu.respawnTimer > 0) {
      pu.respawnTimer = Math.max(0, pu.respawnTimer - dt);
      if (pu.respawnTimer <= 0) {
        pu.collected = false;
      }
    }
  }

  for (const crate of level.mysteryCrates) {
    if (crate.shattered && crate.respawnTimer > 0) {
      crate.respawnTimer = Math.max(0, crate.respawnTimer - dt);
      if (crate.respawnTimer <= 0) {
        crate.shattered = false;
      }
    }
  }

  for (const gate of level.rainbowGates) {
    if (gate.cooldown > 0) {
      gate.cooldown = Math.max(0, gate.cooldown - dt);
    }
    if (gate.triggerAnim > 0) {
      gate.triggerAnim = Math.max(0, gate.triggerAnim - dt * 2.2);
    }
  }

  for (const wr of level.windRings) {
    wr.angle += wr.rotSpeed * dt;
    if (wr.cooldown > 0) {
      wr.cooldown = Math.max(0, wr.cooldown - dt);
    }
  }

  for (const g of level.geysers) {
    if (g.activeAnim > 0) {
      g.activeAnim = Math.max(0, g.activeAnim - dt * 2.4);
    }
  }

  for (const pad of level.popUpPads) {
    if (pad.popAnim > 0) {
      pad.popAnim = Math.max(0, pad.popAnim - dt * 2.8);
    }
    if (pad.cooldown > 0) {
      pad.cooldown = Math.max(0, pad.cooldown - dt);
    }
  }

  // Animate Swinging Sky Pendulums
  for (const pd of level.pendulums) {
    pd.angle = Math.sin(elapsed * pd.speed + pd.phase) * pd.maxAngle;
    const lateral = Math.sin(pd.angle) * pd.length;
    const vert = Math.cos(pd.angle) * pd.length;
    // Swing perpendicular to yaw (right vector = (cos(yaw), -sin(yaw)))
    const rightX = Math.cos(pd.yaw);
    const rightZ = -Math.sin(pd.yaw);
    pd.bobX = pd.x + rightX * lateral;
    pd.bobY = pd.y - vert;
    pd.bobZ = pd.z + rightZ * lateral;
  }

  // Animate Timed Shockwave Rings
  for (const sw of level.shockwaves) {
    const t = elapsed + sw.phase;
    const waveIdx = Math.floor(t / sw.cyclePeriod);
    const cycleT = ((t % sw.cyclePeriod) + sw.cyclePeriod) % sw.cyclePeriod;
    sw.waveIndex = waveIdx;
    if (cycleT < sw.pulseDuration) {
      sw.active = true;
      sw.chargeRatio = 0;
      const frac = cycleT / sw.pulseDuration;
      sw.currentRadius = 0.35 + frac * (sw.maxRadius - 0.35);
    } else {
      sw.active = false;
      sw.currentRadius = 0;
      const timeUntilPulse = sw.cyclePeriod - cycleT;
      sw.chargeRatio = timeUntilPulse < 0.65 ? 1 - timeUntilPulse / 0.65 : 0;
    }
  }

  // Animate Starfall Frenzy stars raining down onto target platforms!
  for (const st of level.stars) {
    if (!st.collected && st.isStarfall && st.targetY !== undefined && st.y > st.targetY) {
      const spd = st.fallSpeed ?? 13.5;
      st.y = Math.max(st.targetY, st.y - spd * dt);
    }
  }
}

export function stepClimbers(
  level: LevelBlueprint,
  climbers: ClimberEntity[],
  localInput: PlayerInputState,
  lavaY: number,
  lavaActive: boolean,
  elapsed: number,
  dt: number,
  events: PhysicsEvents,
  skyGustActive = false,
): void {
  const addComboChain = (c: ClimberEntity, gain = 1): void => {
    if (!c.isLocal || level.mode === 'lobby' || level.comboFeverEnabled === false) return;
    const wasFever = c.comboFever;
    c.comboCount = c.comboTimer > 0 ? c.comboCount + gain : gain;
    c.comboTimer = 4.4;
    if (c.comboCount >= 3) {
      c.comboFever = true;
      events.onComboFever?.(c, c.comboCount, !wasFever);
    }
  };

  for (const c of climbers) {
    if (!c.alive || c.finished) {
      if (c.alive && c.emoteTimer > 0) {
        c.emoteTimer = Math.max(0, c.emoteTimer - dt);
        if (c.emoteTimer <= 0) c.emoteKind = null;
      }
      continue;
    }

    // Strict defense-in-depth guard: if in lobby or ability is locked, clear all active character ability flags
    if (level.mode === 'lobby') {
      c.abilityUnlocked = false;
      c.abilitySynergy = false;
      c.isGliding = false;
      c.isGliderActive = false;
      c.glideTime = 0;
      c.lavaBounceReady = false;
      c.lavaBounceInvuln = 0;
      c.abilityFlashTimer = 0;
    } else if (!c.abilityUnlocked) {
      c.abilityUnlocked = false;
      c.abilitySynergy = false;
      c.lavaBounceReady = false;
      c.lavaBounceInvuln = 0;
      c.abilityFlashTimer = 0;
    }

    const wasGrounded = c.grounded;
    const prevVyBeforeStep = c.vy;

    if (c.dashCooldown > 0) c.dashCooldown = Math.max(0, c.dashCooldown - dt);
    if (c.dashTimer > 0) c.dashTimer = Math.max(0, c.dashTimer - dt);
    if (c.stunTimer > 0) c.stunTimer = Math.max(0, c.stunTimer - dt);
    if (c.coyoteTimer > 0) c.coyoteTimer = Math.max(0, c.coyoteTimer - dt);
    if (c.jumpBuffer > 0) c.jumpBuffer = Math.max(0, c.jumpBuffer - dt);
    if (c.lavaBounceInvuln > 0) c.lavaBounceInvuln = Math.max(0, c.lavaBounceInvuln - dt);
    if (c.shieldPopInvuln > 0) c.shieldPopInvuln = Math.max(0, c.shieldPopInvuln - dt);
    if (c.rainbowFizzTimer > 0) {
      c.rainbowFizzTimer = Math.max(0, c.rainbowFizzTimer - dt);
      if (c.isLocal) {
        c.rainbowScoreAccum += dt;
        if (c.rainbowScoreAccum >= 0.75) {
          c.rainbowScoreAccum -= 0.75;
          events.onRainbowScoreTick?.(c, 15);
        }
      }
    } else {
      c.rainbowScoreAccum = 0;
    }
    if (c.superJumpTimer > 0) c.superJumpTimer = Math.max(0, c.superJumpTimer - dt);
    if (c.tempMagnetTimer > 0) c.tempMagnetTimer = Math.max(0, c.tempMagnetTimer - dt);
    if (c.rainbowGateTrailTimer > 0) c.rainbowGateTrailTimer = Math.max(0, c.rainbowGateTrailTimer - dt);
    if (c.emoteTimer > 0) {
      c.emoteTimer = Math.max(0, c.emoteTimer - dt);
      if (c.emoteTimer <= 0) c.emoteKind = null;
    }
    if (c.abilityFlashTimer > 0) c.abilityFlashTimer = Math.max(0, c.abilityFlashTimer - dt);
    if (c.shockwaveCooldown > 0) c.shockwaveCooldown = Math.max(0, c.shockwaveCooldown - dt);
    if (c.boostPadCooldown > 0) c.boostPadCooldown = Math.max(0, c.boostPadCooldown - dt);
    if (c.geyserCooldown > 0) c.geyserCooldown = Math.max(0, c.geyserCooldown - dt);
    if (c.popUpPadCooldown > 0) c.popUpPadCooldown = Math.max(0, c.popUpPadCooldown - dt);
    if (c.zipRingTrailTimer > 0) c.zipRingTrailTimer = Math.max(0, c.zipRingTrailTimer - dt);
    if (c.nearMissCooldown > 0) c.nearMissCooldown = Math.max(0, c.nearMissCooldown - dt);
    if (c.streakTimer > 0) {
      c.streakTimer = Math.max(0, c.streakTimer - dt);
      if (c.streakTimer <= 0) c.climbStreak = 0;
    }
    if (c.comboTimer > 0) {
      c.comboTimer = Math.max(0, c.comboTimer - dt);
      if (c.comboTimer <= 0) {
        c.comboCount = 0;
        c.comboFever = false;
      }
    }

    const dailyMods = level.dailyModifiers ?? [];
    const modLowGravity = dailyMods.includes('low_gravity');
    const modTurboWind = dailyMods.includes('turbo_wind');
    const modIcyTiles = dailyMods.includes('icy_tiles');
    const modHyperDash = dailyMods.includes('hyper_dash');
    const effectiveGravity = modLowGravity ? GRAVITY * 0.72 : GRAVITY;

    const magnetMult = hasActiveAbility(c, 'star_magnet') ? (c.abilitySynergy ? 1.16 : 1.12) : 1.0;
    const streakSpeedMult = c.climbStreak >= 6 ? 1.14 : c.climbStreak >= 3 ? 1.08 : 1.0;
    const feverSpeedMult = c.comboFever ? 1.14 : 1.0;
    const fizzSpeedMult = c.rainbowFizzTimer > 0 ? 1.28 : 1.0;
    const speedMult = magnetMult * streakSpeedMult * feverSpeedMult * fizzSpeedMult;
    const superJumpMult = c.superJumpTimer > 0 ? 1.26 : 1.0;
    const gustJumpMult = (skyGustActive || modTurboWind ? 1.12 : 1.0) * (c.comboFever ? 1.05 : 1.0) * superJumpMult;

    let desiredVx = 0;
    let desiredVz = 0;
    let wantJump = false;
    let wantJumpHeld = false;
    let wantDash = false;

    if (c.isLocal && level.mode !== 'lobby') {
      const ix = localInput.moveX;
      const iz = localInput.moveZ;
      const mag = Math.hypot(ix, iz);
      if (mag > 0.05) {
        const nx = ix / Math.max(1, mag);
        const nz = iz / Math.max(1, mag);
        // Camera looks along (-sin(yaw), -cos(yaw))
        const fwdX = -Math.sin(localInput.cameraYaw);
        const fwdZ = -Math.cos(localInput.cameraYaw);
        const rightX = Math.cos(localInput.cameraYaw);
        const rightZ = -Math.sin(localInput.cameraYaw);
        desiredVx = (fwdX * nz + rightX * nx) * MOVE_SPEED * speedMult;
        desiredVz = (fwdZ * nz + rightZ * nx) * MOVE_SPEED * speedMult;
      }
      wantJump = localInput.jumpPressed;
      wantJumpHeld = localInput.jumpHeld;
      wantDash = localInput.dashPressed;
    } else if (c.isBot) {
      const ai = computeBotControls(c, level, climbers, lavaY, lavaActive, elapsed, dt);
      desiredVx = ai.vx * speedMult;
      desiredVz = ai.vz * speedMult;
      wantJump = ai.jump;
      wantJumpHeld = false;
      wantDash = ai.dash;
    }

    if (wantJump) c.jumpBuffer = 0.14;

    // Trigger Dash (enhanced by Turbo Dash ability + stage synergy + Hyper Dash daily modifier)
    if (wantDash && c.dashCooldown <= 0 && c.stunTimer <= 0) {
      const isTurbo = hasActiveAbility(c, 'turbo_dash');
      c.dashTimer = isTurbo ? (c.abilitySynergy ? 0.34 : TURBO_DASH_DURATION) : DASH_DURATION;
      c.dashCooldown = getDashCooldownMax(c, level);
      if (isTurbo) c.abilityFlashTimer = 0.45;
      const dirMag = Math.hypot(desiredVx, desiredVz);
      let dx = Math.sin(c.yaw);
      let dz = Math.cos(c.yaw);
      if (dirMag > 0.2) {
        dx = desiredVx / dirMag;
        dz = desiredVz / dirMag;
        c.yaw = Math.atan2(dx, dz);
      }
      const baseDashSpd = isTurbo ? (c.abilitySynergy ? 19.6 : TURBO_DASH_SPEED) : DASH_SPEED;
      const dashSpd = modHyperDash ? baseDashSpd * 1.28 : baseDashSpd;
      c.vx = dx * dashSpd;
      c.vz = dz * dashSpd;
      c.vy = Math.max(c.vy, isTurbo || modHyperDash ? 4.4 : 3.2);
      events.onDash(c);
    }

    // Horizontal acceleration (with icy slippery tiles, gentle turbo wind gusts, and glider steering)
    if (c.dashTimer <= 0 && c.stunTimer <= 0) {
      const standingPlat =
        c.grounded && c.lastStandingPlatformId >= 0
          ? level.platforms.find((pl) => pl.id === c.lastStandingPlatformId)
          : undefined;
      const onIce = Boolean(c.grounded && (standingPlat?.isIcy || (modIcyTiles && standingPlat?.kind !== 'checkpoint' && standingPlat?.kind !== 'summit')));
      const airCtrl = c.isGliding ? 0.96 : modLowGravity ? 0.92 : AIR_CONTROL;
      const accel = c.grounded ? (onIce ? 2.6 : 18.0) : 18.0 * airCtrl;
      let targetVx = desiredVx;
      let targetVz = desiredVz;
      if (onIce && Math.hypot(desiredVx, desiredVz) > 0.35) {
        targetVx *= 1.14;
        targetVz *= 1.14;
      }
      if (c.isGliderActive) {
        const inputMag = Math.hypot(desiredVx, desiredVz);
        if (inputMag > 0.35) {
          // Slight aerodynamic glide boost for crossing distant cloud platforms smoothly
          targetVx = desiredVx * 1.12;
          targetVz = desiredVz * 1.12;
        } else {
          // Gentle forward glide drift along facing direction even when not pressing a move key
          targetVx = Math.sin(c.yaw) * 5.2;
          targetVz = Math.cos(c.yaw) * 5.2;
        }
      }
      c.vx += (targetVx - c.vx) * Math.min(1, accel * dt);
      c.vz += (targetVz - c.vz) * Math.min(1, accel * dt);

      // Turbo Wind daily modifier: rhythmic lateral crosswind breeze pushes climbers gently
      if (modTurboWind && level.mode === 'daily') {
        const gustWave = Math.sin(elapsed * 0.95);
        if (Math.abs(gustWave) > 0.25) {
          const gustStrength = gustWave * (c.grounded ? 2.1 : 3.2);
          c.vx += gustStrength * dt;
        }
      }

      if (Math.hypot(desiredVx, desiredVz) > 0.35) {
        const targetYaw = Math.atan2(desiredVx, desiredVz);
        let diff = targetYaw - c.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        c.yaw += diff * Math.min(1, (c.isGliderActive ? 9.5 : 14) * dt);
      }
    } else if (c.stunTimer > 0) {
      c.vx *= Math.pow(0.18, dt);
      c.vz *= Math.pow(0.18, dt);
    }

    // Jump with coyote time & jump buffer (+ Spring Boots higher arc + Sky Hop double jump + Sky Gust lift)
    if (c.jumpBuffer > 0 && c.coyoteTimer > 0 && c.stunTimer <= 0) {
      const isSpring = hasActiveAbility(c, 'spring_boots');
      const springMult = isSpring ? (c.abilitySynergy ? 1.24 : 1.18) : 1.0;
      c.vy = JUMP_VEL * springMult * gustJumpMult;
      c.grounded = false;
      c.coyoteTimer = 0;
      c.jumpBuffer = 0;
      if (isSpring) c.abilityFlashTimer = 0.35;
      // Near-miss bonus for leaping off a crumbling tile right before it drops!
      if (c.isLocal && c.nearMissCooldown <= 0 && c.lastStandingPlatformId >= 0) {
        const stood = level.platforms.find((pl) => pl.id === c.lastStandingPlatformId);
        if (
          stood &&
          stood.kind === 'disappearing' &&
          stood.vanishState === 'shaking' &&
          (stood.vanishTimer ?? 0) >= (stood.vanishShakeSec ?? 0.85) * 0.52
        ) {
          c.nearMissCooldown = 1.6;
          addComboChain(c, 1);
          events.onNearMiss?.(c, 'crumble');
        }
      }
      events.onJump(c);
    } else if (
      wantJump &&
      !c.grounded &&
      c.coyoteTimer <= 0 &&
      c.stunTimer <= 0 &&
      hasActiveAbility(c, 'sky_hop') &&
      !c.doubleJumpUsed
    ) {
      // Sky Hop: crisp mid-air double jump (extra apex on Starlight/Cosmic vertical stages!)
      c.vy = (c.abilitySynergy ? 12.4 : DOUBLE_JUMP_VEL) * gustJumpMult;
      c.doubleJumpUsed = true;
      c.jumpBuffer = 0;
      c.abilityFlashTimer = 0.48;
      events.onDoubleJump?.(c);
    }

    // Glider Wings & Cloud Glide: hold Jump while falling (or after jump apex) to deploy wings and glide smoothly!
    const hasGliderWings = level.mode !== 'lobby' && c.gliderId !== 'none';
    const hasCloudGlideAbility = hasActiveAbility(c, 'cloud_glide');
    const canGlide = hasGliderWings || hasCloudGlideAbility;
    const glideThreshold = hasGliderWings ? -0.6 : -1.2;

    if (
      !c.grounded &&
      c.vy < glideThreshold &&
      c.stunTimer <= 0 &&
      wantJumpHeld &&
      canGlide
    ) {
      const wasGliderActive = c.isGliderActive;
      c.isGliding = true;
      c.isGliderActive = hasGliderWings;
      const glideCap = hasCloudGlideAbility
        ? c.abilitySynergy
          ? -2.2
          : -2.65
        : -2.95;
      const glideGravityScale = hasCloudGlideAbility && c.abilitySynergy ? 0.2 : 0.24;
      if (c.vy < glideCap) {
        // Catch air smoothly when deploying wings mid-fall
        c.vy += (glideCap - c.vy) * Math.min(1, 10.5 * dt);
      } else {
        c.vy -= effectiveGravity * glideGravityScale * dt;
        if (c.vy < glideCap) c.vy = glideCap;
      }
      if (!wasGliderActive && c.isGliderActive) {
        c.glideTime = 0;
        events.onGliderDeploy?.(c);
      } else if (c.isGliderActive) {
        const prevTick = Math.floor(c.glideTime / 0.78);
        c.glideTime += dt;
        if (Math.floor(c.glideTime / 0.78) > prevTick) {
          events.onGliderWindPuff?.(c);
        }
      }
    } else {
      c.isGliding = false;
      c.isGliderActive = false;
      c.glideTime = 0;
      c.vy -= effectiveGravity * dt;
      if (c.vy < -28) c.vy = -28;
    }

    // Sub-stepped integration + solid 3D platform collision (prevents tunneling & passing through boards)
    const totalDx = c.vx * dt;
    const totalDy = c.vy * dt;
    const totalDz = c.vz * dt;
    const maxAxisDisp = Math.max(Math.abs(totalDx), Math.abs(totalDy), Math.abs(totalDz));
    const subSteps = Math.min(8, Math.max(1, Math.ceil(maxAxisDisp / 0.2)));
    const subDt = dt / subSteps;

    let landedPlatform: PlatformDef | null = null;
    for (let step = 0; step < subSteps; step++) {
      const prevX = c.x;
      const prevY = c.y;
      const prevZ = c.z;

      c.x += c.vx * subDt;
      c.y += c.vy * subDt;
      c.z += c.vz * subDt;

      let stepLanded: PlatformDef | null = null;
      let bestTopY = -Infinity;

      // Pass 1: Swept vertical top-surface landing & ledge step-up forgiveness
      for (const p of level.platforms) {
        if (p.kind === 'disappearing' && p.vanishState === 'gone') continue;

        const landHalfW = p.w * 0.5 + CLIMBER_RADIUS * 0.88;
        const landHalfD = p.d * 0.5 + CLIMBER_RADIUS * 0.88;
        const topY = getPlatformTopY(p, c.x, c.z);

        const inLandXZ = Math.abs(c.x - p.curX) <= landHalfW && Math.abs(c.z - p.curZ) <= landHalfD;
        if (!inLandXZ) continue;

        // Swept downward landing: prevY was at or above topY (with small tolerance) and nextY crossed topY
        if (c.vy <= 0 && prevY >= topY - 0.38 && c.y <= topY + 0.10) {
          if (topY > bestTopY) {
            bestTopY = topY;
            stepLanded = p;
          }
          continue;
        }

        // Ledge step-up forgiveness: approaching from the side right near the top lip of a board
        const innerW = p.w * 0.5 + CLIMBER_RADIUS * 0.45;
        const innerD = p.d * 0.5 + CLIMBER_RADIUS * 0.45;
        const wasInsideInner = Math.abs(prevX - p.curX) < innerW && Math.abs(prevZ - p.curZ) < innerD;
        if (!wasInsideInner && c.vy <= 2.6 && c.y >= topY - 0.30 && c.y <= topY + 0.06) {
          if (topY > bestTopY) {
            bestTopY = topY;
            stepLanded = p;
          }
        }
      }

      if (stepLanded) {
        c.y = bestTopY;
        if (c.vy < 0) c.vy = 0;
        landedPlatform = stepLanded;
      }

      // Pass 2: Solid underside head-bonk & horizontal side-wall push-out (never clip inside a board)
      for (const p of level.platforms) {
        if (p.kind === 'disappearing' && p.vanishState === 'gone') continue;
        if (p === stepLanded) continue;

        const topY = getPlatformTopY(p, c.x, c.z);
        const botY = p.curY - p.h * 0.5;

        // Check vertical overlap with the solid board slab
        if (c.y >= topY - 0.04 || c.y + CLIMBER_HEIGHT <= botY + 0.02) continue;

        const sideHalfW = p.w * 0.5 + CLIMBER_RADIUS * 0.80;
        const sideHalfD = p.d * 0.5 + CLIMBER_RADIUS * 0.80;
        const dx = c.x - p.curX;
        const dz = c.z - p.curZ;
        if (Math.abs(dx) >= sideHalfW || Math.abs(dz) >= sideHalfD) continue;

        // Head bonk from below when rising cleanly under the center footprint
        const headBonkW = Math.max(0.2, p.w * 0.5 - 0.12);
        const headBonkD = Math.max(0.2, p.d * 0.5 - 0.12);
        const inHeadBonkXZ = Math.abs(dx) <= headBonkW && Math.abs(dz) <= headBonkD;
        if (
          inHeadBonkXZ &&
          c.vy > 0 &&
          prevY + CLIMBER_HEIGHT <= botY + 0.28 &&
          c.y + CLIMBER_HEIGHT >= botY
        ) {
          c.y = botY - CLIMBER_HEIGHT;
          c.vy = -1.0;
          continue;
        }

        // If climber's feet are somehow very close to topY while descending, snap on top instead of pushing off
        if (c.vy <= 0 && c.y >= topY - 0.34) {
          c.y = topY;
          c.vy = 0;
          landedPlatform = p;
          stepLanded = p;
          continue;
        }

        // Solid side-wall push-out along minimum penetration axis
        const penX = sideHalfW - Math.abs(dx);
        const penZ = sideHalfD - Math.abs(dz);
        if (penX < penZ) {
          const pushSign = dx >= 0 ? 1 : -1;
          c.x = p.curX + pushSign * sideHalfW;
          if (pushSign * c.vx < 0) c.vx = 0;
        } else {
          const pushSign = dz >= 0 ? 1 : -1;
          c.z = p.curZ + pushSign * sideHalfD;
          if (pushSign * c.vz < 0) c.vz = 0;
        }
      }
    }

    if (landedPlatform) {
      const prevStandingPlatformId = c.lastStandingPlatformId;
      c.grounded = true;
      c.coyoteTimer = 0.14;
      c.doubleJumpUsed = false;
      c.isGliding = false;
      c.isGliderActive = false;
      c.glideTime = 0;
      c.lastStandingPlatformId = landedPlatform.id;

      // Swaying cloud platform landing & riding breeze cues
      if (landedPlatform.kind === 'swaying_cloud' && level.mode !== 'lobby') {
        if (!wasGrounded || prevStandingPlatformId !== landedPlatform.id) {
          events.onCloudLand?.(c, landedPlatform, Math.abs(prevVyBeforeStep));
        } else {
          const swaySpeed = Math.hypot(landedPlatform.velX, landedPlatform.velY, landedPlatform.velZ);
          if (swaySpeed > 1.05) {
            events.onCloudSway?.(c, landedPlatform, swaySpeed);
          }
        }
      }

      // Climb Streak: climbing consecutive higher platforms builds exciting momentum!
      if (
        level.mode !== 'lobby' &&
        c.isLocal &&
        (landedPlatform.id > c.highestPlatformId || landedPlatform.isShortcut)
      ) {
        if (landedPlatform.id > c.highestPlatformId) {
          c.highestPlatformId = landedPlatform.id;
        }
        const streakGain = landedPlatform.isShortcut ? 2 : 1;
        c.climbStreak = c.streakTimer > 0 ? c.climbStreak + streakGain : streakGain;
        c.streakTimer = 3.4;
        addComboChain(c, streakGain);
        if (c.climbStreak === 3 || c.climbStreak === 5 || (c.climbStreak >= 8 && c.climbStreak % 3 === 0)) {
          events.onClimbStreak?.(c, c.climbStreak);
        }
      }

      // Spring Boots: landing shockwave on hard landing nudges nearby rivals (wider on Sunset Citadel / synergy stages!)
      if (!wasGrounded && prevVyBeforeStep < -8.0 && hasActiveAbility(c, 'spring_boots') && c.shockwaveCooldown <= 0) {
        c.shockwaveCooldown = 0.45;
        c.abilityFlashTimer = 0.5;
        const shockRadius = c.abilitySynergy ? 3.8 : 3.1;
        for (const other of climbers) {
          if (other.id === c.id || !other.alive || other.finished) continue;
          const odx = other.x - c.x;
          const ody = other.y - c.y;
          const odz = other.z - c.z;
          const odist = Math.hypot(odx, odz);
          if (Math.abs(ody) < 1.6 && odist > 0.01 && odist < shockRadius) {
            const push = (1 - odist / shockRadius) * 9.5 + 3.5;
            other.vx += (odx / odist) * push;
            other.vz += (odz / odist) * push;
            other.vy = Math.max(other.vy, 5.4);
            other.grounded = false;
          }
        }
        events.onSpringShockwave?.(c);
      }

      // Carry with moving platform cleanly and prevent carry from shoving into another board
      c.x += landedPlatform.velX * dt;
      c.y = getPlatformTopY(landedPlatform, c.x, c.z);
      c.z += landedPlatform.velZ * dt;
      if (landedPlatform.velX !== 0 || landedPlatform.velZ !== 0) {
        resolvePlatformSideCollisions(c, level, landedPlatform);
      }

      // Tilting Seesaw Plank: climber weight smoothly tilts the plank toward their side & gently slides!
      if (landedPlatform.kind === 'seesaw') {
        const axis = landedPlatform.seesawAxis ?? 'x';
        const offset = axis === 'z' ? c.z - landedPlatform.curZ : c.x - landedPlatform.curX;
        const halfSpan = Math.max(0.8, (axis === 'z' ? landedPlatform.d : landedPlatform.w) * 0.5);
        const normOff = Math.max(-1, Math.min(1, offset / halfSpan));
        landedPlatform.seesawTorque = (landedPlatform.seesawTorque ?? 0) + normOff * 5.2;
        const ang = landedPlatform.seesawAngle ?? 0;
        if (Math.abs(ang) > 0.06) {
          const slideAcc = Math.sin(ang) * 7.2 * dt;
          if (axis === 'z') {
            c.vz += slideAcc;
          } else {
            c.vx += slideAcc;
          }
        }
      }

      // Sky Conveyor / Boost-Slide Tile: directional glowing belt that accelerates climbers forward or sideways!
      if (
        landedPlatform.kind === 'conveyor' &&
        landedPlatform.conveyorDirX !== undefined &&
        landedPlatform.conveyorDirZ !== undefined &&
        landedPlatform.conveyorSpeed
      ) {
        const pushSpd = landedPlatform.conveyorSpeed;
        c.x += landedPlatform.conveyorDirX * pushSpd * dt;
        c.z += landedPlatform.conveyorDirZ * pushSpd * dt;
        resolvePlatformSideCollisions(c, level, landedPlatform);
        if (c.lastConveyorPlatformId !== landedPlatform.id) {
          c.lastConveyorPlatformId = landedPlatform.id;
          // Give a crisp initial slide impulse along the belt
          c.vx += landedPlatform.conveyorDirX * Math.min(4.2, pushSpd * 0.55);
          c.vz += landedPlatform.conveyorDirZ * Math.min(4.2, pushSpd * 0.55);
          events.onConveyorBoost?.(c, landedPlatform);
        }
      } else {
        c.lastConveyorPlatformId = -1;
      }

      // Golden Launch Boost Pad: exhilarating upward vault!
      if (landedPlatform.kind === 'boost' && c.boostPadCooldown <= 0 && c.stunTimer <= 0) {
        const power = landedPlatform.boostPower ?? 16.8;
        c.vy = power * gustJumpMult;
        c.grounded = false;
        c.coyoteTimer = 0;
        c.doubleJumpUsed = false;
        c.boostPadCooldown = 0.55;
        events.onBoostPad?.(c, landedPlatform);
      }

      // Bouncy Spring Trampoline Pad: joyful super-boing launch + spring compression!
      if (landedPlatform.kind === 'trampoline' && c.boostPadCooldown <= 0 && c.stunTimer <= 0) {
        const power = landedPlatform.boostPower ?? 18.2;
        c.vy = power * gustJumpMult;
        c.grounded = false;
        c.coyoteTimer = 0;
        c.doubleJumpUsed = false;
        c.boostPadCooldown = 0.52;
        landedPlatform.bounceAnim = 1.0;
        events.onTrampolineBounce?.(c, landedPlatform);
      }

      // Trigger disappearing platform
      if (landedPlatform.kind === 'disappearing' && landedPlatform.vanishState === 'solid') {
        landedPlatform.vanishState = 'shaking';
        landedPlatform.vanishTimer = 0;
      }

      // Checkpoint activation (+ Lava Bounce Stage-Fit recharge!)
      if (
        landedPlatform.kind === 'checkpoint' &&
        landedPlatform.checkpointIndex &&
        landedPlatform.checkpointIndex > c.checkpointIndex
      ) {
        c.checkpointIndex = landedPlatform.checkpointIndex;
        c.checkpointY = landedPlatform.curY + landedPlatform.h * 0.5;
        c.checkpointPos = {
          x: landedPlatform.curX,
          y: landedPlatform.curY + landedPlatform.h * 0.5 + 0.4,
          z: landedPlatform.curZ,
        };
        if (hasActiveAbility(c, 'lava_bounce') && c.abilitySynergy && !c.lavaBounceReady) {
          c.lavaBounceReady = true;
          c.abilityFlashTimer = 0.65;
          events.onLavaBounceRecharge?.(c);
        }
        if (c.isLocal && !landedPlatform.activated) {
          landedPlatform.activated = true;
          events.onCheckpoint(c, landedPlatform.checkpointIndex);
        }
      }
    } else {
      c.grounded = false;
      c.lastConveyorPlatformId = -1;
    }

    // Bouncy Bumper Pillars collision (pinball-style radial boing, absorbed by Shield Bubble!)
    for (const b of level.bumpers) {
      if (c.y > b.y + b.height + 0.25 || c.y + CLIMBER_HEIGHT < b.y - 0.1) continue;
      const dx = c.x - b.x;
      const dz = c.z - b.z;
      const dist = Math.hypot(dx, dz);
      const hitRad = b.radius + CLIMBER_RADIUS;
      if (dist < hitRad && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        c.x = b.x + nx * (hitRad + 0.06);
        c.z = b.z + nz * (hitRad + 0.06);
        b.hitAnim = 1.0;
        if (c.shieldPopInvuln > 0) {
          continue;
        }
        if (c.hasShieldBubble) {
          c.hasShieldBubble = false;
          c.shieldPopInvuln = 0.65;
          c.vx = nx * 3.8;
          c.vz = nz * 3.8;
          c.vy = Math.max(c.vy, 9.6);
          c.grounded = false;
          events.onShieldPop?.(c);
        } else {
          const anc = anchorScale(c);
          c.vx = nx * b.bouncePower * anc.kb;
          c.vz = nz * b.bouncePower * anc.kb;
          c.vy = Math.max(c.vy, 7.2);
          c.stunTimer = 0.22 * anc.stun;
          c.grounded = false;
          events.onBumperHit?.(c, b);
        }
      }
    }

    // Windmill collision (rotating sweeper bar, absorbed by Shield Bubble!) + Spinner Near-Miss detection
    for (const wm of level.windmills) {
      const dx = c.x - wm.x;
      const dz = c.z - wm.z;
      const dist = Math.hypot(dx, dz);
      if (dist > wm.radius + 0.45) continue;

      const bx = Math.cos(wm.angle);
      const bz = Math.sin(wm.angle);
      const along = dx * bx + dz * bz;
      const perp = Math.abs(-dx * bz + dz * bx);
      const dyBar = c.y + 0.6 - wm.y;

      if (Math.abs(dyBar) <= 0.95) {
        if (Math.abs(along) <= wm.radius && perp <= 0.56) {
          if (c.shieldPopInvuln > 0) {
            continue;
          }
          if (c.hasShieldBubble) {
            // Shield Bubble absorbs the spinning-bar hit with a cheerful pop & safe upward hop!
            c.hasShieldBubble = false;
            c.shieldPopInvuln = 0.72;
            c.vx *= 0.35;
            c.vz *= 0.35;
            c.vy = Math.max(c.vy, 10.4);
            c.grounded = false;
            c.doubleJumpUsed = false;
            events.onShieldPop?.(c);
          } else {
            const pushSign = (-dx * bz + dz * bx) >= 0 ? 1 : -1;
            const knockDirX = -bz * pushSign;
            const knockDirZ = bx * pushSign;
            const kb = wm.knockback ?? 13.4;
            const anc = anchorScale(c);
            c.vx = knockDirX * kb * anc.kb;
            c.vz = knockDirZ * kb * anc.kb;
            c.vy = 7.2;
            c.stunTimer = (kb < 11.5 ? 0.22 : 0.30) * anc.stun;
            c.grounded = false;
            if (c.isLocal) {
              events.onBump(c, c, c.vx, c.vy, c.vz);
            }
          }
        }
      } else if (
        c.isLocal &&
        !c.grounded &&
        c.stunTimer <= 0 &&
        c.nearMissCooldown <= 0 &&
        dyBar > 0.95 &&
        dyBar < 2.05 &&
        Math.abs(along) <= wm.radius &&
        perp <= 0.72
      ) {
        // Cleanly leaped right over the spinning bar!
        c.nearMissCooldown = 1.8;
        addComboChain(c, 1);
        events.onNearMiss?.(c, 'spinner');
      }
    }

    // Swinging Sky Pendulums: rhythmic overhead mallet hazard + close-dodge bonus!
    if (level.pendulums.length > 0 && level.mode !== 'lobby') {
      for (const pd of level.pendulums) {
        const dx = c.x - pd.bobX;
        const dy = c.y + 0.72 - pd.bobY;
        const dz = c.z - pd.bobZ;
        const dist = Math.hypot(dx, dy, dz);
        const hitRad = pd.bobRadius + CLIMBER_RADIUS;
        if (dist < hitRad) {
          if (c.shieldPopInvuln > 0) continue;
          if (c.hasShieldBubble) {
            c.hasShieldBubble = false;
            c.shieldPopInvuln = 0.72;
            c.vx *= 0.35;
            c.vz *= 0.35;
            c.vy = Math.max(c.vy, 10.6);
            c.grounded = false;
            c.doubleJumpUsed = false;
            events.onShieldPop?.(c);
          } else {
            // Knock climber along pendulum swing tangent
            const swingVelSign = Math.cos(elapsed * pd.speed + pd.phase) >= 0 ? 1 : -1;
            const rightX = Math.cos(pd.yaw) * swingVelSign;
            const rightZ = -Math.sin(pd.yaw) * swingVelSign;
            const anc = anchorScale(c);
            c.vx = rightX * pd.knockback * anc.kb;
            c.vz = rightZ * pd.knockback * anc.kb;
            c.vy = 7.6;
            c.stunTimer = 0.30 * anc.stun;
            c.grounded = false;
            if (c.isLocal) {
              events.onBump(c, c, c.vx, c.vy, c.vz);
            }
          }
        } else if (
          c.isLocal &&
          !c.grounded &&
          c.stunTimer <= 0 &&
          c.nearMissCooldown <= 0 &&
          dist >= hitRad &&
          dist < hitRad + 0.92 &&
          Math.abs(c.y - pd.bobY) < 1.35
        ) {
          c.nearMissCooldown = 1.9;
          addComboChain(c, 1);
          events.onPendulumDodge?.(c, pd);
        }
      }
    }

    // Timed Shockwave Rings: expanding deck energy pulse to jump over!
    if (level.shockwaves.length > 0 && level.mode !== 'lobby') {
      for (const sw of level.shockwaves) {
        if (!sw.active) continue;
        const dx = c.x - sw.x;
        const dz = c.z - sw.z;
        const horizDist = Math.hypot(dx, dz);
        const ringBand = Math.abs(horizDist - sw.currentRadius);
        if (ringBand > 0.48) continue;

        const waveKey = `${sw.id}:${sw.waveIndex}`;
        if (c.lastShockwaveKey === waveKey) continue;

        const dy = c.y - sw.y;
        if (dy >= -0.35 && dy < 0.62) {
          c.lastShockwaveKey = waveKey;
          if (c.shieldPopInvuln > 0) continue;
          if (c.hasShieldBubble) {
            c.hasShieldBubble = false;
            c.shieldPopInvuln = 0.72;
            c.vy = Math.max(c.vy, 10.2);
            c.grounded = false;
            c.doubleJumpUsed = false;
            events.onShieldPop?.(c);
          } else {
            const len = horizDist > 0.01 ? horizDist : 1;
            const nx = horizDist > 0.01 ? dx / len : Math.sin(c.yaw);
            const nz = horizDist > 0.01 ? dz / len : Math.cos(c.yaw);
            const anc = anchorScale(c);
            c.vx = nx * 10.8 * anc.kb;
            c.vz = nz * 10.8 * anc.kb;
            c.vy = Math.max(c.vy, 8.2);
            c.stunTimer = 0.24 * anc.stun;
            c.grounded = false;
            events.onShockwaveHit?.(c, sw);
          }
        } else if (c.isLocal && !c.grounded && c.stunTimer <= 0 && dy >= 0.62 && dy <= 2.5) {
          c.lastShockwaveKey = waveKey;
          addComboChain(c, 1);
          events.onShockwaveDodge?.(c, sw);
        }
      }
    }

    // Playful Mid-Course Power-Up Pickups (Shield Bubble & Rainbow Speed Fizz)
    if (level.powerUps.length > 0 && level.mode !== 'lobby') {
      for (const pu of level.powerUps) {
        if (pu.collected) continue;
        const pdx = c.x - pu.x;
        const pdy = c.y + 0.8 - pu.y;
        const pdz = c.z - pu.z;
        if (Math.hypot(pdx, pdy, pdz) < 1.38) {
          pu.collected = true;
          pu.respawnTimer = 0;
          if (pu.kind === 'shield_bubble') {
            c.hasShieldBubble = true;
          } else {
            c.rainbowFizzTimer = 5.5;
            c.rainbowScoreAccum = 0;
          }
          events.onPowerUpCollect?.(c, pu);
        }
      }
    }

    // Mystery Sky Crates: touching or dash-bumping shatters the crate and grants a random fun perk!
    if (level.mysteryCrates.length > 0 && level.mode !== 'lobby') {
      const hitRad = c.dashTimer > 0 ? 1.62 : 1.34;
      for (const crate of level.mysteryCrates) {
        if (crate.shattered) continue;
        const cdx = c.x - crate.x;
        const cdy = c.y + 0.85 - crate.y;
        const cdz = c.z - crate.z;
        if (Math.hypot(cdx, cdy, cdz) < hitRad) {
          crate.shattered = true;
          crate.respawnTimer = 0;
          const perks: MysteryCratePerk[] = ['super_jump', 'star_magnet', 'shield_bubble', 'bonus_stars'];
          // Slight bias away from duplicate shield if player already has one
          const pool = c.hasShieldBubble ? perks.filter((k) => k !== 'shield_bubble') : perks;
          const perk = pool[Math.floor(Math.random() * pool.length)] ?? 'super_jump';
          if (perk === 'super_jump') {
            c.superJumpTimer = 8.0;
          } else if (perk === 'star_magnet') {
            c.tempMagnetTimer = 8.0;
          } else if (perk === 'shield_bubble') {
            c.hasShieldBubble = true;
          } else {
            c.starsCollected += 3;
          }
          addComboChain(c, 1);
          events.onMysteryCrateShatter?.(c, crate, perk);
        }
      }
    }

    // Rainbow Dash Gates: glowing rainbow archways between distant platforms!
    if (level.rainbowGates.length > 0 && level.mode !== 'lobby') {
      for (const gate of level.rainbowGates) {
        if (gate.cooldown > 0) continue;
        const gdx = c.x - gate.x;
        const gdy = c.y + 0.75 - gate.y;
        const gdz = c.z - gate.z;
        // Project into gate local space (forward = boostDir, side = perp)
        const along = gdx * gate.boostDirX + gdz * gate.boostDirZ;
        const side = Math.abs(-gdx * gate.boostDirZ + gdz * gate.boostDirX);
        if (Math.abs(along) < 1.15 && side < gate.width * 0.56 && gdy > -0.75 && gdy < gate.height * 0.72) {
          gate.cooldown = 1.1;
          gate.triggerAnim = 1.0;
          c.dashCooldown = 0; // Instant Dash cooldown reset!
          c.vx = gate.boostDirX * 16.4;
          c.vz = gate.boostDirZ * 16.4;
          c.vy = Math.max(c.vy, 13.4 * gustJumpMult);
          c.yaw = Math.atan2(gate.boostDirX, gate.boostDirZ);
          c.grounded = false;
          c.coyoteTimer = 0;
          c.doubleJumpUsed = false;
          c.rainbowGateTrailTimer = 1.25;
          addComboChain(c, 1);
          events.onRainbowGateBoost?.(c, gate);
        }
      }
    }

    // Sky Zip-Rings: glowing golden-cyan rings that launch climbers forward & upward along a smooth arc!
    if (level.windRings.length > 0 && level.mode !== 'lobby') {
      for (const wr of level.windRings) {
        if (wr.cooldown > 0) continue;
        const rdx = c.x - wr.x;
        const rdy = c.y + 0.75 - wr.y;
        const rdz = c.z - wr.z;
        const radialDist = Math.hypot(rdx, rdy, rdz);
        if (radialDist < wr.radius + 0.35) {
          wr.cooldown = 1.15;
          const timingBonus = 0.92 + 0.18 * Math.abs(Math.cos(wr.angle));
          c.vx = wr.boostDirX * 15.6 * timingBonus;
          c.vz = wr.boostDirZ * 15.6 * timingBonus;
          c.vy = Math.max(c.vy, 12.6 * gustJumpMult);
          c.yaw = Math.atan2(wr.boostDirX, wr.boostDirZ);
          c.grounded = false;
          c.coyoteTimer = 0;
          c.doubleJumpUsed = false;
          c.zipRingTrailTimer = 0.72;
          addComboChain(c, 1);
          events.onWindRingBoost?.(c, wr);
        }
      }
    }

    // Jet-Stream Geysers: swirling cyan-white updraft columns that shoot climbers high into the sky!
    if (level.geysers.length > 0 && level.mode !== 'lobby') {
      for (const g of level.geysers) {
        const gdx = c.x - g.x;
        const gdz = c.z - g.z;
        const horizDist = Math.hypot(gdx, gdz);
        if (horizDist < g.radius + 0.38 && c.y >= g.y - 0.55 && c.y <= g.y + g.height) {
          if (c.geyserCooldown <= 0 && c.stunTimer <= 0) {
            c.vy = Math.max(c.vy, g.liftPower * gustJumpMult);
            c.grounded = false;
            c.coyoteTimer = 0;
            c.doubleJumpUsed = false;
            c.geyserCooldown = 0.72;
            g.activeAnim = 1.0;
            addComboChain(c, 1);
            events.onGeyserLift?.(c, g);
          } else if (c.vy < g.liftPower * 0.68) {
            // Smooth continuous buoyant updraft while riding the column
            c.vy += 26.0 * dt;
            c.grounded = false;
          }
        }
      }
    }

    // Bumper Pop-Up Pads: springy pads that pop up and launch climbers cleanly across gaps!
    if (level.popUpPads.length > 0 && level.mode !== 'lobby') {
      for (const pad of level.popUpPads) {
        if (pad.cooldown > 0 || c.popUpPadCooldown > 0 || c.stunTimer > 0) continue;
        const pdx = c.x - pad.x;
        const pdz = c.z - pad.z;
        const horizDist = Math.hypot(pdx, pdz);
        if (horizDist < pad.radius + CLIMBER_RADIUS * 0.85 && Math.abs(c.y - pad.y) < 0.82) {
          c.vx = pad.dirX * pad.forwardPower;
          c.vz = pad.dirZ * pad.forwardPower;
          c.vy = pad.upPower * gustJumpMult;
          c.yaw = Math.atan2(pad.dirX, pad.dirZ);
          c.grounded = false;
          c.coyoteTimer = 0;
          c.doubleJumpUsed = false;
          c.popUpPadCooldown = 0.55;
          pad.popAnim = 1.0;
          pad.cooldown = 0.24;
          addComboChain(c, 1);
          events.onPopUpPadBounce?.(c, pad);
        }
      }
    }

    // Star collection + Star Magnet attraction (from Star Mage ability OR Mystery Crate 8s Star Magnet perk!)
    if (c.isLocal && level.stars.length > 0) {
      const hasMagnet = hasActiveAbility(c, 'star_magnet') || c.tempMagnetTimer > 0;
      const collectRadius = hasMagnet ? (c.abilitySynergy ? 1.85 : 1.70) : 1.35;
      const pullRange = c.abilitySynergy ? 8.8 : 7.4;
      const pullSpeed = c.abilitySynergy ? 19.5 : 17.5;
      for (const star of level.stars) {
        if (star.collected) continue;
        const sdx = c.x - star.x;
        const sdy = c.y + 0.8 - star.y;
        const sdz = c.z - star.z;
        const dist = Math.hypot(sdx, sdy, sdz);
        if (hasMagnet && dist < pullRange && dist > 0.05) {
          const pull = Math.min(dist, pullSpeed * dt);
          star.x += (sdx / dist) * pull;
          star.y += (sdy / dist) * pull;
          star.z += (sdz / dist) * pull;
          c.abilityFlashTimer = Math.max(c.abilityFlashTimer, 0.28);
        }
        if (dist < collectRadius) {
          star.collected = true;
          c.starsCollected++;
          addComboChain(c, 1);
          events.onStarCollect(c, star.id);
        }
      }
    }

    // Summit Crown check
    if (level.mode !== 'lobby') {
      const crownDist = Math.hypot(
        c.x - level.crownPos.x,
        c.y + 0.8 - level.crownPos.y,
        c.z - level.crownPos.z,
      );
      if (crownDist < 1.95) {
        events.onSummitReached(c);
      }
    }

    // Lava & Void check (with Lava Bounce emergency upward rescue!)
    if (level.mode === 'lobby') {
      if (c.y < -8) {
        c.x = c.checkpointPos.x;
        c.y = c.checkpointPos.y + 1;
        c.z = c.checkpointPos.z;
        c.vx = c.vy = c.vz = 0;
      }
    } else if (lavaActive && c.y < lavaY + 0.25) {
      if (c.lavaBounceInvuln > 0) {
        // Still rising safely out of lava
      } else if (hasActiveAbility(c, 'lava_bounce') && c.lavaBounceReady) {
        c.lavaBounceReady = false;
        c.lavaBounceInvuln = 1.25;
        c.abilityFlashTimer = 0.85;
        c.y = Math.max(c.y, lavaY + 0.85);
        c.vy = 19.5;
        c.grounded = false;
        c.doubleJumpUsed = false;
        events.onLavaBounce?.(c);
      } else {
        c.alive = false;
        c.eliminatedAt = elapsed;
        events.onEliminated(c, 'lava');
      }
    } else if (c.y < -9.5) {
      {
        // Respawn at last checkpoint in Mission Mode
        c.fallsBelowCp++;
        c.x = c.checkpointPos.x;
        c.y = c.checkpointPos.y + 1.0;
        c.z = c.checkpointPos.z;
        c.vx = c.vy = c.vz = 0;
        if (c.isLocal) {
          events.onFallBelowCheckpoint(c);
        }
      }
    } else if (
      level.mode === 'mission' &&
      c.isLocal &&
      c.checkpointIndex > 0 &&
      c.y < c.checkpointY - 4.2
    ) {
      // Fell below checkpoint height in Windmill Gauntlet / missions
      c.fallsBelowCp++;
      c.x = c.checkpointPos.x;
      c.y = c.checkpointPos.y + 1.0;
      c.z = c.checkpointPos.z;
      c.vx = c.vy = c.vz = 0;
      events.onFallBelowCheckpoint(c);
    }

    // Walk animation phase
    const hSpeed = Math.hypot(c.vx, c.vz);
    if (c.grounded && hSpeed > 0.4) {
      c.walkPhase += hSpeed * dt * 2.1;
    }
  }

  // Climber-vs-Climber Dash-Bump & Soft Separation
  for (let i = 0; i < climbers.length; i++) {
    const a = climbers[i];
    if (!a.alive || a.finished) continue;
    for (let j = i + 1; j < climbers.length; j++) {
      const b = climbers[j];
      if (!b.alive || b.finished) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      if (Math.abs(dy) > 1.25) continue;
      const dist = Math.hypot(dx, dz);
      const minDist = CLIMBER_RADIUS * 2.05;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;

        // Dash-Bump shove check (punchier knockback, enhanced with Turbo Dash!)
        if (a.dashTimer > 0 && b.stunTimer <= 0) {
          const turbo = hasActiveAbility(a, 'turbo_dash');
          const horiz = turbo ? 19.2 : 15.4;
          const up = turbo ? 8.0 : 6.8;
          const ix = nx * horiz;
          const iy = up;
          const iz = nz * horiz;
          b.vx = ix;
          b.vy = iy;
          b.vz = iz;
          b.stunTimer = turbo ? 0.46 : 0.36;
          b.grounded = false;
          a.dashTimer = 0.02;
          events.onBump(a, b, ix, iy, iz);
        } else if (b.dashTimer > 0 && a.stunTimer <= 0) {
          const turbo = hasActiveAbility(b, 'turbo_dash');
          const horiz = turbo ? 19.2 : 15.4;
          const up = turbo ? 8.0 : 6.8;
          const ix = -nx * horiz;
          const iy = up;
          const iz = -nz * horiz;
          a.vx = ix;
          a.vy = iy;
          a.vz = iz;
          a.stunTimer = turbo ? 0.46 : 0.36;
          a.grounded = false;
          b.dashTimer = 0.02;
          events.onBump(b, a, ix, iy, iz);
        } else {
          // Gentle push-apart
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;
          resolvePlatformSideCollisions(a, level, null);
          resolvePlatformSideCollisions(b, level, null);
        }
      }
    }
  }
}

function resolvePlatformSideCollisions(
  c: ClimberEntity,
  level: LevelBlueprint,
  ignorePlatform: PlatformDef | null,
): void {
  for (const p of level.platforms) {
    if (p === ignorePlatform) continue;
    if (p.kind === 'disappearing' && p.vanishState === 'gone') continue;

    const topY = p.curY + p.h * 0.5;
    const botY = p.curY - p.h * 0.5;
    if (c.y >= topY - 0.04 || c.y + CLIMBER_HEIGHT <= botY + 0.02) continue;

    const sideHalfW = p.w * 0.5 + CLIMBER_RADIUS * 0.80;
    const sideHalfD = p.d * 0.5 + CLIMBER_RADIUS * 0.80;
    const dx = c.x - p.curX;
    const dz = c.z - p.curZ;
    if (Math.abs(dx) >= sideHalfW || Math.abs(dz) >= sideHalfD) continue;

    const penX = sideHalfW - Math.abs(dx);
    const penZ = sideHalfD - Math.abs(dz);
    if (penX < penZ) {
      const pushSign = dx >= 0 ? 1 : -1;
      c.x = p.curX + pushSign * sideHalfW;
      if (pushSign * c.vx < 0) c.vx = 0;
    } else {
      const pushSign = dz >= 0 ? 1 : -1;
      c.z = p.curZ + pushSign * sideHalfD;
      if (pushSign * c.vz < 0) c.vz = 0;
    }
  }
}

function computeBotControls(
  bot: ClimberEntity,
  level: LevelBlueprint,
  climbers: ClimberEntity[],
  lavaY: number,
  lavaActive: boolean,
  elapsed: number,
  dt: number,
): { vx: number; vz: number; jump: boolean; dash: boolean } {
  // Lobby ambient bots just playfully bounce around the lobby plaza
  if (level.mode === 'lobby') {
    const t = elapsed * 0.8 + bot.botWobbleSeed;
    const tx = Math.cos(t) * 3.8;
    const tz = Math.sin(t * 1.1) * 3.8;
    const dx = tx - bot.x;
    const dz = tz - bot.z;
    const dist = Math.hypot(dx, dz);
    const jump = bot.grounded && Math.sin(elapsed * 2.4 + bot.botWobbleSeed) > 0.94;
    return {
      vx: dist > 0.4 ? (dx / dist) * 3.4 : 0,
      vz: dist > 0.4 ? (dz / dist) * 3.4 : 0,
      jump,
      dash: false,
    };
  }

  // Follow main sequential spiral platforms cleanly (avoiding off-spiral shortcut index confusion)
  const mainPlats = level.platforms.filter((p) => !p.isShortcut);
  let targetIdx = Math.min(mainPlats.length - 1, Math.max(1, bot.botTargetPlatformId));
  let target = mainPlats[targetIdx];

  // If bot is already standing on or above target platform, advance immediately!
  const distToTarget = Math.hypot(target.curX - bot.x, target.curZ - bot.z);
  if (bot.y >= target.curY + target.h * 0.5 - 0.18 && distToTarget < Math.max(target.w, target.d) * 0.62) {
    if (targetIdx < mainPlats.length - 1) {
      bot.botTargetPlatformId = targetIdx + 1;
      targetIdx = bot.botTargetPlatformId;
      target = mainPlats[targetIdx];
    }
  } else if (bot.y > target.curY + 2.2) {
    // Boost pad vaulted bot higher — snap target to next platform above bot!
    for (let i = targetIdx + 1; i < mainPlats.length; i++) {
      if (mainPlats[i].curY >= bot.y - 0.8) {
        bot.botTargetPlatformId = i;
        targetIdx = i;
        target = mainPlats[i];
        break;
      }
    }
  } else if (bot.y < target.curY - 3.4) {
    // Bot fell lower; find nearest reachable platform slightly above bot
    for (let i = mainPlats.length - 1; i >= 0; i--) {
      if (mainPlats[i].curY <= bot.y + 1.8) {
        bot.botTargetPlatformId = Math.min(mainPlats.length - 1, i + 1);
        targetIdx = bot.botTargetPlatformId;
        target = mainPlats[targetIdx];
        break;
      }
    }
  }

  // Head toward crown if on summit platform
  const tx = targetIdx === mainPlats.length - 1 && bot.y >= target.curY ? level.crownPos.x : target.curX;
  const tz = targetIdx === mainPlats.length - 1 && bot.y >= target.curY ? level.crownPos.z : target.curZ;

  // Tighter wobble so bots climb crisply and race hard!
  const wobble = Math.sin(elapsed * 1.6 + bot.botWobbleSeed) * 0.20;
  const dx = tx + wobble - bot.x;
  const dz = tz - wobble - bot.z;
  const horizDist = Math.hypot(dx, dz);

  // Lava urgency boost: bots push harder when lava is close beneath them!
  const lavaUrgency = lavaActive && bot.y - lavaY < 6.5 ? 1.1 : 1.0;
  const approachFactor = horizDist < 0.95 ? 0.45 + (horizDist / 0.95) * 0.55 : 1.0;
  const speed = MOVE_SPEED * (0.84 + bot.botSkill * 0.20) * lavaUrgency * approachFactor;
  let vx = horizDist > 0.1 ? (dx / horizDist) * speed : 0;
  let vz = horizDist > 0.1 ? (dz / horizDist) * speed : 0;

  // Pause briefly before jumping onto a gone disappearing tile
  if (target.kind === 'disappearing' && target.vanishState === 'gone' && horizDist < 4.5) {
    vx *= 0.12;
    vz *= 0.12;
  }

  let jump = false;
  bot.botJumpDelay = Math.max(0, bot.botJumpDelay - dt);
  const needHeight = target.curY + target.h * 0.5 > bot.y + 0.28;
  const targetHalf = Math.max(target.w, target.d) * 0.5;
  const inJumpRange = horizDist <= targetHalf + 3.55 && horizDist >= 1.15;
  if (bot.grounded && bot.botJumpDelay <= 0 && needHeight && inJumpRange) {
    if (!(target.kind === 'disappearing' && target.vanishState === 'gone')) {
      jump = true;
      bot.botJumpDelay = 0.08 + (1 - bot.botSkill) * 0.12;
    }
  }

  // Aggressive competitive dash-bump against nearby rivals (prioritizing local player or close racers!)
  let dash = false;
  bot.botDashDelay = Math.max(0, bot.botDashDelay - dt);
  if (bot.botDashDelay <= 0 && bot.dashCooldown <= 0 && bot.grounded) {
    let bestRival: ClimberEntity | null = null;
    let bestDist = 2.35;
    for (const other of climbers) {
      if (other.id === bot.id || !other.alive || other.finished) continue;
      if (Math.abs(other.y - bot.y) > 1.0) continue;
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (d < bestDist) {
        bestDist = d;
        bestRival = other;
      }
    }
    if (bestRival && bestDist > 0.35) {
      // Aim dash directly toward the rival to shove them!
      const rx = bestRival.x - bot.x;
      const rz = bestRival.z - bot.z;
      vx = (rx / bestDist) * speed;
      vz = (rz / bestDist) * speed;
      dash = true;
      bot.botDashDelay = 1.9 + (1 - bot.botSkill) * 1.8;
    }
  }

  return { vx, vz, jump, dash };
}
