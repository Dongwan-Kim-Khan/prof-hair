// 로우폴리 장난감 피규어 모델 팩토리: 책상·학생·교수님(컬 머리카락)·아이패드·자바라 집게팔·벽시계
import * as THREE from "../vendor/three.module.min.js";
import { FONT } from "./textures.js";

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _n = new THREE.Vector3();
const _b = new THREE.Vector3();
const _t = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export function toyMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.62,
    metalness: 0.0,
    flatShading: true,
    ...opts,
  });
}

function shadowAll(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return obj;
}

// ---------- 끝이 가늘어지는 튜브 (머리카락 컬 · 고무줄 가닥) ----------
export class TaperedTube {
  constructor(segments = 18, radial = 6) {
    this.segments = segments;
    this.radial = radial;
    const vCount = (segments + 1) * (radial + 1);
    this.positions = new Float32Array(vCount * 3);
    this.normals = new Float32Array(vCount * 3);
    const idx = [];
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * (radial + 1) + j;
        const b = (i + 1) * (radial + 1) + j;
        const c = (i + 1) * (radial + 1) + j + 1;
        const d = i * (radial + 1) + j + 1;
        idx.push(a, b, d, b, c, d);
      }
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setIndex(idx);
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.nrmAttr = new THREE.BufferAttribute(this.normals, 3);
    this.nrmAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", this.posAttr);
    this.geometry.setAttribute("normal", this.nrmAttr);
    this._prevN = new THREE.Vector3(1, 0, 0);
  }

  // curve: THREE.Curve, r0: 뿌리 굵기, r1: 끝 굵기
  update(curve, r0, r1) {
    const S = this.segments;
    const R = this.radial;
    const p = _v;
    let k = 0;
    for (let i = 0; i <= S; i++) {
      const u = i / S;
      curve.getPointAt(u, p);
      curve.getTangentAt(u, _t).normalize();
      if (i === 0) {
        // 초기 법선: 접선과 가장 덜 평행한 축
        _n.set(0, 0, 1);
        if (Math.abs(_t.z) > 0.9) _n.set(1, 0, 0);
        _n.sub(_v2.copy(_t).multiplyScalar(_n.dot(_t))).normalize();
      } else {
        _n.copy(this._prevN);
        _n.sub(_v2.copy(_t).multiplyScalar(_n.dot(_t)));
        if (_n.lengthSq() < 1e-8) _n.set(1, 0, 0);
        _n.normalize();
      }
      this._prevN.copy(_n);
      _b.crossVectors(_t, _n).normalize();
      const r = r0 + (r1 - r0) * Math.pow(u, 0.9);
      for (let j = 0; j <= R; j++) {
        const a = (j / R) * Math.PI * 2;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const nx = cs * _n.x + sn * _b.x;
        const ny = cs * _n.y + sn * _b.y;
        const nz = cs * _n.z + sn * _b.z;
        this.positions[k] = p.x + nx * r;
        this.positions[k + 1] = p.y + ny * r;
        this.positions[k + 2] = p.z + nz * r;
        this.normals[k] = nx;
        this.normals[k + 1] = ny;
        this.normals[k + 2] = nz;
        k += 3;
      }
    }
    this.posAttr.needsUpdate = true;
    this.nrmAttr.needsUpdate = true;
    this.geometry.computeBoundingSphere();
    return this.geometry;
  }
}

// 정적 컬 가닥 지오메트리 (뿌리 = 원점, 자라는 방향 = +Y)
export function makeCurlGeometry({ length = 0.15, curl = 1.7, radius = 0.011, twist = 0, seed = 0 } = {}) {
  const pts = [];
  const N = 12;
  const lean = Math.sin(seed * 3.1) * 0.25;
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    let x = lean * length * s * 0.4;
    let y = length * 0.55 * s;
    let z = 0;
    if (s > 0.42) {
      const u = (s - 0.42) / 0.58;
      const ang = u * curl * Math.PI;
      const r = length * 0.26 * (1 - 0.35 * u);
      x += r * Math.sin(ang);
      y = length * 0.55 * 0.42 + length * 0.42 * u + r * (1 - Math.cos(ang)) * 0.7;
      z = r * 0.45 * Math.sin(ang * 0.5 + twist);
    }
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const tube = new TaperedTube(20, 6);
  tube.update(curve, radius, radius * 0.45);
  const geo = tube.geometry;
  // 정적 용도로 전환
  geo.attributes.position.setUsage(THREE.StaticDrawUsage);
  geo.attributes.normal.setUsage(THREE.StaticDrawUsage);
  geo.userData.tipLocal = pts[N].clone();
  geo.userData.midLocal = pts[Math.floor(N * 0.55)].clone();
  return geo;
}

