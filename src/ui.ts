import {
  DAILY_EXCLUSIVE_HATS,
  DailyModifierId,
  getMissionStageDef,
  GliderId,
  GLIDERS,
  HatId,
  HATS,
  LEVELS_PER_ARENA,
  RoomParticipant,
  SaveData,
  SKINS,
  TOTAL_MISSION_LEVELS,
} from './types';
import { ARENAS, getArenaTheme } from './arenas';
import {
  DailyChallengeDef,
  getDailyChallenge,
  getDailyModifierDef,
  getEffectiveDailyStreak,
  getLocalDateKey,
  isDailyClearedToday,
} from './daily';
import {
  getArenaStars,
  getEffectiveUnlockedStage,
  getProgressStars,
  getTotalStars,
  isAbilityUnlocked,
  isGliderUnlocked,
  isHatUnlocked,
  isSkinUnlocked,
} from './platform';
import {
  getAbilityDesc,
  getAbilityName,
  getArenaName,
  getDailyChallengeTitle,
  getGliderDesc,
  getGliderName,
  getHatDesc,
  getHatName,
  getLanguageModalTitle,
  getMissionGoalText,
  getModifierDesc,
  getModifierName,
  getSkinName,
  getWeatherName,
  LanguageCode,
  LANGUAGES,
  t,
} from './i18n';

export interface UICallbacks {
  onNicknameChange: (name: string) => void;
  onSelectSkin: (skinId: number) => void;
  onSelectHat: (hatId: HatId) => void;
  onSelectGlider: (gliderId: GliderId) => void;
  onSelectLanguage: (lang: LanguageCode) => void;
  onSelectMission: (stageId: number) => void;
  onPlayDaily: () => void;
  onQuickPlay: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onStartRoomMatch: () => void;
  onLeaveRoom: () => void;
  onQuickRestart: () => void;
  onReturnToTitle: () => void;
  onToggleMute: () => void;
  onTriggerEmote: () => void;
  onClickSound: () => void;
}

export class UIController {
  private cb: UICallbacks;
  private lang: LanguageCode = 'en';
  private selectedArenaIndex = 0;
  private activeShopTab: 'climbers' | 'hats' | 'gliders' = 'climbers';
  private lastSave: SaveData | null = null;

  private titleScreen = document.getElementById('title-screen')!;
  private hud = document.getElementById('hud')!;
  private screenPulse = document.getElementById('screen-pulse')!;
  private lavaDangerVignette = document.getElementById('lava-danger-vignette')!;
  private summitRushVignette = document.getElementById('summit-rush-vignette')!;
  private centerBanner = document.getElementById('center-banner')!;

  private nicknameInput = document.getElementById('nickname-input') as HTMLInputElement;
  private skinPreviewDot = document.getElementById('skin-preview-dot')!;
  private skinOpenLabel = document.getElementById('skin-open-label')!;
  private hatPreviewIcon = document.getElementById('hat-preview-icon')!;
  private hatOpenLabel = document.getElementById('hat-open-label')!;
  private gliderPreviewIcon = document.getElementById('glider-preview-icon')!;
  private gliderOpenLabel = document.getElementById('glider-open-label')!;
  private titleStarsChip = document.getElementById('title-stars-chip')!;
  private titleAbilityChip = document.getElementById('title-ability-chip')!;
  private titleEmoteBtn = document.getElementById('title-emote-btn')!;
  private titleMuteBtn = document.getElementById('title-mute-btn')!;
  private hudEmoteBtn = document.getElementById('hud-emote-btn')!;
  private hudMuteBtn = document.getElementById('hud-mute-btn')!;
  private hudRestartBtn = document.getElementById('hud-restart-btn')!;
  private hudMenuBtn = document.getElementById('hud-menu-btn')!;
  private resultEmoteBtn = document.getElementById('result-emote-btn')!;

  private langToggleBtn = document.getElementById('lang-toggle-btn')!;
  private langCurrentCode = document.getElementById('lang-current-code')!;
  private langModal = document.getElementById('lang-modal')!;
  private langModalTitle = document.getElementById('lang-modal-title')!;
  private langMenu = document.getElementById('lang-menu')!;

  private titleLine1 = document.getElementById('title-line-1')!;
  private titleLine2 = document.getElementById('title-line-2')!;
  private btnMissionMode = document.getElementById('btn-mission-mode')!;
  private btnDailyMode = document.getElementById('btn-daily-mode')!;
  private dailyBtnLabel = document.getElementById('daily-btn-label')!;
  private dailyBtnBadge = document.getElementById('daily-btn-badge')!;
  private btnMultiplayerMode = document.getElementById('btn-multiplayer-mode')!;

  private dailyModal = document.getElementById('daily-modal')!;
  private dailyModalTitle = document.getElementById('daily-modal-title')!;
  private dailyHeroCard = document.getElementById('daily-hero-card')!;
  private dailyDatePill = document.getElementById('daily-date-pill')!;
  private dailyStatusPill = document.getElementById('daily-status-pill')!;
  private dailyChallengeTitle = document.getElementById('daily-challenge-title')!;
  private dailyHeroMeta = document.getElementById('daily-hero-meta')!;
  private dailyStatsRow = document.getElementById('daily-stats-row')!;
  private dailyModsLabel = document.getElementById('daily-mods-label')!;
  private dailyModsGrid = document.getElementById('daily-mods-grid')!;
  private dailyRewardsLabel = document.getElementById('daily-rewards-label')!;
  private dailyRewardsGrid = document.getElementById('daily-rewards-grid')!;
  private dailyPlayBtn = document.getElementById('daily-play-btn')!;
  private dailyHatsBtn = document.getElementById('daily-hats-btn')!;
  private hudDailyModifiers = document.getElementById('hud-daily-modifiers')!;

  private skinModal = document.getElementById('skin-modal')!;
  private skinModalTitle = document.getElementById('skin-modal-title')!;
  private skinStarsSummary = document.getElementById('skin-stars-summary')!;
  private tabClimbersBtn = document.getElementById('tab-climbers-btn')!;
  private tabHatsBtn = document.getElementById('tab-hats-btn')!;
  private tabGlidersBtn = document.getElementById('tab-gliders-btn')!;
  private skinGrid = document.getElementById('skin-grid')!;
  private hatGrid = document.getElementById('hat-grid')!;
  private gliderGrid = document.getElementById('glider-grid')!;
  private missionModal = document.getElementById('mission-modal')!;
  private missionModalTitle = document.getElementById('mission-modal-title')!;
  private missionStarsSummary = document.getElementById('mission-stars-summary')!;
  private arenaTabs = document.getElementById('arena-tabs')!;
  private arenaBanner = document.getElementById('arena-banner')!;
  private stageList = document.getElementById('stage-list')!;
  private mpModal = document.getElementById('mp-modal')!;
  private mpModalTitle = document.getElementById('mp-modal-title')!;
  private mpChoiceView = document.getElementById('mp-choice-view')!;
  private mpRoomView = document.getElementById('mp-room-view')!;
  private mpQuickTitle = document.getElementById('mp-quick-title')!;
  private mpQuickBtn = document.getElementById('mp-quick-btn')!;
  private mpCreateTitle = document.getElementById('mp-create-title')!;
  private mpCreateBtn = document.getElementById('mp-create-btn')!;
  private mpJoinTitle = document.getElementById('mp-join-title')!;
  private mpJoinInput = document.getElementById('mp-join-input') as HTMLInputElement;
  private mpJoinBtn = document.getElementById('mp-join-btn')!;
  private roomCodeLabel = document.getElementById('room-code-label')!;
  private roomCodeDisplay = document.getElementById('room-code-display')!;
  private mpCopyBtn = document.getElementById('mp-copy-btn')!;
  private mpStartBtn = document.getElementById('mp-start-btn')!;
  private mpLeaveRoomBtn = document.getElementById('mp-leave-room-btn')!;
  private rosterCount = document.getElementById('roster-count')!;
  private rosterGrid = document.getElementById('roster-grid')!;

