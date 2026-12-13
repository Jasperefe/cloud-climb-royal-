import { ARENAS } from './arenas';
import { getAbilityDesc, getAbilityName, getArenaName, getSkinName, t, type LanguageCode } from './i18n';
import { SKINS } from './types';

/**
 * In-game "How to Play" guide. Tabs: Basics, Platforms, Hazards & Helpers, Abilities, Arenas.
 * Ability and arena names/descriptions come from the game's translations, so they stay in sync
 * with the player's language and with any balance changes.
 */
type TabId = 'basics' | 'platforms' | 'hazards' | 'abilities' | 'arenas';

const TABS: { id: TabId; icon: string; label: string }[] = [
  { id: 'basics', icon: '🎮', label: 'Basics' },
  { id: 'platforms', icon: '🧱', label: 'Platforms' },
  { id: 'hazards', icon: '⚠️', label: 'Hazards' },
  { id: 'abilities', icon: '✨', label: 'Abilities' },
  { id: 'arenas', icon: '🗺️', label: 'Arenas' },
];

const row = (icon: string, title: string, text: string): string =>
  `<div class="guide-row"><span class="guide-icon">${icon}</span><div><div class="guide-row-title">${title}</div><div class="guide-row-text">${text}</div></div></div>`;

const section = (title: string, rows: string): string =>
  `<div class="guide-section"><h3 class="guide-h">${title}</h3>${rows}</div>`;

function basics(touch: boolean): string {
  const controls = touch
    ? row('🕹️', 'Move', 'Use the on-screen movement pad (bottom left)') +
      row('⬆️', 'Jump', 'Tap Jump. Tap again in the air if you have Sky Hop') +
      row('💨', 'Dash', 'Tap Dash for a quick burst forward') +
      row('👆', 'Camera', 'Drag anywhere on the screen')
    : row('⌨️', 'Move', 'WASD or arrow keys · Gamepad: left stick') +
      row('⬆️', 'Jump', 'Space · Gamepad: A. Hold to glide with Cloud Glide or wings') +
      row('💨', 'Dash', 'Shift or E · Gamepad: B / X / RB') +
      row('🖱️', 'Camera', 'Drag the mouse · Gamepad: right stick') +
      row('⏸', 'Pause / Restart / Emote', 'Esc or P · R · C · Gamepad: Start');
  return (
    section('Controls', controls) +
    section(
      'Your goal',
      row('👑', 'Reach the crown', 'Climb the tower and touch the crown at the top to clear the stage.') +
        row('⏱', 'Time Trial', 'Reach the crown before the clock runs out.') +
        row('★', 'Star Collector', 'Grab the required number of stars before the crown counts.') +
        row('🔥', 'Rising Lava', 'Lava climbs after you. Keep moving up!') +
        row('🚩', 'Checkpoint Gauntlet', 'Stars depend on falls, not time: no falls = 3 stars.') +
        row('🌟', 'Stars & rewards', 'Finish fast for up to 3 stars. Stars unlock climbers, hats and wings.'),
    ) +
    section(
      'Modes',
      row('★', 'Mission Mode', '160 stages across 8 arenas. Every stage is harder than the last.') +
        row('📅', 'Daily Sky', 'A new tower every day with special modifiers. Clear it daily to build a streak.'),
    ) +
    section(
      'Tips',
      row('🚩', 'Checkpoints', 'Fall off and you respawn at the last checkpoint you touched.') +
        row('🎯', 'Watch your shadow', 'Your shadow shows exactly where you will land.') +
        row('💨', 'Dash mid-air', 'A dash in the air can save a jump that is coming up short.'),
    )
  );
}

function platforms(): string {
  return section(
    'Platforms',
    row('⬜', 'Normal', 'Solid ground. Safe to stand on.') +
      row('🟦', 'Moving', 'Slides back and forth or bobs up and down. Time your jump.') +
      row('☁️', 'Swaying cloud', 'Drifts and bobs gently. You ride along with it.') +
      row('🟥', 'Crumbling', 'Shakes when you land, then drops away. Keep moving!') +
      row('🟨', 'Boost pad', 'Launches you high into the air.') +
      row('🩷', 'Trampoline', 'Bounces you up. Steer while you are in the air.') +
      row('➡️', 'Conveyor', 'Pushes you in the direction of its arrows.') +
      row('🟧', 'Seesaw', 'Tilts toward the side you stand on. Stay near the middle.') +
      row('🧊', 'Ice', 'Slippery! You speed up and slow down slowly. Start stopping early.') +
      row('🚩', 'Checkpoint', 'Wide, safe pad that saves your respawn point.'),
  );
}

