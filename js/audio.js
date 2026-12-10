// 절차적 Web Audio 효과음 엔진 + 아이패드 사파리 첫 터치 unlock(700ms 폴백)

const waitUpTo = (promise, ms) =>
  Promise.race([Promise.resolve(promise).catch(() => {}), new Promise((r) => setTimeout(r, ms))]);

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.noiseBuf = null;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx({ latencyHint: "interactive" });
      // 짧은 화이트 노이즈 버퍼 재사용 (분필 사각·가발 뜯김·바람 소리)
      const sr = this.ctx.sampleRate || 44100;
      const len = Math.floor(sr * 0.6);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.ctx;
  }

  // 반드시 터치/클릭 핸들러 안에서 동기로 호출한다.
  async unlock() {
    try {
      if (navigator.audioSession && navigator.audioSession.type !== "playback") {
        navigator.audioSession.type = "playback";
      }
    } catch (_) {}

    const ctx = this._ensureCtx();
    if (!ctx) return false;

    try {
      // iOS 무음/잠금 해제용 1샘플 무음 버퍼 재생
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch (_) {}

    if (ctx.state !== "running") {
      await waitUpTo(ctx.resume(), 700);
    }
    this.unlocked = ctx.state === "running";
    return this.unlocked;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _ready() {
    if (this.muted) return null;
    const ctx = this._ensureCtx();
    if (!ctx) return null;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  _tone(freqStart, freqEnd, dur, type = "sine", vol = 0.14, delay = 0) {
    const ctx = this._ready();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freqStart), t);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (_) {}
  }

  _noise(dur, filterFreq, q = 3, vol = 0.08, delay = 0) {
    const ctx = this._ready();
    if (!ctx || !this.noiseBuf) return;
    try {
      const t = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(filterFreq, t);
      filter.Q.setValueAtTime(q, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch (_) {}
  }

  uiTap() {
    this._tone(580, 740, 0.055, "triangle", 0.09);
  }

  doorCreak() {
    // 삐걱거리는 나무 문 열림
    this._tone(165, 295, 0.36, "sawtooth", 0.07, 0.05);
    this._tone(275, 210, 0.42, "sawtooth", 0.06, 0.36);
    this._noise(0.18, 520, 2.2, 0.05, 0.02);
  }

  sitDown() {
    this._tone(150, 75, 0.14, "triangle", 0.16, 0);
    this._noise(0.1, 320, 1.5, 0.07, 0.02);
  }

  chalkTick() {
    // 분필 사각 소리 (경고 전조 시 멈추므로 아주 짧고 명료하게)
    const f = 2200 + Math.random() * 900;
    this._noise(0.045, f, 6, 0.032);
  }

  stretch(progress = 0.5) {
    const f = 190 + progress * 240;
    this._tone(f, f + 35, 0.05, "triangle", 0.045);
  }

  pluck(grade = "normal") {
    if (grade === "pin") {
      // 쩍—! 가발 벨크로 뜯김
      this._noise(0.22, 1600, 1.8, 0.22, 0);
      this._tone(340, 110, 0.2, "sawtooth", 0.14, 0);
      return;
    }
    if (grade === "gold") {
      // SSR 황금 가닥: 뿅! + 반짝이는 차임
      this._tone(420, 1080, 0.12, "sine", 0.2, 0);
      this._tone(880, 1320, 0.18, "triangle", 0.14, 0.05);
      this._tone(1320, 1760, 0.22, "sine", 0.13, 0.1);
      return;
    }
    if (grade === "gray") {
      // 새치: 맑은 뿅!
      this._tone(360, 920, 0.11, "sine", 0.18, 0);
      this._tone(1040, 1280, 0.09, "triangle", 0.08, 0.04);
      return;
    }
    // 일반 검은 가닥: 탱글한 뿅!
    this._tone(260, 780, 0.1, "sine", 0.19, 0);
    this._tone(720, 520, 0.06, "triangle", 0.08, 0.06);
  }

  grabberExtend() {
    this._tone(240, 440, 0.18, "square", 0.06, 0);
    this._tone(440, 560, 0.12, "triangle", 0.07, 0.12);
  }

  grabberRetract() {
    this._tone(480, 220, 0.18, "triangle", 0.06, 0);
  }

  warnAlert() {
    // 날카로운 ! 경고음
    this._tone(740, 880, 0.09, "square", 0.12, 0);
    this._tone(980, 1180, 0.12, "square", 0.11, 0.09);
  }

  turnAround(isFake = false) {
    if (isFake) {
      this._tone(280, 410, 0.14, "triangle", 0.1, 0);
      return;
    }
    this._tone(170, 68, 0.2, "sawtooth", 0.15, 0);
    this._noise(0.14, 420, 1.5, 0.09, 0);
  }

  sob() {
    this._tone(460, 320, 0.16, "sine", 0.08, 0);
    this._tone(420, 290, 0.18, "sine", 0.07, 0.2);
  }

  windowThrow() {
    // 만화 슬랩스틱 슝— ✨
    this._tone(1100, 240, 0.65, "sine", 0.16, 0.05);
    this._noise(0.45, 900, 1.2, 0.1, 0.08);
    this._tone(1320, 1980, 0.22, "triangle", 0.11, 0.62);
  }

  bellRing() {
    // 딩동댕동 학교 종소리
    const notes = [659.25, 523.25, 587.33, 392.0];
    notes.forEach((f, idx) => {
      this._tone(f, f * 0.995, 0.34, "sine", 0.14, idx * 0.22);
      this._tone(f * 2, f * 1.99, 0.22, "triangle", 0.05, idx * 0.22);
    });
  }

  stampSlam(good = true) {
    this._tone(140, 48, 0.22, "triangle", 0.24, 0);
    this._noise(0.12, 300, 1.2, 0.14, 0);
    if (good) {
      this._tone(523.25, 523.25, 0.14, "triangle", 0.12, 0.12);
      this._tone(659.25, 659.25, 0.14, "triangle", 0.12, 0.22);
      this._tone(783.99, 783.99, 0.3, "triangle", 0.14, 0.32);
    } else {
      // 코믹 실패 트롬본
      this._tone(246.94, 233.08, 0.22, "sawtooth", 0.09, 0.14);
      this._tone(220.0, 185.0, 0.42, "sawtooth", 0.1, 0.36);
    }
  }

  coinSell() {
    this._tone(987.77, 987.77, 0.08, "sine", 0.13, 0);
    this._tone(1318.51, 1318.51, 0.22, "sine", 0.14, 0.08);
  }

  buyItem() {
    this._tone(587.33, 880, 0.12, "triangle", 0.13, 0);
    this._tone(880, 1174.66, 0.16, "triangle", 0.12, 0.1);
  }

  wigCoverSuccess() {
    this._tone(523.25, 783.99, 0.12, "sine", 0.16, 0);
    this._tone(783.99, 1046.5, 0.22, "triangle", 0.14, 0.1);
  }

  overtimeAlert() {
    this._tone(440, 660, 0.15, "triangle", 0.13, 0);
    this._tone(660, 880, 0.22, "triangle", 0.13, 0.15);
  }
}
