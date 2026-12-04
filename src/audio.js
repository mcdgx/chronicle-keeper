const CUES = {
  select: { wave: 'square', notes: [[76, 0, .055, .034], [81, .04, .07, .027]] },
  cancel: { wave: 'triangle', notes: [[62, 0, .06, .045, 53]] },
  slash: { wave: 'sawtooth', notes: [[52, 0, .13, .064, 25], [79, .015, .07, .025, 46]] },
  heavy: { wave: 'sawtooth', notes: [[43, 0, .2, .085, 22], [55, .01, .14, .05, 31]] },
  crit: { wave: 'sawtooth', notes: [[60, 0, .16, .08, 28], [88, .008, .18, .055, 84]] },
  block: { wave: 'triangle', notes: [[58, 0, .08, .085, 41], [86, .01, .16, .062, 82], [93, .018, .12, .038, 89]] },
  ice: { wave: 'triangle', notes: [[88, 0, .19, .07], [94, .055, .18, .06], [100, .12, .23, .037]] },
  thunder: { wave: 'sawtooth', notes: [[75, 0, .12, .053, 35], [59, .04, .2, .06, 26], [38, .095, .24, .057, 25]] },
  fire: { wave: 'sawtooth', notes: [[54, 0, .22, .07, 36], [66, .03, .2, .05, 42]] },
  wind: { wave: 'triangle', notes: [[72, 0, .18, .05, 84], [84, .04, .2, .04, 74]] },
  earth: { wave: 'sawtooth', notes: [[38, 0, .26, .09, 24], [46, .03, .22, .06, 28]] },
  holy: { wave: 'triangle', notes: [[72, 0, .24, .065], [79, .04, .26, .06], [84, .08, .3, .06], [88, .12, .35, .05]] },
  dark: { wave: 'sawtooth', notes: [[48, 0, .28, .07, 30], [61, .02, .26, .045, 55]] },
  heal: { wave: 'triangle', notes: [[72, 0, .19, .085], [76, .09, .22, .075], [79, .18, .25, .07], [84, .27, .32, .065]] },
  buff: { wave: 'triangle', notes: [[60, 0, .1, .065], [67, .07, .13, .065], [72, .14, .24, .068]] },
  soul: { wave: 'square', notes: [[55, 0, .17, .045], [67, .12, .13, .043], [72, .22, .13, .047], [79, .31, .44, .043], [84, .43, .37, .033]] },
  'soul-charge': { wave: 'triangle', notes: [[60, 0, .22, .055, 79], [84, .18, .22, .06]] },
  'stagger-break': { wave: 'sawtooth', notes: [[46, 0, .3, .09, 24], [76, .02, .18, .055, 62]] },
  warning: { wave: 'sawtooth', notes: [[43, 0, .22, .052], [49, .2, .19, .052], [43, .41, .29, .055]] },
  victory: { wave: 'square', notes: [[60, 0, .16, .05], [64, .16, .17, .05], [67, .33, .18, .05], [72, .49, .55, .05], [76, .66, .41, .037], [79, .79, .46, .03]] },
  defeat: { wave: 'triangle', notes: [[65, 0, .25, .07], [64, .23, .26, .065], [60, .47, .3, .064], [53, .73, .67, .065]] },
  'loot-bag': { wave: 'triangle', notes: [[54, 0, .06, .065, 62], [79, .028, .12, .052], [86, .065, .15, .042]] },
  'loot-box': { wave: 'triangle', notes: [[44, 0, .09, .085, 34], [74, .035, .07, .05, 81], [86, .075, .16, .055]] },
  'loot-silver': { wave: 'triangle', notes: [[76, 0, .22, .055], [83, .035, .24, .052], [88, .075, .28, .05], [95, .115, .32, .045]] },
  'loot-gold': { wave: 'triangle', notes: [[40, 0, .16, .11, 28], [67, .04, .18, .06], [72, .09, .18, .06], [76, .14, .22, .062], [79, .19, .26, .065], [84, .25, .42, .07], [91, .32, .48, .052]] },
  'parry-stance': { wave: 'triangle', notes: [[74, 0, .045, .042, 81]] },
  'parry-miss': { wave: 'triangle', notes: [[52, 0, .085, .045, 42]] },
  transition: { wave: 'triangle', notes: [[56, 0, .18, .05, 42]] },
};

