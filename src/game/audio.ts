import { WeaponId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private masterVolume = 0.9;
  private lastFootstepTime = 0;
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private getOutput(): AudioNode {
    if (this.masterGain) return this.masterGain;
    return this.ctx!.destination;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (mute) this.stopAirLoop();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : this.masterVolume, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public updateAirLoop(active: boolean, intensity: number): void {
    if (!active || this.muted || !this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') {
      if (this.windGain && this.ctx) {
        this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }

    if (!this.windSrc) {
      this.windSrc = this.ctx.createBufferSource();
      this.windSrc.buffer = this.noiseBuffer;
      this.windSrc.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 0.8;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;

      this.windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.getOutput());
      this.windSrc.start();
    }

    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, intensity));
    this.windFilter?.frequency.setTargetAtTime(240 + clamped * 480, now, 0.1);
    this.windGain?.gain.setTargetAtTime(0.05 + clamped * 0.14, now, 0.1);
  }

  public stopAirLoop(): void {
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public playParachuteOpen(): void {
    if (!this.canPlay() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.18);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.42);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput());
    src.start(now);
    src.stop(now + 0.46);
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.0;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private canPlay(): boolean {
    if (this.muted) return false;
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx.state === 'running';
  }

  public playGunshot(weapon: WeaponId, distance = 0, suppressed = false): void {
    if (!this.canPlay() || !this.ctx || !this.noiseBuffer) return;
    const maxRange = suppressed ? 55 : 130;
    const atten = Math.max(0.03, 1 - distance / maxRange);
    if (atten <= 0.04) return;

    const now = this.ctx.currentTime;
    const master = this.ctx.createGain();
    master.gain.setValueAtTime(atten * (suppressed ? 0.19 : 0.35), now);
    master.connect(this.getOutput());

    // Noise burst (gunpowder crack or suppressed pneumatic puff)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = suppressed ? 'lowpass' : weapon === 'shotgun' ? 'lowpass' : 'bandpass';
    filter.frequency.setValueAtTime(
      suppressed
        ? 720
        : weapon === 'sniper'
          ? 1900
          : weapon === 'shotgun'
            ? 950
            : weapon === 'smg'
              ? 1750
              : 1450,
      now
    );
    filter.Q.setValueAtTime(suppressed ? 1.5 : weapon === 'sniper' ? 1.2 : 0.7, now);

    const nGain = this.ctx.createGain();
    const dur = suppressed ? 0.07 : weapon === 'sniper' ? 0.24 : weapon === 'shotgun' ? 0.22 : weapon === 'smg' ? 0.08 : 0.11;
    nGain.gain.setValueAtTime(suppressed ? 0.75 : weapon === 'shotgun' ? 1.2 : weapon === 'smg' ? 0.72 : 0.9, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(master);
    noise.start(now);
    noise.stop(now + dur);

    // Punchy low body oscillator
    const osc = this.ctx.createOscillator();
    osc.type = suppressed ? 'sine' : weapon === 'sniper' ? 'sawtooth' : 'triangle';
    const startFreq = suppressed ? 165 : weapon === 'sniper' ? 280 : weapon === 'shotgun' ? 155 : weapon === 'smg' ? 260 : 220;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(suppressed ? 55 : 38, now + dur * 0.8);

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(suppressed ? 0.48 : weapon === 'sniper' ? 0.9 : 0.65, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);

    osc.connect(oGain);
    oGain.connect(master);
    osc.start(now);
    osc.stop(now + dur * 0.9);
  }

  public playHeadshot(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1760, now);
    osc.frequency.exponentialRampToValueAtTime(2480, now + 0.09);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playExplosion(distance = 0): void {
    if (!this.canPlay() || !this.ctx || !this.noiseBuffer) return;
    const atten = Math.max(0.08, 1 - distance / 120);
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.55);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55 * atten, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.getOutput());
    noise.start(now);
    noise.stop(now + 0.62);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.5 * atten, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(sGain);
    sGain.connect(this.getOutput());
    sub.start(now);
    sub.stop(now + 0.5);
  }

  public playSkillActivate(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [440, 659.25, 880, 1174.66].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.25);
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.26);
    });
  }

  public playFootstep(sprinting: boolean): void {
    if (!this.canPlay() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const minInterval = sprinting ? 0.28 : 0.4;
    if (now - this.lastFootstepTime < minInterval) return;
    this.lastFootstepTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420 + Math.random() * 140, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(sprinting ? 0.09 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput());
    src.start(now);
    src.stop(now + 0.08);
  }

  public playReload(stage: 'start' | 'finish' = 'start'): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(stage === 'start' ? 520 : 780, now);
    osc.frequency.exponentialRampToValueAtTime(stage === 'start' ? 240 : 1120, now + 0.07);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(now);
    osc.stop(now + 0.09);

    if (stage === 'finish') {
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(980, now + 0.06);
      osc2.frequency.exponentialRampToValueAtTime(620, now + 0.13);
      const gain2 = this.ctx.createGain();
      gain2.gain.setValueAtTime(0.11, now + 0.06);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc2.connect(gain2);
      gain2.connect(this.getOutput());
      osc2.start(now + 0.06);
      osc2.stop(now + 0.15);
    }
  }

  public playGlooDeploy(): void {
    if (!this.canPlay() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Ice crystal shimmer + bass thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.25);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.28, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g1);
    g1.connect(this.getOutput());
    osc.start(now);
    osc.stop(now + 0.27);

    const chime = this.ctx.createOscillator();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(1240, now);
    chime.frequency.exponentialRampToValueAtTime(2180, now + 0.18);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.12, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    chime.connect(g2);
    g2.connect(this.getOutput());
    chime.start(now);
    chime.stop(now + 0.23);
  }

  public playHitmarker(isKill: boolean): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isKill ? 1480 : 1050, now);
    osc.frequency.exponentialRampToValueAtTime(isKill ? 1980 : 620, now + 0.07);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isKill ? 0.18 : 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isKill ? 0.12 : 0.075));

    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playPlayerHurt(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playPickup(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [660, 880].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.1, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.12);
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.13);
    });
  }

  public playHeal(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.11, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.22);
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.24);
    });
  }

  public playInhaler(): void {
    if (!this.canPlay() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1400, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput());
    src.start(now);
    src.stop(now + 0.18);
  }

  public playJumpPad(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.34);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playCoin(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [987.77, 1318.51].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.11, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.16);
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.18);
    });
  }

  public playPurchase(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.13, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.18);
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.2);
    });
  }

  public playRedZoneWarning(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(640, now + 0.25);
    osc.frequency.linearRampToValueAtTime(380, now + 0.5);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(now);
    osc.stop(now + 0.54);
  }

  public playVictory(): void {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }
}
