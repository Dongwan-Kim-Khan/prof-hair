// 효과음 엔진: ZzFX(MIT) 프리셋 + CC0 'UI Bubble Pop'(assets/pop.wav) 레이어
// - ZzFX 모듈은 로드 순간 AudioContext 를 만들기 때문에 동적 import 로 감싸고,
//   첫 터치 핸들러 안에서 동기적으로 audioSession·resume·무음 버퍼를 호출한다 (700ms 폴백).

const waitUpTo = (promise, ms) =>
  Promise.race([Promise.resolve(promise).catch(() => {}), new Promise((r) => setTimeout(r, ms))]);

// 구형 사파리: webkitAudioContext 별칭
try {
  if (typeof window !== "undefined" && !window.AudioContext && window.webkitAudioContext) {
    window.AudioContext = window.webkitAudioContext;
  }
} catch (_) {}

// ZzFX 파라미터 순서:
// volume, randomness, frequency, attack, sustain, release, shape, shapeCurve, slide, deltaSlide,
// pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay, sustainVolume, decay, tremolo, filter
const P = {
  pop: [1.1, 0.04, 420, 0.004, 0.02, 0.07, 0, 1.7, 48, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.02],
  popHi: [0.9, 0.02, 880, 0.002, 0.03, 0.12, 0, 1.4, 30, 0, 440, 0.04, 0, 0, 0, 0, 0, 0.6, 0.02],
  stretch: [0.45, 0, 150, 0.004, 0.03, 0.04, 2, 1.6, 6, 0, 0, 0, 0, 0, 12, 0, 0, 0.6, 0, 0.4, -1800],
  boing: [0.8, 0.05, 220, 0.01, 0.06, 0.22, 0, 1.2, -6, 0, 0, 0, 0.05, 0, 0, 0, 0, 0.8, 0, 0.5],
  ratchet: [0.6, 0.03, 160, 0.01, 0.32, 0.06, 2, 1.2, 9, 0, 0, 0, 0.028, 0, 0, 0, 0, 0.75, 0, 0.6, -2600],
  snap: [1.2, 0.02, 1500, 0, 0.004, 0.03, 4, 1, 0, 0, 0, 0, 0, 9, 0, 0, 0, 1, 0, 0, 3200],
  clack: [0.9, 0.04, 260, 0, 0.01, 0.06, 3, 1, -20, 0, 0, 0, 0, 2, 0, 0, 0, 0.6],
  chalk: [0.18, 0.4, 2400, 0.005, 0.02, 0.025, 4, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0.5, 0, 0, 3000],
  warn: [0.7, 0, 960, 0.002, 0.07, 0.07, 5, 0.5, 0, 0, 360, 0.07, 0, 0, 0, 0, 0, 0.8],
  whoosh: [0.55, 0.1, 180, 0.04, 0.08, 0.18, 4, 1, -4, 0, 0, 0, 0, 0.6, 0, 0, 0, 0.6, 0, 0, -1200],
  rip: [1.3, 0.1, 120, 0, 0.06, 0.18, 4, 2, 0, 0, 0, 0, 0.012, 1.6, 0, 0.2, 0, 0.8, 0, 0, 0],
  slide: [0.9, 0, 1600, 0.04, 0.28, 0.35, 0, 1, -26, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.7],
  coin: [0.8, 0, 1675, 0, 0.05, 0.22, 1, 1.8, 0, 0, 837, 0.05],
  buy: [0.7, 0, 523, 0.01, 0.08, 0.18, 1, 1.5, 0, 0, 262, 0.06, 0, 0, 0, 0, 0, 0.7],
  thud: [1.4, 0.02, 75, 0.002, 0.03, 0.22, 4, 1, -1, 0, 0, 0, 0, 1.2, 0, 0, 0, 0.7, 0, 0, -400],
  tap: [0.45, 0.02, 720, 0, 0.012, 0.03, 0, 1, 12],
  creak: [0.55, 0.06, 95, 0.12, 0.42, 0.28, 2, 3, 1.4, 0, 0, 0, 0.05, 0, 9, 0, 0, 0.55, 0, 0.5, -1400],
  sob: [0.4, 0.05, 430, 0.05, 0.16, 0.22, 0, 1, -1.2, 0, 0, 0, 0.09, 0, 0, 0, 0, 0.6, 0, 0.4],
  sparkle: [0.6, 0, 1800, 0, 0.04, 0.2, 0, 1, 0, 0, 600, 0.05, 0.07, 0, 0, 0, 0.06, 0.6],
  trombone: [0.6, 0, 233, 0.04, 0.3, 0.2, 2, 1.4, -0.6, 0, 0, 0, 0.1, 0, 3, 0, 0, 0.6, 0, 0.25, -900],
  miss: [0.6, 0.04, 300, 0.01, 0.04, 0.2, 0, 1.6, -18, 0, 0, 0, 0, 0, 0, 0, 0, 0.8],
  pinWarn: [0.95, 0.04, 1850, 0.002, 0.06, 0.14, 3, 1.8, -14, 0, 320, 0.04, 0.03, 0.9, 18, 0.1, 0, 0.75, 0, 0.3, 1800],
  tick: [0.85, 0, 1400, 0.001, 0.008, 0.035, 1, 1.4, -8, 0, 0, 0, 0, 0.3, 0, 0, 0, 0.9],
  lub: [1.15, 0, 62, 0.005, 0.04, 0.14, 0, 1.5, -2.5, 0, 0, 0, 0, 0.15, 0, 0, 0, 0.8, 0, 0, -280],
};