  private hudModeBadge = document.getElementById('hud-mode-badge')!;
  private hudSecondary = document.getElementById('hud-secondary')!;
  private hudObjective = document.getElementById('hud-objective')!;
  private dashLabel = document.getElementById('dash-label')!;
  private dashBarFill = document.getElementById('dash-bar-fill')!;
  private abilityBadge = document.getElementById('ability-badge')!;
  private abilityBadgeIcon = document.getElementById('ability-badge-icon')!;
  private abilityBadgeName = document.getElementById('ability-badge-name')!;
  private abilityBadgeStatus = document.getElementById('ability-badge-status')!;
  private abilityBarFill = document.getElementById('ability-bar-fill')!;
  private gliderBadge = document.getElementById('glider-badge')!;
  private gliderBadgeIcon = document.getElementById('glider-badge-icon')!;
  private gliderBadgeName = document.getElementById('glider-badge-name')!;
  private gliderBadgeStatus = document.getElementById('glider-badge-status')!;
  private hudShieldPill = document.getElementById('hud-shield-pill')!;
  private hudFizzPill = document.getElementById('hud-fizz-pill')!;
  private hudFeverPill = document.getElementById('hud-fever-pill')!;
  private hudSuperJumpPill = document.getElementById('hud-superjump-pill')!;
  private hudMagnetPill = document.getElementById('hud-magnet-pill')!;
  private touchDashBtn = document.getElementById('touch-dash-btn')!;
  private touchJumpBtn = document.getElementById('touch-jump-btn')!;
  private touchEmoteBtn = document.getElementById('touch-emote-btn')!;

  private resultModal = document.getElementById('result-modal')!;
  private resultTitle = document.getElementById('result-title')!;
  private resultSubtitle = document.getElementById('result-subtitle')!;
  private resultStars = document.getElementById('result-stars')!;
  private resultPodium = document.getElementById('result-podium')!;
  private resultActions = document.getElementById('result-actions')!;

  private fallbackTouch = document.getElementById('fallback-touch')!;
  private pulseTimeout: number | null = null;
  private bannerTimeout: number | null = null;
  private copyTimeout: number | null = null;

  constructor(cb: UICallbacks) {
    this.cb = cb;
    this.renderLanguageMenu();
    this.bindEvents();
  }

