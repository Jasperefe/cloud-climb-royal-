export interface AmbientWindParams {
  altitudeRatio: number; // 0..1
  isGliding: boolean;
  skyGust: boolean;
  speedRatio?: number; // 0..1
  rainIntensity?: number; // 0..1
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgm: HTMLAudioElement | null = null;
  private muted = false;
  private unlocked = false;
  private safariPrimed = false;

  // Cached seamless pink-ish noise buffer for ambient sky wind & breezy whooshes
  private pinkNoiseBuffer: AudioBuffer | null = null;

  // Looping ambient sky wind + rain ambience graph
  private ambientActive = false;
  private ambientPaused = false;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientAirFilter: BiquadFilterNode | null = null;
  private ambientAirGain: GainNode | null = null;
  private ambientRainFilter: BiquadFilterNode | null = null;
  private ambientRainGain: GainNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientLfoGain: GainNode | null = null;
  private ambientStopTimer: number | null = null;
  private lastAmbientUpdateTime = -1;
  private ambientParams: AmbientWindParams = {
    altitudeRatio: 0,
    isGliding: false,
    skyGust: false,
    speedRatio: 0,
    rainIntensity: 0,
  };

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    const bgm = new Audio('assets/audio/sky_climb_bgm.mp3');
    bgm.loop = true;
    bgm.preload = 'auto';
    bgm.volume = 0.28;
    bgm.muted = this.muted;
    (bgm as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    this.bgm = bgm;
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          const master = ctx.createGain();
          master.gain.setValueAtTime(this.muted || this.ambientPaused ? 0 : 1, ctx.currentTime);
          master.connect(ctx.destination);
          ctx.onstatechange = () => {
            if (this.ctx !== ctx) return;
            if (ctx.state === 'running') {
              this.syncMasterGain();
              if (this.ambientActive && !this.muted && !this.ambientPaused) {
                this.ensureAmbientWindStarted();
                this.applyAmbientWindTargets(true);
              }
            }
          };
          this.ctx = ctx;
          this.masterGain = master;
        } catch {
          return null;
        }
      }
    }
    return this.ctx;
  }

  private getOutput(ctx: AudioContext): AudioNode {
    if (this.masterGain) return this.masterGain;
    return ctx.destination;
  }

  private syncMasterGain(): void {
    if (!this.ctx || this.ctx.state === 'closed' || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted || this.ambientPaused ? 0 : 1;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(target, now);
  }

  private resumeContextIfNeeded(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    // Safari can place AudioContext into 'suspended' or non-standard 'interrupted' state
    const state = ctx.state as string;
    if (state !== 'running') {
      ctx
        .resume()
        .then(() => {
          if (this.ctx !== ctx || ctx.state !== 'running') return;
          this.syncMasterGain();
          if (this.ambientActive && !this.muted && !this.ambientPaused) {
            this.ensureAmbientWindStarted();
            this.applyAmbientWindTargets(true);
          }
        })
        .catch(() => {});
    }
  }

  private tryPlayBgm(): void {
    if (!this.bgm || this.muted || this.ambientPaused) return;
    if (!this.bgm.paused) return;
    this.bgm.muted = false;
    const p = this.bgm.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Autoplay policy or media not ready yet; will retry on next user gesture
      });
    }
  }

  private safeFreq(ctx: AudioContext, freq: number): number {
    const nyquist = Math.max(1000, ctx.sampleRate * 0.45);
    return clampFinite(freq, 20, nyquist, 440);
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state !== 'closed') {
      // Safari / iOS Web Audio hardware unlock: play a 1-sample silent buffer inside the gesture
      if (!this.safariPrimed) {
        this.safariPrimed = true;
        try {
          const silentBuf = ctx.createBuffer(1, 1, 22050);
          const silentSrc = ctx.createBufferSource();
          silentSrc.buffer = silentBuf;
          silentSrc.connect(ctx.destination);
          silentSrc.start(0);
        } catch {
          // Ignore priming errors
        }
      }
      this.resumeContextIfNeeded();
      this.syncMasterGain();
    }

    this.unlocked = true;
    if (!this.muted && !this.ambientPaused) {
      this.tryPlayBgm();
    }
    if (this.ambientActive && !this.muted && !this.ambientPaused) {
      this.ensureAmbientWindStarted();
      this.applyAmbientWindTargets(true);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    this.syncMasterGain();
    if (this.bgm) {
      this.bgm.muted = mute;
      if (mute) {
        // iOS Safari ignores HTMLAudioElement.muted unless paused
        this.bgm.pause();
      } else if (this.unlocked && !this.ambientPaused) {
        this.tryPlayBgm();
      }
    }
    if (mute) {
      this.teardownAmbientNodes();
    } else {
      this.resumeContextIfNeeded();
      if (this.ambientActive && !this.ambientPaused) {
        this.ensureAmbientWindStarted();
        this.applyAmbientWindTargets(true);
      }
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setPaused(paused: boolean): void {
    this.ambientPaused = paused;
    this.syncMasterGain();
    if (paused) {
      if (this.bgm && !this.bgm.paused) {
        this.bgm.pause();
      }
      this.silenceAmbientWind(false);
    } else {
      if (!this.muted) {
        this.resumeContextIfNeeded();
        if (this.unlocked) {
          this.tryPlayBgm();
        }
        if (this.ambientActive) {
          this.ensureAmbientWindStarted();
          this.applyAmbientWindTargets(true);
        }
      }
    }
  }

  public startAmbientWind(): void {
    this.ambientActive = true;
    if (!this.muted && !this.ambientPaused) {
      this.ensureAmbientWindStarted();
      this.applyAmbientWindTargets(true);
    }
  }

  public stopAmbientWind(immediate = false): void {
    this.ambientActive = false;
    this.ambientParams = { altitudeRatio: 0, isGliding: false, skyGust: false, speedRatio: 0 };
    if (immediate || this.muted) {
      this.teardownAmbientNodes();
      return;
    }
    this.silenceAmbientWind(true);
  }

  public resetAmbientWind(): void {
    this.teardownAmbientNodes();
    this.ambientParams = { altitudeRatio: 0, isGliding: false, skyGust: false, speedRatio: 0 };
    this.ambientActive = true;
    if (!this.muted && !this.ambientPaused) {
      this.ensureAmbientWindStarted();
      this.applyAmbientWindTargets(true);
    }
  }

  public updateAmbientWind(params: AmbientWindParams): void {
    this.ambientParams = params;
    if (!this.ambientActive || this.muted || this.ambientPaused) return;
    if (!this.ambientSource && this.ctx && this.ctx.state === 'running') {
      this.ensureAmbientWindStarted();
    }
    this.applyAmbientWindTargets(false);
  }

  private getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.pinkNoiseBuffer && this.pinkNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.pinkNoiseBuffer;
    }
    const durationSec = 4.0;
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Paul Kellet pink noise approximation for warm, natural sky wind
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      data[i] = Math.max(-1, Math.min(1, pink));
    }

    // Crossfade the loop seam over 0.16s for click-free looping
    const fadeSamples = Math.min(Math.floor(ctx.sampleRate * 0.16), Math.floor(len * 0.1));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = len - fadeSamples + i;
      data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
    }

    this.pinkNoiseBuffer = buffer;
    return buffer;
  }

  private ensureAmbientWindStarted(): void {
    if (this.muted || this.ambientPaused) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    if (this.ambientStopTimer !== null) {
      window.clearTimeout(this.ambientStopTimer);
      this.ambientStopTimer = null;
    }
    if (this.ambientSource) return;

    try {
      const now = ctx.currentTime;
      const out = this.getOutput(ctx);
      const source = ctx.createBufferSource();
      source.buffer = this.getPinkNoiseBuffer(ctx);
      source.loop = true;

      // Warm primary breeze bandpass
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(this.safeFreq(ctx, 360), now);
      filter.Q.setValueAtTime(1.15, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      // Gentle slow LFO breathing on the breeze filter cutoff
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.16, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(80, now);
      lfo.connect(lfoGain).connect(filter.frequency);

      // Subtle high-altitude / gliding airy shimmer layer
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.setValueAtTime(this.safeFreq(ctx, 1120), now);
      airFilter.Q.setValueAtTime(2.4, now);

      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, now);

      // Soft stylized storm rain patter layer (highpass-bandpass noise shimmer)
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.setValueAtTime(this.safeFreq(ctx, 2600), now);
      rainFilter.Q.setValueAtTime(0.75, now);

      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(0.0001, now);

      source.connect(filter).connect(gain).connect(out);
      source.connect(airFilter).connect(airGain).connect(out);
      source.connect(rainFilter).connect(rainGain).connect(out);

      source.start(now);
      lfo.start(now);

      this.ambientSource = source;
      this.ambientFilter = filter;
      this.ambientGain = gain;
      this.ambientAirFilter = airFilter;
      this.ambientAirGain = airGain;
      this.ambientRainFilter = rainFilter;
      this.ambientRainGain = rainGain;
      this.ambientLfo = lfo;
      this.ambientLfoGain = lfoGain;
      this.lastAmbientUpdateTime = -1;
    } catch {
      this.teardownAmbientNodes();
    }
  }

  private applyAmbientWindTargets(force = false): void {
    const ctx = this.ctx;
    if (
      !ctx ||
      ctx.state !== 'running' ||
      !this.ambientGain ||
      !this.ambientFilter ||
      !this.ambientAirGain ||
      !this.ambientAirFilter
    ) {
      return;
    }
    const now = ctx.currentTime;
    // Throttle AudioParam automation updates to ~20Hz to keep Safari's automation queue lean
    if (!force && this.lastAmbientUpdateTime >= 0 && now - this.lastAmbientUpdateTime < 0.045) {
      return;
    }
    this.lastAmbientUpdateTime = now;

    const alt = clampFinite(this.ambientParams.altitudeRatio, 0, 1, 0);
    const spd = clampFinite(this.ambientParams.speedRatio ?? 0, 0, 1, 0);
    const rain = clampFinite(this.ambientParams.rainIntensity ?? 0, 0, 1, 0);
    const glideBoost = this.ambientParams.isGliding ? 1 : 0;
    const gustBoost = this.ambientParams.skyGust ? 1 : 0;

    // Gentle atmospheric breeze that scales subtly with altitude, gliding, rain, and tailwind gusts
    const targetGain = Math.min(
      0.095,
      0.030 + alt * 0.026 + glideBoost * 0.022 + gustBoost * 0.014 + spd * 0.008 + rain * 0.014,
    );
    const targetFreq = this.safeFreq(
      ctx,
      330 + alt * 270 + glideBoost * 240 + gustBoost * 120 + spd * 60 + rain * 90,
    );

    const targetAirGain = Math.min(
      0.030,
      0.003 + alt * 0.010 + glideBoost * 0.015 + gustBoost * 0.007,
    );
    const targetAirFreq = this.safeFreq(
      ctx,
      1040 + alt * 420 + glideBoost * 360 + gustBoost * 180,
    );

    this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.16);
    this.ambientFilter.frequency.setTargetAtTime(targetFreq, now, 0.18);
    this.ambientAirGain.gain.setTargetAtTime(targetAirGain, now, 0.16);
    this.ambientAirFilter.frequency.setTargetAtTime(targetAirFreq, now, 0.18);

    if (this.ambientRainGain && this.ambientRainFilter) {
      const targetRainGain = rain > 0.01 ? 0.0001 + rain * 0.046 : 0.0001;
      const targetRainFreq = this.safeFreq(ctx, 2150 + rain * 780 + spd * 240);
      this.ambientRainGain.gain.setTargetAtTime(targetRainGain, now, 0.22);
      this.ambientRainFilter.frequency.setTargetAtTime(targetRainFreq, now, 0.22);
    }
  }

  private silenceAmbientWind(teardownAfterFade: boolean): void {
    const ctx = this.ctx;
    if (this.ambientStopTimer !== null) {
      window.clearTimeout(this.ambientStopTimer);
      this.ambientStopTimer = null;
    }
    if (ctx && ctx.state === 'running' && this.ambientGain && this.ambientAirGain) {
      const now = ctx.currentTime;
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.045);
      this.ambientAirGain.gain.setTargetAtTime(0.0001, now, 0.045);
      if (this.ambientRainGain) {
        this.ambientRainGain.gain.setTargetAtTime(0.0001, now, 0.045);
      }
      if (teardownAfterFade) {
        this.ambientStopTimer = window.setTimeout(() => {
          this.ambientStopTimer = null;
          if (!this.ambientActive || this.muted) {
            this.teardownAmbientNodes();
          }
        }, 180);
      }
    } else if (teardownAfterFade) {
      this.teardownAmbientNodes();
    }
  }

  private teardownAmbientNodes(): void {
    if (this.ambientStopTimer !== null) {
      window.clearTimeout(this.ambientStopTimer);
      this.ambientStopTimer = null;
    }
    const safeStop = (node: AudioScheduledSourceNode | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // Already stopped
      }
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    };
    const safeDisconnect = (node: AudioNode | null) => {
      if (!node) return;
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    };

    safeStop(this.ambientSource);
    safeStop(this.ambientLfo);
    safeDisconnect(this.ambientLfoGain);
    safeDisconnect(this.ambientFilter);
    safeDisconnect(this.ambientGain);
    safeDisconnect(this.ambientAirFilter);
    safeDisconnect(this.ambientAirGain);
    safeDisconnect(this.ambientRainFilter);
    safeDisconnect(this.ambientRainGain);

    this.ambientSource = null;
    this.ambientFilter = null;
    this.ambientGain = null;
    this.ambientAirFilter = null;
    this.ambientAirGain = null;
    this.ambientRainFilter = null;
    this.ambientRainGain = null;
    this.ambientLfo = null;
    this.ambientLfoGain = null;
    this.lastAmbientUpdateTime = -1;
  }

  private getReadyCtx(): AudioContext | null {
    if (this.muted || this.ambientPaused) return null;
    if (!this.ctx || this.ctx.state === 'closed') return null;
    this.resumeContextIfNeeded();
    return this.ctx;
  }

  public playClick(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.055);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(this.getOutput(ctx));
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playJump(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(270, now);
    osc.frequency.exponentialRampToValueAtTime(610, now + 0.14);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.getOutput(ctx));
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playDash(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp airy whoosh + upward chirp
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.18);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain).connect(this.getOutput(ctx));
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playBonk(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Punchy cartoon bonk: resonant pitch-drop pop + hollow woodblock overtone + sub thump
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(560, now);
    osc1.frequency.exponentialRampToValueAtTime(130, now + 0.11);
    osc1.frequency.exponentialRampToValueAtTime(295, now + 0.19);
    gain1.gain.setValueAtTime(0.36, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc1.connect(gain1).connect(out);
    osc1.start(now);
    osc1.stop(now + 0.23);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(920, now);
    osc2.frequency.exponentialRampToValueAtTime(300, now + 0.085);
    gain2.gain.setValueAtTime(0.22, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc2.connect(gain2).connect(out);
    osc2.start(now);
    osc2.stop(now + 0.11);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(150, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.12);
    subGain.gain.setValueAtTime(0.28, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    sub.connect(subGain).connect(out);
    sub.start(now);
    sub.stop(now + 0.15);
  }

  public playBumperBoing(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Springy pinball bumper boing!
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.15);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.22);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.26);

    const ping = ctx.createOscillator();
    const pGain = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(1040, now);
    ping.frequency.exponentialRampToValueAtTime(720, now + 0.11);
    pGain.gain.setValueAtTime(0.16, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    ping.connect(pGain).connect(out);
    ping.start(now);
    ping.stop(now + 0.14);
  }

  public playNearMiss(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Exhilarating close-call double sparkle chime!
    [784, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.11);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playSummitRush(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Urgent, thrilling ascending brassy fanfare!
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.safeFreq(ctx, 1800), now);
      const t = now + i * 0.065;
      const isLast = i === notes.length - 1;
      const dur = isLast ? 0.38 : 0.15;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filter).connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  public playStar(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const notes = [659.25, 880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playCheckpoint(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playElimination(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.34);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain).connect(this.getOutput(ctx));
    osc.start(now);
    osc.stop(now + 0.37);
  }

  public playCountdown(go = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(go ? 880 : 440, now);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (go ? 0.28 : 0.12));
    osc.connect(gain).connect(this.getOutput(ctx));
    osc.start(now);
    osc.stop(now + (go ? 0.3 : 0.13));
  }

  public playDoubleJump(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const notes = [440, 740];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.38, t + 0.11);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public playShockwave(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.18);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(gain).connect(this.getOutput(ctx));
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playLavaBounce(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.26);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.32);

    const chime = ctx.createOscillator();
    const cGain = ctx.createGain();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(784, now + 0.06);
    chime.frequency.exponentialRampToValueAtTime(1174, now + 0.28);
    cGain.gain.setValueAtTime(0.16, now + 0.06);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    chime.connect(cGain).connect(out);
    chime.start(now + 0.06);
    chime.stop(now + 0.34);
  }

  public playBoostPad(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.18);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.24);

    const sparkle = ctx.createOscillator();
    const sGain = ctx.createGain();
    sparkle.type = 'triangle';
    sparkle.frequency.setValueAtTime(740, now + 0.05);
    sparkle.frequency.exponentialRampToValueAtTime(1320, now + 0.22);
    sGain.gain.setValueAtTime(0.14, now + 0.05);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    sparkle.connect(sGain).connect(out);
    sparkle.start(now + 0.05);
    sparkle.stop(now + 0.25);
  }

  public playStreak(streak: number): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const safeStreak = clampFinite(streak, 0, 12, 1);
    const base = 520 + safeStreak * 32;
    [base, base * 1.25, base * 1.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.042;
      osc.frequency.setValueAtTime(this.safeFreq(ctx, freq), t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playSkyEvent(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    [440, 587.33, 880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playTrampolineBoing(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Joyful cartoon spring trampoline boing + sparkly upward glissando!
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.25);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.30);

    [659.25, 880, 1318.5].forEach((freq, i) => {
      const ch = ctx.createOscillator();
      const cGain = ctx.createGain();
      ch.type = 'triangle';
      const t = now + 0.04 + i * 0.042;
      ch.frequency.setValueAtTime(freq, t);
      cGain.gain.setValueAtTime(0.13, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      ch.connect(cGain).connect(out);
      ch.start(t);
      ch.stop(t + 0.15);
    });
  }

  public playPowerUp(kind: 'shield_bubble' | 'rainbow_fizz'): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const notes =
      kind === 'shield_bubble'
        ? [523.25, 659.25, 783.99, 1046.5]
        : [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'shield_bubble' ? 'sine' : 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.08, t + 0.12);
      gain.gain.setValueAtTime(0.17, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playShieldPop(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Cheerful cartoon soap-bubble POP + safe bounce chime!
    const pop = ctx.createOscillator();
    const pGain = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(340, now);
    pop.frequency.exponentialRampToValueAtTime(980, now + 0.065);
    pGain.gain.setValueAtTime(0.28, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    pop.connect(pGain).connect(out);
    pop.start(now);
    pop.stop(now + 0.10);

    [783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + 0.05 + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playWindRing(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const buffer = this.getPinkNoiseBuffer(ctx);
    const dur = 0.36;

    // 1. Swirling breezy filtered-noise whoosh (non-looping slice for Safari compatibility)
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = false;
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 460), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 1750), now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 840), now + 0.34);
    filter.Q.setValueAtTime(2.0, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.18, now + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    noise.connect(filter).connect(nGain).connect(out);
    noise.start(now, offset, dur);

    // 2. Soft soaring breeze swell tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.22);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.27);

    // 3. Sparkling wind-chime arpeggio
    [587.33, 880, 1174.66, 1567.98].forEach((freq, i) => {
      const ch = ctx.createOscillator();
      const cGain = ctx.createGain();
      ch.type = i % 2 === 0 ? 'triangle' : 'sine';
      const t = now + i * 0.036;
      ch.frequency.setValueAtTime(freq, t);
      cGain.gain.setValueAtTime(0.105, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      ch.connect(cGain).connect(out);
      ch.start(t);
      ch.stop(t + 0.24);
    });
  }

  public playCloudLand(impactSpeed = 6): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const safeSpeed = clampFinite(impactSpeed, 0, 40, 6);
    const intensity = Math.max(0.35, Math.min(1, safeSpeed / 12));
    const buffer = this.getPinkNoiseBuffer(ctx);
    const dur = 0.24;

    // Soft pillowy airy whoosh/puff when landing on a cloud platform
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = false;
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 760), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 320), now + 0.20);
    filter.Q.setValueAtTime(1.3, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.095 + intensity * 0.06, now + 0.028);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(filter).connect(nGain).connect(out);
    noise.start(now, offset, dur);

    // Subtle warm cushioned cloud thump
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(185, now);
    thump.frequency.exponentialRampToValueAtTime(105, now + 0.10);
    tGain.gain.setValueAtTime(0.045 + intensity * 0.03, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thump.connect(tGain).connect(out);
    thump.start(now);
    thump.stop(now + 0.12);
  }

  public playCloudSway(swayIntensity = 0.6): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const clamped = clampFinite(swayIntensity, 0.25, 1, 0.6);
    const buffer = this.getPinkNoiseBuffer(ctx);
    const dur = 0.38;

    // Delicate breezy rustle as a cloud platform sways gently through the sky
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = false;
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 520), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 860), now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 460), now + 0.36);
    filter.Q.setValueAtTime(2.0, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.042 + clamped * 0.036, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    noise.connect(filter).connect(gain).connect(out);
    noise.start(now, offset, dur);
  }

  public playVictory(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.09, 0.18, 0.27, 0.42, 0.52];
    melody.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + times[i];
      const isLast = i === melody.length - 1;
      const dur = isLast ? 0.45 : 0.16;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    });
  }

  public playGliderDeploy(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Soft airy wing-unfurl filtered noise whoosh + gentle rising breeze tone
    const bufLen = Math.max(1, Math.floor(ctx.sampleRate * 0.28));
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.sin((i / bufLen) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.65;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 420), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 1450), now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 760), now + 0.28);
    filter.Q.setValueAtTime(1.8, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.18, now + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    noise.connect(filter).connect(nGain).connect(out);
    noise.start(now);
    noise.stop(now + 0.29);

    // Subtle soft airy chime
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.18);
    oGain.gain.setValueAtTime(0.065, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(oGain).connect(out);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playGliderWindPuff(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const bufLen = Math.max(1, Math.floor(ctx.sampleRate * 0.22));
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.sin((i / bufLen) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 620), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 940), now + 0.12);
    filter.Q.setValueAtTime(2.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(filter).connect(gain).connect(out);
    noise.start(now);
    noise.stop(now + 0.23);
  }

  public playDistantThunder(strength = 0.7): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime + 0.12;
    const out = this.getOutput(ctx);
    const s = clampFinite(strength, 0.2, 1.0, 0.7);
    const dur = 1.45 + s * 0.45;

    // Warm, distant low-passed rolling thunder noise (subtle so it complements cheerful BGM)
    const buffer = this.getPinkNoiseBuffer(ctx);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = false;
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = Math.random() * maxOffset;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(this.safeFreq(ctx, 185 + s * 75), now);
    lpf.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 68), now + dur);
    lpf.Q.setValueAtTime(1.1, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.075 * s, now + 0.18);
    nGain.gain.linearRampToValueAtTime(0.052 * s, now + 0.48);
    nGain.gain.linearRampToValueAtTime(0.064 * s, now + 0.72);
    nGain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    noise.connect(lpf).connect(nGain).connect(out);
    noise.start(now, offset, dur);

    // Subtle soft sub-bass rumble
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(64, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + dur * 0.85);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.042 * s, now + 0.22);
    subGain.gain.exponentialRampToValueAtTime(0.0005, now + dur * 0.9);
    sub.connect(subGain).connect(out);
    sub.start(now);
    sub.stop(now + dur);
  }

  public playSkyZipRing(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const buffer = this.getPinkNoiseBuffer(ctx);
    const dur = 0.44;

    // 1. Thrilling aerodynamic zip whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = false;
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 520), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 2400), now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 900), now + 0.40);
    filter.Q.setValueAtTime(2.4, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.24, now + 0.05);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    noise.connect(filter).connect(nGain).connect(out);
    noise.start(now, offset, dur);

    // 2. Soaring upward synth zip sweep
    const sweep = ctx.createOscillator();
    const sGain = ctx.createGain();
    sweep.type = 'triangle';
    sweep.frequency.setValueAtTime(320, now);
    sweep.frequency.exponentialRampToValueAtTime(1280, now + 0.24);
    sGain.gain.setValueAtTime(0.16, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sweep.connect(sGain).connect(out);
    sweep.start(now);
    sweep.stop(now + 0.30);

    // 3. Golden-cyan velocity chime
    [783.99, 1046.5, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.038;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playGeyserLift(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const buffer = this.getPinkNoiseBuffer(ctx);
    const dur = 0.56;

    // 1. Breezy rising updraft column rush
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = false;
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 360), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 1850), now + 0.32);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 1100), now + 0.52);
    filter.Q.setValueAtTime(1.8, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.09);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    noise.connect(filter).connect(nGain).connect(out);
    noise.start(now, offset, dur);

    // 2. Buoyant airy rising chord
    [392.0, 523.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.48, t + 0.32);
      gain.gain.setValueAtTime(0.095, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playPopUpPadBoing(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);

    // Elastic cartoon boing oscillation
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.13);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.21);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.28);
    gain.gain.setValueAtTime(0.30, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.32);

    // Bright spring pop overtone
    const pop = ctx.createOscillator();
    const pGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(880, now + 0.02);
    pop.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
    pGain.gain.setValueAtTime(0.15, now + 0.02);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    pop.connect(pGain).connect(out);
    pop.start(now + 0.02);
    pop.stop(now + 0.18);
  }

  public playStarfallFrenzy(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Cascading cosmic starfall sparkle chimes
    const notes = [1046.5, 1318.5, 1567.98, 2093.0, 1567.98, 1760.0];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, t + 0.18);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playComboFever(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Celebratory high-energy Combo Fever synth fanfare
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.042;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playConveyorBoost(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Sleek futuristic teal-cyan boost slide sweep
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playShockwavePulse(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Punchy plasma-ring zap pop when clipped by a timed shockwave
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 1600), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 260), now + 0.22);
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filter).connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playShockwaveDodge(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Crisp electric sparkle jump-over chime
    [659.25, 987.77, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.036;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playCrateShatter(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);

    // Cheerful hollow wooden pop + party-popper burst + sparkly reward arpeggio!
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(420, now);
    pop.frequency.exponentialRampToValueAtTime(980, now + 0.055);
    pop.frequency.exponentialRampToValueAtTime(220, now + 0.12);
    popGain.gain.setValueAtTime(0.28, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    pop.connect(popGain).connect(out);
    pop.start(now);
    pop.stop(now + 0.15);

    const buffer = this.getPinkNoiseBuffer(ctx);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 1800), now);
    filter.Q.setValueAtTime(1.4, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(filter).connect(nGain).connect(out);
    noise.start(now, Math.random() * 1.5, 0.14);

    [587.33, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + 0.04 + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playRainbowGateWhoosh(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const buffer = this.getPinkNoiseBuffer(ctx);
    const dur = 0.52;

    // 1. Shimmering prismatic wind whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.safeFreq(ctx, 460), now);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 2900), now + 0.18);
    filter.frequency.exponentialRampToValueAtTime(this.safeFreq(ctx, 1200), now + 0.48);
    filter.Q.setValueAtTime(2.0, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.24, now + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter).connect(nGain).connect(out);
    noise.start(now, Math.random() * 1.8, dur);

    // 2. Radiant rainbow major-9th ascending chime glissando
    [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      const t = now + i * 0.036;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t + 0.24);
      gain.gain.setValueAtTime(0.115, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.30);
    });
  }

  public playEmoteChime(kind: 'spin_jump' | 'wave' | 'confetti_pop' = 'spin_jump'): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutput(ctx);
    const notes =
      kind === 'spin_jump'
        ? [587.33, 880, 1174.66]
        : kind === 'wave'
          ? [659.25, 783.99, 1046.5]
          : [523.25, 659.25, 783.99, 1318.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'confetti_pop' && i === notes.length - 1 ? 'triangle' : 'sine';
      const t = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.05, t + 0.15);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }
}
