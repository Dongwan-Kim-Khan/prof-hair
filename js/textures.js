// 프로시저럴 CanvasTexture 키트 (외부 이미지 0개)
import * as THREE from "../vendor/three.module.min.js";

const FONT = '"NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

// 텍스처 전용 결정적 난수 (게임 시드와 분리: 매 판 같은 나뭇결)
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function toTex(c, { repeat = null, srgb = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = aniso;
  return t;
}

function grain(ctx, x, y, w, h, rand, { lines = 26, base = "rgba(90,52,22,", wobble = 6 } = {}) {
  for (let i = 0; i < lines; i++) {
    const yy = y + rand() * h;
    const a = 0.05 + rand() * 0.12;
    ctx.strokeStyle = `${base}${a.toFixed(3)})`;
    ctx.lineWidth = 0.6 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    const seg = 6;
    for (let s = 1; s <= seg; s++) {
      ctx.lineTo(x + (w * s) / seg, yy + (rand() - 0.5) * wobble);
    }
    ctx.stroke();
  }
  // 옹이
  if (rand() < 0.5) {
    const kx = x + rand() * w;
    const ky = y + rand() * h;
    for (let r = 10; r > 1; r -= 2.2) {
      ctx.strokeStyle = `${base}${(0.08 + (10 - r) * 0.012).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(kx, ky, r * 2.6, r * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function makeFloorTexture() {
  const c = canvas(1024, 1024);
  const ctx = c.getContext("2d");
  const rand = prng(11);
  const plankH = 128;
  for (let row = 0; row < 1024 / plankH; row++) {
    let x = -rand() * 300;
    while (x < 1024) {
      const len = 300 + rand() * 340;
      const tone = 0.86 + rand() * 0.2;
      const r = Math.round(196 * tone);
      const g = Math.round(146 * tone);
      const b = Math.round(92 * tone);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, row * plankH, len, plankH);
      grain(ctx, x, row * plankH, len, plankH, rand, { lines: 18 });
      // 판자 사이 홈
      ctx.fillStyle = "rgba(60,34,14,0.55)";
      ctx.fillRect(x + len - 2, row * plankH, 3, plankH);
      x += len;
    }
    ctx.fillStyle = "rgba(60,34,14,0.6)";
    ctx.fillRect(0, row * plankH, 1024, 3);
    // 위쪽 하이라이트
    ctx.fillStyle = "rgba(255,236,200,0.18)";
    ctx.fillRect(0, row * plankH + 3, 1024, 2);
  }
  // 왁스 광택 얼룩
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,240,210,${(rand() * 0.05).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(rand() * 1024, rand() * 1024, 40 + rand() * 120, 10 + rand() * 30, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTex(c, { repeat: [3.2, 3.2], aniso: 8 });
}

export function makeDeskTopTexture() {
  const c = canvas(512, 256);
  const ctx = c.getContext("2d");
  const rand = prng(23);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#e2b682");
  g.addColorStop(1, "#d2a06a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  grain(ctx, 0, 0, 512, 256, rand, { lines: 40, base: "rgba(120,70,30,", wobble: 10 });
  // 낙서 & 컵 자국 (얼빵한 디테일)
  ctx.strokeStyle = "rgba(70,60,90,0.35)";
  ctx.lineWidth = 2;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillStyle = "rgba(60,50,80,0.3)";
  ctx.fillText("기말 ㅠ", 360, 210);
  ctx.beginPath();
  ctx.arc(110, 70, 26, 0, Math.PI * 1.7);
  ctx.stroke();
  // 모서리 띠 (ABS 엣지)
  ctx.fillStyle = "#8a5a2e";
  ctx.fillRect(0, 0, 512, 6);
  ctx.fillRect(0, 250, 512, 6);
  return toTex(c);
}

export function makeWallTexture() {
  const c = canvas(512, 512);
  const ctx = c.getContext("2d");
  const rand = prng(5);
  ctx.fillStyle = "#f3e9d6";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = rand();
    ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${(rand() * 0.18).toFixed(3)})` : `rgba(150,120,80,${(rand() * 0.07).toFixed(3)})`;
    ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3, 2 + rand() * 3);
  }
  return toTex(c, { repeat: [4, 2] });
}

export function makeWainscotTexture() {
  const c = canvas(512, 256);
  const ctx = c.getContext("2d");
  const rand = prng(8);
  ctx.fillStyle = "#6f8f7a";
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 4; i++) {
    const x = i * 128;
    ctx.fillStyle = "#7c9c86";
    ctx.fillRect(x + 12, 22, 104, 212);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(x + 12, 230, 104, 4);
    ctx.fillRect(x + 112, 22, 4, 212);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(x + 12, 22, 104, 3);
  }
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${(rand() * 0.05).toFixed(3)})`;
    ctx.fillRect(rand() * 512, rand() * 256, 2, 2);
  }
  ctx.fillStyle = "#58705f";
  ctx.fillRect(0, 0, 512, 10);
  return toTex(c, { repeat: [6, 1] });
}

// 칠판: 판서가 진행되며 글자가 써진다 (reveal 0..1)
export class Chalkboard {
  constructor() {
    this.canvas = canvas(1024, 320);
    this.ctx = this.canvas.getContext("2d");
    this.texture = toTex(this.canvas, { aniso: 8 });
    const rand = prng(41);
    // 지운 자국 레이어를 미리 만든다
    this.base = canvas(1024, 320);
    const b = this.base.getContext("2d");
    const g = b.createLinearGradient(0, 0, 0, 320);
    g.addColorStop(0, "#21503a");
    g.addColorStop(1, "#1a4230");
    b.fillStyle = g;
    b.fillRect(0, 0, 1024, 320);
    for (let i = 0; i < 26; i++) {
      b.fillStyle = `rgba(230,240,230,${(0.03 + rand() * 0.05).toFixed(3)})`;
      b.save();
      b.translate(rand() * 1024, rand() * 320);
      b.rotate((rand() - 0.5) * 0.5);
      b.beginPath();
      b.ellipse(0, 0, 60 + rand() * 120, 10 + rand() * 18, 0, 0, Math.PI * 2);
      b.fill();
      b.restore();
    }
    for (let i = 0; i < 900; i++) {
      b.fillStyle = `rgba(255,255,255,${(rand() * 0.06).toFixed(3)})`;
      b.fillRect(rand() * 1024, rand() * 320, 1.5, 1.5);
    }
    // 지난 수업의 흐릿한 수식
    b.fillStyle = "rgba(240,250,240,0.12)";
    b.font = `700 30px ${FONT}`;
    b.fillText("y = ax² + bx + c", 640, 270);
    b.fillText("Σ 출석 ≥ 3/4", 80, 288);
    this.lines = [];
    this.lastKey = "";
  }

  setLines(lines) {
    this.lines = lines;
    this.lastKey = "";
  }

  draw(reveal) {
    const total = this.lines.reduce((s, l) => s + [...l.text].length, 0);
    const shown = Math.floor(total * Math.max(0, Math.min(1, reveal)));
    const key = `${shown}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const ctx = this.ctx;
    ctx.drawImage(this.base, 0, 0);
    let budget = shown;
    for (const l of this.lines) {
      const chars = [...l.text];
      const n = Math.max(0, Math.min(chars.length, budget));
      budget -= chars.length;
      if (n <= 0) continue;
      ctx.font = `${l.weight || 800} ${l.size}px ${FONT}`;
      ctx.fillStyle = l.color || "#f4f7f2";
      ctx.textBaseline = "alphabetic";
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot || 0);
      ctx.shadowColor = "rgba(255,255,255,0.25)";
      ctx.shadowBlur = 2;
      ctx.fillText(chars.slice(0, n).join(""), 0, 0);
      if (l.underline && n === chars.length) {
        const w = ctx.measureText(l.text).width;
        ctx.strokeStyle = l.color || "#f4f7f2";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.quadraticCurveTo(w * 0.5, 16, w, 8);
        ctx.stroke();
      }
      ctx.restore();
    }
    this.texture.needsUpdate = true;
  }
}