export const SFX_CUES = {
  select: { key: 'select', url: './assets/audio/sfx/select.mp3', gain: 0.58, pitchJitter: 0.02 },
  cancel: { key: 'cancel', url: './assets/audio/sfx/cancel.mp3', gain: 0.55, pitchJitter: 0.02 },
  slash: { key: 'slash', url: './assets/audio/sfx/slash.mp3', gain: 0.84, pitchJitter: 0.045 },
  heavy: { key: 'heavy', url: './assets/audio/sfx/heavy.mp3', gain: 0.92, pitchJitter: 0.04 },
  crit: { key: 'crit', url: './assets/audio/sfx/crit.mp3', gain: 0.95, pitchJitter: 0.035 },
  block: { key: 'block', url: './assets/audio/sfx/block.mp3', gain: 0.80, pitchJitter: 0.04 },
  parry: { key: 'parry', url: './assets/audio/sfx/parry.mp3', gain: 0.86, pitchJitter: 0.015 },
  'parry-stance': { key: 'parry-stance', url: './assets/audio/sfx/parry-stance.mp3', gain: 0.66, pitchJitter: 0.025 },
  'parry-miss': { key: 'parry-miss', url: './assets/audio/sfx/parry-miss.mp3', gain: 0.62, pitchJitter: 0.03 },
  'stagger-break': { key: 'stagger-break', url: './assets/audio/sfx/stagger-break.mp3', gain: 0.96, pitchJitter: 0.02 },
  ice: { key: 'ice', url: './assets/audio/sfx/ice.mp3', gain: 0.84, pitchJitter: 0.04 },
  thunder: { key: 'thunder', url: './assets/audio/sfx/thunder.mp3', gain: 0.90, pitchJitter: 0.04 },
  fire: { key: 'fire', url: './assets/audio/sfx/fire.mp3', gain: 0.88, pitchJitter: 0.04 },
  wind: { key: 'wind', url: './assets/audio/sfx/wind.mp3', gain: 0.80, pitchJitter: 0.045 },
  earth: { key: 'earth', url: './assets/audio/sfx/earth.mp3', gain: 0.92, pitchJitter: 0.035 },
  holy: { key: 'holy', url: './assets/audio/sfx/holy.mp3', gain: 0.82, pitchJitter: 0.02 },
  dark: { key: 'dark', url: './assets/audio/sfx/dark.mp3', gain: 0.88, pitchJitter: 0.035 },
  heal: { key: 'heal', url: './assets/audio/sfx/heal.mp3', gain: 0.78, pitchJitter: 0.015 },
  buff: { key: 'buff', url: './assets/audio/sfx/buff.mp3', gain: 0.76, pitchJitter: 0.015 },
  soul: { key: 'soul', url: './assets/audio/sfx/soul.mp3', gain: 0.90, pitchJitter: 0.01 },
  'soul-charge': { key: 'soul-charge', url: './assets/audio/sfx/soul-charge.mp3', gain: 0.80, pitchJitter: 0.015 },
  warning: { key: 'warning', url: './assets/audio/sfx/warning.mp3', gain: 0.85, pitchJitter: 0.01 },
  victory: { key: 'victory', url: './assets/audio/sfx/victory.mp3', gain: 0.82, pitchJitter: 0 },
  defeat: { key: 'defeat', url: './assets/audio/sfx/defeat.mp3', gain: 0.82, pitchJitter: 0 },
  'loot-bag': { key: 'loot-bag', url: './assets/audio/sfx/loot-bag.mp3', gain: 0.74, pitchJitter: 0.03 },
  'loot-box': { key: 'loot-box', url: './assets/audio/sfx/loot-box.mp3', gain: 0.78, pitchJitter: 0.02 },
  'loot-silver': { key: 'loot-silver', url: './assets/audio/sfx/loot-silver.mp3', gain: 0.80, pitchJitter: 0.015 },
  'loot-gold': { key: 'loot-gold', url: './assets/audio/sfx/loot-gold.mp3', gain: 0.86, pitchJitter: 0.01 },
  coin: { key: 'coin', url: './assets/audio/sfx/coin.mp3', gain: 0.65, pitchJitter: 0.02 },
  transition: { key: 'transition', url: './assets/audio/sfx/transition.mp3', gain: 0.70, pitchJitter: 0.025 },
};