function hazards(): string {
  return (
    section(
      'Hazards',
      row('🌀', 'Windmill', 'Spinning bars that knock you off. Jump over or wait for a gap.') +
        row('🔴', 'Bumper', 'Bouncy pillar that shoves you away.') +
        row('🔨', 'Pendulum', 'Swings across the path. Cross right after it passes.') +
        row('💥', 'Shockwave', 'Expanding ring on a timer. Jump as it reaches you.') +
        row('🔥', 'Lava', 'Rises from below on some stages. Touching it ends the run.'),
    ) +
    section(
      'Helpers',
      row('💍', 'Zip ring', 'Jump through it to get flung forward and up.') +
        row('⛲', 'Geyser', 'An updraft that lifts you when you stand in it.') +
        row('🟢', 'Pop-up pad', 'Springs you up and forward across a gap.') +
        row('🎁', 'Mystery crate', 'Break it for a surprise: super jump, star magnet, shield or bonus stars.') +
        row('🌈', 'Rainbow gate', 'Run through it to get launched forward and get your dash back instantly.') +
        row('🫧', 'Shield bubble', 'Blocks one hit from a hazard.'),
    )
  );
}

function abilities(lang: LanguageCode): string {
  const sorted = [...SKINS].sort((a, b) => a.abilityUnlockStage - b.abilityUnlockStage);
  const rows = sorted
    .map((s) =>
      row(
        s.abilityIcon,
        `${getAbilityName(lang, s.id)} · ${getSkinName(lang, s.id)}`,
        `${getAbilityDesc(lang, s.id)}<br><span class="guide-muted">${t(lang, 'unlockStage', { stage: s.abilityUnlockStage })}</span>`,
      ),
    )
    .join('');
  return (
    section('Abilities', rows) +
    `<p class="guide-note">Each climber has one ability. Pick a climber in Skins, then clear the stage shown to unlock its ability. A ✨ next to the ability name means it is extra strong on the current stage.</p>`
  );
}

function arenas(lang: LanguageCode): string {
  return section(
    'Arenas',
    ARENAS.map((a) =>
      row(
        a.icon,
        `${getArenaName(lang, a.index)} · ${a.levelStart}–${a.levelEnd}`,
        a.signatureHintKey ? t(lang, a.signatureHintKey) : 'Classic climb with new hazards added as you go.',
      ),
    ).join(''),
  );
}

export class GuideController {
  private modal = document.getElementById('guide-modal')!;
  private tabsEl = document.getElementById('guide-tabs')!;
  private body = document.getElementById('guide-body')!;
  private active: TabId = 'basics';
  private onClose: (() => void) | null = null;
  private welcomeEl = document.getElementById('guide-welcome')!;
  private titleEl = document.getElementById('guide-title')!;

  constructor(
    private getLang: () => LanguageCode,
    private onClick: () => void,
  ) {
    document.getElementById('guide-close-btn')!.addEventListener('click', () => {
      this.onClick();
      this.close();
    });
    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) this.close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen()) {
        e.stopImmediatePropagation();
        this.close();
      }
    }, true);
  }

  public isOpen(): boolean {
    return !this.modal.classList.contains('hidden');
  }

  /**
   * @param welcome First-time mode: friendly title and a big "Let's climb" button that calls onStart.
   */
  public open(onClose?: () => void, welcome?: { onStart: () => void }): void {
    this.onClose = onClose ?? null;
    this.active = 'basics';
    this.titleEl.textContent = welcome ? '👋 WELCOME, CLIMBER!' : '📖 HOW TO PLAY';
    this.welcomeEl.classList.toggle('hidden', !welcome);
    this.welcomeEl.innerHTML = '';
    if (welcome) {
      const intro = document.createElement('p');
      intro.className = 'guide-welcome-text';
      intro.textContent = 'Climb floating sky towers, dodge hazards and grab the crown at the top! Here is everything you need. You can reopen this guide any time with the ❓ button.';
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'vec-btn btn-mint guide-start-btn';
      go.textContent = "▶ LET'S CLIMB! (STAGE 1)";
      go.addEventListener('click', () => {
        this.onClick();
        this.close();
        welcome.onStart();
      });
      this.welcomeEl.append(intro, go);
    }
    this.render();
    this.modal.classList.remove('hidden');
    (this.tabsEl.querySelector('button') as HTMLButtonElement | null)?.focus();
  }

  public close(): void {
    if (!this.isOpen()) return;
    this.modal.classList.add('hidden');
    const cb = this.onClose;
    this.onClose = null;
    cb?.();
  }

  private render(): void {
    const lang = this.getLang();
    this.tabsEl.innerHTML = '';
    for (const tab of TABS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `guide-tab${tab.id === this.active ? ' active' : ''}`;
      b.innerHTML = `<span>${tab.icon}</span><span>${tab.label}</span>`;
      b.addEventListener('click', () => {
        this.onClick();
        this.active = tab.id;
        this.render();
        (this.tabsEl.children[TABS.findIndex((x) => x.id === tab.id)] as HTMLElement | undefined)?.focus();
      });
      this.tabsEl.appendChild(b);
    }
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.body.innerHTML =
      this.active === 'basics'
        ? basics(touch)
        : this.active === 'platforms'
          ? platforms()
          : this.active === 'hazards'
            ? hazards()
            : this.active === 'abilities'
              ? abilities(lang)
              : arenas(lang);
    this.body.scrollTop = 0;
  }
}