export class SoundEngine {
  constructor() {
    this.Z = null;
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.cache = {};
    this.popBuf = null;
    this.bgmBuf = null;
    this.bgmSource = null;
    this.bgmGain = null;
    this.bgmFilter = null;
    this._bgmMood = { phase: "TITLE", warnStage: "writing", isFakeTurn: false, isSpurt: false, remaining: 75, isLunge: false, etaOpen: false, wigOff: false };
    this._bgmTarget = { gain: -1, rate: -1, cutoff: -1 };
    this._lastBeatMs = 0;
    this.master = null;
    this.ready = this._load();
  }

  async _load() {
    try {
      const mod = await import("../vendor/ZzFX.js");
      this.Z = mod.ZZFX;
      this.ctx = this.Z.audioContext;
      this.Z.volume = 0.5;
      // 프리셋 샘플 미리 굽기 (재생 때 할당 최소화)
      for (const [k, v] of Object.entries(P)) {
        const arr = v.slice();
        arr[1] = 0; // 무작위성은 재생 때 playbackRate 로
        this.cache[k] = this.Z.buildSamples(...arr);
      }
      this.cache.bell = this._mixNotes([659.25, 523.25, 587.33, 392.0], 0.26, 0.9);
      this.cache.chordGood = this._mixNotes([523.25, 659.25, 783.99, 1046.5], 0.08, 0.7);
      this.cache.ssr = this._mixNotes([987.77, 1318.51, 1567.98, 1975.53], 0.055, 0.45);
      this.cache.lungeChord = this._mixNotes([146.83, 155.56, 207.65, 293.66], 0.008, 0.55);
      await Promise.all([this._loadPop(), this._loadBgm()]);
    } catch (e) {
      this.Z = null;
    }
  }