export const BGM_TRACKS = {
  overworld: { key: 'overworld', url: './assets/audio/overworld.mp3', loopStart: 30.952, loopEnd: 171.134, gain: 0.72 },
  battle: { key: 'battle_normal', url: './assets/audio/battle_normal.mp3', loopStart: 18.634, loopEnd: 128.006, gain: 0.72 },
  boss: { key: 'battle_boss', url: './assets/audio/battle_boss.mp3', loopStart: 20.573, loopEnd: 226.917, gain: 0.72 },
  victory: { key: 'victory', url: './assets/audio/victory.mp3', loopStart: 28.015, loopEnd: 170.660, gain: 0.72 },
};

const CROSSFADE_SEC = 0.55;
const PAUSED_DUCK_GAIN = 0.22;
const SFX_COOLDOWN_SEC = 0.022;
const midi = (note) => 440 * 2 ** ((note - 69) / 12);

export class BattleAudio {
  constructor() {
    this.muted = false;
    this.music = true;
    this.running = false;
    this.paused = false;
    this.desiredTrack = null;
    this.activeTrack = null;
    this.activeNode = null;
    this.buffers = new Map();
    this.loading = new Map();
    this.sfxBuffers = new Map();
    this.sfxLoading = new Map();
    this.lastPlayedAt = new Map();
    this.sfxPreloadStarted = false;
    this.transitionToken = 0;
  }

  unlock() {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    if (!this.context) {
      this.context = new AudioContext();
      this.output = this.context.createGain();
      this.output.gain.value = this.muted ? 0 : 0.65;
      this.output.connect(this.context.destination);

      this.musicOutput = this.context.createGain();
      this.musicOutput.gain.value = this.music ? (this.paused ? PAUSED_DUCK_GAIN : 1) : 0;
      this.musicOutput.connect(this.output);

      this.sfxLimiter = this.context.createDynamicsCompressor();
      this.sfxLimiter.threshold.value = -6;
      this.sfxLimiter.knee.value = 8;
      this.sfxLimiter.ratio.value = 6;
      this.sfxLimiter.attack.value = 0.002;
      this.sfxLimiter.release.value = 0.09;
      this.sfxLimiter.connect(this.output);

      this.sfxOutput = this.context.createGain();
      this.sfxOutput.gain.value = 1.05;
      this.sfxOutput.connect(this.sfxLimiter);
    }
    this.preloadSfx();
    if (this.context.state === 'suspended') {
      this.context.resume().then(() => this.syncMusic()).catch(() => {});
    } else {
      this.syncMusic();
    }
  }