export function makeClockFaceTexture() {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext("2d");
  const cx = S / 2;
  const g = ctx.createRadialGradient(cx, cx * 0.8, 20, cx, cx, cx);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(1, "#e9eef2");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cx, cx, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const long = i % 5 === 0;
    const r1 = cx - 18;
    const r2 = long ? cx - 52 : cx - 32;
    ctx.strokeStyle = long ? "#1f2937" : "#6b7280";
    ctx.lineWidth = long ? 9 : 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * r1, cx - Math.cos(a) * r1);
    ctx.lineTo(cx + Math.sin(a) * r2, cx - Math.cos(a) * r2);
    ctx.stroke();
  }
  ctx.fillStyle = "#111827";
  ctx.font = `700 56px "Teko", ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let h = 1; h <= 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    const r = cx - 100;
    ctx.fillText(String(h), cx + Math.sin(a) * r, cx - Math.cos(a) * r + 4);
  }
  ctx.fillStyle = "#9ca3af";
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText("301", cx, cx + 92);
  return toTex(c, { aniso: 8 });
}

export function makeSkyTexture() {
  const c = canvas(1024, 512);
  const ctx = c.getContext("2d");
  const rand = prng(77);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#5fb4f2");
  g.addColorStop(0.65, "#a8dcfa");
  g.addColorStop(1, "#e8f6ff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  // 먼 산·캠퍼스 실루엣
  ctx.fillStyle = "#8fc49a";
  ctx.beginPath();
  ctx.moveTo(0, 470);
  for (let x = 0; x <= 1024; x += 64) ctx.lineTo(x, 430 + Math.sin(x * 0.012) * 22 + rand() * 10);
  ctx.lineTo(1024, 512);
  ctx.lineTo(0, 512);
  ctx.fill();
  ctx.fillStyle = "#6aa978";
  for (let i = 0; i < 14; i++) {
    const x = rand() * 1024;
    ctx.beginPath();
    ctx.arc(x, 470, 26 + rand() * 30, Math.PI, 0);
    ctx.fill();
  }
  // 뭉게구름
  for (let i = 0; i < 9; i++) {
    const x = rand() * 1024;
    const y = 60 + rand() * 230;
    const s = 0.6 + rand() * 0.9;
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = `rgba(255,255,255,${(0.75 + rand() * 0.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x + (k - 2.5) * 34 * s, y + Math.sin(k * 1.7) * 10 * s, 46 * s, 30 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(180,210,235,0.35)";
    ctx.beginPath();
    ctx.ellipse(x, y + 22 * s, 120 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = toTex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function makeRadialTexture(inner = "rgba(0,0,0,0.55)", outer = "rgba(0,0,0,0)", size = 128) {
  const c = canvas(size, size);
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return toTex(c, { srgb: false });
}

export function makeGodRayTexture() {
  const c = canvas(64, 256);
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(255,244,214,0.95)");
  g.addColorStop(0.55, "rgba(255,236,196,0.4)");
  g.addColorStop(1, "rgba(255,230,190,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const h = ctx.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, "rgba(0,0,0,1)");
  h.addColorStop(0.25, "rgba(0,0,0,0)");
  h.addColorStop(0.75, "rgba(0,0,0,0)");
  h.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = h;
  ctx.fillRect(0, 0, 64, 256);
  return toTex(c, { srgb: false });
}

// 파티클 스프라이트 (별·분필가루·물방울·반짝)
export function makeSpriteTexture(kind) {
  const S = 64;
  const c = canvas(S, S);
  const ctx = c.getContext("2d");
  ctx.translate(S / 2, S / 2);
  if (kind === "star") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 28 : 11;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (kind === "glint") {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.6)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-32, -32, 64, 64);
    ctx.fillStyle = "#fff";
    ctx.fillRect(-30, -1.5, 60, 3);
    ctx.fillRect(-1.5, -30, 3, 60);
  } else if (kind === "dust") {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-32, -32, 64, 64);
  } else if (kind === "drop") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.bezierCurveTo(14, -6, 18, 6, 18, 12);
    ctx.arc(0, 12, 18, 0, Math.PI);
    ctx.bezierCurveTo(-18, 6, -14, -6, 0, -26);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.0)";
  } else if (kind === "ring") {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.stroke();
  }
  return toTex(c);
}

