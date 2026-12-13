import * as THREE from 'three';
import {
  ClimberEntity,
  DEFAULT_SAVE,
  EmoteKind,
  GameModeType,
  getMissionStageDef,
  GliderId,
  GLIDERS,
  HatId,
  isAbilityStageSynergy,
  LevelBlueprint,
  SaveData,
  ScreenMode,
  SKINS,
  TOTAL_MISSION_LEVELS,
} from './types';
import {
  getEffectiveUnlockedStage,
  getHighestCompletedStage,
  getUnlockedAbilities,
  getUnlockedGliders,
  getUnlockedHats,
  hasPlatformGamepad,
  isAbilityUnlocked,
  isGliderUnlocked,
  isHatUnlocked,
  isSkinUnlocked,
  loadSaveData,
  persistSaveData,
  registerAutoSave,
  setTouchGamepad,
} from './platform';
import { SoundManager } from './audio';
import { NetworkManager } from './network';
import { buildDailyChallengeLevel, buildLobbyLevel, buildMissionLevel, buildRoyaleLevel } from './levels';
import {
  DailyChallengeDef,
  getDailyChallenge,
  getEffectiveDailyStreak,
  isDailyClearedToday,
  recordDailyClear,
} from './daily';
import {
  createClimber,
  getDashCooldownMax,
  PhysicsEvents,
  PlayerInputState,
  stepClimbers,
  updateLevelPlatforms,
} from './physics';
import { WorldRenderer } from './world';
import { UIController } from './ui';
import { getAbilityName, getDailyChallengeTitle, getGliderName, getHatName, getStageName, t } from './i18n';

const FIXED_DT = 1 / 60;

class CloudClimbGame {
  private canvas: HTMLCanvasElement;
  private world: WorldRenderer;
  private audio: SoundManager;
  private network: NetworkManager;
  private ui: UIController;

  private save: SaveData = structuredClone(DEFAULT_SAVE);
  private screen: ScreenMode = 'title';
  private mode: GameModeType = 'lobby';
  private currentStageId = 1;
  private currentDaily: DailyChallengeDef = getDailyChallenge();
  private paused = false;

  private level: LevelBlueprint;
  private climbers: ClimberEntity[] = [];
  private localClimber!: ClimberEntity;

  private elapsed = 0;
  private lavaY = -5.5;
  private lavaActive = false;
  private lavaWarned = false;
  private nextElimPlacement = 15;
  private finishRankCounter = 1;
  private skyEventTimer = 14.0;
  private skyGustRemaining = 0;
  private activeSkyEvent: string | null = null;
  private streakBonusScore = 0;
  private summitRushActive = false;
  private lavaDangerActive = false;
  private hitStopTimer = 0;
  private fovBoost = 0;
  private cloudSwayAudioCooldown = 0;
  private userToggledMute = false;