// ---------- 책상 + 의자 (공유 지오메트리/재질) ----------
export class DeskKit {
  constructor(deskTopTex) {
    this.topMat = new THREE.MeshStandardMaterial({ map: deskTopTex, roughness: 0.55, metalness: 0.02 });
    this.edgeMat = toyMat(0x9a6434, { flatShading: false, roughness: 0.5 });
    this.metalMat = new THREE.MeshStandardMaterial({ color: 0x5b6573, roughness: 0.35, metalness: 0.65 });
    this.trayMat = toyMat(0x3e4a57, { roughness: 0.7 });
    this.seatMats = [0x2f7f8a, 0x2c6aa0, 0x3f8c5a].map((c) => toyMat(c, { flatShading: false, roughness: 0.42 }));
    this.topGeo = new THREE.BoxGeometry(1.12, 0.05, 0.62);
    this.edgeGeo = new THREE.BoxGeometry(1.14, 0.03, 0.64);
    this.legGeo = new THREE.BoxGeometry(0.045, 0.74, 0.045);
    this.barGeo = new THREE.BoxGeometry(1.0, 0.035, 0.035);
    this.trayGeo = new THREE.BoxGeometry(1.0, 0.1, 0.44);
    this.seatGeo = new THREE.BoxGeometry(0.5, 0.05, 0.44);
    this.backGeo = new THREE.BoxGeometry(0.5, 0.34, 0.04);
    this.cLegGeo = new THREE.BoxGeometry(0.035, 0.45, 0.035);
    this.bookGeo = new THREE.BoxGeometry(0.3, 0.04, 0.22);
    this.bookMats = [0xe25b45, 0x3b82c4, 0xf2b53c, 0x5aa469, 0x8e6cc4].map((c) => toyMat(c));
    this.paperMat = toyMat(0xf8f5ec, { flatShading: false });
    this.paperGeo = new THREE.BoxGeometry(0.22, 0.004, 0.3);
  }

  make({ seatColor = 0, books = 1, rand = Math.random } = {}) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(this.topGeo, this.topMat);
    top.position.y = 0.76;
    const edge = new THREE.Mesh(this.edgeGeo, this.edgeMat);
    edge.position.y = 0.73;
    g.add(top, edge);
    for (const lx of [-0.5, 0.5]) {
      for (const lz of [-0.24, 0.24]) {
        const leg = new THREE.Mesh(this.legGeo, this.metalMat);
        leg.position.set(lx, 0.37, lz);
        g.add(leg);
      }
    }
    const bar = new THREE.Mesh(this.barGeo, this.metalMat);
    bar.position.set(0, 0.16, 0);
    const tray = new THREE.Mesh(this.trayGeo, this.trayMat);
    tray.position.set(0, 0.63, -0.04);
    g.add(bar, tray);

    const chair = new THREE.Group();
    chair.position.set(0, 0, 0.55);
    const sm = this.seatMats[seatColor % this.seatMats.length];
    const seat = new THREE.Mesh(this.seatGeo, sm);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(this.backGeo, sm);
    back.position.set(0, 0.74, 0.21);
    back.rotation.x = -0.12;
    chair.add(seat, back);
    for (const cx of [-0.21, 0.21]) {
      for (const cz of [-0.18, 0.18]) {
        const cl = new THREE.Mesh(this.cLegGeo, this.metalMat);
        cl.position.set(cx, 0.225, cz);
        chair.add(cl);
      }
    }
    for (const cx of [-0.21, 0.21]) {
      const post = new THREE.Mesh(this.cLegGeo, this.metalMat);
      post.position.set(cx, 0.64, 0.2);
      post.scale.y = 0.75;
      chair.add(post);
    }
    g.add(chair);
    g.userData.chair = chair;