  private renderLanguageMenu(): void {
    this.langMenu.innerHTML = '';
    for (const meta of LANGUAGES) {
      const isSelected = meta.code === this.lang;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'option';
      btn.setAttribute('aria-selected', String(isSelected));
      btn.className = `lang-option${isSelected ? ' active' : ''}`;
      btn.innerHTML = `<span class="lang-option-name">${meta.nativeName}</span><span class="lang-code-pill">${meta.short}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onClickSound();
        this.closeLangMenu();
        if (meta.code !== this.lang) {
          this.cb.onSelectLanguage(meta.code);
        }
      });
      this.langMenu.appendChild(btn);
    }
  }

  private openLangMenu(): void {
    this.langModal.classList.remove('hidden');
    this.langToggleBtn.setAttribute('aria-expanded', 'true');
    const activeOpt = this.langMenu.querySelector('.lang-option.active') as HTMLElement | null;
    if (activeOpt) {
      activeOpt.scrollIntoView({ block: 'nearest' });
    }
  }

  private closeLangMenu(): void {
    this.langModal.classList.add('hidden');
    this.langToggleBtn.setAttribute('aria-expanded', 'false');
  }

  private bindEvents(): void {
    this.nicknameInput.addEventListener('input', () => {
      const val = this.nicknameInput.value.trim().slice(0, 14);
      if (val.length > 0) this.cb.onNicknameChange(val);
    });

    this.langToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onClickSound();
      if (this.langModal.classList.contains('hidden')) {
        this.openLangMenu();
      } else {
        this.closeLangMenu();
      }
    });

    document.getElementById('lang-close-btn')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeLangMenu();
    });

    this.langModal.addEventListener('click', (e) => {
      if (e.target === this.langModal) {
        this.cb.onClickSound();
        this.closeLangMenu();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!this.langModal.classList.contains('hidden')) {
          this.closeLangMenu();
        } else if (!this.dailyModal.classList.contains('hidden')) {
          this.dailyModal.classList.add('hidden');
        } else if (!this.skinModal.classList.contains('hidden')) {
          this.skinModal.classList.add('hidden');
        } else if (!this.missionModal.classList.contains('hidden')) {
          this.missionModal.classList.add('hidden');
        } else if (!this.mpModal.classList.contains('hidden')) {
          this.cb.onLeaveRoom();
          this.mpModal.classList.add('hidden');
        }
      }
    });

    this.btnDailyMode.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeLangMenu();
      if (this.lastSave) {
        this.renderDailyModal(this.lastSave);
      }
      this.dailyModal.classList.remove('hidden');
    });
    document.getElementById('daily-close-btn')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.dailyModal.classList.add('hidden');
    });
    this.dailyModal.addEventListener('click', (e) => {
      if (e.target === this.dailyModal) {
        this.cb.onClickSound();
        this.dailyModal.classList.add('hidden');
      }
    });
    this.dailyPlayBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.dailyModal.classList.add('hidden');
      this.cb.onPlayDaily();
    });
    this.dailyHatsBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.dailyModal.classList.add('hidden');
      this.setShopTab('hats');
      this.skinModal.classList.remove('hidden');
    });

    document.getElementById('skin-open-btn')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeLangMenu();
      this.setShopTab('climbers');
      this.skinModal.classList.remove('hidden');
    });
    document.getElementById('hat-open-btn')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeLangMenu();
      this.setShopTab('hats');
      this.skinModal.classList.remove('hidden');
    });
    document.getElementById('glider-open-btn')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeLangMenu();
      this.setShopTab('gliders');
      this.skinModal.classList.remove('hidden');
    });
    document.getElementById('skin-close-btn')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.skinModal.classList.add('hidden');
    });
    this.skinModal.addEventListener('click', (e) => {
      if (e.target === this.skinModal) {
        this.cb.onClickSound();
        this.skinModal.classList.add('hidden');
      }
    });
    this.tabClimbersBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.setShopTab('climbers');
    });
    this.tabHatsBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.setShopTab('hats');
    });
    this.tabGlidersBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.setShopTab('gliders');
    });

    this.btnMissionMode.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeLangMenu();
      if (this.lastSave) {
        this.selectedArenaIndex = Math.min(
          ARENAS.length - 1,
          Math.floor((Math.max(1, this.lastSave.unlockedStage) - 1) / LEVELS_PER_ARENA),
        );
        this.renderStages(this.lastSave);
      }
      this.missionModal.classList.remove('hidden');
    });
    document.getElementById('mission-close-btn')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.missionModal.classList.add('hidden');
    });
    this.missionModal.addEventListener('click', (e) => {
      if (e.target === this.missionModal) {
        this.cb.onClickSound();
        this.missionModal.classList.add('hidden');
      }
    });

    this.btnMultiplayerMode.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeLangMenu();
      this.mpChoiceView.classList.remove('hidden');
      this.mpRoomView.classList.add('hidden');
      this.mpModal.classList.remove('hidden');
    });
    document.getElementById('mp-close-btn')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onLeaveRoom();
      this.mpModal.classList.add('hidden');
    });
    this.mpModal.addEventListener('click', (e) => {
      if (e.target === this.mpModal) {
        this.cb.onClickSound();
        this.cb.onLeaveRoom();
        this.mpModal.classList.add('hidden');
      }
    });

    this.mpQuickBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.mpModal.classList.add('hidden');
      this.cb.onQuickPlay();
    });

    this.mpCreateBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onCreateRoom();
    });

    this.mpJoinBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onJoinRoom(this.mpJoinInput.value || 'CLIMB');
    });

    this.mpCopyBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      const code = this.roomCodeDisplay.textContent || '';
      if (navigator.clipboard && code) {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      this.mpCopyBtn.textContent = t(this.lang, 'copied');
      if (this.copyTimeout !== null) window.clearTimeout(this.copyTimeout);
      this.copyTimeout = window.setTimeout(() => {
        this.mpCopyBtn.textContent = t(this.lang, 'copyCode');
        this.copyTimeout = null;
      }, 1200);
    });

    this.mpStartBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.mpModal.classList.add('hidden');
      this.cb.onStartRoomMatch();
    });

    this.mpLeaveRoomBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onLeaveRoom();
      this.mpRoomView.classList.add('hidden');
      this.mpChoiceView.classList.remove('hidden');
    });

    this.titleEmoteBtn.addEventListener('click', () => this.cb.onTriggerEmote());
    this.hudEmoteBtn.addEventListener('click', () => this.cb.onTriggerEmote());
    this.resultEmoteBtn.addEventListener('click', () => this.cb.onTriggerEmote());
    this.touchEmoteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onTriggerEmote();
    });

    this.titleMuteBtn.addEventListener('click', () => this.cb.onToggleMute());
    this.hudMuteBtn.addEventListener('click', () => this.cb.onToggleMute());

    this.hudRestartBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onQuickRestart();
    });

    this.hudMenuBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onReturnToTitle();
    });
  }

  public setShopTab(tab: 'climbers' | 'hats' | 'gliders'): void {
    this.activeShopTab = tab;
    const isClimbers = tab === 'climbers';
    const isHats = tab === 'hats';
    const isGliders = tab === 'gliders';
    this.tabClimbersBtn.classList.toggle('active', isClimbers);
    this.tabClimbersBtn.setAttribute('aria-selected', String(isClimbers));
    this.tabHatsBtn.classList.toggle('active', isHats);
    this.tabHatsBtn.setAttribute('aria-selected', String(isHats));
    this.tabGlidersBtn.classList.toggle('active', isGliders);
    this.tabGlidersBtn.setAttribute('aria-selected', String(isGliders));
    this.skinGrid.classList.toggle('hidden', !isClimbers);
    this.hatGrid.classList.toggle('hidden', !isHats);
    this.gliderGrid.classList.toggle('hidden', !isGliders);
    this.skinModalTitle.textContent = isGliders
      ? t(this.lang, 'gliderShopTitle')
      : isHats
        ? t(this.lang, 'hatShopTitle')
        : t(this.lang, 'chooseClimber');
  }

  public applyLanguage(lang: LanguageCode): void {
    this.lang = lang;
    document.documentElement.lang = lang;
    const meta = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];
    document.documentElement.dir = meta.rtl ? 'rtl' : 'ltr';
    this.langCurrentCode.textContent = meta.short;
    this.renderLanguageMenu();

    // Title Screen
    this.titleLine1.textContent = t(lang, 'titleLine1');
    this.titleLine2.textContent = t(lang, 'titleLine2');
    this.nicknameInput.placeholder = t(lang, 'nicknamePlaceholder');
    this.skinOpenLabel.textContent = t(lang, 'skinsBtn');
    this.hatOpenLabel.textContent = t(lang, 'hatsBtn');
    this.gliderOpenLabel.textContent = t(lang, 'glidersBtn');
    this.btnMissionMode.textContent = t(lang, 'missionModeBtn');
    this.dailyBtnLabel.textContent = t(lang, 'dailyBtn');
    this.btnMultiplayerMode.textContent = t(lang, 'multiplayerBtn');

    // Modals
    this.langModalTitle.textContent = getLanguageModalTitle(lang);
    this.dailyModalTitle.textContent = t(lang, 'dailyModalTitle');
    this.dailyModsLabel.textContent = t(lang, 'dailyModifiersTitle');
    this.dailyRewardsLabel.textContent = t(lang, 'dailyRewardsTitle');
    this.dailyHatsBtn.textContent = t(lang, 'dailyViewHatsBtn');
    this.tabClimbersBtn.textContent = `🧑 ${t(lang, 'tabClimbers')}`;
    this.tabHatsBtn.textContent = `🎩 ${t(lang, 'tabHatShop')}`;
    this.tabGlidersBtn.textContent = `🪽 ${t(lang, 'tabGliders')}`;
    this.skinModalTitle.textContent =
      this.activeShopTab === 'gliders'
        ? t(lang, 'gliderShopTitle')
        : this.activeShopTab === 'hats'
          ? t(lang, 'hatShopTitle')
          : t(lang, 'chooseClimber');
    this.missionModalTitle.textContent = t(lang, 'missionModalTitle');
    this.mpModalTitle.textContent = t(lang, 'mpModalTitle');
    this.mpQuickTitle.textContent = t(lang, 'quickPlay');
    this.mpQuickBtn.textContent = t(lang, 'playNow');
    this.mpCreateTitle.textContent = t(lang, 'createRoom');
    this.mpCreateBtn.textContent = t(lang, 'create');
    this.mpJoinTitle.textContent = t(lang, 'joinCode');
    this.mpJoinBtn.textContent = t(lang, 'join');
    this.roomCodeLabel.textContent = t(lang, 'roomCodeLabel');
    this.mpCopyBtn.textContent = t(lang, 'copyCode');
    this.mpStartBtn.textContent = t(lang, 'startMatch');
    this.mpLeaveRoomBtn.textContent = t(lang, 'backBtn');

    // HUD & Touch
    this.dashLabel.textContent = t(lang, 'dashLabel');
    this.gliderBadgeName.textContent = t(lang, 'hudGlider');
    const emoteLabel = t(lang, 'emoteBtnTitle');
    this.titleEmoteBtn.title = emoteLabel;
    this.titleEmoteBtn.setAttribute('aria-label', emoteLabel);
    this.hudEmoteBtn.title = emoteLabel;
    this.hudEmoteBtn.setAttribute('aria-label', emoteLabel);
    this.resultEmoteBtn.title = emoteLabel;
    this.resultEmoteBtn.setAttribute('aria-label', emoteLabel);
    this.touchEmoteBtn.title = emoteLabel;
    this.touchEmoteBtn.setAttribute('aria-label', emoteLabel);
    this.hudRestartBtn.title = t(lang, 'restartTitle');
    this.hudRestartBtn.setAttribute('aria-label', t(lang, 'restartTitle'));
    this.hudMuteBtn.title = t(lang, 'muteTitle');
    this.hudMuteBtn.setAttribute('aria-label', t(lang, 'muteTitle'));
    this.titleMuteBtn.title = t(lang, 'muteTitle');
    this.titleMuteBtn.setAttribute('aria-label', t(lang, 'muteTitle'));
    this.hudMenuBtn.title = t(lang, 'menuTitle');
    this.hudMenuBtn.setAttribute('aria-label', t(lang, 'menuTitle'));
    this.touchDashBtn.textContent = t(lang, 'touchDash');
    this.touchJumpBtn.textContent = t(lang, 'touchJump');
  }

  public syncSaveUI(save: SaveData): void {
    this.lastSave = save;
    this.applyLanguage(save.language);
    this.nicknameInput.value = save.nickname;
    const skin = SKINS[save.selectedSkin] ?? SKINS[0];
    this.skinPreviewDot.style.background = skin.bodyColor;
    const equippedHatDef = HATS.find((h) => h.id === save.equippedHat);
    this.hatPreviewIcon.textContent =
      equippedHatDef && equippedHatDef.id !== 'none' ? equippedHatDef.icon : '🎩';
    const equippedGliderDef = GLIDERS.find((g) => g.id === save.equippedGlider);
    this.gliderPreviewIcon.textContent =
      equippedGliderDef && equippedGliderDef.id !== 'none' ? equippedGliderDef.icon : '🪽';
    const progressStars = getProgressStars(save);
    const totalMissionStars = getTotalStars(save);
    this.titleStarsChip.textContent = `★ ${progressStars}`;
    const abUnlocked = isAbilityUnlocked(save, skin.id);
    const abName = getAbilityName(this.lang, skin.id);
    this.titleAbilityChip.textContent = abUnlocked
      ? `${skin.abilityIcon} ${abName}`
      : `🔒 ${abName} · ${t(this.lang, 'levelShort', { id: skin.abilityUnlockStage })}`;
    this.titleAbilityChip.title = abUnlocked
      ? `${abName} — ${getAbilityDesc(this.lang, skin.id)}`
      : `${abName} · ${t(this.lang, 'unlockStage', { stage: skin.abilityUnlockStage })}`;
    this.titleAbilityChip.classList.toggle('locked', !abUnlocked);
    this.skinStarsSummary.textContent = `★ ${progressStars} · ${t(this.lang, 'stageBadge', { id: getEffectiveUnlockedStage(save) })}`;
    this.missionStarsSummary.textContent = `★ ${totalMissionStars} / ${TOTAL_MISSION_LEVELS * 3}`;
    this.updateMuteIcons(save.muted);
    this.renderDailyModal(save);
    this.renderSkins(save);
    this.renderHats(save);
    this.renderGliders(save);
    this.renderStages(save);
  }

  public updateMuteIcons(muted: boolean): void {
    const icon = muted ? '🔇' : '🔊';
    this.titleMuteBtn.textContent = icon;
    this.hudMuteBtn.textContent = icon;
  }

  public renderSkins(save: SaveData): void {
    this.skinGrid.innerHTML = '';
    const totalScore = getProgressStars(save);
    for (const skin of SKINS) {
      const unlocked = isSkinUnlocked(save, skin.id);
      const abilityUnlocked = isAbilityUnlocked(save, skin.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `skin-card${save.selectedSkin === skin.id ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      const badgeText = unlocked
        ? save.selectedSkin === skin.id
          ? t(this.lang, 'equipped')
          : t(this.lang, 'ready')
        : `🔒 ★ ${totalScore}/${skin.unlockStars}`;
      const abName = getAbilityName(this.lang, skin.id);
      const unlockStageLabel = t(this.lang, 'unlockStage', { stage: skin.abilityUnlockStage });
      const abChipText = abilityUnlocked
        ? `${skin.abilityIcon} ${abName}`
        : `🔒 ${skin.abilityIcon} ${abName}`;
      const abUnlockHtml = abilityUnlocked
        ? ''
        : `<div class="skin-ability-unlock">${unlockStageLabel}</div>`;
      card.title = abilityUnlocked
        ? `${getSkinName(this.lang, skin.id)} — ${abName}: ${getAbilityDesc(this.lang, skin.id)}`
        : `${getSkinName(this.lang, skin.id)} — ${abName} (${unlockStageLabel})`;
      card.innerHTML = `
        <div class="skin-swatch" style="background:${skin.bodyColor};box-shadow:inset 0 5px 0 rgba(255,255,255,0.42),inset 0 -7px 0 rgba(0,0,0,0.2),0 0 0 3px ${skin.abilityAccent}44,0 4px 10px rgba(30,41,66,0.18)">${skin.icon}</div>
        <div class="skin-name">${getSkinName(this.lang, skin.id)}</div>
        <div class="skin-ability-chip${abilityUnlocked ? '' : ' ability-locked'}" style="border-color:${abilityUnlocked ? skin.abilityAccent : 'rgba(30,41,66,0.22)'}">${abChipText}</div>
        ${abUnlockHtml}
        <div class="skin-ability-desc">${getAbilityDesc(this.lang, skin.id)}</div>
        <div class="skin-badge">${badgeText}</div>
      `;
      if (unlocked) {
        card.addEventListener('click', () => {
          this.cb.onClickSound();
          this.cb.onSelectSkin(skin.id);
        });
      }
      this.skinGrid.appendChild(card);
    }
  }

  public renderDailyModal(save: SaveData, challenge: DailyChallengeDef = getDailyChallenge()): void {
    const todayKey = challenge.dateKey;
    const clearedToday = isDailyClearedToday(save.daily, todayKey);
    const streak = getEffectiveDailyStreak(save.daily, todayKey);
    const totalClears = save.daily.totalClears;
    const bestTime = save.daily.bestTimeByDate?.[todayKey];

    // Title screen button badge
    this.dailyBtnBadge.classList.toggle('is-cleared', clearedToday);
    if (clearedToday) {
      this.dailyBtnBadge.textContent = streak > 0 ? `✓ 🔥${streak}` : '✓';
    } else if (streak > 0) {
      this.dailyBtnBadge.textContent = `🔥${streak}`;
    } else {
      this.dailyBtnBadge.textContent = '✨';
    }

    // Weather-themed hero card
    this.dailyHeroCard.className = `daily-hero-card weather-${challenge.weather}`;
    this.dailyDatePill.textContent = `📅 ${todayKey}`;
    this.dailyStatusPill.className = `daily-status-pill${clearedToday ? ' cleared' : ''}`;
    this.dailyStatusPill.textContent = clearedToday
      ? t(this.lang, 'dailyClearedBadge')
      : t(this.lang, 'dailyReadyBadge');
    this.dailyChallengeTitle.textContent = getDailyChallengeTitle(this.lang, challenge.titleIndex);

    const arena = getArenaTheme(challenge.arenaId);
    const weatherIcon =
      challenge.weather === 'stormy_rain'
        ? '⛈️'
        : challenge.weather === 'starry_night'
          ? '🌌'
          : '🌅';
    this.dailyHeroMeta.innerHTML = `
      <span class="daily-env-chip">${weatherIcon} ${getWeatherName(this.lang, challenge.weather)}</span>
      <span class="daily-env-chip">${arena.icon} ${getArenaName(this.lang, arena.index)}</span>
    `;

    // Streak, Total Clears, Best Time stats
    this.dailyStatsRow.innerHTML = `
      <div class="daily-stat-box">
        <div class="daily-stat-val">🔥 ${streak}</div>
        <div class="daily-stat-label">${t(this.lang, 'dailyStreakLabel')}</div>
      </div>
      <div class="daily-stat-box">
        <div class="daily-stat-val">🏆 ${totalClears}</div>
        <div class="daily-stat-label">${t(this.lang, 'dailyClearsLabel')}</div>
      </div>
      <div class="daily-stat-box">
        <div class="daily-stat-val">${bestTime !== undefined ? `⏱ ${bestTime.toFixed(1)}s` : '—'}</div>
        <div class="daily-stat-label">${t(this.lang, 'dailyBestTimeLabel')}</div>
      </div>
    `;

    // Active modifiers grid
    this.dailyModsGrid.className = `daily-mods-grid${challenge.modifiers.length === 1 ? ' single-mod' : ''}`;
    this.dailyModsGrid.innerHTML = '';
    for (const modId of challenge.modifiers) {
      const def = getDailyModifierDef(modId);
      const card = document.createElement('div');
      card.className = 'daily-mod-card';
      card.style.background = def.bgGradient;
      card.innerHTML = `
        <div class="daily-mod-icon">${def.icon}</div>
        <div>
          <div class="daily-mod-name">${getModifierName(this.lang, modId)}</div>
          <div class="daily-mod-desc">${getModifierDesc(this.lang, modId)}</div>
        </div>
      `;
      this.dailyModsGrid.appendChild(card);
    }

    // Exclusive Daily Hat Rewards progress strip
    this.dailyRewardsGrid.innerHTML = '';
    for (const hat of DAILY_EXCLUSIVE_HATS) {
      const req = hat.unlockDailyClears ?? 1;
      const unlocked = isHatUnlocked(save, hat.id);
      const item = document.createElement('div');
      item.className = `daily-reward-card${unlocked ? ' unlocked' : ''}`;
      item.innerHTML = `
        <div class="daily-reward-icon" style="background:${hat.swatchBg}">${hat.icon}</div>
        <div class="daily-reward-name">${getHatName(this.lang, hat.id)}</div>
        <div class="daily-reward-req">${unlocked ? '✓' : `${Math.min(totalClears, req)}/${req}`}</div>
      `;
      this.dailyRewardsGrid.appendChild(item);
    }

    this.dailyPlayBtn.textContent = clearedToday
      ? t(this.lang, 'dailyReplayBtn')
      : t(this.lang, 'dailyPlayBtn');
  }

  public renderHats(save: SaveData): void {
    this.hatGrid.innerHTML = '';
    const totalScore = getProgressStars(save);
    const dailyClears = save.daily?.totalClears ?? 0;
    for (const hat of HATS) {
      const unlocked = isHatUnlocked(save, hat.id);
      const isEquipped = save.equippedHat === hat.id;
      const isDaily = Boolean(hat.dailyExclusive);
      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.hatId = hat.id;
      card.className = `skin-card${isDaily ? ' daily-exclusive' : ''}${isEquipped ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      const hatName = getHatName(this.lang, hat.id);
      const hatDesc = getHatDesc(this.lang, hat.id);
      let lockText = `🔒 ★ ${totalScore}/${hat.unlockStars}`;
      if (isDaily && typeof hat.unlockDailyClears === 'number') {
        const cur = Math.min(dailyClears, hat.unlockDailyClears);
        lockText =
          hat.unlockDailyClears === 1
            ? `🔒 ${t(this.lang, 'dailyUnlockReqOne', { cur })}`
            : `🔒 ${t(this.lang, 'dailyUnlockReq', { cur, req: hat.unlockDailyClears })}`;
      }
      const badgeText = unlocked
        ? isEquipped
          ? t(this.lang, 'equipped')
          : t(this.lang, 'hatEquip')
        : lockText;
      const exclusiveTagHtml = isDaily
        ? `<div class="daily-exclusive-tag">${t(this.lang, 'dailyExclusiveBadge')}</div>`
        : '';
      card.title = `${hatName} — ${hatDesc}`;
      card.innerHTML = `
        <div class="skin-swatch" style="background:${hat.swatchBg};box-shadow:inset 0 5px 0 rgba(255,255,255,0.45),inset 0 -7px 0 rgba(0,0,0,0.16),0 0 0 3px ${hat.accentColor}44,0 4px 10px rgba(30,41,66,0.18)">${hat.icon}</div>
        ${exclusiveTagHtml}
        <div class="skin-name">${hatName}</div>
        <div class="hat-desc">${hatDesc}</div>
        <div class="skin-badge">${badgeText}</div>
      `;
      if (unlocked) {
        card.addEventListener('click', () => {
          this.cb.onClickSound();
          this.cb.onSelectHat(hat.id);
        });
      }
      this.hatGrid.appendChild(card);
    }
  }

  public renderGliders(save: SaveData): void {
    this.gliderGrid.innerHTML = '';
    const totalScore = getProgressStars(save);
    for (const glider of GLIDERS) {
      const unlocked = isGliderUnlocked(save, glider.id);
      const isEquipped = save.equippedGlider === glider.id;
      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.gliderId = glider.id;
      card.className = `skin-card${isEquipped ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      const gName = getGliderName(this.lang, glider.id);
      const gDesc = getGliderDesc(this.lang, glider.id);
      const lockLabel = glider.unlockStage
        ? `🔒 ${t(this.lang, 'gliderUnlockOr', { stars: glider.unlockStars, stage: glider.unlockStage })}`
        : `🔒 ★ ${totalScore}/${glider.unlockStars}`;
      const badgeText = unlocked
        ? isEquipped
          ? t(this.lang, 'equipped')
          : t(this.lang, 'gliderEquip')
        : lockLabel;
      card.title = `${gName} — ${gDesc}`;
      card.innerHTML = `
        <div class="skin-swatch" style="background:${glider.swatchBg};box-shadow:inset 0 5px 0 rgba(255,255,255,0.45),inset 0 -7px 0 rgba(0,0,0,0.16),0 0 0 3px ${glider.accentColor}44,0 4px 10px rgba(30,41,66,0.18)">${glider.icon}</div>
        <div class="skin-name">${gName}</div>
        <div class="hat-desc">${gDesc}</div>
        <div class="skin-badge">${badgeText}</div>
      `;
      if (unlocked) {
        card.addEventListener('click', () => {
          this.cb.onClickSound();
          this.cb.onSelectGlider(glider.id);
        });
      }
      this.gliderGrid.appendChild(card);
    }
  }

  public renderStages(save: SaveData): void {
    const effectiveUnlockedStage = getEffectiveUnlockedStage(save);
    // 1. Render 5 Arena Chapter Tabs (20 levels each: 1-20, 21-40, 41-60, 61-80, 81-100)
    this.arenaTabs.innerHTML = '';
    for (const arena of ARENAS) {
      const isSelected = arena.index === this.selectedArenaIndex;
      const arenaUnlocked = effectiveUnlockedStage >= arena.levelStart;
      const earned = getArenaStars(save, arena.levelStart, arena.levelEnd);
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `arena-tab${isSelected ? ' active' : ''}${arenaUnlocked ? '' : ' chapter-locked'}`;
      tab.style.background = isSelected ? arena.tabBgActive : arena.tabBg;
      tab.innerHTML = `
        <span class="arena-tab-icon">${arena.icon}</span>
        <span class="arena-tab-range">${arena.levelStart}–${arena.levelEnd}</span>
        <span class="arena-tab-stars">${arenaUnlocked ? `★${earned}` : '🔒'}</span>
      `;
      tab.title = getArenaName(this.lang, arena.index);
      tab.addEventListener('click', () => {
        this.cb.onClickSound();
        this.selectedArenaIndex = arena.index;
        this.renderStages(save);
      });
      this.arenaTabs.appendChild(tab);
    }

    // 2. Render Selected Arena Banner + Quick Play Next Level CTA
    const activeArena = ARENAS[this.selectedArenaIndex] ?? ARENAS[0];
    const arenaTitle = getArenaName(this.lang, activeArena.index);
    const rangeLabel = t(this.lang, 'arenaProgress', {
      start: activeArena.levelStart,
      end: activeArena.levelEnd,
    });
    const arenaStars = getArenaStars(save, activeArena.levelStart, activeArena.levelEnd);
    const nextLv = Math.max(1, Math.min(TOTAL_MISSION_LEVELS, effectiveUnlockedStage));

    this.arenaBanner.style.background = activeArena.tabBg;
    this.arenaBanner.style.borderColor = activeArena.accentHex;
    this.arenaBanner.innerHTML = `
      <div class="arena-banner-left">
        <span class="arena-banner-icon">${activeArena.icon}</span>
        <div>
          <div class="arena-banner-title">${arenaTitle}</div>
          <div class="arena-banner-sub">${rangeLabel} · ★ ${arenaStars} / 60</div>
        </div>
      </div>
      <button id="arena-play-next-btn" type="button" class="vec-btn btn-mint arena-play-next-btn">${t(this.lang, 'playNextBtn', { id: nextLv })}</button>
    `;
    const playNextBtn = this.arenaBanner.querySelector('#arena-play-next-btn');
    if (playNextBtn) {
      playNextBtn.addEventListener('click', () => {
        this.cb.onClickSound();
        this.missionModal.classList.add('hidden');
        this.cb.onSelectMission(nextLv);
      });
    }

    // 3. Render 20 Level Tiles for this Arena Chapter
    this.stageList.innerHTML = '';
    for (let lv = activeArena.levelStart; lv <= activeArena.levelEnd; lv++) {
      const def = getMissionStageDef(lv);
      const unlocked = lv <= effectiveUnlockedStage;
      const isNext = lv === effectiveUnlockedStage;
      const best = save.stageStars[lv] ?? 0;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `level-tile${unlocked ? '' : ' locked'}${isNext ? ' is-next' : ''}${def.isBossLevel ? ' is-boss' : ''}`;
      const goalText = getMissionGoalText(this.lang, def.objectiveType, def.timeLimit, def.targetStars);
      const unlockSkin = SKINS.find((s) => s.abilityUnlockStage === lv);
      const milestoneTip = unlockSkin
        ? ` · ${unlockSkin.abilityIcon} ${getAbilityName(this.lang, unlockSkin.id)}`
        : '';
      tile.title = `${t(this.lang, 'stageBadge', { id: lv })} · ${goalText}${milestoneTip}`;

      const starsHtml = unlocked
        ? '★'.repeat(best) + '☆'.repeat(3 - best)
        : '🔒';
      tile.innerHTML = `
        <div class="level-tile-top">
          <span class="level-tile-num">${lv}</span>
          <span class="level-tile-obj">${unlockSkin ? unlockSkin.abilityIcon : def.objectiveIcon}</span>
        </div>
        <div class="level-tile-stars" style="color:${unlocked ? '#f59e0b' : '#7b8aa6'}">${starsHtml}</div>
      `;
      if (unlocked) {
        tile.addEventListener('click', () => {
          this.cb.onClickSound();
          this.missionModal.classList.add('hidden');
          this.cb.onSelectMission(lv);
        });
      }
      this.stageList.appendChild(tile);
    }
  }

  public showRoomLobby(code: string, participants: RoomParticipant[]): void {
    this.mpChoiceView.classList.add('hidden');
    this.mpRoomView.classList.remove('hidden');
    this.roomCodeDisplay.textContent = code;
    this.rosterCount.textContent = t(this.lang, 'climbersCount', { count: participants.length });
    this.rosterGrid.innerHTML = '';
    for (const p of participants) {
      const skin = SKINS[p.skinId % SKINS.length] ?? SKINS[0];
      const unlocked = this.lastSave ? isAbilityUnlocked(this.lastSave, p.skinId) : false;
      const div = document.createElement('div');
      div.className = `roster-slot${p.isLocal ? ' is-me' : ''}`;
      div.innerHTML = `<span class="skin-dot" style="background:${skin.bodyColor};width:12px;height:12px;"></span><span style="overflow:hidden;text-overflow:ellipsis;">${p.name}</span><span style="margin-inline-start:auto;font-size:13px;opacity:${unlocked ? '1' : '0.55'};">${unlocked ? skin.abilityIcon : '🔒'}</span>`;
      this.rosterGrid.appendChild(div);
    }
  }

  public showTitle(): void {
    this.closeLangMenu();
    this.titleScreen.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.hudDailyModifiers.classList.add('hidden');
    this.resultModal.classList.add('hidden');
    this.skinModal.classList.add('hidden');
    this.missionModal.classList.add('hidden');
    this.dailyModal.classList.add('hidden');
    this.mpModal.classList.add('hidden');
    this.centerBanner.classList.add('hidden');
    this.setTensionState(false, false);
  }

  public showGameplay(): void {
    this.closeLangMenu();
    this.titleScreen.classList.add('hidden');
    this.skinModal.classList.add('hidden');
    this.missionModal.classList.add('hidden');
    this.dailyModal.classList.add('hidden');
    this.mpModal.classList.add('hidden');
    this.resultModal.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.setTensionState(false, false);
  }

  public setHudDailyModifiers(modifiers: DailyModifierId[] | null): void {
    if (!modifiers || modifiers.length === 0) {
      this.hudDailyModifiers.classList.add('hidden');
      this.hudDailyModifiers.innerHTML = '';
      return;
    }
    this.hudDailyModifiers.innerHTML = '';
    for (const modId of modifiers) {
      const def = getDailyModifierDef(modId);
      const pill = document.createElement('span');
      pill.className = 'hud-mod-pill';
      pill.style.background = def.bgGradient;
      pill.textContent = `${def.icon} ${getModifierName(this.lang, modId)}`;
      this.hudDailyModifiers.appendChild(pill);
    }
    this.hudDailyModifiers.classList.remove('hidden');
  }

  public setTensionState(lavaDanger: boolean, summitRush: boolean): void {
    this.lavaDangerVignette.classList.toggle('active', lavaDanger);
    this.summitRushVignette.classList.toggle('active', !lavaDanger && summitRush);
  }

  public updateHud(params: {
    modeBadge: string;
    secondary: string;
    objective: string;
    objectiveWarn?: boolean;
    objectiveRush?: boolean;
    dashFill: number; // 0..1
    hasShieldBubble?: boolean;
    rainbowFizzTimer?: number;
    superJumpTimer?: number;
    tempMagnetTimer?: number;
    comboFever?: boolean;
    comboCount?: number;
    glider?: {
      icon: string;
      active: boolean;
      accent: string;
    } | null;
    ability: {
      icon: string;
      name: string;
      statusText: string;
      state: 'ready' | 'active' | 'used' | 'locked';
      fill: number; // 0..1
      accent: string;
      tooltip?: string;
    };
  }): void {
    this.hudModeBadge.textContent = params.modeBadge;
    this.hudSecondary.textContent = params.secondary;
    this.hudObjective.textContent = params.objective;
    this.hudObjective.classList.toggle('hud-warning', Boolean(params.objectiveWarn));
    this.hudObjective.classList.toggle('hud-rush', !params.objectiveWarn && Boolean(params.objectiveRush));
    const pct = Math.round(Math.max(0, Math.min(1, params.dashFill)) * 100);
    this.dashBarFill.style.width = `${pct}%`;
    const meter = document.getElementById('dash-meter');
    if (meter) meter.classList.toggle('ready', pct >= 99);

    // Update playful mid-course Power-Up, Mystery Crate Perk & Combo Fever pills (localized in all 20 languages)
    const showShield = Boolean(params.hasShieldBubble);
    this.hudShieldPill.classList.toggle('hidden', !showShield);
    if (showShield) {
      this.hudShieldPill.textContent = t(this.lang, 'hudShield');
    }
    const fizzSec = params.rainbowFizzTimer ?? 0;
    const showFizz = fizzSec > 0.05;
    this.hudFizzPill.classList.toggle('hidden', !showFizz);
    if (showFizz) {
      this.hudFizzPill.textContent = t(this.lang, 'hudFizz', { sec: fizzSec.toFixed(1) });
    }
    const sjSec = params.superJumpTimer ?? 0;
    const showSj = sjSec > 0.05;
    this.hudSuperJumpPill.classList.toggle('hidden', !showSj);
    if (showSj) {
      this.hudSuperJumpPill.textContent = t(this.lang, 'hudSuperJump', { sec: sjSec.toFixed(1) });
    }
    const magSec = params.tempMagnetTimer ?? 0;
    const showMag = magSec > 0.05;
    this.hudMagnetPill.classList.toggle('hidden', !showMag);
    if (showMag) {
      this.hudMagnetPill.textContent = t(this.lang, 'hudMagnet', { sec: magSec.toFixed(1) });
    }
    const showFever = Boolean(params.comboFever) && (params.comboCount ?? 0) >= 3;
    this.hudFeverPill.classList.toggle('hidden', !showFever);
    if (showFever) {
      this.hudFeverPill.textContent = t(this.lang, 'hudComboFever', { count: params.comboCount ?? 3 });
    }

    // Update Glider Wings HUD indicator (shown whenever Glider Wings are equipped)
    if (params.glider) {
      this.gliderBadge.classList.remove('hidden', 'state-ready', 'state-active');
      this.gliderBadge.classList.add(params.glider.active ? 'state-active' : 'state-ready');
      this.gliderBadgeIcon.textContent = params.glider.icon;
      this.gliderBadgeName.textContent = t(this.lang, 'hudGlider');
      this.gliderBadgeStatus.textContent = params.glider.active
        ? t(this.lang, 'hudGliderActive')
        : t(this.lang, 'hudGliderReady');
      this.gliderBadge.style.borderColor = params.glider.active ? params.glider.accent : '';
    } else {
      this.gliderBadge.classList.add('hidden');
    }

    // Update Unique Character Ability HUD badge
    const ab = params.ability;
    this.abilityBadgeIcon.textContent = ab.icon;
    this.abilityBadgeName.textContent = ab.name;
    this.abilityBadgeStatus.textContent = ab.statusText;
    this.abilityBadge.title = ab.tooltip ?? '';
    const abPct = Math.round(Math.max(0, Math.min(1, ab.fill)) * 100);
    this.abilityBarFill.style.width = `${abPct}%`;
    this.abilityBarFill.style.background = ab.accent;
    this.abilityBadge.classList.remove('state-ready', 'state-active', 'state-used', 'state-locked');
    this.abilityBadge.classList.add(`state-${ab.state}`);
  }

  public triggerScreenPulse(): void {
    this.screenPulse.classList.add('active');
    if (this.pulseTimeout !== null) window.clearTimeout(this.pulseTimeout);
    this.pulseTimeout = window.setTimeout(() => {
      this.screenPulse.classList.remove('active');
      this.pulseTimeout = null;
    }, 110);
  }

  public showBanner(text: string, durationMs = 1100): void {
    this.centerBanner.textContent = text;
    this.centerBanner.classList.remove('hidden');
    if (this.bannerTimeout !== null) window.clearTimeout(this.bannerTimeout);
    this.bannerTimeout = window.setTimeout(() => {
      this.centerBanner.classList.add('hidden');
      this.bannerTimeout = null;
    }, durationMs);
  }

  public showMissionResult(params: {
    won: boolean;
    stageId: number;
    stageName: string;
    stars: number;
    timeSec: number;
    reason?: string;
    hasNext: boolean;
    onRetry: () => void;
    onNext: () => void;
    onStages: () => void;
  }): void {
    this.resultModal.classList.remove('hidden');
    this.resultPodium.classList.add('hidden');
    this.resultStars.classList.remove('hidden');

    this.resultTitle.textContent = params.won
      ? t(this.lang, 'stageClear', { name: params.stageName.toUpperCase() })
      : t(this.lang, 'tryAgain');
    this.resultSubtitle.textContent = params.won
      ? `⏱ ${params.timeSec.toFixed(1)}s`
      : params.reason || `⏱ ${params.timeSec.toFixed(1)}s`;

    this.resultStars.innerHTML = '';
    for (let i = 1; i <= 3; i++) {
      const sp = document.createElement('span');
      sp.textContent = i <= params.stars ? '★' : '☆';
      sp.style.color = i <= params.stars ? '#ffb300' : '#c6d1e3';
      this.resultStars.appendChild(sp);
    }

    this.resultActions.innerHTML = '';
    const retryBtn = this.makeBtn(t(this.lang, 'retryBtn'), 'btn-gold', params.onRetry);
    this.resultActions.appendChild(retryBtn);
    if (params.won && params.hasNext) {
      this.resultActions.appendChild(this.makeBtn(t(this.lang, 'nextStageBtn'), 'btn-mint', params.onNext));
    }
    this.resultActions.appendChild(this.makeBtn(t(this.lang, 'stagesBtn'), 'btn-sky', params.onStages));
  }

  public showRoyalePodium(params: {
    localPlacement: number;
    standings: { rank: number; name: string; isLocal: boolean; status: string }[];
    onPlayAgain: () => void;
    onMenu: () => void;
  }): void {
    this.resultModal.classList.remove('hidden');
    this.resultStars.classList.add('hidden');
    this.resultPodium.classList.remove('hidden');

    this.resultTitle.textContent =
      params.localPlacement === 1
        ? t(this.lang, 'crownVictory')
        : t(this.lang, 'finishedRank', { rank: params.localPlacement });
    this.resultSubtitle.textContent = t(this.lang, 'rankOfTotal', { rank: params.localPlacement });

    this.resultPodium.innerHTML = '';
    for (const row of params.standings) {
      const div = document.createElement('div');
      const rankClass = row.rank <= 3 ? ` rank-${row.rank}` : '';
      div.className = `podium-row${rankClass}${row.isLocal ? ' is-me' : ''}`;
      const medal = row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`;
      div.innerHTML = `<span>${medal} ${row.name}</span><span style="font-size:14px;color:var(--ink-soft);">${row.status}</span>`;
      this.resultPodium.appendChild(div);
    }

    this.resultActions.innerHTML = '';
    this.resultActions.appendChild(this.makeBtn(t(this.lang, 'playAgainBtn'), 'btn-coral', params.onPlayAgain));
    this.resultActions.appendChild(this.makeBtn(t(this.lang, 'lobbyBtn'), 'btn-sky', params.onMenu));
  }

  public setFallbackTouchVisible(visible: boolean): void {
    this.fallbackTouch.classList.toggle('hidden', !visible);
  }

  public openMissionModal(): void {
    this.resultModal.classList.add('hidden');
    if (this.lastSave) {
      this.selectedArenaIndex = Math.min(
        ARENAS.length - 1,
        Math.floor((Math.max(1, this.lastSave.unlockedStage) - 1) / LEVELS_PER_ARENA),
      );
      this.renderStages(this.lastSave);
    }
    this.missionModal.classList.remove('hidden');
  }

  public openHatShop(): void {
    this.resultModal.classList.add('hidden');
    this.setShopTab('hats');
    this.skinModal.classList.remove('hidden');
  }

  public showDailyResult(params: {
    won: boolean;
    title: string;
    timeSec: number;
    streak: number;
    totalClears: number;
    unlockedHatName?: string | null;
    reason?: string;
    onRetry: () => void;
    onHats: () => void;
    onMenu: () => void;
  }): void {
    this.resultModal.classList.remove('hidden');
    this.resultPodium.classList.add('hidden');
    this.resultStars.classList.remove('hidden');

    this.resultTitle.textContent = params.won
      ? t(this.lang, 'dailyCompleteTitle')
      : t(this.lang, 'tryAgain');

    if (params.won) {
      const streakText = t(this.lang, 'dailyNewStreak', {
        count: params.streak,
        clears: params.totalClears,
      });
      this.resultSubtitle.textContent = `${params.title} · ⏱ ${params.timeSec.toFixed(1)}s`;
      this.resultStars.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;">
          <div style="font-family:var(--font-display);font-size:17px;color:var(--ink);">${streakText}</div>
          ${
            params.unlockedHatName
              ? `<div style="font-family:var(--font-display);font-size:16px;padding:6px 14px;border-radius:99px;background:linear-gradient(180deg,#ffe77a,#ffca28);border:2.5px solid var(--ink);color:var(--ink);">${t(this.lang, 'dailyHatRewarded', { name: params.unlockedHatName })}</div>`
              : ''
          }
        </div>
      `;
    } else {
      this.resultSubtitle.textContent = params.reason || `${params.title} · ⏱ ${params.timeSec.toFixed(1)}s`;
      this.resultStars.innerHTML = '';
    }

    this.resultActions.innerHTML = '';
    this.resultActions.appendChild(this.makeBtn(t(this.lang, 'retryBtn'), 'btn-gold', params.onRetry));
    if (params.won) {
      this.resultActions.appendChild(this.makeBtn(t(this.lang, 'dailyViewHatsBtn'), 'btn-violet', params.onHats));
    }
    this.resultActions.appendChild(this.makeBtn(t(this.lang, 'lobbyBtn'), 'btn-sky', params.onMenu));
  }

  private makeBtn(label: string, styleClass: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `vec-btn ${styleClass}`;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      this.cb.onClickSound();
      onClick();
    });
    return btn;
  }
}