  async loadSfxBuffer(name) {
    const meta = SFX_CUES[name];
    if (!meta || !this.context) return null;
    if (this.sfxBuffers.has(name)) return this.sfxBuffers.get(name);
    if (this.sfxLoading.has(name)) return this.sfxLoading.get(name);

    const promise = (async () => {
      try {
        const embeddedUri = typeof packedAssets !== 'undefined' ? packedAssets?.sfx?.[meta.key] : null;
        const response = await fetch(embeddedUri || meta.url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const arrayBuffer = await response.arrayBuffer();
        const decoded = await this.context.decodeAudioData(arrayBuffer);
        this.sfxBuffers.set(name, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.sfxLoading.delete(name);
      }
    })();

    this.sfxLoading.set(name, promise);
    return promise;
  }

  preloadSfx() {
    if (!this.context || this.sfxPreloadStarted) return;
    this.sfxPreloadStarted = true;
    for (const key of Object.keys(SFX_CUES)) {
      this.loadSfxBuffer(key);
    }
  }

  setMuted(value) {
    this.muted = Boolean(value);
    if (this.context) {
      this.output.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.context.currentTime, 0.02);
    }
  }

  setMusic(value) {
    this.music = Boolean(value);
    this.syncMusic();
  }

  setRunning(value) {
    const next = Boolean(value);
    if (next === this.running) return;
    this.running = next;
    if (next && !this.desiredTrack) this.desiredTrack = 'battle';
    this.syncMusic();
  }

  setPaused(value) {
    const next = Boolean(value);
    if (next === this.paused) return;
    this.paused = next;
    this.syncMusicGain();
  }

  setTrack(name) {
    const next = name && BGM_TRACKS[name] ? name : null;
    if (next === this.desiredTrack && (next === this.activeTrack || !this.music)) return;
    this.desiredTrack = next;
    this.syncMusic();
  }

  syncMusicGain() {
    if (!this.context || !this.musicOutput) return;
    const target = this.music ? (this.paused ? PAUSED_DUCK_GAIN : 1) : 0;
    this.musicOutput.gain.setTargetAtTime(target, this.context.currentTime, 0.08);
  }

  async loadTrackBuffer(name) {
    const meta = BGM_TRACKS[name];
    if (!meta || !this.context) return null;
    if (this.buffers.has(name)) return this.buffers.get(name);
    if (this.loading.has(name)) return this.loading.get(name);

    const promise = (async () => {
      try {
        const embeddedUri = typeof packedAssets !== 'undefined' ? packedAssets?.audio?.[meta.key] : null;
        const response = await fetch(embeddedUri || meta.url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const arrayBuffer = await response.arrayBuffer();
        const decoded = await this.context.decodeAudioData(arrayBuffer);
        this.buffers.set(name, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(name);
      }
    })();

    this.loading.set(name, promise);
    return promise;
  }

  stopActiveNode(fadeSec = CROSSFADE_SEC) {
    const prev = this.activeNode;
    this.activeNode = null;
    this.activeTrack = null;
    if (!prev || !this.context) return;
    const now = this.context.currentTime;
    try {
      prev.gain.gain.cancelScheduledValues(now);
      prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
      prev.gain.gain.linearRampToValueAtTime(0, now + fadeSec);
      prev.source.stop(now + fadeSec + 0.05);
    } catch {}
  }

  syncMusic() {
    this.syncMusicGain();
    if (!this.context || this.context.state !== 'running') return;
    const targetTrack = this.music ? this.desiredTrack : null;

    if (!targetTrack) {
      this.transitionToken++;
      if (this.activeNode) this.stopActiveNode(0.35);
      return;
    }

    if (this.activeTrack === targetTrack && this.activeNode) return;

    const token = ++this.transitionToken;
    this.loadTrackBuffer(targetTrack).then((buffer) => {
      if (!buffer || token !== this.transitionToken) return;
      if (!this.context || this.context.state !== 'running' || !this.music || this.desiredTrack !== targetTrack) return;

      const meta = BGM_TRACKS[targetTrack];
      const now = this.context.currentTime;

      if (this.activeNode) this.stopActiveNode(CROSSFADE_SEC);

      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = Math.min(meta.loopStart, Math.max(0, buffer.duration - 0.1));
      source.loopEnd = Math.min(meta.loopEnd, buffer.duration);

      const gain = this.context.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(meta.gain, now + CROSSFADE_SEC);

      source.connect(gain);
      gain.connect(this.musicOutput);
      source.start(now);

      this.activeTrack = targetTrack;
      this.activeNode = { id: targetTrack, source, gain };
    });
  }

  note(wave, note, time, length, volume, destination, end) {
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(midi(note), time);
    if (end !== undefined) oscillator.frequency.exponentialRampToValueAtTime(midi(end), time + length);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(volume, time + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + length);
    oscillator.connect(envelope);
    envelope.connect(destination);
    oscillator.start(time);
    oscillator.stop(time + length + 0.012);
  }

  play(name, extra = null) {
    if (!this.context || this.muted || !name) return;
    if (name === 'victory' && this.music) return;

    const now = this.context.currentTime;
    const prevAt = this.lastPlayedAt.get(name) ?? -1;
    if (prevAt >= 0 && now - prevAt < SFX_COOLDOWN_SEC) return;
    this.lastPlayedAt.set(name, now);

    const meta = SFX_CUES[name];
    const buffer = meta ? this.sfxBuffers.get(name) : null;
    if (buffer && this.sfxOutput) {
      const source = this.context.createBufferSource();
      source.buffer = buffer;

      let rate = 1;
      if (name === 'parry') {
        const chain = Math.min(8, Math.max(0, (extra?.chain ?? 1) - 1));
        rate *= 2 ** ((chain * 1.5) / 12);
      } else if (name === 'coin') {
        if (this.lastCoinAt && now - this.lastCoinAt < 0.22) this.coinStreak = Math.min(12, (this.coinStreak ?? 0) + 1);
        else this.coinStreak = 0;
        this.lastCoinAt = now;
        rate *= 2 ** (this.coinStreak / 12);
      }
      if (meta.pitchJitter) {
        rate *= 1 + (Math.random() * 2 - 1) * meta.pitchJitter;
      }
      source.playbackRate.setValueAtTime(Math.max(0.5, Math.min(2.2, rate)), now);

      const intensity = Number.isFinite(extra?.intensity) ? Math.max(0.45, Math.min(1.4, extra.intensity)) : 1;
      const gain = this.context.createGain();
      gain.gain.setValueAtTime((meta.gain ?? 0.8) * intensity, now);

      source.connect(gain);
      gain.connect(this.sfxOutput);
      source.start(now + 0.002);
      return;
    }

    if (meta && !this.sfxLoading.has(name)) {
      this.loadSfxBuffer(name);
    }

    // Synth fallback while buffers decode on very first click
    if (name === 'parry') {
      const t = now + 0.005;
      const chain = Math.min(8, Math.max(0, (extra?.chain ?? 1) - 1));
      const shift = chain * 2;
      this.note('triangle', 62 + shift, t, 0.07, 0.09, this.output, 48 + shift);
      this.note('triangle', 84 + shift, t + 0.008, 0.18, 0.075, this.output, 88 + shift);
      this.note('sine', 96 + shift, t + 0.018, 0.24, 0.052, this.output, 99 + shift);
      return;
    }
    if (name === 'coin') {
      const t = now + 0.005;
      if (this.lastCoinAt && t - this.lastCoinAt < 0.22) this.coinStreak = Math.min(12, (this.coinStreak ?? 0) + 1);
      else this.coinStreak = 0;
      this.lastCoinAt = t;
      const shift = this.coinStreak;
      this.note('triangle', 86 + shift, t, 0.065, 0.045, this.output, 93 + shift);
      this.note('sine', 98 + shift, t + 0.018, 0.085, 0.032, this.output);
      return;
    }
    const cue = CUES[name] ?? CUES.slash;
    const t = now + 0.01;
    for (const [note, delay, length, volume, end] of cue.notes) {
      this.note(cue.wave, note, t + delay, length, volume, this.output, end);
    }
  }

  tick() {}
}