    for (let i = 0; i < books; i++) {
      const book = new THREE.Mesh(this.bookGeo, this.bookMats[Math.floor(rand() * this.bookMats.length)]);
      book.position.set(-0.3 + rand() * 0.12, 0.805 + i * 0.042, -0.06 + rand() * 0.06);
      book.rotation.y = (rand() - 0.5) * 0.5;
      g.add(book);
    }
    if (rand() < 0.6) {
      const paper = new THREE.Mesh(this.paperGeo, this.paperMat);
      paper.position.set(0.12, 0.787, 0.02);
      paper.rotation.y = (rand() - 0.5) * 0.4;
      g.add(paper);
    }
    shadowAll(g, true, true);
    return g;
  }
}

// ---------- 각진 학생 (앉은 자세 + 대기 애니메이션) ----------
const SKIN_TONES = [0xf2c4a0, 0xe8b48c, 0xf5d0b0, 0xdba37c];
export function makeStudent({ shirt = 0x3b82f6, hair = 0x2a2420, style = 0, skin = 0, standing = false } = {}) {
  const g = new THREE.Group();
  const shirtMat = toyMat(shirt);
  const pantsMat = toyMat(0x2d3748);
  const skinMat = toyMat(SKIN_TONES[skin % SKIN_TONES.length]);
  const hairMat = toyMat(hair, { roughness: 0.5 });

  const hips = new THREE.Group();
  hips.position.set(0, standing ? 0.78 : 0.5, standing ? 0 : 0.5);
  g.add(hips);

  if (standing) {
    for (const lx of [-0.1, 0.1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.74, 0.17), pantsMat);
      leg.position.set(lx, -0.38, 0);
      hips.add(leg);
    }
  } else {
    for (const lx of [-0.1, 0.1]) {
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.42), pantsMat);
      thigh.position.set(lx, 0.0, -0.18);
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.15), pantsMat);
      shin.position.set(lx, -0.24, -0.38);
      hips.add(thigh, shin);
    }
  }

  const torso = new THREE.Group();
  torso.position.y = 0.04;
  hips.add(torso);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.26), shirtMat);
  body.position.y = 0.27;
  torso.add(body);
  if (style === 1) {
    // 후드 (등 뒤에 접힌 모자)
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), shirtMat);
    hood.position.set(0, 0.5, 0.15);
    hood.rotation.x = 1.9;
    hood.scale.set(1, 0.7, 0.8);
    torso.add(hood);
  }
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.6;
  torso.add(headPivot);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), skinMat);
  head.position.y = 0.12;
  head.scale.set(1, 1.08, 1);
  headPivot.add(head);
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.182, 9, 6, 0, Math.PI * 2, 0, Math.PI * (style === 2 ? 0.62 : 0.5)),
    hairMat
  );
  hairCap.position.y = 0.14;
  hairCap.rotation.x = 0.35;
  headPivot.add(hairCap);
  if (style === 2) {
    const pony = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 5), hairMat);
    pony.position.set(0, 0.12, 0.2);
    pony.rotation.x = 2.3;
    headPivot.add(pony);
  }
  if (style === 3) {
    // 볼캡 (챙은 칠판 쪽)
    const capMat = toyMat(0xe25b45);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
    cap.position.y = 0.15;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.16), capMat);
    brim.position.set(0, 0.16, -0.2);
    brim.rotation.x = 0.15;
    headPivot.add(cap, brim);
  }

  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.26, 0.46, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.3, 0.11), shirtMat);
    upper.position.y = -0.14;
    const elbow = new THREE.Group();
    elbow.position.y = -0.28;
    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.1), shirtMat);
    fore.position.y = -0.12;
    const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), skinMat);
    hand.position.y = -0.27;
    elbow.add(fore, hand);
    shoulder.add(upper, elbow);
    torso.add(shoulder);
    if (!standing) {
      shoulder.rotation.x = 0.55;
      elbow.rotation.x = 1.0;
    }
    arms.push({ shoulder, elbow });
  }

  shadowAll(g, true, false);
  return { group: g, hips, torso, headPivot, arms, phase: Math.random() * 10, mode: style };
}