  // Camera orbit state
  private cameraYaw = 0;
  private cameraPitch = 0.34;
  private cameraDist = 11.5;
  private cameraShake = 0;
  private activeCameraPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private keys = new Set<string>();
  private jumpQueued = false;
  private dashQueued = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchJumpHeld = false;
  private isTouchDevice =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);

  // Loop
  private timer = new THREE.Timer();
  private accumulator = 0;
  private rafId = 0;
  private focusVec = new THREE.Vector3();

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.world = new WorldRenderer(this.canvas);
    this.audio = new SoundManager(false);
    this.world.setThunderCallback((strength) => {
      if (this.screen === 'playing' && !this.paused) {
        this.audio.playDistantThunder(strength);
      }
    });
    this.network = new NetworkManager();
    this.level = buildLobbyLevel();

    this.ui = new UIController({
      onNicknameChange: (name) => {
        this.save.nickname = name;
        if (this.localClimber) this.localClimber.name = name;
        persistSaveData(this.save);
      },
      onSelectSkin: (skinId) => {
        if (!isSkinUnlocked(this.save, skinId)) return;
        this.save.selectedSkin = skinId;
        if (this.localClimber) {
          const skin = SKINS[skinId % SKINS.length] ?? SKINS[0];
          const unlocked = this.mode !== 'lobby' && isAbilityUnlocked(this.save, skinId);
          this.localClimber.skinId = skinId;
          this.localClimber.abilityId = skin.abilityId;
          this.localClimber.abilityUnlocked = unlocked;
          this.localClimber.abilitySynergy = unlocked && isAbilityStageSynergy(skin.abilityId, this.level);
          this.localClimber.lavaBounceReady = unlocked && skin.abilityId === 'lava_bounce';
          this.localClimber.lavaBounceInvuln = 0;
          this.localClimber.abilityFlashTimer = 0;
          this.localClimber.doubleJumpUsed = false;
          this.localClimber.isGliding = false;
          this.world.updateClimberSkin(this.localClimber.id, skinId);
        }
        this.ui.syncSaveUI(this.save);
        persistSaveData(this.save);
      },
      onSelectHat: (hatId: HatId) => {
        if (!isHatUnlocked(this.save, hatId)) return;
        this.save.equippedHat = hatId;
        if (this.localClimber) {
          this.localClimber.hatId = hatId;
          this.world.updateClimberHat(this.localClimber.id, hatId);
          this.world.spawnBurst(
            this.localClimber.x,
            this.localClimber.y + 1.55,
            this.localClimber.z,
            '#ffe066',
            10,
          );
        }
        this.ui.syncSaveUI(this.save);
        this.syncWindowState();
        persistSaveData(this.save);
      },
      onSelectGlider: (gliderId: GliderId) => {
        if (!isGliderUnlocked(this.save, gliderId)) return;
        this.save.equippedGlider = gliderId;
        if (this.localClimber) {
          this.localClimber.gliderId = gliderId;
          this.world.updateClimberGlider(this.localClimber.id, gliderId);
          const def = GLIDERS.find((g) => g.id === gliderId);
          this.world.spawnBurst(
            this.localClimber.x,
            this.localClimber.y + 0.95,
            this.localClimber.z,
            def?.accentColor ?? '#38bdf8',
            12,
          );
        }
        this.ui.syncSaveUI(this.save);
        this.syncWindowState();
        persistSaveData(this.save);
      },
      onSelectLanguage: (lang) => {
        this.save.language = lang;
        this.ui.syncSaveUI(this.save);
        persistSaveData(this.save);
      },
      onSelectMission: (stageId) => this.startMission(stageId),
      onPlayDaily: () => this.startDailyChallenge(),
      onQuickPlay: () => {
        this.audio.unlock();
        this.network.quickPlay(this.save.nickname, this.save.selectedSkin);
      },
      onCreateRoom: () => {
        this.audio.unlock();
        const code = this.network.createRoom(this.save.nickname, this.save.selectedSkin);
        this.ui.showRoomLobby(code, this.network.participants);
      },
      onJoinRoom: (code) => {
        this.audio.unlock();
        const joined = this.network.joinRoom(code, this.save.nickname, this.save.selectedSkin);
        this.ui.showRoomLobby(joined, this.network.participants);
      },
      onStartRoomMatch: () => {
        this.audio.unlock();
        this.network.startMatch();
      },
      onLeaveRoom: () => {
        this.network.leaveRoom();
      },
      onQuickRestart: () => {
        if (this.mode === 'mission') {
          this.startMission(this.currentStageId);
        } else if (this.mode === 'daily') {
          this.startDailyChallenge();
        } else if (this.mode === 'royale') {
          this.startRoyaleMatch();
        }
      },
      onReturnToTitle: () => this.enterLobby(),
      onToggleMute: () => {
        this.userToggledMute = true;
        const muted = this.audio.toggleMute();
        if (!muted) {
          this.audio.unlock();
        }
        this.save.muted = muted;
        this.ui.updateMuteIcons(muted);
        persistSaveData(this.save);
      },
      onTriggerEmote: () => {
        this.audio.unlock();
        this.triggerEmote();
      },
      onClickSound: () => {
        this.audio.unlock();
        this.audio.playClick();
      },
    });

    this.network.setCallbacks({
      onRosterChange: (participants, code) => {
        if (code && this.screen === 'title') {
          this.ui.showRoomLobby(code, participants);
        }
      },
      onMatchStart: () => {
        this.startRoyaleMatch();
      },
    });

    this.ui.syncSaveUI(this.save);
    this.bindInput();
    this.registerWindowHandle();
    this.initAsync();
  }

  private async initAsync(): Promise<void> {
    // Load models & saved data in parallel, boot lobby immediately
    const [saved] = await Promise.all([loadSaveData(), this.world.loadModels()]);
    this.save = saved;
    if (this.userToggledMute) {
      this.save.muted = this.audio.isMuted();
      persistSaveData(this.save);
    } else {
      this.audio.setMuted(this.save.muted);
    }
    this.ui.syncSaveUI(this.save);
    registerAutoSave(() => this.save);

    this.enterLobby(true);
    this.timer.reset();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private enterLobby(preserveModals = false): void {
    this.screen = 'title';
    this.mode = 'lobby';
    this.paused = false;
    this.elapsed = 0;
    this.lavaActive = false;
    this.summitRushActive = false;
    this.lavaDangerActive = false;
    this.hitStopTimer = 0;
    this.fovBoost = 0;
    this.cloudSwayAudioCooldown = 0;
    this.audio.setPaused(false);
    this.audio.stopAmbientWind();
    this.network.leaveRoom();
    this.world.setForcedWeather(null);
    this.ui.setHudDailyModifiers(null);

    this.level = buildLobbyLevel();
    this.world.buildLevelMeshes(this.level);

    this.climbers = [];
    this.localClimber = createClimber(
      this.network.localPlayerId,
      this.save.nickname,
      this.save.selectedSkin,
      true,
      false,
      this.level.spawnPoints[0],
      0,
      false,
      this.save.equippedHat,
      this.save.equippedGlider,
    );
    this.localClimber.yaw = 0.25; // Face slightly toward title camera
    this.climbers.push(this.localClimber);

    // 5 cheerful ambient climbers showcasing all other unique characters in the live 3D lobby
    const lobbyNames = ['BlazeDash', 'SeraphMint', 'BounceBot', 'AstroStar', 'ArcaneHex'];
    const lobbyBotHats: HatId[] = ['none', 'party_hat', 'none', 'propeller_cap', 'none'];
    const lobbyBotGliders: GliderId[] = ['none', 'cloud_feather', 'aero_hang', 'starlight_wings', 'phoenix_gold'];
    for (let i = 1; i < this.level.spawnPoints.length; i++) {
      const botSkin = (this.save.selectedSkin + i) % SKINS.length;
      this.climbers.push(
        createClimber(
          `lobby_bot_${i}`,
          lobbyNames[(i - 1) % lobbyNames.length],
          botSkin,
          false,
          true,
          this.level.spawnPoints[i],
          i,
          false,
          lobbyBotHats[(i - 1) % lobbyBotHats.length],
          lobbyBotGliders[(i - 1) % lobbyBotGliders.length],
        ),
      );
    }

    this.world.syncClimbers(this.climbers, false, 0);
    if (!preserveModals) {
      this.ui.showTitle();
    }
    setTouchGamepad(false);
    this.ui.setFallbackTouchVisible(false);
    this.syncWindowState();
  }

  public startMission(stageId: number): void {
    this.audio.unlock();
    this.currentStageId = Math.max(1, Math.min(TOTAL_MISSION_LEVELS, Math.floor(stageId)));
    this.screen = 'playing';
    this.mode = 'mission';
    this.paused = false;
    this.elapsed = 0;
    this.lavaY = -5.5;
    this.lavaActive = false;
    this.lavaWarned = false;
    this.skyEventTimer = this.currentStageId <= 3 ? 22.0 : 14.0;
    this.skyGustRemaining = 0;
    this.activeSkyEvent = null;
    this.streakBonusScore = 0;
    this.summitRushActive = false;
    this.lavaDangerActive = false;
    this.hitStopTimer = 0;
    this.fovBoost = 0;
    this.cloudSwayAudioCooldown = 0;
    this.audio.setPaused(false);
    this.audio.resetAmbientWind();
    this.world.setForcedWeather(null);
    this.ui.setHudDailyModifiers(null);

    this.level = buildMissionLevel(this.currentStageId);
    this.world.buildLevelMeshes(this.level);

    this.climbers = [];
    this.localClimber = createClimber(
      this.network.localPlayerId,
      this.save.nickname,
      this.save.selectedSkin,
      true,
      false,
      this.level.spawnPoints[0],
      0,
      isAbilityUnlocked(this.save, this.save.selectedSkin),
      this.save.equippedHat,
      this.save.equippedGlider,
    );
    this.localClimber.abilitySynergy =
      this.localClimber.abilityUnlocked &&
      isAbilityStageSynergy(this.localClimber.abilityId, this.level);
    this.climbers.push(this.localClimber);
    this.world.syncClimbers(this.climbers, false, 0);

    this.cameraYaw = 0;
    this.cameraPitch = 0.34;
    this.ui.showGameplay();
    this.enableGameplayTouchControls();
    const def = getMissionStageDef(this.currentStageId);
    const stageName = getStageName(this.save.language, def.id);
    this.ui.showBanner(
      t(this.save.language, 'bannerStageStart', { id: def.id, name: stageName.toUpperCase() }),
      1350,
    );
    this.audio.playCountdown(true);
    this.syncWindowState();
  }

  public startDailyChallenge(): void {
    this.audio.unlock();
    this.currentDaily = getDailyChallenge();
    this.screen = 'playing';
    this.mode = 'daily';
    this.paused = false;
    this.elapsed = 0;
    this.lavaY = -5.5;
    this.lavaActive = false;
    this.lavaWarned = false;
    this.skyEventTimer = 14.0;
    this.skyGustRemaining = 0;
    this.activeSkyEvent = null;
    this.streakBonusScore = 0;
    this.summitRushActive = false;
    this.lavaDangerActive = false;
    this.hitStopTimer = 0;
    this.fovBoost = 0;
    this.cloudSwayAudioCooldown = 0;
    this.audio.setPaused(false);
    this.audio.resetAmbientWind();

    this.level = buildDailyChallengeLevel(this.currentDaily);
    this.world.setForcedWeather(this.currentDaily.weather);
    this.world.buildLevelMeshes(this.level);

    this.climbers = [];
    this.localClimber = createClimber(
      this.network.localPlayerId,
      this.save.nickname,
      this.save.selectedSkin,
      true,
      false,
      this.level.spawnPoints[0],
      0,
      isAbilityUnlocked(this.save, this.save.selectedSkin),
      this.save.equippedHat,
      this.save.equippedGlider,
    );
    this.localClimber.abilitySynergy =
      this.localClimber.abilityUnlocked &&
      isAbilityStageSynergy(this.localClimber.abilityId, this.level);
    this.climbers.push(this.localClimber);
    this.world.syncClimbers(this.climbers, false, 0);

    this.cameraYaw = 0;
    this.cameraPitch = 0.34;
    this.ui.showGameplay();
    this.ui.setHudDailyModifiers(this.currentDaily.modifiers);
    this.enableGameplayTouchControls();
    const dailyTitle = getDailyChallengeTitle(this.save.language, this.currentDaily.titleIndex);
    this.ui.showBanner(`${t(this.save.language, 'dailyHudBadge')} · ${dailyTitle.toUpperCase()}`, 1450);
    this.audio.playCountdown(true);
    this.syncWindowState();
  }

  public startRoyaleMatch(): void {
    this.audio.unlock();
    if (this.network.participants.length < 15) {
      this.network.createRoom(this.save.nickname, this.save.selectedSkin);
    }
    this.screen = 'playing';
    this.mode = 'royale';
    this.paused = false;
    this.elapsed = 0;
    this.lavaY = -5.5;
    this.lavaActive = false;
    this.lavaWarned = false;
    this.nextElimPlacement = 15;
    this.finishRankCounter = 1;
    this.skyEventTimer = 13.0;
    this.skyGustRemaining = 0;
    this.activeSkyEvent = null;
    this.streakBonusScore = 0;
    this.summitRushActive = false;
    this.lavaDangerActive = false;
    this.hitStopTimer = 0;
    this.fovBoost = 0;
    this.cloudSwayAudioCooldown = 0;
    this.audio.setPaused(false);
    this.audio.resetAmbientWind();
    this.world.setForcedWeather(null);
    this.ui.setHudDailyModifiers(null);

    this.level = buildRoyaleLevel();
    this.world.buildLevelMeshes(this.level);

    this.climbers = [];
    const participants = this.network.participants;
    const botHatPool: HatId[] = ['none', 'none', 'party_hat', 'propeller_cap', 'bunny_ears', 'chef_hat', 'star_halo'];
    const botGliderPool: GliderId[] = ['none', 'none', 'cloud_feather', 'aero_hang', 'starlight_wings', 'phoenix_gold'];
    for (let i = 0; i < participants.length; i++) {
      const p = participants[i];
      const spawn = this.level.spawnPoints[i % this.level.spawnPoints.length];
      const abUnlocked = isAbilityUnlocked(this.save, p.skinId);
      const hatId: HatId = p.isLocal ? this.save.equippedHat : botHatPool[i % botHatPool.length];
      const gliderId: GliderId = p.isLocal ? this.save.equippedGlider : botGliderPool[i % botGliderPool.length];
      const ent = createClimber(p.id, p.name, p.skinId, p.isLocal, p.isBot, spawn, i, abUnlocked, hatId, gliderId);
      ent.abilitySynergy = ent.abilityUnlocked && isAbilityStageSynergy(ent.abilityId, this.level);
      this.climbers.push(ent);
      if (p.isLocal) this.localClimber = ent;
    }

    this.world.syncClimbers(this.climbers, true, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.36;
    this.ui.showGameplay();
    this.enableGameplayTouchControls();
    this.ui.showBanner(t(this.save.language, 'bannerGoCrown'), 1250);
    this.audio.playCountdown(true);
    this.syncWindowState();
  }

  private isTouchCapable(): boolean {
    return (
      this.isTouchDevice ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
    );
  }

  private enableGameplayTouchControls(): void {
    if (hasPlatformGamepad()) {
      setTouchGamepad(
        true,
        (dx, dy) => {
          this.cameraYaw -= dx * 0.0065;
          this.cameraPitch = Math.max(0.1, Math.min(1.05, this.cameraPitch + dy * 0.005));
        },
        {
          jump: t(this.save.language, 'gamepadJump'),
          dash: t(this.save.language, 'gamepadDash'),
          emote: t(this.save.language, 'gamepadEmote'),
        },
      );
      this.ui.setFallbackTouchVisible(false);
    } else if (this.isTouchCapable()) {
      this.ui.setFallbackTouchVisible(true);
    }
  }

  public triggerEmote(explicitKind?: EmoteKind): void {
    const c = this.localClimber;
    if (!c || !c.alive) return;
    const cycle: EmoteKind[] = ['spin_jump', 'wave', 'confetti_pop'];
    const kind = explicitKind ?? cycle[c.emoteCycleIndex % cycle.length];
    c.emoteCycleIndex = (c.emoteCycleIndex + 1) % cycle.length;
    c.emoteKind = kind;
    c.emoteDuration = 1.15;
    c.emoteTimer = 1.15;
    this.audio.playEmoteChime(kind);
    this.world.spawnEmoteBurst(c.x, c.y, c.z, kind);
    if (this.screen === 'playing') {
      const toastKey =
        kind === 'spin_jump' ? 'emoteSpin' : kind === 'wave' ? 'emoteWave' : 'emoteConfetti';
      this.ui.showBanner(t(this.save.language, toastKey), 780);
    }
    this.syncWindowState();
  }

  private triggerStarfallFrenzy(): boolean {
    if (!this.localClimber) return false;
    const ahead = this.level.platforms.filter(
      (p) =>
        p.kind !== 'summit' &&
        p.curY >= this.localClimber.y - 0.5 &&
        p.curY <= this.localClimber.y + 13.5,
    );
    const picks = ahead.slice(0, 5);
    if (picks.length === 0) return false;

    this.activeSkyEvent = 'starfall_frenzy';
    this.skyGustRemaining = 0;
    picks.forEach((p, idx) => {
      const landSurfaceY = p.curY + p.h * 0.5;
      const targetY = landSurfaceY + 1.35;
      const st = {
        id: 1000 + this.level.stars.length,
        x: p.curX + (idx % 2 === 0 ? 0.35 : -0.35),
        y: targetY + 11.0 + idx * 2.2,
        z: p.curZ,
        collected: false,
        isStarfall: true,
        targetY,
        fallSpeed: 13.5,
      };
      this.level.stars.push(st);
      this.world.addStarfallStar(st, landSurfaceY);
    });
    this.audio.playStarfallFrenzy();
    this.ui.triggerScreenPulse();
    this.fovBoost = Math.max(this.fovBoost, 4.0);
    this.ui.showBanner(t(this.save.language, 'bannerStarfallFrenzy'), 1450);
    return true;
  }

  private triggerSkyEvent(): void {
    const canStarfall = this.level.starfallEnabled !== false;
    const pickStarfall = canStarfall && Math.floor(this.elapsed) % 3 !== 2;
    if (pickStarfall && this.triggerStarfallFrenzy()) {
      return;
    }

    // Tailwind Sky Gust: +12% jump lift for 5.5 seconds!
    this.activeSkyEvent = 'sky_gust';
    this.skyGustRemaining = 5.5;
    this.audio.playSkyEvent();
    this.ui.showBanner(t(this.save.language, 'bannerSkyGust'), 1300);
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    // Update platforms & windmills
    updateLevelPlatforms(this.level, this.elapsed, dt);

    // Strictly enforce Mission Stage ability gating & stage synergy for every climber every step
    for (const c of this.climbers) {
      const unlocked = this.mode !== 'lobby' && isAbilityUnlocked(this.save, c.skinId);
      c.abilityUnlocked = unlocked;
      c.abilitySynergy = unlocked && isAbilityStageSynergy(c.abilityId, this.level);
      if (!unlocked) {
        if (!c.isGliderActive) c.isGliding = false;
        c.lavaBounceReady = false;
        c.lavaBounceInvuln = 0;
        c.abilityFlashTimer = 0;
      }
    }

    // Dynamic Sky Events (Starfall Frenzy & Tailwind Gusts across Mission, Daily, and Royale!)
    if (
      this.screen === 'playing' &&
      (this.mode === 'royale' || this.mode === 'mission' || this.mode === 'daily')
    ) {
      if (this.skyGustRemaining > 0) {
        this.skyGustRemaining = Math.max(0, this.skyGustRemaining - dt);
        if (this.skyGustRemaining <= 0 && this.activeSkyEvent === 'sky_gust') {
          this.activeSkyEvent = null;
        }
      }
      this.skyEventTimer -= dt;
      if (this.skyEventTimer <= 0) {
        this.skyEventTimer = 15.0;
        this.triggerSkyEvent();
      }
    }

    // Rising neon lava logic (accelerates during Final Stretch so climbers can't linger!)
    if (this.screen === 'playing' && this.level.lavaEnabled) {
      if (this.elapsed >= this.level.lavaDelay) {
        if (!this.lavaActive) {
          this.lavaActive = true;
          this.ui.showBanner(t(this.save.language, 'bannerLavaRising'), 1100);
          this.audio.playCountdown(false);
        }
        const highestY = this.climbers.reduce((mx, cl) => (cl.alive ? Math.max(mx, cl.y) : mx), this.localClimber.y);
        const leaderProgress = this.level.summitHeight > 0 ? highestY / this.level.summitHeight : 0;
        const rushMult = leaderProgress >= 0.65 ? (this.mode === 'royale' ? 1.24 : 1.16) : 1.0;
        this.lavaY += this.level.lavaSpeed * rushMult * dt;
      } else if (!this.lavaWarned && this.level.lavaDelay - this.elapsed <= 2.0) {
        this.lavaWarned = true;
        this.audio.playCountdown(false);
      }
    }

    // Final Stretch / Summit Rush & Lava Danger tension states
    if (this.screen === 'playing' && this.localClimber && this.localClimber.alive) {
      const progress = this.level.summitHeight > 0 ? this.localClimber.y / this.level.summitHeight : 0;
      if (!this.summitRushActive && progress >= 0.76) {
        this.summitRushActive = true;
        this.audio.playSummitRush();
        this.ui.triggerScreenPulse();
        this.fovBoost = Math.max(this.fovBoost, 4.5);
        this.ui.showBanner(t(this.save.language, 'bannerSummitRush'), 1350);
      }
      this.lavaDangerActive =
        this.lavaActive && this.level.lavaEnabled && this.localClimber.y - this.lavaY < 4.5;
    } else {
      this.lavaDangerActive = false;
    }

    const input = this.readPlayerInput();

    const events: PhysicsEvents = {
      onJump: (c) => {
        if (c.isLocal) {
          this.audio.playJump();
          this.world.spawnJumpPuff(c.x, c.y, c.z);
        }
      },
      onDoubleJump: (c) => {
        if (c.isLocal) {
          this.audio.playDoubleJump();
          const skin = SKINS[c.skinId % SKINS.length] ?? SKINS[0];
          this.world.spawnDoubleJumpRing(c.x, c.y, c.z, skin.abilityAccent);
        }
      },
      onGliderDeploy: (c) => {
        if (c.isLocal) {
          this.audio.playGliderDeploy();
          const def = GLIDERS.find((g) => g.id === c.gliderId);
          this.world.spawnGliderDeployBurst(c.x, c.y, c.z, def?.accentColor ?? '#38bdf8', c.gliderId);
        }
      },
      onGliderWindPuff: (c) => {
        if (c.isLocal) {
          this.audio.playGliderWindPuff();
        }
      },
      onDash: (c) => {
        if (c.isLocal) {
          this.audio.playDash();
          this.fovBoost = Math.max(this.fovBoost, 4.5);
          const skin = SKINS[c.skinId % SKINS.length] ?? SKINS[0];
          const isTurbo = c.abilityUnlocked && c.abilityId === 'turbo_dash';
          this.world.spawnBurst(c.x, c.y + 0.6, c.z, isTurbo ? skin.abilityAccent : '#ffffff', 10);
        }
      },
      onBumperHit: (c, bumper) => {
        this.world.spawnBumperBounce(bumper.x, bumper.y, bumper.z, bumper.color);
        if (c.isLocal) {
          this.audio.playBumperBoing();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.26;
          this.hitStopTimer = 0.036;
          this.fovBoost = Math.max(this.fovBoost, 3.8);
        }
      },
      onNearMiss: (c) => {
        if (c.isLocal) {
          this.streakBonusScore += 50;
          this.audio.playNearMiss();
          this.world.spawnNearMissSpark(c.x, c.y, c.z);
          this.cameraShake = Math.max(this.cameraShake, 0.11);
          this.fovBoost = Math.max(this.fovBoost, 3.6);
          this.ui.showBanner(t(this.save.language, 'bannerCloseCall', { pts: 50 }), 900);
        }
      },
      onConveyorBoost: (c) => {
        if (c.isLocal) {
          this.audio.playConveyorBoost();
          this.world.spawnConveyorSpark(c.x, c.y + 0.12, c.z);
          this.fovBoost = Math.max(this.fovBoost, 3.4);
          this.ui.showBanner(t(this.save.language, 'bannerSkyConveyor'), 800);
        }
      },
      onPendulumDodge: (c) => {
        if (c.isLocal) {
          this.streakBonusScore += 50;
          this.audio.playNearMiss();
          this.world.spawnNearMissSpark(c.x, c.y + 0.6, c.z);
          this.fovBoost = Math.max(this.fovBoost, 3.8);
          this.ui.showBanner(t(this.save.language, 'bannerPendulumDodge', { pts: 50 }), 900);
        }
      },
      onShockwaveHit: (c) => {
        if (c.isLocal) {
          this.audio.playShockwavePulse();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.28;
          this.hitStopTimer = 0.036;
          this.world.spawnBumpImpact(c.x, c.y + 0.6, c.z);
        }
      },
      onShockwaveDodge: (c) => {
        if (c.isLocal) {
          this.streakBonusScore += 40;
          this.audio.playShockwaveDodge();
          this.world.spawnShockwaveDodgeBurst(c.x, c.y, c.z);
          this.fovBoost = Math.max(this.fovBoost, 3.4);
          this.ui.showBanner(t(this.save.language, 'bannerShockwaveDodge', { pts: 40 }), 850);
        }
      },
      onSpringShockwave: (c) => {
        this.world.spawnSpringShockwave(c.x, c.y, c.z);
        if (c.isLocal) {
          this.audio.playShockwave();
          this.cameraShake = 0.16;
        }
      },
      onLavaBounce: (c) => {
        this.world.spawnLavaBounceBurst(c.x, c.y, c.z);
        if (c.isLocal) {
          this.audio.playLavaBounce();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.30;
          this.fovBoost = Math.max(this.fovBoost, 5.5);
          this.ui.showBanner(t(this.save.language, 'bannerLavaBounce'), 1100);
        }
      },
      onLavaBounceRecharge: (c) => {
        if (c.isLocal) {
          this.world.spawnBurst(c.x, c.y + 0.8, c.z, '#fb7185', 10);
          this.ui.showBanner(t(this.save.language, 'bannerLavaRecharge'), 1050);
        }
      },
      onBoostPad: (c) => {
        this.world.spawnBoostPadBurst(c.x, c.y, c.z);
        if (c.isLocal) {
          this.audio.playBoostPad();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.18;
          this.fovBoost = Math.max(this.fovBoost, 6.2);
          this.ui.showBanner(t(this.save.language, 'bannerBoostPad'), 850);
        }
      },
      onTrampolineBounce: (c) => {
        this.world.spawnTrampolineBurst(c.x, c.y, c.z);
        if (c.isLocal) {
          this.streakBonusScore += 25;
          this.audio.playTrampolineBoing();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.22;
          this.fovBoost = Math.max(this.fovBoost, 7.0);
          this.ui.showBanner(t(this.save.language, 'bannerTrampoline', { pts: 25 }), 950);
        }
      },
      onPowerUpCollect: (c, pu) => {
        this.world.spawnPowerUpCollectBurst(pu.x, pu.y, pu.z, pu.kind);
        if (c.isLocal) {
          this.audio.playPowerUp(pu.kind);
          this.ui.triggerScreenPulse();
          this.fovBoost = Math.max(this.fovBoost, pu.kind === 'rainbow_fizz' ? 5.2 : 3.2);
          this.ui.showBanner(
            t(this.save.language, pu.kind === 'shield_bubble' ? 'bannerShieldBubble' : 'bannerRainbowFizz'),
            1050,
          );
        }
      },
      onMysteryCrateShatter: (c, crate, perk) => {
        this.world.spawnCrateShatterBurst(crate.x, crate.y, crate.z);
        if (c.isLocal) {
          this.streakBonusScore += perk === 'bonus_stars' ? 90 : 40;
          this.audio.playCrateShatter();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.16;
          this.fovBoost = Math.max(this.fovBoost, 4.4);
          const bannerKey =
            perk === 'super_jump'
              ? 'bannerCrateSuperJump'
              : perk === 'star_magnet'
                ? 'bannerCrateMagnet'
                : perk === 'shield_bubble'
                  ? 'bannerCrateShield'
                  : 'bannerCrateStars';
          this.ui.showBanner(t(this.save.language, bannerKey), 1150);
        }
      },
      onRainbowGateBoost: (c, gate) => {
        this.world.spawnRainbowGateBurst(gate.x, gate.y, gate.z, gate.yaw);
        if (c.isLocal) {
          this.streakBonusScore += 50;
          this.audio.playRainbowGateWhoosh();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.18;
          this.fovBoost = Math.max(this.fovBoost, 8.6);
          this.ui.showBanner(t(this.save.language, 'bannerRainbowGate', { pts: 50 }), 1050);
        }
      },
      onShieldPop: (c) => {
        this.world.spawnShieldPopBurst(c.x, c.y + 0.85, c.z);
        if (c.isLocal) {
          this.streakBonusScore += 30;
          this.audio.playShieldPop();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.18;
          this.fovBoost = Math.max(this.fovBoost, 4.0);
          this.ui.showBanner(t(this.save.language, 'bannerShieldSaved', { pts: 30 }), 1000);
        }
      },
      onRainbowScoreTick: (c, pts) => {
        if (c.isLocal) {
          this.streakBonusScore += pts;
        }
      },
      onWindRingBoost: (c, wr) => {
        this.world.spawnWindRingBurst(wr.x, wr.y, wr.z);
        if (c.isLocal) {
          this.streakBonusScore += 45;
          this.audio.playSkyZipRing();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.18;
          this.fovBoost = Math.max(this.fovBoost, 8.2);
          this.ui.showBanner(t(this.save.language, 'bannerSkyZipRing', { pts: 45 }), 950);
        }
      },
      onGeyserLift: (c, g) => {
        this.world.spawnGeyserLiftBurst(g.x, c.y, g.z);
        if (c.isLocal) {
          this.streakBonusScore += 25;
          this.audio.playGeyserLift();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.16;
          this.fovBoost = Math.max(this.fovBoost, 6.8);
          this.ui.showBanner(t(this.save.language, 'bannerJetGeyser'), 950);
        }
      },
      onPopUpPadBounce: (c, pad) => {
        this.world.spawnPopUpPadBurst(pad.x, pad.y, pad.z);
        if (c.isLocal) {
          this.streakBonusScore += 30;
          this.audio.playPopUpPadBoing();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.20;
          this.fovBoost = Math.max(this.fovBoost, 6.4);
          this.ui.showBanner(t(this.save.language, 'bannerPopUpPad', { pts: 30 }), 950);
        }
      },
      onComboFever: (c, comboCount, justActivated) => {
        if (!c.isLocal) return;
        if (justActivated) {
          this.streakBonusScore += 60;
          this.audio.playComboFever();
          this.world.spawnComboFeverBurst(c.x, c.y, c.z);
          this.ui.triggerScreenPulse();
          this.fovBoost = Math.max(this.fovBoost, 5.8);
          this.ui.showBanner(t(this.save.language, 'bannerComboFever'), 1150);
        } else {
          this.streakBonusScore += 20;
          if (comboCount % 3 === 0) {
            this.world.spawnComboFeverBurst(c.x, c.y, c.z);
          }
        }
      },
      onCloudLand: (c, _p, impactSpeed) => {
        if (c.isLocal) {
          this.audio.playCloudLand(impactSpeed);
          this.cloudSwayAudioCooldown = 0.85;
        }
      },
      onCloudSway: (c, _p, swaySpeed) => {
        if (c.isLocal && this.cloudSwayAudioCooldown <= 0) {
          this.audio.playCloudSway(Math.min(1, swaySpeed / 3.8));
          this.cloudSwayAudioCooldown = 1.35;
        }
      },
      onClimbStreak: (c, streak) => {
        if (c.isLocal) {
          this.streakBonusScore += streak * 15;
          this.audio.playStreak(streak);
          this.world.spawnStreakBurst(c.x, c.y, c.z, streak);
          this.fovBoost = Math.max(this.fovBoost, 3.0);
          if (!c.comboFever || streak >= 5) {
            this.ui.showBanner(t(this.save.language, 'bannerStreak', { count: streak }), 950);
          }
        }
      },
      onBump: (attacker, target, ix, iy, iz) => {
        if (attacker.isLocal || target.isLocal) {
          this.audio.playBonk();
          this.ui.triggerScreenPulse();
          this.cameraShake = 0.30;
          this.hitStopTimer = 0.042;
          this.fovBoost = Math.max(this.fovBoost, 4.2);
          this.world.spawnBumpImpact(target.x, target.y + 0.9, target.z);
        }
        if (this.mode === 'royale' && attacker.isLocal && attacker.id !== target.id) {
          this.network.broadcastBump(attacker.id, target.id, ix, iy, iz);
        }
      },
      onStarCollect: (c, starId) => {
        this.audio.playStar();
        this.world.spawnStarBurst(c.x, c.y + 1.0, c.z);
        const st = this.level.stars.find((s) => s.id === starId);
        if (st?.isStarfall) {
          this.streakBonusScore += 35;
        }
      },
      onCheckpoint: (c, cpIdx) => {
        this.audio.playCheckpoint();
        this.world.spawnCheckpointBurst(c.x, c.y, c.z);
        this.ui.showBanner(t(this.save.language, 'bannerCheckpoint', { idx: cpIdx }), 900);
      },
      onFallBelowCheckpoint: (c) => {
        this.audio.playElimination();
        c.climbStreak = 0;
        c.streakTimer = 0;
        c.comboCount = 0;
        c.comboTimer = 0;
        c.comboFever = false;
        const def = getMissionStageDef(this.currentStageId);
        if (this.mode === 'mission' && def.noFallCheckpoints && c.checkpointIndex > 0) {
          this.ui.showBanner(t(this.save.language, 'bannerRespawnCp'), 850);
        }
      },
      onEliminated: (c) => {
        if (this.mode === 'mission') {
          if (c.isLocal) {
            this.audio.playElimination();
            this.finishMission(false, t(this.save.language, 'elimByLava'));
          }
          return;
        }
        if (this.mode === 'daily') {
          if (c.isLocal) {
            this.audio.playElimination();
            this.finishDailyChallenge(false, t(this.save.language, 'elimByLava'));
          }
          return;
        }
        if (this.mode === 'royale') {
          c.placement = this.nextElimPlacement--;
          this.world.spawnBurst(c.x, c.y + 0.6, c.z, '#ff4757', 10);
          if (c.isLocal) {
            this.audio.playElimination();
            this.network.broadcastElimination(c.id, c.placement);
            this.finishRoyale();
          } else {
            this.checkRoyaleLastSurvivor();
          }
        }
      },
      onSummitReached: (c) => {
        if (this.mode === 'mission' && c.isLocal) {
          const def = getMissionStageDef(this.currentStageId);
          if (def.targetStars && c.starsCollected < def.targetStars) {
            this.ui.showBanner(
              t(this.save.language, 'bannerNeedStars', { count: def.targetStars - c.starsCollected }),
              950,
            );
            return;
          }
          this.world.spawnSummitFireworks(this.level.crownPos.x, this.level.crownPos.y, this.level.crownPos.z);
          this.finishMission(true);
        } else if (this.mode === 'daily' && c.isLocal) {
          this.world.spawnSummitFireworks(this.level.crownPos.x, this.level.crownPos.y, this.level.crownPos.z);
          this.finishDailyChallenge(true);
        } else if (this.mode === 'royale' && !c.finished) {
          c.finished = true;
          c.placement = this.finishRankCounter++;
          this.world.spawnSummitFireworks(this.level.crownPos.x, this.level.crownPos.y, this.level.crownPos.z);
          this.finishRoyale();
        }
      },
    };

    if (this.cloudSwayAudioCooldown > 0) {
      this.cloudSwayAudioCooldown = Math.max(0, this.cloudSwayAudioCooldown - dt);
    }

    stepClimbers(
      this.level,
      this.climbers,
      input,
      this.lavaY,
      this.lavaActive,
      this.elapsed,
      dt,
      events,
      this.skyGustRemaining > 0,
    );

    // Update looping ambient sky wind subtly with altitude, gliding, airspeed, and sky gusts
    if (this.screen === 'playing' && this.localClimber && this.localClimber.alive) {
      const altitudeRatio =
        this.level.summitHeight > 0
          ? Math.max(0, Math.min(1, this.localClimber.y / this.level.summitHeight))
          : 0;
      const airSpeed = Math.hypot(this.localClimber.vx, this.localClimber.vy, this.localClimber.vz);
      this.audio.updateAmbientWind({
        altitudeRatio,
        isGliding: this.localClimber.isGliding || this.localClimber.isGliderActive,
        skyGust: this.skyGustRemaining > 0,
        speedRatio: Math.min(1, airSpeed / 18),
        rainIntensity: this.world.getWeatherState().rainIntensity,
      });
    }

    // Time trial time limit check
    if (this.screen === 'playing' && this.mode === 'mission') {
      const def = getMissionStageDef(this.currentStageId);
      if (def.timeLimit && this.elapsed >= def.timeLimit) {
        this.audio.playElimination();
        this.finishMission(false, t(this.save.language, 'timeUp'));
      }
    }

    // Network state sync hook
    if (this.screen === 'playing' && this.mode === 'royale' && this.localClimber.alive) {
      this.network.syncPlayerState({
        id: this.localClimber.id,
        x: this.localClimber.x,
        y: this.localClimber.y,
        z: this.localClimber.z,
        vx: this.localClimber.vx,
        vy: this.localClimber.vy,
        vz: this.localClimber.vz,
        yaw: this.localClimber.yaw,
        grounded: this.localClimber.grounded,
        dashTimer: this.localClimber.dashTimer,
      });
    }

    this.syncWindowState();
  }

  private checkRoyaleLastSurvivor(): void {
    if (this.screen !== 'playing' || this.mode !== 'royale') return;
    const alive = this.climbers.filter((c) => c.alive && !c.finished);
    if (alive.length <= 1) {
      if (alive.length === 1) {
        alive[0].finished = true;
        alive[0].placement = this.finishRankCounter++;
      }
      this.finishRoyale();
    }
  }

  private finishDailyChallenge(won: boolean, reason?: string): void {
    if (this.screen !== 'playing') return;
    this.screen = 'gameover';
    this.audio.stopAmbientWind();
    this.ui.setTensionState(false, false);
    setTouchGamepad(false);
    this.ui.setFallbackTouchVisible(false);

    let unlockedHatName: string | null = null;
    if (won) {
      this.audio.playVictory();
      const prevHats = new Set(this.save.unlockedHats);
      const { updated } = recordDailyClear(this.save.daily, this.currentDaily.dateKey, this.elapsed);
      this.save.daily = updated;
      this.syncUnlockedAbilities();
      for (const hatId of this.save.unlockedHats) {
        if (hatId !== 'none' && !prevHats.has(hatId)) {
          unlockedHatName = getHatName(this.save.language, hatId);
        }
      }
      persistSaveData(this.save);
      this.ui.syncSaveUI(this.save);
    }

    const title = getDailyChallengeTitle(this.save.language, this.currentDaily.titleIndex);
    this.ui.showDailyResult({
      won,
      title,
      timeSec: this.elapsed,
      streak: getEffectiveDailyStreak(this.save.daily, this.currentDaily.dateKey),
      totalClears: this.save.daily.totalClears,
      unlockedHatName,
      reason,
      onRetry: () => this.startDailyChallenge(),
      onHats: () => {
        this.enterLobby();
        this.ui.openHatShop();
      },
      onMenu: () => this.enterLobby(),
    });
    this.syncWindowState();
  }

  private finishMission(won: boolean, reason?: string): void {
    if (this.screen !== 'playing') return;
    this.screen = 'gameover';
    this.audio.stopAmbientWind();
    this.ui.setTensionState(false, false);
    setTouchGamepad(false);
    this.ui.setFallbackTouchVisible(false);

    const def = getMissionStageDef(this.currentStageId);
    let stars = 0;
    if (won) {
      this.audio.playVictory();
      if (def.noFallCheckpoints) {
        stars = this.localClimber.fallsBelowCp === 0 ? 3 : this.localClimber.fallsBelowCp <= 2 ? 2 : 1;
      } else {
        stars = this.elapsed <= def.parTime3Star ? 3 : this.elapsed <= def.parTime2Star ? 2 : 1;
      }

      const prevBest = this.save.stageStars[def.id] ?? 0;
      if (stars > prevBest) this.save.stageStars[def.id] = stars;
      const highestCompleted = getHighestCompletedStage(this.save);
      this.save.unlockedStage = Math.max(1, Math.min(TOTAL_MISSION_LEVELS, highestCompleted + 1));
      this.syncUnlockedAbilities();
      persistSaveData(this.save);
      this.ui.syncSaveUI(this.save);
    }

    this.ui.showMissionResult({
      won,
      stageId: def.id,
      stageName: getStageName(this.save.language, def.id),
      stars,
      timeSec: this.elapsed,
      reason,
      hasNext: def.id < TOTAL_MISSION_LEVELS,
      onRetry: () => this.startMission(def.id),
      onNext: () => this.startMission(def.id + 1),
      onStages: () => {
        this.enterLobby();
        this.ui.openMissionModal();
      },
    });
    this.syncWindowState();
  }

  private finishRoyale(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'gameover';
    this.audio.stopAmbientWind();
    this.ui.setTensionState(false, false);
    setTouchGamepad(false);
    this.ui.setFallbackTouchVisible(false);

    // Assign placements to remaining alive climbers sorted by height
    const unplaced = this.climbers
      .filter((c) => c.placement === 0)
      .sort((a, b) => b.y - a.y);

    for (const c of unplaced) {
      c.placement = this.finishRankCounter++;
    }

    const sorted = [...this.climbers].sort((a, b) => a.placement - b.placement);
    const localPlacement = this.localClimber.placement || 15;

    if (localPlacement === 1) {
      this.audio.playVictory();
      this.save.royaleWins++;
      this.syncUnlockedAbilities();
      persistSaveData(this.save);
      this.ui.syncSaveUI(this.save);
    }

    this.ui.showRoyalePodium({
      localPlacement,
      standings: sorted.map((c) => ({
        rank: c.placement,
        name: c.name,
        isLocal: c.isLocal,
        status: c.finished
          ? t(this.save.language, 'statusCrown')
          : c.alive
            ? `${Math.round(c.y)}m`
            : t(this.save.language, 'statusOut'),
      })),
      onPlayAgain: () => this.startRoyaleMatch(),
      onMenu: () => this.enterLobby(),
    });
    this.syncWindowState();
  }

  private syncUnlockedAbilities(): void {
    const prevOwned = new Set(this.save.unlockedAbilities);
    const prevHats = new Set(this.save.unlockedHats);
    const prevGliders = new Set(this.save.unlockedGliders);
    const effectiveStage = getEffectiveUnlockedStage(this.save);
    this.save.unlockedStage = effectiveStage;
    const nextUnlocked = getUnlockedAbilities(effectiveStage);
    let newlyUnlockedSkinId: number | null = null;
    for (const skin of SKINS) {
      if (effectiveStage >= skin.abilityUnlockStage && !prevOwned.has(skin.abilityId)) {
        newlyUnlockedSkinId = skin.id;
      }
    }
    this.save.unlockedAbilities = nextUnlocked;

    const nextHats = getUnlockedHats(this.save);
    let newlyUnlockedHatId: HatId | null = null;
    for (const hatId of nextHats) {
      if (hatId !== 'none' && !prevHats.has(hatId)) {
        newlyUnlockedHatId = hatId;
      }
    }
    this.save.unlockedHats = nextHats;

    const nextGliders = getUnlockedGliders(this.save);
    let newlyUnlockedGliderId: GliderId | null = null;
    for (const gId of nextGliders) {
      if (gId !== 'none' && !prevGliders.has(gId)) {
        newlyUnlockedGliderId = gId;
      }
    }
    this.save.unlockedGliders = nextGliders;
    if (newlyUnlockedGliderId !== null && this.save.equippedGlider === 'none') {
      this.save.equippedGlider = newlyUnlockedGliderId;
      if (this.localClimber) {
        this.localClimber.gliderId = newlyUnlockedGliderId;
        this.world.updateClimberGlider(this.localClimber.id, newlyUnlockedGliderId);
      }
    }

    if (this.localClimber) {
      const unlocked = this.mode !== 'lobby' && isAbilityUnlocked(this.save, this.localClimber.skinId);
      this.localClimber.abilityUnlocked = unlocked;
      this.localClimber.abilitySynergy =
        unlocked && isAbilityStageSynergy(this.localClimber.abilityId, this.level);
    }
    if (newlyUnlockedSkinId !== null) {
      const abName = getAbilityName(this.save.language, newlyUnlockedSkinId);
      this.ui.showBanner(t(this.save.language, 'bannerAbilityUnlocked', { name: abName.toUpperCase() }), 1800);
    } else if (newlyUnlockedGliderId !== null) {
      const gName = getGliderName(this.save.language, newlyUnlockedGliderId);
      this.ui.showBanner(t(this.save.language, 'bannerGliderUnlocked', { name: gName.toUpperCase() }), 1800);
    } else if (newlyUnlockedHatId !== null) {
      const hatName = getHatName(this.save.language, newlyUnlockedHatId);
      this.ui.showBanner(t(this.save.language, 'bannerHatUnlocked', { name: hatName.toUpperCase() }), 1800);
    }
  }

  private computeAbilityHudState(): {
    icon: string;
    name: string;
    statusText: string;
    state: 'ready' | 'active' | 'used' | 'locked';
    fill: number;
    accent: string;
    tooltip?: string;
  } {
    const c = this.localClimber;
    const skin = SKINS[c.skinId % SKINS.length] ?? SKINS[0];
    const baseName = getAbilityName(this.save.language, skin.id);
    const unlocked = this.mode !== 'lobby' && c.abilityUnlocked && isAbilityUnlocked(this.save, c.skinId);

    if (!unlocked) {
      const reqStage = skin.abilityUnlockStage;
      const curStage = getEffectiveUnlockedStage(this.save);
      const lang = this.save.language;
      return {
        icon: '🔒',
        name: baseName,
        statusText: `${t(lang, 'abilityLocked')} · ${t(lang, 'levelShort', { id: reqStage })}`,
        state: 'locked',
        fill: Math.min(1, Math.max(0, (curStage - 1) / Math.max(1, reqStage - 1))),
        accent: '#94a3b8',
        tooltip: t(lang, 'unlockStage', { stage: reqStage }),
      };
    }

    const name = c.abilitySynergy ? `${baseName} ✨` : baseName;
    const lang = this.save.language;
    switch (c.abilityId) {
      case 'sky_hop': {
        if (c.abilityFlashTimer > 0) {
          return { icon: skin.abilityIcon, name, statusText: t(lang, 'abilityActive'), state: 'active', fill: 1, accent: skin.abilityAccent };
        }
        const ready = !c.doubleJumpUsed;
        return {
          icon: skin.abilityIcon,
          name,
          statusText: ready ? t(lang, 'abilityReady') : t(lang, 'abilityUsed'),
          state: ready ? 'ready' : 'used',
          fill: ready ? 1 : 0.12,
          accent: skin.abilityAccent,
        };
      }
      case 'turbo_dash': {
        const dashMax = getDashCooldownMax(c);
        const fill = Math.max(0, Math.min(1, 1 - c.dashCooldown / dashMax));
        const active = c.dashTimer > 0 || c.abilityFlashTimer > 0;
        const ready = fill >= 0.99;
        return {
          icon: skin.abilityIcon,
          name,
          statusText: active ? t(lang, 'abilityActive') : ready ? t(lang, 'abilityReady') : `${c.dashCooldown.toFixed(1)}s`,
          state: active ? 'active' : ready ? 'ready' : 'used',
          fill,
          accent: skin.abilityAccent,
        };
      }
      case 'cloud_glide': {
        return {
          icon: skin.abilityIcon,
          name,
          statusText: c.isGliding ? t(lang, 'abilityGliding') : t(lang, 'abilityReady'),
          state: c.isGliding ? 'active' : 'ready',
          fill: 1,
          accent: skin.abilityAccent,
        };
      }
      case 'spring_boots': {
        const active = c.abilityFlashTimer > 0;
        const ready = c.shockwaveCooldown <= 0;
        const fill = ready ? 1 : Math.max(0, 1 - c.shockwaveCooldown / 0.45);
        return {
          icon: skin.abilityIcon,
          name,
          statusText: active ? t(lang, 'abilityActive') : t(lang, 'abilityReady'),
          state: active ? 'active' : 'ready',
          fill,
          accent: skin.abilityAccent,
        };
      }
      case 'star_magnet': {
        const active = c.abilityFlashTimer > 0;
        return {
          icon: skin.abilityIcon,
          name,
          statusText: t(lang, 'abilityActive'),
          state: active ? 'active' : 'ready',
          fill: 1,
          accent: skin.abilityAccent,
        };
      }
      case 'lava_bounce': {
        const active = c.abilityFlashTimer > 0 || c.lavaBounceInvuln > 0;
        const ready = c.lavaBounceReady;
        return {
          icon: skin.abilityIcon,
          name,
          statusText: active ? t(lang, 'abilityActive') : ready ? t(lang, 'abilityReady') : t(lang, 'abilityUsed'),
          state: active ? 'active' : ready ? 'ready' : 'used',
          fill: ready || active ? 1 : 0,
          accent: skin.abilityAccent,
        };
      }
    }
  }

  private updateHud(): void {
    if (this.screen !== 'playing') return;
    const dashMax = getDashCooldownMax(this.localClimber, this.level);
    const dashFill = 1 - this.localClimber.dashCooldown / dashMax;
    const ability = this.computeAbilityHudState();
    const gliderEquipped = this.localClimber.gliderId !== 'none';
    const gliderDef = GLIDERS.find((g) => g.id === this.localClimber.gliderId);
    const glider = gliderEquipped
      ? {
          icon: gliderDef?.icon ?? '🪽',
          active: this.localClimber.isGliderActive,
          accent: gliderDef?.accentColor ?? '#38bdf8',
        }
      : null;

    if (this.mode === 'mission') {
      const def = getMissionStageDef(this.currentStageId);
      const pct = Math.min(100, Math.max(0, Math.round((this.localClimber.y / this.level.summitHeight) * 100)));
      let objective = `👑 ${pct}%`;
      let warn = false;

      if (def.timeLimit) {
        const rem = Math.max(0, def.timeLimit - this.elapsed);
        objective = `⏱ ${rem.toFixed(1)}s`;
        warn = rem <= 10;
      } else if (def.targetStars) {
        objective = `★ ${this.localClimber.starsCollected} / ${def.targetStars}`;
      } else if (def.hasLava && this.lavaActive) {
        const gap = Math.max(0, this.localClimber.y - this.lavaY);
        objective = `🔥 +${gap.toFixed(1)}m`;
        warn = gap < 3.5;
      } else if (def.noFallCheckpoints) {
        objective = t(this.save.language, 'cpProgressTotal', {
          cur: this.localClimber.checkpointIndex,
          total: Math.max(1, this.level.checkpointCount),
        });
      }

      this.ui.setTensionState(this.lavaDangerActive, this.summitRushActive);
      this.ui.updateHud({
        modeBadge: t(this.save.language, 'stageBadge', { id: def.id }),
        secondary: `⏱ ${this.elapsed.toFixed(1)}s`,
        objective,
        objectiveWarn: warn || this.lavaDangerActive,
        objectiveRush: this.summitRushActive,
        dashFill,
        hasShieldBubble: this.localClimber.hasShieldBubble,
        rainbowFizzTimer: this.localClimber.rainbowFizzTimer,
        superJumpTimer: this.localClimber.superJumpTimer,
        tempMagnetTimer: this.localClimber.tempMagnetTimer,
        comboFever: this.localClimber.comboFever,
        comboCount: this.localClimber.comboCount,
        ability,
        glider,
      });
    } else if (this.mode === 'daily') {
      const pct = Math.min(100, Math.max(0, Math.round((this.localClimber.y / this.level.summitHeight) * 100)));
      let objective = `👑 ${pct}%`;
      let warn = false;
      if (this.level.lavaEnabled && this.lavaActive) {
        const gap = Math.max(0, this.localClimber.y - this.lavaY);
        objective = `🔥 +${gap.toFixed(1)}m`;
        warn = gap < 4.0;
      }

      this.ui.setTensionState(this.lavaDangerActive, this.summitRushActive);
      this.ui.updateHud({
        modeBadge: t(this.save.language, 'dailyHudBadge'),
        secondary: `⏱ ${this.elapsed.toFixed(1)}s`,
        objective,
        objectiveWarn: warn || this.lavaDangerActive,
        objectiveRush: this.summitRushActive,
        dashFill,
        hasShieldBubble: this.localClimber.hasShieldBubble,
        rainbowFizzTimer: this.localClimber.rainbowFizzTimer,
        superJumpTimer: this.localClimber.superJumpTimer,
        tempMagnetTimer: this.localClimber.tempMagnetTimer,
        comboFever: this.localClimber.comboFever,
        comboCount: this.localClimber.comboCount,
        ability,
        glider,
      });
    } else if (this.mode === 'royale') {
      const aliveCount = this.climbers.filter((c) => c.alive).length;
      const pct = Math.min(100, Math.max(0, Math.round((this.localClimber.y / this.level.summitHeight) * 100)));
      let obj = `👑 ${pct}%`;
      let warn = false;
      if (!this.lavaActive) {
        const rem = Math.max(0, this.level.lavaDelay - this.elapsed);
        obj = t(this.save.language, 'lavaCountdown', { sec: Math.ceil(rem) });
        warn = rem <= 2;
      } else {
        const gap = Math.max(0, this.localClimber.y - this.lavaY);
        obj = `🔥 +${gap.toFixed(1)}m`;
        warn = gap < 4.5;
      }

      this.ui.setTensionState(this.lavaDangerActive, this.summitRushActive);
      this.ui.updateHud({
        modeBadge: `👥 ${aliveCount}/15`,
        secondary: this.network.roomCode ? `🔑 ${this.network.roomCode}` : `👑 ${pct}%`,
        objective: obj,
        objectiveWarn: warn,
        objectiveRush: this.summitRushActive,
        dashFill,
        hasShieldBubble: this.localClimber.hasShieldBubble,
        rainbowFizzTimer: this.localClimber.rainbowFizzTimer,
        superJumpTimer: this.localClimber.superJumpTimer,
        tempMagnetTimer: this.localClimber.tempMagnetTimer,
        comboFever: this.localClimber.comboFever,
        comboCount: this.localClimber.comboCount,
        ability,
        glider,
      });
    }
  }

  private updateCamera(dt: number): void {
    const cam = this.world.camera;
    const isPortrait = cam.aspect < 0.85;
    if (this.mode === 'lobby') {
      const ang = this.elapsed * 0.22;
      const lobbyRad = isPortrait ? 12.2 : 10.5;
      cam.position.set(Math.sin(ang) * lobbyRad, isPortrait ? 5.9 : 5.4, Math.cos(ang) * lobbyRad + 1.5);
      cam.lookAt(0, 2.2, -2.5);
      this.focusVec.set(0, 1, 0);
      return;
    }

    const c = this.localClimber;
    this.focusVec.set(c.x, c.y + 1.25, c.z);

    // Subtle dynamic FOV excitement for dashes, Zip-Rings, boost pads, Combo Fever, and Summit Rush
    this.fovBoost = Math.max(0, this.fovBoost - dt * 11.0);
    const baseFov = cam.aspect < 1 ? Math.min(70, 56 + (1 - cam.aspect) * 24) : 56;
    const rushFov = this.summitRushActive ? 3.5 : 0;
    const feverFov = c.comboFever ? 3.2 : 0;
    const streakFov = c.climbStreak >= 3 ? Math.min(3.0, (c.climbStreak - 2) * 0.65) : 0;
    const targetFov = baseFov + this.fovBoost + rushFov + feverFov + streakFov;
    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, 10 * dt);
      cam.updateProjectionMatrix();
    }

    const effectiveDist = isPortrait ? this.cameraDist * 1.16 : this.cameraDist;
    const horizDist = Math.cos(this.cameraPitch) * effectiveDist;
    const vertDist = Math.sin(this.cameraPitch) * effectiveDist;
    const desiredX = c.x + Math.sin(this.cameraYaw) * horizDist;
    const desiredY = c.y + 1.6 + vertDist;
    const desiredZ = c.z + Math.cos(this.cameraYaw) * horizDist;

    const smooth = Math.min(1, 10 * dt);
    cam.position.x += (desiredX - cam.position.x) * smooth;
    cam.position.y += (desiredY - cam.position.y) * smooth;
    cam.position.z += (desiredZ - cam.position.z) * smooth;

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt);
      const s = this.cameraShake * 0.95;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
    }

    cam.lookAt(this.focusVec);
  }

  private readPlayerInput(): PlayerInputState {
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;

    let gpJump = false;
    let gpDash = false;
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gamepads) {
      if (!gp) continue;
      if (Math.abs(gp.axes[0] ?? 0) > 0.18) moveX += gp.axes[0];
      if (Math.abs(gp.axes[1] ?? 0) > 0.18) moveZ -= gp.axes[1];
      if (Math.abs(gp.axes[2] ?? 0) > 0.22) this.cameraYaw -= gp.axes[2] * 0.045;
      if (gp.buttons[0]?.pressed) gpJump = true;
      if (gp.buttons[1]?.pressed || gp.buttons[2]?.pressed || gp.buttons[5]?.pressed) gpDash = true;
    }

    const jumpPressed = this.jumpQueued || gpJump;
    const jumpHeld = this.keys.has('Space') || this.touchJumpHeld || gpJump;
    const dashPressed = this.dashQueued || gpDash;
    this.jumpQueued = false;
    this.dashQueued = false;

    return {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveZ: Math.max(-1, Math.min(1, moveZ)),
      jumpPressed,
      jumpHeld,
      dashPressed,
      cameraYaw: this.cameraYaw,
    };
  }

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      this.audio.unlock();
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        if (e.code === 'Space') this.jumpQueued = true;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
          this.dashQueued = true;
        }
        if (e.code === 'KeyC') {
          this.triggerEmote();
        }
        if (e.code === 'KeyR' && this.screen === 'playing') {
          if (this.mode === 'mission') this.startMission(this.currentStageId);
          else if (this.mode === 'daily') this.startDailyChallenge();
          else if (this.mode === 'royale') this.startRoyaleMatch();
        }
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.activeCameraPointerId = null;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchJumpHeld = false;
    });

    // Global Safari-reliable audio unlock on user gestures (skip mute buttons so muting first stays silent)
    const unlockOnGesture = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('#title-mute-btn, #hud-mute-btn')) return;
      this.audio.unlock();
    };
    window.addEventListener('pointerdown', unlockOnGesture, { capture: true, passive: true });
    window.addEventListener('click', unlockOnGesture, { capture: true, passive: true });
    window.addEventListener('touchend', unlockOnGesture, { capture: true, passive: true });

    // Detect touch interaction dynamically in case device reports touch lazily
    window.addEventListener(
      'touchstart',
      (e) => {
        unlockOnGesture(e);
        if (!this.isTouchDevice) {
          this.isTouchDevice = true;
          if (this.screen === 'playing' && !hasPlatformGamepad()) {
            this.ui.setFallbackTouchVisible(true);
          }
        }
      },
      { passive: true },
    );

    // Multi-touch-safe mouse/touch-drag camera rotation on canvas (tracked per pointerId)
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (this.activeCameraPointerId !== null) return;
      this.activeCameraPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activeCameraPointerId || this.screen !== 'playing') return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.cameraYaw -= dx * 0.0065;
      this.cameraPitch = Math.max(0.12, Math.min(1.05, this.cameraPitch + dy * 0.005));
    });
    const endCameraDrag = (e: PointerEvent) => {
      if (e.pointerId === this.activeCameraPointerId) {
        this.activeCameraPointerId = null;
      }
    };
    window.addEventListener('pointerup', endCameraDrag);
    window.addEventListener('pointercancel', endCameraDrag);

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.screen !== 'playing') return;
        this.cameraDist = Math.max(7.0, Math.min(17.0, this.cameraDist + e.deltaY * 0.008));
      },
      { passive: true },
    );

    window.addEventListener('resize', () => this.world.resize());
    window.addEventListener('orientationchange', () => {
      window.setTimeout(() => this.world.resize(), 60);
    });
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.paused = true;
      this.audio.setPaused(true);
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.paused = false;
      this.audio.setPaused(false);
    });
    document.addEventListener('visibilitychange', () => {
      this.audio.setPaused(document.hidden || this.paused);
    });

    // Standalone fallback mobile touch controls
    this.bindFallbackTouch();
  }

  private bindFallbackTouch(): void {
    const zone = document.getElementById('touch-stick-zone');
    const knob = document.getElementById('touch-stick-knob');
    const jumpBtn = document.getElementById('touch-jump-btn');
    const dashBtn = document.getElementById('touch-dash-btn');
    if (!zone || !knob || !jumpBtn || !dashBtn) return;

    let stickTouchId: number | null = null;
    let jumpTouchId: number | null = null;
    let dashTouchId: number | null = null;

    const updateStickFromPoint = (clientX: number, clientY: number) => {
      const rect = zone.getBoundingClientRect();
      const maxR = Math.max(28, rect.width * 0.34);
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchMoveX = dx / maxR;
      this.touchMoveZ = -dy / maxR;
    };

    const stopPointerBubble = (e: Event) => e.stopPropagation();
    zone.addEventListener('pointerdown', stopPointerBubble);
    jumpBtn.addEventListener('pointerdown', stopPointerBubble);
    dashBtn.addEventListener('pointerdown', stopPointerBubble);

    zone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        if (stickTouchId !== null) return;
        const touch = e.changedTouches[0];
        if (!touch) return;
        stickTouchId = touch.identifier;
        updateStickFromPoint(touch.clientX, touch.clientY);
      },
      { passive: false },
    );
    zone.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const touch = e.changedTouches[i];
          if (touch.identifier !== stickTouchId) continue;
          updateStickFromPoint(touch.clientX, touch.clientY);
        }
      },
      { passive: false },
    );
    const endStick = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === stickTouchId) {
          stickTouchId = null;
          knob.style.transform = 'translate(0px, 0px)';
          this.touchMoveX = 0;
          this.touchMoveZ = 0;
          break;
        }
      }
    };
    zone.addEventListener('touchend', endStick);
    zone.addEventListener('touchcancel', endStick);

    jumpBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        const touch = e.changedTouches[0];
        if (touch) jumpTouchId = touch.identifier;
        jumpBtn.classList.add('pressed');
        this.jumpQueued = true;
        this.touchJumpHeld = true;
      },
      { passive: false },
    );
    const endJump = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (jumpTouchId === null || e.changedTouches[i].identifier === jumpTouchId) {
          jumpTouchId = null;
          jumpBtn.classList.remove('pressed');
          this.touchJumpHeld = false;
          break;
        }
      }
    };
    jumpBtn.addEventListener('touchend', endJump);
    jumpBtn.addEventListener('touchcancel', endJump);

    dashBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        const touch = e.changedTouches[0];
        if (touch) dashTouchId = touch.identifier;
        dashBtn.classList.add('pressed');
        this.dashQueued = true;
      },
      { passive: false },
    );
    const endDash = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (dashTouchId === null || e.changedTouches[i].identifier === dashTouchId) {
          dashTouchId = null;
          dashBtn.classList.remove('pressed');
          break;
        }
      }
    };
    dashBtn.addEventListener('touchend', endDash);
    dashBtn.addEventListener('touchcancel', endDash);
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    this.timer.update(now);
    const dt = Math.min(0.05, this.timer.getDelta());

    if (!this.paused) {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
        this.updateCamera(dt);
      } else {
        this.accumulator += dt;
        while (this.accumulator >= FIXED_DT) {
          this.stepSimulation(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
        this.updateCamera(dt);
        this.world.syncClimbers(this.climbers, this.mode === 'royale', dt);
        this.world.updateLevelVisuals(
          this.level,
          this.elapsed,
          this.lavaY,
          this.screen === 'playing' && this.level.lavaEnabled,
          this.focusVec,
          dt,
        );
        this.updateHud();
      }
    }

    this.world.render();
  };

  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: this.screen,
        mode: this.mode,
        stageId: this.currentStageId,
        arenaId: this.level.arenaId,
        score: 0,
        lives: 1,
        aliveCount: 1,
        starsCollected: 0,
        elapsed: 0,
        lavaY: this.lavaY,
        roomCode: null,
        summitRush: false,
        lavaDanger: false,
        player: { x: 0, y: 0, z: 0, grounded: false, alive: true },
        ability: { id: 'sky_hop', unlocked: false, ready: false, active: false, cooldownRatio: 0 },
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds / FIXED_DT));
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(FIXED_DT);
        }
        this.updateCamera(FIXED_DT);
        this.world.syncClimbers(this.climbers, this.mode === 'royale', FIXED_DT);
        this.world.updateLevelVisuals(
          this.level,
          this.elapsed,
          this.lavaY,
          this.screen === 'playing' && this.level.lavaEnabled,
          this.focusVec,
          FIXED_DT,
        );
        this.updateHud();
        this.world.render();
      },
      pause: () => {
        this.paused = true;
        this.audio.setPaused(true);
      },
      resume: () => {
        this.paused = false;
        this.audio.setPaused(false);
      },
      startMission: (stageId: number) => this.startMission(stageId),
      startDailyChallenge: () => this.startDailyChallenge(),
      startRoyaleQuick: () => this.network.quickPlay(this.save.nickname, this.save.selectedSkin),
      teleportToSummit: () => {
        if (!this.localClimber) return;
        this.localClimber.x = this.level.crownPos.x;
        this.localClimber.y = this.level.crownPos.y;
        this.localClimber.z = this.level.crownPos.z;
      },
      teleportToFinalStep: () => {
        if (!this.localClimber || this.level.platforms.length < 2) return;
        const lastStep = this.level.platforms[this.level.platforms.length - 2];
        const summit = this.level.platforms[this.level.platforms.length - 1];
        this.localClimber.x = lastStep.curX;
        this.localClimber.y = lastStep.curY + lastStep.h * 0.5;
        this.localClimber.z = lastStep.curZ;
        this.localClimber.vx = 0;
        this.localClimber.vy = 0;
        this.localClimber.vz = 0;
        this.localClimber.grounded = true;
        this.localClimber.coyoteTimer = 0.14;
        const dx = summit.curX - lastStep.curX;
        const dz = summit.curZ - lastStep.curZ;
        this.localClimber.yaw = Math.atan2(dx, dz);
        // Aim camera from behind the player toward the summit platform
        this.cameraYaw = Math.atan2(-dx, -dz);
        this.cameraPitch = 0.28;
      },
      equipHat: (hatId: HatId) => {
        this.save.equippedHat = hatId;
        if (this.localClimber) {
          this.localClimber.hatId = hatId;
          this.world.updateClimberHat(this.localClimber.id, hatId);
        }
        this.syncWindowState();
      },
      equipGlider: (gliderId: GliderId) => {
        this.save.equippedGlider = gliderId;
        if (this.localClimber) {
          this.localClimber.gliderId = gliderId;
          this.world.updateClimberGlider(this.localClimber.id, gliderId);
        }
        this.syncWindowState();
      },
      setWeather: (weather) => {
        this.world.setForcedWeather(weather);
        this.world.updateLevelVisuals(
          this.level,
          this.elapsed,
          this.lavaY,
          this.screen === 'playing' && this.level.lavaEnabled,
          this.focusVec,
          0,
        );
        this.syncWindowState();
        this.world.render();
      },
      triggerStarfallFrenzy: () => {
        this.triggerStarfallFrenzy();
        this.syncWindowState();
      },
      triggerComboFever: () => {
        if (!this.localClimber) return;
        this.localClimber.comboCount = Math.max(3, this.localClimber.comboCount + 1);
        this.localClimber.comboTimer = 4.5;
        this.localClimber.comboFever = true;
        this.world.spawnComboFeverBurst(this.localClimber.x, this.localClimber.y, this.localClimber.z);
        this.ui.showBanner(t(this.save.language, 'bannerComboFever'), 1150);
        this.updateHud();
        this.syncWindowState();
      },
      triggerEmote: (kind?: EmoteKind) => {
        this.triggerEmote(kind);
      },
    };
  }

  private syncWindowState(): void {
    if (!window.game || !this.localClimber) return;
    window.game.state.screen = this.screen;
    window.game.state.mode = this.mode;
    window.game.state.stageId = this.currentStageId;
    window.game.state.arenaId = this.level.arenaId;
    window.game.state.weather = this.world.getWeatherState().weather;
    window.game.state.score = Math.round(this.localClimber.y * 10) + this.streakBonusScore;
    window.game.state.lives = this.localClimber.alive ? 1 : 0;
    window.game.state.aliveCount = this.climbers.filter((c) => c.alive).length;
    window.game.state.starsCollected = this.localClimber.starsCollected;
    window.game.state.elapsed = Number(this.elapsed.toFixed(2));
    window.game.state.lavaY = Number(this.lavaY.toFixed(2));
    window.game.state.roomCode = this.network.roomCode;
    window.game.state.equippedHat = this.save.equippedHat;
    window.game.state.equippedGlider = this.save.equippedGlider;
    window.game.state.isGliding = this.localClimber.isGliding;
    window.game.state.gliderReady = this.localClimber.gliderId !== 'none';
    window.game.state.streak = this.localClimber.climbStreak;
    window.game.state.comboCount = this.localClimber.comboCount;
    window.game.state.comboFever = this.localClimber.comboFever;
    window.game.state.skyEvent = this.activeSkyEvent;
    window.game.state.zipRingCount = this.level.windRings.length;
    window.game.state.geyserCount = this.level.geysers.length;
    window.game.state.popUpPadCount = this.level.popUpPads.length;
    window.game.state.conveyorCount = this.level.platforms.filter((p) => p.kind === 'conveyor').length;
    window.game.state.pendulumCount = this.level.pendulums.length;
    window.game.state.shockwaveCount = this.level.shockwaves.length;
    window.game.state.mysteryCrateCount = this.level.mysteryCrates.length;
    window.game.state.rainbowGateCount = this.level.rainbowGates.length;
    window.game.state.seesawCount = this.level.platforms.filter((p) => p.kind === 'seesaw').length;
    window.game.state.superJumpTimer = Number(this.localClimber.superJumpTimer.toFixed(2));
    window.game.state.tempMagnetTimer = Number(this.localClimber.tempMagnetTimer.toFixed(2));
    window.game.state.activeEmote = this.localClimber.emoteKind;
    window.game.state.summitRush = this.summitRushActive;
    window.game.state.lavaDanger = this.lavaDangerActive;
    window.game.state.hasShieldBubble = this.localClimber.hasShieldBubble;
    window.game.state.rainbowFizzTimer = Number(this.localClimber.rainbowFizzTimer.toFixed(2));
    const todayDaily = this.mode === 'daily' ? this.currentDaily : getDailyChallenge();
    window.game.state.daily = {
      dateKey: todayDaily.dateKey,
      titleIndex: todayDaily.titleIndex,
      weather: todayDaily.weather,
      modifiers: [...todayDaily.modifiers],
      clearedToday: isDailyClearedToday(this.save.daily, todayDaily.dateKey),
      totalClears: this.save.daily.totalClears,
      streak: getEffectiveDailyStreak(this.save.daily, todayDaily.dateKey),
    };
    window.game.state.player = {
      x: Number(this.localClimber.x.toFixed(2)),
      y: Number(this.localClimber.y.toFixed(2)),
      z: Number(this.localClimber.z.toFixed(2)),
      grounded: this.localClimber.grounded,
      alive: this.localClimber.alive,
    };
    const abHud = this.computeAbilityHudState();
    window.game.state.ability = {
      id: this.localClimber.abilityId,
      unlocked: this.localClimber.abilityUnlocked,
      synergy: this.localClimber.abilitySynergy,
      ready: abHud.state === 'ready' || abHud.state === 'active',
      active: abHud.state === 'active',
      cooldownRatio: Number(abHud.fill.toFixed(2)),
    };
  }
}

new CloudClimbGame();
