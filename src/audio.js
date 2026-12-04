const CUES = {
  select: { wave: 'square', notes: [[76, 0, .055, .034], [81, .04, .07, .027]] },
  slash: { wave: 'sawtooth', notes: [[52, 0, .13, .064, 25], [79, .015, .07, .025, 46]] },
  block: { wave: 'triangle', notes: [[58, 0, .08, .085, 41], [86, .01, .16, .062, 82], [93, .018, .12, .038, 89]] },
  ice: { wave: 'triangle', notes: [[88, 0, .19, .07], [94, .055, .18, .06], [100, .12, .23, .037]] },
  thunder: { wave: 'sawtooth', notes: [[75, 0, .12, .053, 35], [59, .04, .2, .06, 26], [38, .095, .24, .057, 25]] },
  heal: { wave: 'triangle', notes: [[72, 0, .19, .085], [76, .09, .22, .075], [79, .18, .25, .07], [84, .27, .32, .065]] },
  buff: { wave: 'triangle', notes: [[60, 0, .1, .065], [67, .07, .13, .065], [72, .14, .24, .068]] },
  soul: { wave: 'square', notes: [[55, 0, .17, .045], [67, .12, .13, .043], [72, .22, .13, .047], [79, .31, .44, .043], [84, .43, .37, .033]] },
  warning: { wave: 'sawtooth', notes: [[43, 0, .22, .052], [49, .2, .19, .052], [43, .41, .29, .055]] },
  victory: { wave: 'square', notes: [[60, 0, .16, .05], [64, .16, .17, .05], [67, .33, .18, .05], [72, .49, .55, .05], [76, .66, .41, .037], [79, .79, .46, .03]] },
  defeat: { wave: 'triangle', notes: [[65, 0, .25, .07], [64, .23, .26, .065], [60, .47, .3, .064], [53, .73, .67, .065]] },
  'loot-bag': { wave: 'triangle', notes: [[54, 0, .06, .065, 62], [79, .028, .12, .052], [86, .065, .15, .042]] },
  'loot-box': { wave: 'triangle', notes: [[44, 0, .09, .085, 34], [74, .035, .07, .05, 81], [86, .075, .16, .055]] },
  'loot-silver': { wave: 'triangle', notes: [[76, 0, .22, .055], [83, .035, .24, .052], [88, .075, .28, .05], [95, .115, .32, .045]] },
  'loot-gold': { wave: 'triangle', notes: [[40, 0, .16, .11, 28], [67, .04, .18, .06], [72, .09, .18, .06], [76, .14, .22, .062], [79, .19, .26, .065], [84, .25, .42, .07], [91, .32, .48, .052]] },
  'parry-stance': { wave: 'triangle', notes: [[74, 0, .045, .042, 81]] },
  'parry-miss': { wave: 'triangle', notes: [[52, 0, .085, .045, 42]] },
};

export const BGM_TRACKS = {
  overworld: { key: 'overworld', url: './assets/audio/overworld.mp3', loopStart: 30.952, loopEnd: 171.134, gain: 0.72 },
  battle: { key: 'battle_normal', url: './assets/audio/battle_normal.mp3', loopStart: 18.634, loopEnd: 128.006, gain: 0.72 },
  boss: { key: 'battle_boss', url: './assets/audio/battle_boss.mp3', loopStart: 20.573, loopEnd: 226.917, gain: 0.72 },
  victory: { key: 'victory', url: './assets/audio/victory.mp3', loopStart: 28.015, loopEnd: 170.660, gain: 0.72 },
};

const CROSSFADE_SEC = 0.55;
const PAUSED_DUCK_GAIN = 0.22;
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
    }
    if (this.context.state === 'suspended') {
      this.context.resume().then(() => this.syncMusic()).catch(() => {});
    } else {
      this.syncMusic();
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
    if (!this.context || this.muted) return;
    if (name === 'victory' && this.music) return;
    if (name === 'parry') {
      const now = this.context.currentTime + 0.005;
      const chain = Math.min(8, Math.max(0, (extra?.chain ?? 1) - 1));
      const shift = chain * 2;
      this.note('triangle', 62 + shift, now, 0.07, 0.09, this.output, 48 + shift);
      this.note('triangle', 84 + shift, now + 0.008, 0.18, 0.075, this.output, 88 + shift);
      this.note('sine', 96 + shift, now + 0.018, 0.24, 0.052, this.output, 99 + shift);
      return;
    }
    if (name === 'coin') {
      const now = this.context.currentTime + 0.005;
      if (this.lastCoinAt && now - this.lastCoinAt < 0.22) this.coinStreak = Math.min(12, (this.coinStreak ?? 0) + 1);
      else this.coinStreak = 0;
      this.lastCoinAt = now;
      const shift = this.coinStreak;
      this.note('triangle', 86 + shift, now, 0.065, 0.045, this.output, 93 + shift);
      this.note('sine', 98 + shift, now + 0.018, 0.085, 0.032, this.output);
      return;
    }
    if (!CUES[name]) return;
    const { wave, notes } = CUES[name];
    const now = this.context.currentTime + 0.01;
    for (const [note, delay, length, volume, end] of notes) {
      this.note(wave, note, now + delay, length, volume, this.output, end);
    }
  }

  tick() {}
}