// ---------- 교수님 (장난감 피규어) ----------
export function makeProfessor() {
  const root = new THREE.Group();
  const jacketMat = toyMat(0x3b4d63, { roughness: 0.7 });
  const pantsMat = toyMat(0x2a2f3a);
  const shirtMat = toyMat(0xf4f1ea, { flatShading: false });
  const tieMat = toyMat(0xd93838, { flatShading: false, roughness: 0.4 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c29c, roughness: 0.55, flatShading: true });
  const shoeMat = toyMat(0x1b1b1f, { roughness: 0.3 });
  const darkMat = toyMat(0x161a22, { roughness: 0.4 });

  // 다리
  const legs = new THREE.Group();
  root.add(legs);
  for (const lx of [-0.13, 0.13]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.62, 3, 7), pantsMat);
    leg.position.set(lx, 0.45, 0);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.3), shoeMat);
    shoe.position.set(lx, 0.045, -0.05);
    legs.add(leg, shoe);
  }

  const torso = new THREE.Group();
  torso.position.y = 0.88;
  root.add(torso);
  const jacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.42, 4, 10), jacketMat);
  jacket.scale.set(1, 1, 0.68);
  jacket.position.y = 0.34;
  torso.add(jacket);
  // 등판 벤트 라인 (뒤에서 보는 디테일)
  const vent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.26, 0.01), darkMat);
  vent.position.set(0, 0.12, 0.205);
  torso.add(vent);
  // 앞: 셔츠 V + 넥타이
  const shirtV = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 3), shirtMat);
  shirtV.position.set(0, 0.6, -0.19);
  shirtV.rotation.set(Math.PI, 0, 0);
  shirtV.scale.z = 0.3;
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.02), tieMat);
  tie.position.set(0, 0.5, -0.215);
  torso.add(shirtV, tie);
  // 칼라
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 5, 12), shirtMat);
  collar.position.set(0, 0.74, 0);
  collar.rotation.x = Math.PI / 2;
  torso.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 8), skinMat);
  neck.position.y = 0.78;
  torso.add(neck);

  // 팔 (어깨 → 팔꿈치 → 손 + 분필)
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.36, 0.6, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 3, 7), jacketMat);
    upper.position.y = -0.17;
    const elbow = new THREE.Group();
    elbow.position.y = -0.34;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.24, 3, 7), jacketMat);
    fore.position.y = -0.15;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 8), shirtMat);
    cuff.position.y = -0.3;
    const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), skinMat);
    hand.position.y = -0.37;
    elbow.add(fore, cuff, hand);
    shoulder.add(upper, elbow);
    torso.add(shoulder);
    return { shoulder, elbow, hand };
  };
  const armR = makeArm(1);
  const armL = makeArm(-1);
  const chalk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 6), toyMat(0xffffff));
  chalk.position.set(0, -0.42, -0.04);
  chalk.rotation.x = Math.PI / 2;
  armR.elbow.add(chalk);
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.04), toyMat(0x7a3b2e));
  book.position.set(0, -0.42, -0.05);
  armL.elbow.add(book);

  // 머리
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.9;
  torso.add(headPivot);
  const head = new THREE.Group();
  head.position.y = 0.2;
  headPivot.add(head);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 3), skinMat);
  skull.scale.set(1, 1.04, 1);
  skull.castShadow = true;
  head.add(skull);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6), skinMat);
    ear.position.set(side * 0.3, -0.02, 0.02);
    ear.scale.set(0.5, 1, 0.8);
    head.add(ear);
  }
  // 얼굴 (-Z 쪽)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), toyMat(0xe9a985));
  nose.position.set(0, -0.03, -0.3);
  nose.scale.set(1, 0.9, 1.1);
  head.add(nose);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.3, metalness: 0.4 });
  const face = { brows: [], eyes: [], tears: [] };
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 5, 14), glassMat);
    rim.position.set(side * 0.11, 0.04, -0.285);
    head.add(rim);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), toyMat(0x111111));
    eye.position.set(side * 0.11, 0.04, -0.29);
    eye.scale.z = 0.4;
    head.add(eye);
    face.eyes.push(eye);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.02), darkMat);
    brow.position.set(side * 0.11, 0.15, -0.28);
    head.add(brow);
    face.brows.push(brow);
    const tear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), new THREE.MeshStandardMaterial({ color: 0x7cc4ff, roughness: 0.1, emissive: 0x2a6fb0, emissiveIntensity: 0.4 }));
    tear.position.set(side * 0.13, -0.04, -0.3);
    tear.visible = false;
    head.add(tear);
    face.tears.push(tear);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), glassMat);
  bridge.position.set(0, 0.05, -0.3);
  head.add(bridge);
  const mustache = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.12, 3, 6), darkMat);
  mustache.position.set(0, -0.1, -0.27);
  mustache.rotation.z = Math.PI / 2;
  head.add(mustache);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 5, 10, Math.PI), toyMat(0x7c2d12));
  mouth.position.set(0, -0.17, -0.26);
  mouth.rotation.z = Math.PI;
  head.add(mouth);
  face.mouth = mouth;

  // 옆·뒷머리 띠 (뽑히지 않는 말발굽 모양 — 뒤통수 +Z와 양 귀 ±X 뒤쪽에만 배치)
  const fringeMat = toyMat(0x2a2a30, { roughness: 0.55 });
  const fringe = new THREE.Mesh(new THREE.TorusGeometry(0.282, 0.046, 6, 20, Math.PI), fringeMat);
  fringe.rotation.set(Math.PI / 2, 0, 0);
  fringe.position.y = -0.05;
  fringe.scale.set(1, 1, 1.25);
  head.add(fringe);

  // 가발/머리숱 그룹 (패치 + 가닥) — 가발핀에 걸리면 통째로 벗겨진다
  const hairpiece = new THREE.Group();
  head.add(hairpiece);

  // 가발 이음새 띠 (가발 교수님 전용: 뒤통수 아래 경계에 살짝 들뜬 가발 테두리 + 두피 틈)
  const wigSeam = new THREE.Group();
  wigSeam.rotation.x = -Math.atan2(0.52, 0.85);
  const scalpRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.306, 0.011, 6, 28, Math.PI * 1.1),
    toyMat(0xf8d7bb, { roughness: 0.45 })
  );
  scalpRim.rotation.z = -Math.PI * 1.05;
  scalpRim.position.z = 0.065;
  const capRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.320, 0.016, 6, 28, Math.PI * 1.1),
    toyMat(0x111218, { roughness: 0.5 })
  );
  capRim.rotation.z = -Math.PI * 1.05;
  capRim.position.z = 0.088;
  wigSeam.add(scalpRim, capRim);
  wigSeam.visible = false;
  hairpiece.add(wigSeam);

  // 정수리 반짝 (뽑힐수록 진해짐)
  const shine = new THREE.Group();
  shine.position.set(0.04, 0.22, 0.12);
  head.add(shine);

  // 경고 "!" (머리 위)
  const warnMark = new THREE.Group();
  const markMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const exBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 3, 8), markMat);
  exBar.position.y = 0.15;
  const exDot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), markMat);
  exDot.position.y = -0.08;
  warnMark.add(exBar, exDot);
  warnMark.position.set(0, 2.55, 0);
  warnMark.visible = false;
  root.add(warnMark);

  shadowAll(root, true, false);
  hairpiece.traverse((o) => (o.castShadow = false));

  return {
    root,
    torso,
    headPivot,
    head,
    skull,
    skinMat,
    jacketMat,
    tieMat,
    fringeMat,
    armR,
    armL,
    hairpiece,
    wigSeam,
    shine,
    warnMark,
    face,
    legs,
  };
}