export function makeDoorPlateTexture() {
  const c = canvas(256, 96);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#24343f";
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = "#e8c35a";
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = "#f8fafc";
  ctx.font = `800 46px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("301호", 128, 50);
  return toTex(c);
}

export function makePosterTexture(title, sub, bg, fg) {
  const c = canvas(256, 340);
  const ctx = c.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 340);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(0, 0, 256, 120);
  ctx.fillStyle = fg;
  ctx.font = `900 54px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(title, 128, 92);
  ctx.font = `700 26px ${FONT}`;
  const words = sub.split("\n");
  words.forEach((w, i) => ctx.fillText(w, 128, 190 + i * 40));
  return toTex(c);
}

export function makeBulletinTexture() {
  const c = canvas(512, 320);
  const ctx = c.getContext("2d");
  const rand = prng(91);
  ctx.fillStyle = "#b9875a";
  ctx.fillRect(0, 0, 512, 320);
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = `rgba(90,50,20,${(rand() * 0.2).toFixed(3)})`;
    ctx.fillRect(rand() * 512, rand() * 320, 2, 2);
  }
  const notes = [
    ["#fff7a8", "시간표"],
    ["#ffd1dc", "MT 신청"],
    ["#c8f0ff", "분실물"],
    ["#d9f99d", "장학금"],
    ["#fde68a", "도서관"],
  ];
  notes.forEach(([col, txt], i) => {
    ctx.save();
    ctx.translate(60 + i * 96, 90 + (i % 2) * 120);
    ctx.rotate((rand() - 0.5) * 0.25);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(-36, -36, 80, 84);
    ctx.fillStyle = col;
    ctx.fillRect(-40, -40, 80, 84);
    ctx.fillStyle = "#374151";
    ctx.font = `800 18px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(txt, 0, 0);
    ctx.fillRect(-24, 14, 48, 3);
    ctx.fillRect(-24, 24, 36, 3);
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(0, -34, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  ctx.strokeStyle = "#6b4423";
  ctx.lineWidth = 16;
  ctx.strokeRect(0, 0, 512, 320);
  return toTex(c);
}

export function makeCeilingTexture() {
  const c = canvas(256, 256);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f1ede4";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(120,110,90,0.25)";
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 256, 256);
  const rand = prng(3);
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = `rgba(120,110,90,${(rand() * 0.15).toFixed(3)})`;
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  return toTex(c, { repeat: [8, 8] });
}

export { FONT };