  _loadPop() {
    return new Promise((resolve) => {
      try {
        fetch("assets/pop.wav")
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => {
            if (!ab || !this.ctx) return resolve();
            // 콜백형 decodeAudioData (구형 사파리 호환)
            const done = (buf) => {
              this.popBuf = buf;
              resolve();
            };
            const p = this.ctx.decodeAudioData(ab, done, () => resolve());
            if (p && p.catch) p.catch(() => resolve());
          })
          .catch(() => resolve());
      } catch (_) {
        resolve();
      }
    });
  }

  _loadBgm() {
    return new Promise((resolve) => {
      try {
        fetch("assets/bgm.mp3")
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => {
            if (!ab || !this.ctx) return resolve();
            const done = (buf) => {
              this.bgmBuf = buf;
              if (this.ctx && this.ctx.state === "running") this._ensureBgmStarted();
              resolve();
            };
            const p = this.ctx.decodeAudioData(ab, done, () => resolve());
            if (p && p.catch) p.catch(() => resolve());
          })
          .catch(() => resolve());
      } catch (_) {
        resolve();
      }
    });
  }

  _ensureBgmStarted() {
    const ctx = this.ctx;
    if (!ctx || !this.bgmBuf || this.bgmSource || ctx.state !== "running") return;
    try {
      if (!this.bgmGain) {
        this.bgmGain = ctx.createGain();
        this.bgmGain.gain.value = 0;
        this.bgmFilter = ctx.createBiquadFilter();
        this.bgmFilter.type = "lowpass";
        this.bgmFilter.frequency.value = 12000;
        this.bgmFilter.Q.value = 0.7;
        this.bgmGain.connect(this.bgmFilter).connect(ctx.destination);
      }
      const src = ctx.createBufferSource();
      src.buffer = this.bgmBuf;
      src.loop = true;
      src.connect(this.bgmGain);
      src.onended = () => {
        if (this.bgmSource === src) this.bgmSource = null;
      };
      src.start(0);
      this.bgmSource = src;
      this._bgmTarget = { gain: -1, rate: -1, cutoff: -1 };
      this._applyBgmMood();
    } catch (_) {}
  }

  setBgmMood(mood) {
    this._bgmMood = mood || this._bgmMood;
    if (this.ctx && this.ctx.state === "running" && this.bgmBuf && !this.bgmSource) {
      this._ensureBgmStarted();
    }
    this._applyBgmMood();
  }

  _applyBgmMood() {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain || !this.bgmFilter || !this.bgmSource) return;
    const m = this._bgmMood;
    let gain = 0.16;
    let rate = 1.0;
    let cutoff = 12000;
    if (this.muted || m.wigOff || m.phase === "FINISH_BANNER" || m.phase === "WIG_QTE" || m.phase === "CAUGHT_CINEMATIC" || m.phase === "ENDING") {
      gain = 0;
      cutoff = 12000;
      rate = 1.0;
    } else if (m.phase === "SETTLEMENT") {
      gain = 0.14;
      cutoff = 3000;
      rate = 1.0;
    } else if (m.phase === "PLAYING") {
      if (typeof m.remaining === "number" && m.remaining <= 10) {
        rate = Math.round((1.14 + (1 - Math.max(0, m.remaining) / 10) * 0.14) * 100) / 100;
      } else {
        rate = m.isSpurt ? 1.14 : 1.0;
      }
      if (m.isLunge) {
        gain = 0.03;
        cutoff = 420;
      } else if (m.warnStage === "alert" || (m.warnStage === "watch" && !m.isFakeTurn)) {
        gain = 0.06;
        cutoff = 650;
      } else if (m.etaOpen) {
        gain = 0.13;
        cutoff = 1100;
      } else {
        gain = 0.24;
        cutoff = 16000;
      }
    }
    const now = ctx.currentTime;
    const prev = this._bgmTarget;
    if (prev.gain !== gain) {
      prev.gain = gain;
      this.bgmGain.gain.setTargetAtTime(gain, now, gain === 0 ? 0.08 : 0.14);
    }
    if (prev.cutoff !== cutoff) {
      prev.cutoff = cutoff;
      this.bgmFilter.frequency.setTargetAtTime(cutoff, now, 0.12);
    }
    if (prev.rate !== rate) {
      prev.rate = rate;
      this.bgmSource.playbackRate.setTargetAtTime(rate, now, 0.2);
    }
  }

  // 종소리처럼 여러 음을 하나의 버퍼로 섞는다
  _mixNotes(freqs, gap, dur) {
    const sr = this.Z.sampleRate;
    const parts = freqs.map((f) => this.Z.buildSamples(0.7, 0, f, 0.005, 0.05, dur, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.05));
    const len = Math.ceil(gap * sr * (freqs.length - 1)) + Math.max(...parts.map((p) => p.length));
    const out = new Float32Array(len);
    parts.forEach((p, i) => {
      const off = Math.floor(i * gap * sr);
      for (let k = 0; k < p.length; k++) out[off + k] += p[k] * 0.7;
    });
    return out;
  }

  // 반드시 터치/클릭 핸들러 안에서 동기로 호출한다.
  unlock() {
    try {
      if (navigator.audioSession && navigator.audioSession.type !== "playback") {
        navigator.audioSession.type = "playback";
      }
    } catch (_) {}
    const ctx = this.ctx;
    if (!ctx) {
      // 모듈이 아직이면 로드 후 한 번 더 시도
      this.ready.then(() => {
        if (!this.ctx) return;
        let p2 = null;
        if (this.ctx.state !== "running") {
          try {
            p2 = this.ctx.resume();
          } catch (_) {}
        }
        return waitUpTo(p2, 700).then(() => {
          if (this.ctx && this.ctx.state === "running") {
            this.unlocked = true;
            this._ensureBgmStarted();
          }
        });
      });
      return Promise.resolve(false);
    }
    try {
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch (_) {}
    let p = null;
    if (ctx.state !== "running") {
      try {
        p = ctx.resume();
      } catch (_) {}
    } else {
      this._ensureBgmStarted();
    }
    return waitUpTo(p, 700).then(() => {
      this.unlocked = ctx.state === "running";
      if (this.unlocked) this._ensureBgmStarted();
      return this.unlocked;
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    this._applyBgmMood();
    return this.muted;
  }

  _ok() {
    if (this.muted || !this.Z || !this.ctx) return false;
    if (this.ctx.state === "suspended") {
      try {
        this.ctx.resume().catch(() => {});
      } catch (_) {}
      return false;
    }
    return this.ctx.state === "running";
  }

  _play(key, vol = 1, rate = 1, jitter = 0.05, pan = 0, delay = 0) {
    if (!this._ok()) return;
    const smp = this.cache[key];
    if (!smp) return;
    const r = rate * (1 + (Math.random() * 2 - 1) * jitter);
    const go = () => {
      try {
        this.Z.playSamples([smp], vol, r, pan);
      } catch (_) {}
    };
    if (delay > 0) setTimeout(go, delay * 1000);
    else go();
  }

  _popWav(vol = 0.9, rate = 1) {
    if (!this._ok() || !this.popBuf) return false;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.popBuf;
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(g).connect(this.ctx.destination);
      src.start();
      return true;
    } catch (_) {
      return false;
    }
  }

  // ---------- 게임 이벤트 ----------
  uiTap() {
    this._play("tap", 0.8, 1, 0.04);
  }

  doorCreak() {
    this._play("creak", 1, 1, 0.03);
    this._play("clack", 0.5, 0.8, 0, 0, 0.9);
  }

  sitDown() {
    this._play("thud", 0.7, 1.2, 0.05);
  }

  chalkTick() {
    this._play("chalk", 0.7, 1, 0.25);
  }

  // 장력 0..1 → 고무줄 팽팽음 (음 높이 상승)
  stretch(t) {
    this._play("stretch", 0.6 + t * 0.5, 0.8 + t * 1.1, 0.03);
  }

  snapBack() {
    this._play("boing", 0.7, 1.1, 0.06);
  }

  // 뿅! (콤보가 쌓이면 음이 올라간다)
  pluck(grade = "normal", combo = 0) {
    const rate = Math.min(1.75, 1 + combo * 0.075);
    if (grade === "pin") {
      this.wigRip();
      return;
    }
    const usedWav = this._popWav(grade === "gold" ? 1 : 0.85, rate * (grade === "gray" ? 1.12 : 1));
    this._play("pop", usedWav ? 0.55 : 1, rate, 0.04);
    if (grade === "gray") this._play("popHi", 0.6, rate, 0.02, 0, 0.03);
    if (grade === "gold") {
      this._play("ssr", 0.9, 1, 0, 0, 0.04);
      this._play("sparkle", 0.5, 1.2, 0, 0, 0.12);
    }
  }

  grabberExtend() {
    this._play("ratchet", 0.9, 1, 0.04);
    this._play("whoosh", 0.5, 1.4, 0.05);
  }

  grabberSnap() {
    this._play("snap", 0.9, 1, 0.05);
    this._play("clack", 0.6, 1.3, 0.05);
  }

  grabberRetract() {
    this._play("ratchet", 0.6, 0.75, 0.04);
  }

  grabberMiss() {
    this._play("miss", 0.8, 1, 0.05);
  }

  warnAlert() {
    this._play("warn", 1, 1, 0);
  }

  turnAround(isFake = false) {
    this._play("whoosh", isFake ? 0.5 : 0.9, isFake ? 1.4 : 0.9, 0.05);
    if (!isFake) this._play("thud", 0.5, 1.6, 0.05, 0, 0.05);
  }

  wigRip() {
    this._play("rip", 1, 1, 0.03);
    this._play("thud", 0.6, 2.2, 0.02);
  }

  pinWarn() {
    this._play("pinWarn", 1, 1, 0.05);
    this._play("clack", 0.55, 1.9, 0.04, 0, 0.05);
  }

  wigCover() {
    this._play("thud", 0.6, 2.5, 0.02);
    this._play("coin", 0.7, 1.2, 0, 0, 0.06);
  }

  windowThrow() {
    this._play("slide", 1, 1, 0.02);
    this._play("sparkle", 0.8, 1.3, 0, 0, 0.75);
  }

  sob() {
    this._play("sob", 1, 1, 0.08);
    this._play("sob", 0.8, 0.9, 0.08, 0, 0.24);
  }

  bellRing() {
    this._play("bell", 1, 1, 0);
  }

  stampSlam(good = true) {
    this._play("thud", 1.3, 0.9, 0.02);
    this._play("clack", 0.8, 0.8, 0.02);
    if (good) this._play("chordGood", 0.9, 1, 0, 0, 0.12);
    else this._play("trombone", 1, 1, 0, 0, 0.14);
  }

  coinSell() {
    this._play("coin", 0.9, 1, 0.03);
  }

  buyItem() {
    this._play("buy", 0.9, 1, 0.02);
    this._play("coin", 0.5, 1.5, 0, 0, 0.08);
  }

  overtimeAlert() {
    this._play("warn", 0.6, 0.7, 0);
    this._play("buy", 0.6, 0.8, 0, 0, 0.12);
  }

  comboTick(combo) {
    if (combo >= 3) this._play("popHi", 0.35, 1 + combo * 0.05, 0, 0, 0.06);
  }

  clockTick(rem = 10) {
    const urgent = rem <= 3;
    const vol = urgent ? 1.1 : 0.72;
    const rate = urgent ? 1.35 + (4 - Math.max(1, rem)) * 0.12 : 1.0;
    this._play("tick", vol, rate, 0);
    if (urgent) this._play("popHi", 0.45, rate * 0.85, 0);
  }

  heartbeat(intensity = 0.8) {
    const now = performance.now();
    if (now - this._lastBeatMs < 240) return;
    this._lastBeatMs = now;
    const v = Math.max(0.35, Math.min(1.25, intensity));
    this._play("lub", v, 1.0, 0.02);
    this._play("lub", v * 0.72, 0.86, 0.02, 0, 0.15);
  }

  lungeSting() {
    this._play("thud", 1.3, 0.75, 0);
    this._play("lungeChord", 0.95, 1.0, 0);
    this._play("warn", 0.6, 0.75, 0);
  }
}
