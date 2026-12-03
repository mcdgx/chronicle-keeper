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

const LEAD = [
  69, null, 72, 74, 76, null, 74, 72, 67, null, 72, 76, 79, 76, 74, null,
  65, null, 69, 72, 77, null, 76, 72, 67, 71, 74, 77, 76, 74, 71, null,
];
const ROOTS = [45, 48, 41, 43];
const midi = (note) => 440 * 2 ** ((note - 69) / 12);

export class BattleAudio {
  constructor() {
    this.muted = false;
    this.music = true;
    this.step = 0;
    this.running = false;
  }

  unlock() {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    if (!this.context) {
      this.context = new AudioContext();
      this.output = this.context.createGain();
      this.output.gain.value = this.muted ? 0 : .65;
      this.output.connect(this.context.destination);
      this.musicOutput = this.context.createGain();
      this.musicOutput.gain.value = this.music ? 1 : 0;
      this.musicOutput.connect(this.output);
    }
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
  }

  setMuted(value) {
    this.muted = value;
    if (this.context) this.output.gain.setTargetAtTime(value ? 0 : .65, this.context.currentTime, .015);
  }

  setMusic(value) {
    this.music = value;
    this.syncMusic();
  }

  setRunning(value) {
    if (value === this.running) return;
    this.running = value;
    this.syncMusic();
  }

  syncMusic() {
    if (!this.context) return;
    const enabled = this.running && this.music;
    this.musicOutput.gain.setTargetAtTime(enabled ? 1 : 0, this.context.currentTime, .02);
    if (enabled) {
      if (!this.nextBeat || this.nextBeat < this.context.currentTime) this.nextBeat = this.context.currentTime + .025;
    } else {
      this.nextBeat = 0;
    }
  }

  note(wave, note, time, length, volume, destination, end) {
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(midi(note), time);
    if (end !== undefined) oscillator.frequency.exponentialRampToValueAtTime(midi(end), time + length);
    envelope.gain.setValueAtTime(.0001, time);
    envelope.gain.linearRampToValueAtTime(volume, time + .006);
    envelope.gain.exponentialRampToValueAtTime(.0001, time + length);
    oscillator.connect(envelope);
    envelope.connect(destination);
    oscillator.start(time);
    oscillator.stop(time + length + .012);
  }

  play(name, extra = null) {
    if (!this.context || this.muted) return;
    if (name === 'parry') {
      const now = this.context.currentTime + .005;
      const chain = Math.min(8, Math.max(0, (extra?.chain ?? 1) - 1));
      const shift = chain * 2;
      this.note('triangle', 62 + shift, now, .07, .09, this.output, 48 + shift);
      this.note('triangle', 84 + shift, now + .008, .18, .075, this.output, 88 + shift);
      this.note('sine', 96 + shift, now + .018, .24, .052, this.output, 99 + shift);
      return;
    }
    if (name === 'coin') {
      const now = this.context.currentTime + .005;
      if (this.lastCoinAt && now - this.lastCoinAt < .22) this.coinStreak = Math.min(12, (this.coinStreak ?? 0) + 1);
      else this.coinStreak = 0;
      this.lastCoinAt = now;
      const shift = this.coinStreak;
      this.note('triangle', 86 + shift, now, .065, .045, this.output, 93 + shift);
      this.note('sine', 98 + shift, now + .018, .085, .032, this.output);
      return;
    }
    if (!CUES[name]) return;
    const { wave, notes } = CUES[name];
    const now = this.context.currentTime + .01;
    for (const [note, delay, length, volume, end] of notes) {
      this.note(wave, note, now + delay, length, volume, this.output, end);
    }
  }

  tick() {
    if (!this.context || this.context.state !== 'running' || !this.running || !this.music) return;
    const now = this.context.currentTime;
    if (!this.nextBeat || this.nextBeat < now) this.nextBeat = now + .015;
    while (this.nextBeat < now + .12) {
      const lead = LEAD[this.step % LEAD.length];
      const bass = ROOTS[Math.floor(this.step / 8) % ROOTS.length];
      if (lead !== null) this.note('square', lead, this.nextBeat, .135, .026, this.musicOutput);
      if (this.step % 2 === 0) {
        this.note('triangle', bass + (this.step % 4 === 2 ? 7 : 0), this.nextBeat, .22, .073, this.musicOutput);
      }
      if (this.step % 4 === 2) this.note('square', 37, this.nextBeat, .075, .018, this.musicOutput, 25);
      this.nextBeat += .166;
      this.step++;
    }
  }
}