// ---------- 책상 위 3D 아이패드 ----------
function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function makeIpad() {
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);
  const W = 0.4;
  const H = 0.29;
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(W, H, 0.03), {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 6,
  });
  bodyGeo.translate(0, 0, -0.012);
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.32, metalness: 0.55 }));
  tilt.add(body);

  const canvasEl = document.createElement("canvas");
  canvasEl.width = 512;
  canvasEl.height = 372;
  const tex = new THREE.CanvasTexture(canvasEl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const screenGeo = new THREE.ShapeGeometry(roundedRectShape(W - 0.024, H - 0.024, 0.018), 6);
  // ShapeGeometry UV 를 0..1 로 정규화
  const uv = screenGeo.attributes.uv;
  const pos = screenGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, pos.getX(i) / (W - 0.024) + 0.5, pos.getY(i) / (H - 0.024) + 0.5);
  }
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = 0.0045;
  tilt.add(screen);

  // 알림 글로우 테두리
  const glowGeo = new THREE.ShapeGeometry(roundedRectShape(W + 0.05, H + 0.05, 0.05), 6);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xff4d3d, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.position.z = -0.016;
  tilt.add(glow);

  // 접힌 스마트커버 받침
  const coverMat = toyMat(0xe66a4f, { flatShading: false, roughness: 0.75 });
  const cover1 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.012, 0.11), coverMat);
  cover1.position.set(0, -H / 2 + 0.006, 0.02);
  tilt.add(cover1);

  // 넉넉한 터치 히트박스
  const hit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, H + 0.14, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
  tilt.add(hit);

  tilt.rotation.x = -1.02; // 책상에 비스듬히 세움
  tilt.position.y = 0.11;
  shadowAll(group, true, false);
  glow.castShadow = false;
  screen.castShadow = false;

  return { group, tilt, canvas: canvasEl, ctx: canvasEl.getContext("2d"), tex, glowMat, hit, body };
}

