/**
 * Keyboard + gamepad navigation for every menu (title screen, modals, pause, results).
 * Arrow keys / D-pad / left stick move focus to the nearest button in that direction,
 * Enter / Space / gamepad A press it, and gamepad B acts like Escape.
 * Disabled while the player is actually climbing so it never steals gameplay input.
 */
type Dir = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled])';

function isVisible(el: HTMLElement): boolean {
  if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function activeContainer(): HTMLElement | null {
  const panels = Array.from(document.querySelectorAll<HTMLElement>('.panel-backdrop')).filter(
    (p) => !p.classList.contains('hidden') && isVisible(p),
  );
  if (panels.length) return panels[panels.length - 1];
  const title = document.getElementById('title-screen');
  if (title && !title.classList.contains('hidden') && isVisible(title)) return title;
  return null;
}

function candidates(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isVisible);
}

/** Primary action for "press Enter/A with nothing focused": a green/mode button, never a close (✕) button. */
function primaryButton(container: HTMLElement): HTMLElement | undefined {
  const items = candidates(container).filter((el) => el.tagName === 'BUTTON');
  return (
    items.find((el) => el.classList.contains('mode-btn')) ??
    items.find((el) => el.classList.contains('btn-mint')) ??
    items.find((el) => !el.classList.contains('icon-btn'))
  );
}

function move(dir: Dir): void {
  const container = activeContainer();
  if (!container) return;
  const items = candidates(container);
  if (!items.length) return;
  const current = document.activeElement as HTMLElement | null;
  if (!current || !container.contains(current) || !items.includes(current)) {
    (primaryButton(container) ?? items[0]).focus();
    return;
  }
  const a = current.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === current) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax;
    const dy = b.top + b.height / 2 - ay;
    const primary = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    if (primary <= 4) continue;
    const secondary = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + secondary * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

export function initMenuNavigation(isGameplayActive: () => boolean): void {
  window.addEventListener(
    'keydown',
    (e) => {
      if (isGameplayActive()) return;
      if (document.activeElement?.tagName === 'INPUT' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
      const dir: Dir | null =
        e.key === 'ArrowUp' ? 'up' : e.key === 'ArrowDown' ? 'down' : e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : null;
      // On the bare title screen arrow keys keep walking your climber around the lobby
      const panelOpen = activeContainer()?.classList.contains('panel-backdrop') ?? false;
      if (dir && panelOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        move(dir);
      } else if (e.key === 'Enter') {
        const container = activeContainer();
        const el = document.activeElement as HTMLElement | null;
        if (container && (!el || !container.contains(el))) {
          // Nothing focused yet: Enter presses the first (primary) button
          e.preventDefault();
          primaryButton(container)?.click();
        }
      }
    },
    true,
  );

  // Gamepad polling with key-repeat for held directions
  const prev: boolean[] = [];
  let repeatDir: Dir | null = null;
  let repeatAt = 0;
  const tick = (now: number): void => {
    requestAnimationFrame(tick);
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(pads).find((p) => p);
    if (!gp || isGameplayActive()) {
      repeatDir = null;
      prev.length = 0;
      return;
    }
    const pressed = (i: number): boolean => Boolean(gp.buttons[i]?.pressed);
    const edge = (i: number): boolean => pressed(i) && !prev[i];
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    // Left stick navigates only inside panels; on the title screen it walks the lobby climber
    const stickNav = activeContainer()?.classList.contains('panel-backdrop') ?? false;
    const sx = stickNav ? ax : 0;
    const sy = stickNav ? ay : 0;
    const dir: Dir | null =
      pressed(12) || sy < -0.6 ? 'up' : pressed(13) || sy > 0.6 ? 'down' : pressed(14) || sx < -0.6 ? 'left' : pressed(15) || sx > 0.6 ? 'right' : null;
    if (dir && dir !== repeatDir) {
      move(dir);
      repeatDir = dir;
      repeatAt = now + 380;
    } else if (dir && now >= repeatAt) {
      move(dir);
      repeatAt = now + 140;
    } else if (!dir) {
      repeatDir = null;
    }
    if (edge(0)) {
      const container = activeContainer();
      const el = document.activeElement as HTMLElement | null;
      if (container && el && container.contains(el)) el.click();
      else if (container) primaryButton(container)?.click();
    }
    if (edge(1)) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape' }));
    }
    for (let i = 0; i < gp.buttons.length; i++) prev[i] = pressed(i);
  };
  requestAnimationFrame(tick);
}
