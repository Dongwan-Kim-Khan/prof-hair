// 오브젝트 풀 기반 3D 파티클 + 월드 투영 팝업
import * as THREE from "../vendor/three.module.min.js";
import { makeSpriteTexture } from "./textures.js";
import { rng, rngRange } from "./util.js";

const _p = new THREE.Vector3();

export class ParticlePool {
  constructor(scene, size = 96) {
    this.tex = {
      star: makeSpriteTexture("star"),
      glint: makeSpriteTexture("glint"),
      dust: makeSpriteTexture("dust"),
      drop: makeSpriteTexture("drop"),
      ring: makeSpriteTexture("ring"),
    };
    this.items = [];
    for (let i = 0; i < size; i++) {
      const additive = i % 3 === 0;
      const mat = new THREE.SpriteMaterial({
        map: this.tex.star,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        toneMapped: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      sp.renderOrder = 5;
      scene.add(sp);
      this.items.push({
        sp,
        mat,
        additive,
        alive: false,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 0.05,
        grow: 0,
        gravity: 0,
        drag: 0,
        spin: 0,
      });
    }
    this.cursor = 0;
  }

  _take(additive) {
    const n = this.items.length;
    for (let k = 0; k < n; k++) {
      const it = this.items[(this.cursor + k) % n];
      if (!it.alive && it.additive === additive) {
        this.cursor = (this.cursor + k + 1) % n;
        return it;
      }
    }
    // 가득 차면 가장 오래된 것을 재사용
    for (let k = 0; k < n; k++) {
      const it = this.items[(this.cursor + k) % n];
      if (it.additive === additive) {
        this.cursor = (this.cursor + k + 1) % n;
        return it;
      }
    }
    return this.items[0];
  }

  burst(pos, o = {}) {
    const {
      kind = "star",
      count = 6,
      color = 0xffffff,
      speed = 1.6,
      up = 1.2,
      spread = 1,
      gravity = 5,
      life = 0.6,
      size = 0.06,
      grow = 0,
      drag = 1.5,
      additive = kind === "glint" || kind === "dust",
      dir = null,
    } = o;
    for (let i = 0; i < count; i++) {
      const it = this._take(additive);
      it.alive = true;
      it.sp.visible = true;
      it.mat.map = this.tex[kind] || this.tex.star;
      it.mat.color.setHex(color);
      it.mat.opacity = 1;
      it.mat.rotation = rng() * Math.PI * 2;
      it.sp.position.copy(pos);
      const a = rng() * Math.PI * 2;
      const r = rngRange(0.3, 1) * speed * spread;
      it.vel.set(Math.cos(a) * r, up * rngRange(0.6, 1.3), Math.sin(a) * r * 0.6);
      if (dir) it.vel.addScaledVector(dir, speed);
      it.life = it.maxLife = life * rngRange(0.75, 1.2);
      it.size = size * rngRange(0.7, 1.3);
      it.grow = grow;
      it.gravity = gravity;
      it.drag = drag;
      it.spin = rngRange(-6, 6);
      it.sp.scale.setScalar(it.size);
    }
  }

  update(dt) {
    for (const it of this.items) {
      if (!it.alive) continue;
      it.life -= dt;
      if (it.life <= 0) {
        it.alive = false;
        it.sp.visible = false;
        continue;
      }
      it.vel.y -= it.gravity * dt;
      it.vel.multiplyScalar(Math.max(0, 1 - it.drag * dt));
      it.sp.position.addScaledVector(it.vel, dt);
      const k = it.life / it.maxLife;
      it.mat.opacity = Math.min(1, k * 2.2);
      it.mat.rotation += it.spin * dt;
      const s = it.size * (1 + it.grow * (1 - k)) * (k < 0.2 ? k / 0.2 : 1);
      it.sp.scale.setScalar(Math.max(0.0001, s));
    }
  }

  clear() {
    for (const it of this.items) {
      it.alive = false;
      it.sp.visible = false;
    }
  }
}

// DOM 팝업 (+1, 새치!, SSR +10!) — 월드 좌표를 매 프레임 투영
export class PopupLayer {
  constructor(layerEl, size = 8) {
    this.layer = layerEl;
    this.items = [];
    for (let i = 0; i < size; i++) {
      const el = document.createElement("div");
      el.className = "popup";
      el.style.display = "none";
      const span = document.createElement("span");
      el.appendChild(span);
      layerEl.appendChild(el);
      this.items.push({ el, span, alive: false, pos: new THREE.Vector3(), t: 0, life: 0.9 });
    }
    this.cursor = 0;
  }

  spawn(worldPos, text, cls = "") {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    it.alive = true;
    it.pos.copy(worldPos);
    it.t = 0;
    it.life = cls.includes("big") ? 1.25 : 0.9;
    it.span.textContent = text;
    it.el.className = `popup ${cls}`;
    it.el.style.display = "block";
    // 애니메이션 재시작
    void it.span.offsetWidth;
    it.el.classList.add("go");
  }

  update(dt, camera, w, h) {
    for (const it of this.items) {
      if (!it.alive) continue;
      it.t += dt;
      if (it.t >= it.life) {
        it.alive = false;
        it.el.style.display = "none";
        continue;
      }
      _p.copy(it.pos);
      _p.y += it.t * 0.22;
      _p.project(camera);
      if (_p.z > 1) {
        it.el.style.display = "none";
        continue;
      }
      const x = (_p.x * 0.5 + 0.5) * w;
      const y = (-_p.y * 0.5 + 0.5) * h;
      it.el.style.display = "block";
      it.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  }

  clear() {
    for (const it of this.items) {
      it.alive = false;
      it.el.style.display = "none";
    }
  }
}
