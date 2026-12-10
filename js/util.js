// 공용 유틸: 시드 난수 · 이징 · 트윈 매니저 · 트라우마 셰이크
// 게임플레이·연출 난수는 전부 rng()를 쓴다 (?seed=123 으로 재현 가능).

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let _seed = (() => {
  try {
    const s = new URLSearchParams(location.search).get("seed");
    if (s && !Number.isNaN(Number(s))) return Number(s) >>> 0;
  } catch (_) {}
  return (Date.now() ^ 0x5f3759df) >>> 0;
})();
let _rand = mulberry32(_seed);

export const rng = () => _rand();
export const rngRange = (a, b) => a + (b - a) * _rand();
export const rngInt = (a, b) => Math.floor(a + (b - a + 1) * _rand());
export function reseed(seed) {
  _seed = seed >>> 0;
  _rand = mulberry32(_seed);
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInQuad = (t) => t * t;
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeOutElastic = (t) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};

// 실제 델타로 돈다 (히트스톱 중에도 피드백은 살아 있음)
export class TweenManager {
  constructor() {
    this.tweens = [];
  }
  tween(duration, onUpdate, easing = easeOutCubic, onComplete) {
    const t = { elapsed: 0, duration: Math.max(0.0001, duration), easing, onUpdate, onComplete, dead: false };
    this.tweens.push(t);
    return t;
  }
  kill(t) {
    if (t) t.dead = true;
  }
  clear() {
    this.tweens.length = 0;
  }
  update(dt) {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const t = this.tweens[i];
      if (t.dead) {
        this.tweens.splice(i, 1);
        continue;
      }
      t.elapsed += dt;
      const k = Math.min(1, t.elapsed / t.duration);
      t.onUpdate(t.easing(k), k);
      if (k >= 1) {
        this.tweens.splice(i, 1);
        if (t.onComplete) t.onComplete();
      }
    }
  }
}

// 결정적 값 노이즈 (-1..1)
export function pseudoNoise(t, seed) {
  const x = Math.sin(t * 12.9898 + seed * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

// 부드러운 1D 노이즈 (손떨림용)
export function smoothNoise(t, seed) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return lerp(pseudoNoise(i, seed), pseudoNoise(i + 1, seed), u);
}

export class ShakeRig {
  constructor({ maxOffset = 0.06, maxRoll = 0.025, decay = 1.6 } = {}) {
    this.trauma = 0;
    this.time = 0;
    this.maxOffset = maxOffset;
    this.maxRoll = maxRoll;
    this.decay = decay;
    this.reduced = false;
  }
  add(amount) {
    if (this.reduced) amount *= 0.3;
    this.trauma = Math.min(1, this.trauma + amount);
  }
  // camera 의 기준 자세를 쓴 다음에 호출
  apply(dt, camera) {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - this.decay * dt);
    if (this.trauma <= 0) return;
    const s = this.trauma * this.trauma;
    const f = this.time * 30;
    camera.position.x += this.maxOffset * s * smoothNoise(f, 1);
    camera.position.y += this.maxOffset * s * smoothNoise(f, 2);
    camera.rotation.z += this.maxRoll * s * smoothNoise(f, 3);
  }
}