// ---------- 자바라(가위식) 긴 집게팔 ----------
export function makeGrabber(links = 11) {
  const group = new THREE.Group();
  const barGeo = new THREE.BoxGeometry(0.035, 0.02, 1);
  const barMatA = toyMat(0xffc531, { flatShading: false, roughness: 0.35 });
  const barMatB = toyMat(0xff8a1f, { flatShading: false, roughness: 0.35 });
  const barsA = new THREE.InstancedMesh(barGeo, barMatA, links);
  const barsB = new THREE.InstancedMesh(barGeo, barMatB, links);
  barsA.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  barsB.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pinGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8);
  const pins = new THREE.InstancedMesh(pinGeo, toyMat(0xdfe3ea, { flatShading: false, metalness: 0.6, roughness: 0.3 }), links * 3 + 2);
  pins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  barsA.frustumCulled = barsB.frustumCulled = pins.frustumCulled = false;
  group.add(barsA, barsB, pins);

  // 손잡이(발사대)
  const handle = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.26, 8), toyMat(0x2e3440));
  grip.rotation.x = Math.PI / 2;
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.04), toyMat(0xe24b3b));
  trigger.position.set(0, -0.05, -0.04);
  handle.add(grip, trigger);
  group.add(handle);

  // 집게발
  const claw = new THREE.Group();
  const clawMat = toyMat(0xe8463a, { flatShading: false, roughness: 0.35 });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.08), clawMat);
  claw.add(palm);
  const jaws = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.04, 0, -0.03);
    const j1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.12), clawMat);
    j1.position.set(0, 0, -0.06);
    const j2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.06), clawMat);
    j2.position.set(-side * 0.02, 0, -0.13);
    j2.rotation.y = side * 0.7;
    pivot.add(j1, j2);
    claw.add(pivot);
    jaws.push({ pivot, side });
  }
  group.add(claw);
  shadowAll(group, true, false);
  group.visible = false;
  return { group, barsA, barsB, pins, claw, jaws, handle, links };
}

// ---------- 말풍선 스프라이트 ----------
export function drawSpeechBubble(c, text, { bg = "#ffffff", fg = "#14161c", tail = "down" } = {}) {
  const w = c.width;
  const h = c.height;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  const up = tail === "up";
  const bx = 14;
  const by = up ? 38 : 10;
  const bw = w - 28;
  const bh = h - 50;
  const rad = 32;

  ctx.fillStyle = "rgba(15, 20, 28, 0.32)";
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(bx + 4, by + 7, bw, bh, rad) : ctx.rect(bx + 4, by + 7, bw, bh);
  ctx.fill();

  ctx.fillStyle = bg;
  ctx.strokeStyle = "#14161c";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, rad) : ctx.rect(bx, by, bw, bh);
  ctx.fill();
  ctx.stroke();

  // 꼬리: 아래(기본) 또는 위(머리 밑에 붙일 때)
  const baseY = up ? by : by + bh;
  const tipY = up ? 6 : h - 6;
  const inset = up ? 3 : -3;
  ctx.beginPath();
  ctx.moveTo(w * 0.44, baseY + inset);
  ctx.lineTo(w * 0.5, tipY);
  ctx.lineTo(w * 0.56, baseY + inset);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w * 0.44, baseY);
  ctx.lineTo(w * 0.5, tipY);
  ctx.lineTo(w * 0.56, baseY);
  ctx.stroke();

  const s = String(text || "").trim();
  const maxW = bw - 48;
  let size = 46;
  while (size > 30) {
    ctx.font = `900 ${size}px ${FONT}`;
    if (ctx.measureText(s).width <= maxW) break;
    size -= 2;
  }
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cy = by + bh / 2 + 2;
  if (ctx.measureText(s).width <= maxW) {
    ctx.fillText(s, w / 2, cy);
  } else {
    ctx.font = `900 32px ${FONT}`;
    let split = Math.floor(s.length / 2);
    const midSpace = s.lastIndexOf(" ", split + 3);
    if (midSpace > 2 && midSpace < s.length - 2) split = midSpace;
    const l1 = s.slice(0, split).trim();
    const l2 = s.slice(split).trim();
    ctx.fillText(l1, w / 2, cy - 20);
    ctx.fillText(l2, w / 2, cy + 20);
  }
}

export function makeSpeechSprite(text, { bg = "#ffffff", fg = "#14161c", w = 768, h = 192 } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  drawSpeechBubble(c, text, { bg, fg });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, toneMapped: false }));
  sp.scale.set(1.45, 1.45 * (h / w), 1);
  sp.renderOrder = 10;
  sp.userData = { canvas: c, tex, text };
  return sp;
}

export { shadowAll };

// ---------- 정적 메쉬를 재질별로 병합 (드로우콜 절감) ----------
function isDynamic(o, stopAt) {
  let p = o;
  while (p && p !== stopAt) {
    if (p.userData && p.userData.dynamic) return true;
    p = p.parent;
  }
  return false;
}

export function mergeStatic(roots, scene) {
  const buckets = new Map();
  const removals = [];
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      const m = o.material;
      if (!m || Array.isArray(m) || m.visible === false || m.transparent) return;
      if (isDynamic(o, null)) return;
      if (!buckets.has(m)) buckets.set(m, []);
      buckets.get(m).push(o);
      removals.push(o);
    });
  }
  let merged = 0;
  for (const [mat, meshes] of buckets) {
    if (meshes.length < 2) {
      removals.splice(removals.indexOf(meshes[0]), 1);
      continue;
    }
    const pos = [];
    const nrm = [];
    const uv = [];
    let cast = false;
    let recv = false;
    for (const o of meshes) {
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      const pa = g.attributes.position.array;
      const na = g.attributes.normal ? g.attributes.normal.array : new Float32Array(pa.length);
      const ua = g.attributes.uv ? g.attributes.uv.array : new Float32Array((pa.length / 3) * 2);
      for (let i = 0; i < pa.length; i++) pos.push(pa[i]);
      for (let i = 0; i < na.length; i++) nrm.push(na[i]);
      for (let i = 0; i < ua.length; i++) uv.push(ua[i]);
      g.dispose();
      cast = cast || o.castShadow;
      recv = recv || o.receiveShadow;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = recv;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    merged++;
  }
  for (const o of removals) if (o.parent) o.parent.remove(o);
  return merged;
}
