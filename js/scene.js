// 301호 강의실 3D 씬: 햇살 드는 교실 · 판서하는 교수님 · 컬 머리카락 · 고무줄 당기기 · 자바라 집게팔 · 카메라 리그
import * as THREE from "../vendor/three.module.min.js";
import { HAIR_GRADES } from "./constants.js";
import {
  Chalkboard,
  makeBulletinTexture,
  makeCeilingTexture,
  makeClockFaceTexture,
  makeDeskTopTexture,
  makeDoorPlateTexture,
  makeFloorTexture,
  makeGodRayTexture,
  makePosterTexture,
  makeRadialTexture,
  makeSkyTexture,
  makeSpriteTexture,
  makeWainscotTexture,
  makeWallTexture,
  FONT,
} from "./textures.js";
import {
  DeskKit,
  TaperedTube,
  makeCurlGeometry,
  makeGrabber,
  makeIpad,
  makeProfessor,
  makeSpeechSprite,
  makeStudent,
  mergeStatic,
  shadowAll,
  toyMat,
} from "./models.js";
import { ParticlePool, PopupLayer } from "./fx.js";
import {
  ShakeRig,
  TweenManager,
  clamp,
  damp,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  lerp,
  rng,
  rngRange,
  smoothNoise,
} from "./util.js";

const IS_TOUCH = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

// 배치 상수
const PROF_POS = new THREE.Vector3(0, 0.12, -4.65);
const FRONT_DESK = new THREE.Vector3(0, 0, -3.1);
const BACK_DESK = new THREE.Vector3(1.65, 0, 2.6);
const SUN_DIR = new THREE.Vector3(1.0, -0.72, -0.32).normalize();
const DESK_TOP_Y = 0.79;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _v6 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e1 = new THREE.Euler();
const _m1 = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _ndc = new THREE.Vector2();
const _plane = new THREE.Plane();

export class ClassroomScene {
  constructor(canvas, popupLayerEl) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe9dcc6);
    this.scene.fog = new THREE.Fog(0xe9dcc6, 14, 30);

    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 60);
    this.camera.rotation.order = "YXZ";
    this.raycaster = new THREE.Raycaster();
    this.clock = 0;
    this.tweens = new TweenManager();
    this.shake = new ShakeRig({ maxOffset: 0.05, maxRoll: 0.03, decay: 1.8 });

    // 카메라 리그
    this.rig = {
      mode: "title",
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      basePos: new THREE.Vector3(),
      baseLook: new THREE.Vector3(),
      fovBase: 50,
      fov: 50,
      fovPunch: 0,
      zoom: 0, // 장력 줌 (도)
      lean: 0,
      leanTarget: 0,
      hide: 0,
      scope: 0,
      snap: true,
    };
    this.aim = {
      target: new THREE.Vector2(0, 0),
      cur: new THREE.Vector2(0, 0),
      vel: new THREE.Vector2(0, 0),
      world: new THREE.Vector3(),
    };
    this.seat = null;
    this.telescopeOn = false;
    this.hiding = false;
    this.hoverSeat = null;
    this.locked = null;
    this.hoverStrand = null;
    this.ipadHover = false;
    this.ipadPulse = 0;

    this.tex = {
      floor: makeFloorTexture(),
      deskTop: makeDeskTopTexture(),
      wall: makeWallTexture(),
      wainscot: makeWainscotTexture(),
      clock: makeClockFaceTexture(),
      sky: makeSkyTexture(),
      blob: makeRadialTexture("rgba(30,18,8,0.5)", "rgba(30,18,8,0)"),
      ray: makeGodRayTexture(),
      glint: makeSpriteTexture("glint"),
      dust: makeSpriteTexture("dust"),
      ceiling: makeCeilingTexture(),
    };

    this._buildLights();
    this._buildRoom();
    this._buildWindows();
    this._buildBoardWall();
    this._buildDoorAndHall();
    this._buildDecor();
    this._buildDesks();
    this._buildProfessor();
    this._buildPullRig();
    this._buildIpad();
    this._buildGrabber();
    this._buildCinematicProps();
    this._mergeStaticScene();

    this.particles = new ParticlePool(this.scene, 120);
    this.popups = new PopupLayer(popupLayerEl, 8);
    this.flyers = [];

    this.cine = { mode: "none", t: 0 };
    this.boardReveal = 0;
    this.boardSet = 0;

    this.resize(window.innerWidth, window.innerHeight);
    this.setMode("title");
  }

  // ------------------------------------------------------------------ 조명
  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xfff3dc, 0x8a6a4e, 1.25);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe3b3, 2.9);
    const center = new THREE.Vector3(0, 0, -0.5);
    sun.position.copy(center).addScaledVector(SUN_DIR, -14);
    sun.target.position.copy(center);
    sun.castShadow = true;
    sun.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
    const sc = sun.shadow.camera;
    sc.left = -9;
    sc.right = 9;
    sc.top = 8;
    sc.bottom = -8;
    sc.near = 1;
    sc.far = 30;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3;
    this.scene.add(sun, sun.target);
    this.sun = sun;

    // 칠판 쪽에서 오는 차가운 림라이트 (교수님 실루엣 분리)
    const rim = new THREE.DirectionalLight(0xbfdcff, 0.9);
    rim.position.set(1.5, 3.2, -8);
    rim.target.position.set(0, 1.6, -3);
    this.scene.add(rim, rim.target);

    // 교실 안쪽 채움 (따뜻한 반사광)
    const fill = new THREE.PointLight(0xffe7c2, 6, 9, 1.6);
    fill.position.set(2.5, 2.9, 1.0);
    this.scene.add(fill);
  }

  // ------------------------------------------------------------------ 방
  _buildRoom() {
    const floorMat = new THREE.MeshStandardMaterial({ map: this.tex.floor, roughness: 0.48, metalness: 0.02 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 11), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -0.1);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ map: this.tex.wall, roughness: 0.9 });
    this.wallMat = wallMat;
    const ceilMat = new THREE.MeshStandardMaterial({ map: this.tex.ceiling, roughness: 0.95 });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 11), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, 3.5, -0.1);
    this.scene.add(ceil);

    // 형광등 패널
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff8ea, emissiveIntensity: 1.3 });
    const lampFrame = toyMat(0xd9d4c8, { flatShading: false });
    for (const x of [-2.6, 0, 2.6]) {
      for (const z of [-3.2, -0.2, 2.8]) {
        const fr = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.42), lampFrame);
        fr.position.set(x, 3.47, z);
        const lp = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.02, 0.3), lampMat);
        lp.position.set(x, 3.44, z);
        this.scene.add(fr, lp);
      }
    }

    const addWall = (w, h, d, x, y, z, mat = wallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    this.addWall = addWall;
    // 오른쪽 벽
    addWall(0.2, 3.5, 11, 5.3, 1.75, -0.1);
    // 뒷벽 (문 구멍 x 1.6~2.6, 높이 2.3)
    addWall(6.8, 3.5, 0.2, -1.8, 1.75, 5.5);
    addWall(2.6, 3.5, 0.2, 3.9, 1.75, 5.5);
    addWall(1.0, 1.2, 0.2, 2.1, 2.9, 5.5);
    // 칠판 벽
    addWall(10.6, 3.5, 0.2, 0, 1.75, -5.7);

    // 징두리 패널 (아래쪽 초록 판넬)
    const wMat = new THREE.MeshStandardMaterial({ map: this.tex.wainscot, roughness: 0.6 });
    const wain = (w, x, z, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.95), wMat);
      m.position.set(x, 0.475, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      this.scene.add(m);
    };
    wain(11, 5.19, -0.1, -Math.PI / 2);
    wain(6.8, -1.8, 5.39, Math.PI);
    wain(2.6, 3.9, 5.39, Math.PI);
    // 걸레받이
    const base = toyMat(0x4f3a28);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 11), base);
    b1.position.set(5.18, 0.06, -0.1);
    this.scene.add(b1);

    // 교단
    const podiumMat = new THREE.MeshStandardMaterial({ map: this.tex.floor, color: 0xc89a6a, roughness: 0.5 });
    const podium = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 1.9), podiumMat);
    podium.position.set(0, 0.06, -4.7);
    podium.receiveShadow = true;
    podium.castShadow = true;
    this.scene.add(podium);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.03, 0.06), toyMat(0x7a5232));
    lip.position.set(0, 0.12, -3.76);
    this.scene.add(lip);

    // 교탁
    const lectern = new THREE.Group();
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 0.58), toyMat(0x8a5a33, { flatShading: false, roughness: 0.55 }));
    lb.position.y = 0.62;
    const lt = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.05, 0.66), toyMat(0x6e4526, { flatShading: false }));
    lt.position.y = 1.14;
    const lap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), new THREE.MeshStandardMaterial({ color: 0xc9cdd3, metalness: 0.7, roughness: 0.3 }));
    lap.position.set(0.1, 1.18, 0);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 10), toyMat(0xf4f1ea, { flatShading: false }));
    mug.position.set(-0.3, 1.21, 0.1);
    lectern.add(lb, lt, lap, mug);
    lectern.position.set(-2.4, 0, -4.1);
    lectern.rotation.y = 0.15;
    shadowAll(lectern);
    this.scene.add(lectern);
  }

  _buildWindows() {
    // 왼쪽 벽: 창 3개 (z 중심 -3.6, -0.6, 2.4, 폭 2.0, 높이 0.95~2.85)
    const X = -5.3;
    const centers = [-3.6, -0.6, 2.4];
    const W = 2.0;
    const y0 = 0.95;
    const y1 = 2.85;
    this.addWall(0.2, y0, 11, X, y0 / 2, -0.1);
    this.addWall(0.2, 3.5 - y1, 11, X, (y1 + 3.5) / 2, -0.1);
    const edges = [-5.6, ...centers.flatMap((c) => [c - W / 2, c + W / 2]), 5.4];
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i];
      const b = edges[i + 1];
      if (b - a > 0.01) this.addWall(0.2, y1 - y0, b - a, X, (y0 + y1) / 2, (a + b) / 2);
    }
    // 창틀·격자 (그림자로 바닥에 창살 무늬가 진다)
    const frameMat = toyMat(0xf7f4ee, { flatShading: false, roughness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.1, depthWrite: false });
    this.windowSash = null;
    centers.forEach((c, idx) => {
      const g = new THREE.Group();
      g.position.set(X + 0.02, 0, c);
      const parts = [
        [0.08, 0.08, W, 0, y0 + 0.04, 0],
        [0.08, 0.08, W, 0, y1 - 0.04, 0],
        [0.08, y1 - y0, 0.08, 0, (y0 + y1) / 2, -W / 2 + 0.04],
        [0.08, y1 - y0, 0.08, 0, (y0 + y1) / 2, W / 2 - 0.04],
        [0.06, y1 - y0, 0.05, 0, (y0 + y1) / 2, 0],
        [0.06, 0.05, W, 0, y0 + (y1 - y0) * 0.62, 0],
      ];
      for (const [w, h, d, x, y, z] of parts) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
        m.position.set(x, y, z);
        m.castShadow = true;
        g.add(m);
      }
      // 창턱
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, W + 0.1), frameMat);
      sill.position.set(0.12, y0 - 0.02, 0);
      sill.receiveShadow = true;
      g.add(sill);
      // 열리는 유리창 (가운데 창 = 투척 연출용)
      const sash = new THREE.Group();
      sash.position.set(0, 0, -W / 2 + 0.04);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(W / 2 - 0.06, y1 - y0 - 0.1), glassMat);
      glass.rotation.y = Math.PI / 2;
      glass.position.set(0.0, (y0 + y1) / 2, W / 4);
      sash.add(glass);
      g.add(sash);
      if (idx === 1) this.windowSash = sash;
      this.scene.add(g);
      // 창가 화분
      if (idx !== 1) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.16, 8), toyMat(0xc8643c));
        pot.position.set(X + 0.16, y0 + 0.08, c + 0.55);
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), toyMat(0x4f9a56));
        leaf.position.set(X + 0.16, y0 + 0.28, c + 0.55);
        leaf.scale.set(1, 1.3, 1);
        shadowAll(pot);
        shadowAll(leaf);
        this.scene.add(pot, leaf);
      }
    });

    // 바깥 하늘 (흐르는 구름)
    const skyMat = new THREE.MeshBasicMaterial({ map: this.tex.sky, toneMapped: false, fog: false });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(22, 8), skyMat);
    sky.rotation.y = Math.PI / 2;
    sky.position.set(-9.5, 2.2, -0.5);
    this.scene.add(sky);
    this.skyTex = this.tex.sky;

    // 사선 햇살 기둥 (God-ray)
    const rayMat = new THREE.MeshBasicMaterial({
      map: this.tex.ray,
      color: 0xffe2a8,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    this.rays = [];
    const rayLen = 6.2;
    const geo = new THREE.PlaneGeometry(1.7, rayLen);
    geo.translate(0, -rayLen / 2, 0);
    _q1.setFromUnitVectors(new THREE.Vector3(0, -1, 0), SUN_DIR);
    for (const c of centers) {
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(geo, rayMat.clone());
        m.position.set(X + 0.1, 2.5, c);
        m.quaternion.copy(_q1);
        m.rotateY(k === 0 ? 0.6 : -0.9);
        m.renderOrder = 2;
        this.scene.add(m);
        this.rays.push(m);
      }
    }

    // 햇살 속 먼지
    const N = IS_TOUCH ? 90 : 160;
    const pos = new Float32Array(N * 3);
    this.dustSeeds = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const c = centers[i % 3];
      const t = rng() * 4.5;
      pos[i * 3] = X + 0.3 + SUN_DIR.x * t + rngRange(-0.3, 0.3);
      pos[i * 3 + 1] = 2.3 + SUN_DIR.y * t + rngRange(-0.4, 0.4);
      pos[i * 3 + 2] = c + SUN_DIR.z * t + rngRange(-0.7, 0.7);
      this.dustSeeds[i * 4] = pos[i * 3];
      this.dustSeeds[i * 4 + 1] = pos[i * 3 + 1];
      this.dustSeeds[i * 4 + 2] = pos[i * 3 + 2];
      this.dustSeeds[i * 4 + 3] = rng() * 100;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.dust = new THREE.Points(
      dg,
      new THREE.PointsMaterial({
        map: this.tex.dust,
        size: 0.045,
        color: 0xfff2d0,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  _buildBoardWall() {
    // 칠판
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.3, 1.72, 0.08), toyMat(0x8a5a33, { flatShading: false, roughness: 0.5 }));
    frame.position.set(0, 1.78, -5.56);
    frame.castShadow = true;
    this.scene.add(frame);
    this.board = new Chalkboard();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 1.56), new THREE.MeshStandardMaterial({ map: this.board.texture, roughness: 0.85 }));
    face.position.set(0, 1.78, -5.51);
    face.receiveShadow = true;
    this.scene.add(face);
    // 분필 받이 + 지우개 + 색분필
    const tray = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.04, 0.14), toyMat(0x7a4d2c, { flatShading: false }));
    tray.position.set(0, 0.95, -5.45);
    tray.castShadow = true;
    this.scene.add(tray);
    const eraser = (x) => {
      const g = new THREE.Group();
      const felt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.09), toyMat(0x3a4252));
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.09), toyMat(0xd9b38a));
      top.position.y = 0.04;
      g.add(felt, top);
      g.position.set(x, 0.995, -5.44);
      shadowAll(g);
      this.scene.add(g);
    };
    eraser(-1.6);
    eraser(1.9);
    [0xffffff, 0xffe066, 0xff8fa3, 0x8fd3ff, 0xffffff].forEach((c, i) => {
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 6), toyMat(c));
      ch.rotation.z = Math.PI / 2;
      ch.rotation.y = (i - 2) * 0.2;
      ch.position.set(0.4 + i * 0.13, 0.985, -5.43);
      this.scene.add(ch);
    });

    // 벽시계 (칠판 위)
    const clock = new THREE.Group();
    clock.position.set(0, 2.98, -5.58);
    this.clockRimMat = new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.35, metalness: 0.3 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.045, 10, 40), this.clockRimMat);
    rim.position.z = 0.05;
    const backPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 40), this.clockRimMat);
    backPlate.rotation.x = Math.PI / 2;
    const faceM = new THREE.Mesh(new THREE.CircleGeometry(0.3, 48), new THREE.MeshStandardMaterial({ map: this.tex.clock, roughness: 0.6 }));
    faceM.position.z = 0.035;
    clock.add(backPlate, rim, faceM);
    const handMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });
    const mkHand = (len, w, z, mat) => {
      const p = new THREE.Group();
      p.position.z = z;
      const h = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.008), mat);
      h.position.y = len * 0.4;
      p.add(h);
      clock.add(p);
      return p;
    };
    this.hourHand = mkHand(0.16, 0.026, 0.045, handMat);
    this.minHand = mkHand(0.25, 0.018, 0.05, handMat);
    this.secHand = mkHand(0.27, 0.007, 0.055, new THREE.MeshStandardMaterial({ color: 0xe53935 }));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), handMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.06;
    clock.add(cap);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.0, metalness: 0.2, depthWrite: false }));
    glass.position.z = 0.07;
    clock.add(glass);
    shadowAll(clock, true, false);
    this.scene.add(clock);
    this.clockGroup = clock;

    // 스피커·태극기 대신 중립 소품: 시간표 액자
    const notice = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), new THREE.MeshStandardMaterial({ map: makePosterTexture("시험", "기간\n정숙", "#2e5d8c", "#ffffff"), roughness: 0.7 }));
    notice.position.set(3.6, 1.9, -5.59);
    this.scene.add(notice);
  }

  _buildDoorAndHall() {
    // 문 (경첩 x=1.6, 폭 1.0, 높이 2.3) — 교실 안쪽으로 열린다
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(1.6, 0, 5.5);
    const woodMat = toyMat(0x9a6438, { flatShading: false, roughness: 0.55 });
    const panel = new THREE.Group();
    const parts = [
      [0.16, 2.3, 0.06, 0.08, 1.15],
      [0.16, 2.3, 0.06, 0.92, 1.15],
      [0.68, 1.25, 0.06, 0.5, 0.625],
      [0.68, 0.3, 0.06, 0.5, 2.15],
    ];
    for (const [w, h, d, x, y] of parts) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
      m.position.set(x, y, 0);
      panel.add(m);
    }
    const dGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.75), new THREE.MeshStandardMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
    dGlass.position.set(0.5, 1.63, 0);
    panel.add(dGlass);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8b04a, metalness: 0.8, roughness: 0.25 }));
    knob.position.set(0.86, 1.05, 0.06);
    const knob2 = knob.clone();
    knob2.position.z = -0.06;
    panel.add(knob, knob2);
    shadowAll(panel);
    this.doorPivot.add(panel);
    this.scene.add(this.doorPivot);
    // 문틀
    const fm = toyMat(0x6e4526, { flatShading: false });
    for (const [w, h, x, y] of [
      [0.08, 2.34, 1.58, 1.17],
      [0.08, 2.34, 2.62, 1.17],
      [1.12, 0.08, 2.1, 2.34],
    ]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.26), fm);
      m.position.set(x, y, 5.5);
      this.scene.add(m);
    }
    // 복도 (인트로용)
    const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.5), new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.35 }));
    hallFloor.rotation.x = -Math.PI / 2;
    hallFloor.position.set(2.1, 0.001, 7.85);
    hallFloor.receiveShadow = true;
    this.scene.add(hallFloor);
    const hallCeil = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.5), new THREE.MeshStandardMaterial({ color: 0xf2efe8 }));
    hallCeil.rotation.x = Math.PI / 2;
    hallCeil.position.set(2.1, 3.0, 7.85);
    this.scene.add(hallCeil);
    const hallLamp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.3), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.2 }));
    hallLamp.position.set(2.1, 2.98, 7.2);
    this.scene.add(hallLamp);
    const hallLight = new THREE.PointLight(0xfff1dc, 5, 6, 1.5);
    hallLight.position.set(2.1, 2.6, 7.2);
    this.scene.add(hallLight);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), new THREE.MeshBasicMaterial({ map: makeDoorPlateTexture() }));
    plate.position.set(2.1, 2.58, 5.61);
    plate.rotation.y = Math.PI;
    plate.rotation.y = 0;
    this.scene.add(plate);
    const hallPoster = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshStandardMaterial({ map: makePosterTexture("기말", "D-3\n화이팅", "#e25b45", "#ffffff") }));
    hallPoster.position.set(3.4, 1.6, 5.61);
    this.scene.add(hallPoster);
  }

  _buildDecor() {
    const bulletin = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.35), new THREE.MeshStandardMaterial({ map: makeBulletinTexture(), roughness: 0.85 }));
    bulletin.position.set(5.19, 1.75, -0.8);
    bulletin.rotation.y = -Math.PI / 2;
    this.scene.add(bulletin);
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.0), new THREE.MeshStandardMaterial({ map: makePosterTexture("A+", "포기하지\n말자", "#f2b53c", "#2b2b2b") }));
    poster.position.set(5.19, 1.8, 2.2);
    poster.rotation.y = -Math.PI / 2;
    this.scene.add(poster);
    // 사물함
    const lockerMat = toyMat(0x6c8fb3, { flatShading: false, roughness: 0.45, metalness: 0.2 });
    for (let i = 0; i < 6; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.45), lockerMat);
      l.position.set(-2.8 + i * 0.52, 0.55, 5.15);
      shadowAll(l);
      this.scene.add(l);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.02), toyMat(0x2b3440));
      h.position.set(-2.62 + i * 0.52, 0.7, 4.92);
      this.scene.add(h);
    }
  }

  // ------------------------------------------------------------------ 책상·학생
  _buildDesks() {
    this.deskKit = new DeskKit(this.tex.deskTop);
    this.blobMat = new THREE.MeshBasicMaterial({ map: this.tex.blob, transparent: true, depthWrite: false, toneMapped: false });
    this.blobGeo = new THREE.PlaneGeometry(1, 1);
    const blob = (x, z, sx, sz) => {
      const m = new THREE.Mesh(this.blobGeo, this.blobMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.006, z);
      m.scale.set(sx, sz, 1);
      m.renderOrder = 1;
      this.scene.add(m);
      return m;
    };
    this.blob = blob;

    const xs = [-3.3, -1.65, 0, 1.65, 3.3];
    const zs = [-3.1, -1.3, 0.5, 2.6];
    const shirts = [0x3b82c4, 0xe25b45, 0x5aa469, 0xf2b53c, 0x8e6cc4, 0x2fa3a8, 0xe07aa0, 0x5c6b7a, 0xf08c3a];
    const hairs = [0x2a2420, 0x3b2a1e, 0x1a1a1f, 0x6b4a2e, 0x2d2230];
    const empty = new Set(["3.3,2.6", "-3.3,2.6", "0,0.5", "-3.3,-1.3"]);
    this.students = [];
    let si = 0;
    for (const z of zs) {
      for (const x of xs) {
        const isFront = x === FRONT_DESK.x && z === FRONT_DESK.z;
        const isBack = x === BACK_DESK.x && z === BACK_DESK.z;
        const desk = this.deskKit.make({ seatColor: si, books: 1 + (si % 2), rand: rng });
        desk.position.set(x, 0, z);
        this.scene.add(desk);
        blob(x, z + 0.25, 1.5, 1.4);
        if (isFront) this.frontDesk = desk;
        else if (isBack) this.backDesk = desk;
        else if (!empty.has(`${x},${z}`)) {
          const st = makeStudent({
            shirt: shirts[si % shirts.length],
            hair: hairs[(si * 3) % hairs.length],
            style: si % 4,
            skin: si % 4,
          });
          st.group.position.set(x, 0, z);
          st.mode = si % 5; // 0 필기 1 졸기 2 폰 3 필기 4 두리번
          st.phase = si * 1.7;
          this.scene.add(st.group);
          this.students.push(st);
          if (x === -1.65 && z === -3.1) this.scapegoat = st;
        }
        si++;
      }
    }

    // 자리 선택 하이라이트 (발광 상판 + 바닥 링 + 히트박스)
    this.seatFx = {};
    this.seatHits = [];
    for (const [key, desk, color] of [
      ["front", this.frontDesk, 0xff9a3c],
      ["back", this.backDesk, 0x3cc8ff],
    ]) {
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.07, 0.7),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      );
      glow.position.y = 0.77;
      desk.add(glow);
      const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.92, 48), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.012, 0.25);
      desk.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.78, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(0, 0.01, 0.25);
      desk.add(disc);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(0, 0.8, 0.25);
      hit.userData.seat = key;
      desk.add(hit);
      this.seatHits.push(hit);
      this.seatFx[key] = { glow, ring, ringMat, disc, on: 0, hover: 0 };
    }
    // 뒷자리 책상 위 망원경 소품
    const scope = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.42, 12), toyMat(0x2c6aa0, { flatShading: false, roughness: 0.35 }));
    tube.rotation.x = Math.PI / 2;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.03, 14), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, metalness: 0.5, roughness: 0.05 }));
    lens.rotation.x = Math.PI / 2;
    lens.position.z = -0.22;
    scope.add(tube, lens);
    scope.position.set(-0.3, 0.86, 0.05);
    scope.rotation.y = 0.5;
    shadowAll(scope);
    this.backDesk.add(scope);
    this.scopeProp = scope;
  }

  // ------------------------------------------------------------------ 교수님
  _buildProfessor() {
    this.prof = makeProfessor();
    this.prof.root.position.copy(PROF_POS);
    this.scene.add(this.prof.root);
    this.profBlob = this.blob(PROF_POS.x, PROF_POS.z, 1.0, 0.8);
    this.profBlob.position.y = 0.126;

    // 머리카락 등급별 재질
    this.hairMats = {
      normal: new THREE.MeshStandardMaterial({ color: 0x24252b, roughness: 0.38, metalness: 0.05 }),
      gray: new THREE.MeshStandardMaterial({ color: 0xeef2f7, roughness: 0.32, emissive: 0x6b7f99, emissiveIntensity: 0.18 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.22, metalness: 0.45, emissive: 0xc77a00, emissiveIntensity: 0.75 }),
      pin: new THREE.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.14, metalness: 0.92, emissive: 0x3b4859, emissiveIntensity: 0.38 }),
    };
    this.hairHl = {};
    for (const [k, m] of Object.entries(this.hairMats)) {
      const h = m.clone();
      h.emissive = new THREE.Color(k === "gold" ? 0xffd25e : 0xffffff);
      h.emissiveIntensity = k === "gold" ? 1.2 : 0.42;
      this.hairHl[k] = h;
    }
    // 컬 변형 지오메트리 (공유)
    this.curlGeos = [];
    for (let i = 0; i < 5; i++) {
      this.curlGeos.push(makeCurlGeometry({ length: 0.15 + i * 0.012, curl: 1.4 + i * 0.22, radius: 0.0115, twist: i, seed: i + 1 }));
    }
    this.goldGeo = makeCurlGeometry({ length: 0.21, curl: 2.2, radius: 0.0155, twist: 1, seed: 9 });
    // 실핀 지오메트리
    const pinG = new THREE.BoxGeometry(0.016, 0.014, 0.11);
    this.pinGeo = pinG;

    // 머리숱 패치 (인스턴스 1회 드로우)
    this.patchGeo = new THREE.SphereGeometry(1, 9, 6);
    this.patchMat = new THREE.MeshStandardMaterial({ color: 0x24252b, roughness: 0.62, flatShading: true });
    this.strands = [];
    this.pickableMeshes = [];
    this._wigDetached = false;
    this._wigTweening = false;

    // 정수리 반짝
    this.shineSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glint, color: 0xfff6d8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.shineSprite.scale.setScalar(0.22);
    this.prof.shine.add(this.shineSprite);

    this.profAnim = { yaw: 0, flinch: 0, squash: 1, headJerk: 0, writeT: 0 };
  }

  _rebuildHair(profCfg) {
    const hp = this.prof.hairpiece;
    for (let i = hp.children.length - 1; i >= 0; i--) {
      if (hp.children[i] !== this.prof.wigSeam) hp.remove(hp.children[i]);
    }
    if (this.prof.wigSeam && this.prof.wigSeam.parent !== hp) hp.add(this.prof.wigSeam);
    if (this.patches) this.patches.dispose?.();
    this.strands = [];
    this.pickableMeshes = [];
    this.hoverStrand = null;

    const grades = [];
    for (let i = 0; i < profCfg.grayCount; i++) grades.push("gray");
    while (grades.length < 50) grades.push("normal");
    for (let i = grades.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [grades[i], grades[j]] = [grades[j], grades[i]];
    }
    const total = 50 + profCfg.goldCount + profCfg.pinCount;

    // 뒤통수·정수리 구면 캡에 피보나치 분포
    const axis = new THREE.Vector3(0, 0.78, 0.63).normalize();
    const qAxis = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    const capCos = Math.cos(THREE.MathUtils.degToRad(74));
    const dirs = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < total; i++) {
      const z = 1 - (1 - capCos) * ((i + 0.5) / total);
      const r = Math.sqrt(1 - z * z);
      const phi = i * golden;
      dirs.push(new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), z).applyQuaternion(qAxis).normalize());
    }
    const gradeOf = new Array(total).fill(null);
    // 금색 = 앞자리에서 잘 보이는 상단 뒤통수 정수리 (겹치지 않게 분리 배치)
    const goldCand = dirs.map((d, i) => i).filter((i) => dirs[i].y > 0.55 && dirs[i].z > 0.25);
    const goldPool = (goldCand.length >= profCfg.goldCount ? goldCand : dirs.map((d, i) => i)).sort(
      (a, b) => dirs[b].y * 0.72 + dirs[b].z * 0.68 - (dirs[a].y * 0.72 + dirs[a].z * 0.68)
    );
    const goldIndices = [];
    for (const idx of goldPool) {
      if (goldIndices.length >= profCfg.goldCount) break;
      if (goldIndices.every((g) => dirs[idx].dot(dirs[g]) < 0.92)) {
        goldIndices.push(idx);
        gradeOf[idx] = "gold";
      }
    }
    for (const idx of goldPool) {
      if (goldIndices.length >= profCfg.goldCount) break;
      if (gradeOf[idx] === null) {
        goldIndices.push(idx);
        gradeOf[idx] = "gold";
      }
    }
    const rest = dirs.map((d, i) => i).filter((i) => gradeOf[i] === null);
    // 실핀은 뒤통수 중단에서 황금 가닥과 겹치지 않는 위치에 배치
    const pinPref = rest.filter(
      (i) => dirs[i].z > 0.35 && dirs[i].y > 0.15 && dirs[i].y < 0.78 && goldIndices.every((g) => dirs[i].dot(dirs[g]) < 0.88)
    );
    const pinPool = pinPref.length >= profCfg.pinCount ? pinPref : rest;
    const pinIndices = [];
    for (let p = 0; p < profCfg.pinCount && pinPool.length; p++) {
      const spaced = pinPool.filter((i) => pinIndices.every((pi) => dirs[i].dot(dirs[pi]) < 0.88));
      const pickFrom = spaced.length ? spaced : pinPool;
      const chosen = pickFrom[Math.floor(rng() * pickFrom.length)];
      pinIndices.push(chosen);
      gradeOf[chosen] = "pin";
      pinPool.splice(pinPool.indexOf(chosen), 1);
    }
    let gi = 0;
    for (let i = 0; i < total; i++) if (gradeOf[i] === null) gradeOf[i] = grades[gi++] || "normal";

    this.patches = new THREE.InstancedMesh(this.patchGeo, this.patchMat, total);
    this.patches.castShadow = false;
    this.patchMat.color.setHex(profCfg.hairTint);
    this.hairMats.normal.color.setHex(profCfg.hairTint);
    this.hairHl.normal.color.setHex(profCfg.hairTint);
    this.prof.fringeMat.color.setHex(profCfg.hairTint);
    hp.add(this.patches);

    const R = 0.3;
    for (let i = 0; i < total; i++) {
      const n = dirs[i];
      const grade = gradeOf[i];
      const root = n.clone().multiplyScalar(R * 0.985);
      root.y *= 1.04;
      // 패치
      _q1.setFromUnitVectors(_up, n);
      _m1.compose(n.clone().multiplyScalar(R * 0.99), _q1, _v1.set(0.088, 0.04, 0.088));
      this.patches.setMatrixAt(i, _m1);

      let mesh;
      let posLocal;
      let midLocal;
      let tipLocal;
      const baseScale = grade === "pin" ? 1.35 : 1.0;
      if (grade === "pin") {
        mesh = new THREE.Group();
        const a = new THREE.Mesh(this.pinGeo, this.hairMats.pin);
        a.position.set(0.006, 0.012, 0);
        a.rotation.y = 0.12;
        const b = new THREE.Mesh(this.pinGeo, this.hairMats.pin);
        b.position.set(-0.006, 0.016, 0.004);
        b.rotation.y = -0.12;
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 5), this.hairMats.pin);
        bead.position.set(0, 0.016, -0.052);
        mesh.add(a, b, bead);
        mesh.userData.parts = [a, b, bead];
        mesh.scale.setScalar(baseScale);
        posLocal = root.clone().addScaledVector(n, 0.015);
        midLocal = new THREE.Vector3(0, 0.016, 0);
        tipLocal = new THREE.Vector3(0, 0.014, 0.025);
      } else {
        const geo = grade === "gold" ? this.goldGeo : this.curlGeos[i % this.curlGeos.length];
        mesh = new THREE.Mesh(geo, this.hairMats[grade]);
        posLocal = root.clone();
        midLocal = geo.userData.midLocal.clone();
        tipLocal = geo.userData.tipLocal.clone();
      }
      mesh.position.copy(posLocal);
      _q1.setFromUnitVectors(_up, n);
      _q2.setFromAxisAngle(_up, rng() * Math.PI * 2);
      mesh.quaternion.copy(_q1).multiply(_q2);
      hp.add(mesh);
      const strandObj = {
        id: i,
        grade,
        pulled: false,
        mesh,
        normal: n.clone(),
        rootLocal: posLocal.clone(),
        midLocal,
        tipLocal,
        baseQuat: mesh.quaternion.clone(),
        baseScale,
        phase: rng() * 10,
        wiggle: 0,
        patch: i,
        screen: { x: 0, y: 0, mx: 0, my: 0, tx: 0, ty: 0, z: 1, vis: false },
      };
      mesh.userData.strand = strandObj;
      if (grade === "pin") {
        for (const part of mesh.userData.parts) {
          part.userData.strand = strandObj;
          this.pickableMeshes.push(part);
        }
      } else {
        this.pickableMeshes.push(mesh);
      }
      this.strands.push(strandObj);
    }
    this.patches.instanceMatrix.needsUpdate = true;
  }

  _setStrandMat(s, highlighted) {
    const mat = highlighted ? this.hairHl[s.grade] : this.hairMats[s.grade];
    if (s.grade === "pin") {
      for (const p of s.mesh.userData.parts) p.material = mat;
    } else {
      s.mesh.material = mat;
    }
  }

  setHoverStrand(s) {
    if (this.hoverStrand === s) return;
    if (this.hoverStrand && !this.hoverStrand.pulled) this._setStrandMat(this.hoverStrand, false);
    this.hoverStrand = s;
    if (s && !s.pulled) {
      this._setStrandMat(s, true);
      s.wiggle = 1;
    }
  }

  strandRootWorld(s, out) {
    return this.prof.hairpiece.localToWorld(out.copy(s.rootLocal));
  }

  strandTipWorld(s, out) {
    s.mesh.updateWorldMatrix(true, false);
    return s.mesh.localToWorld(out.copy(s.tipLocal));
  }

  // ------------------------------------------------------------------ 고무줄 당기기 (앞자리)
  _buildPullRig() {
    this.pullTube = new TaperedTube(24, 6);
    this.pullMesh = new THREE.Mesh(this.pullTube.geometry, this.hairMats.normal);
    this.pullMesh.frustumCulled = false;
    this.pullMesh.visible = false;
    this.scene.add(this.pullMesh);
    this.pullPts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.pullCurve = new THREE.CatmullRomCurve3(this.pullPts, false, "centripetal");
    this.pull = {
      active: false,
      releasing: false,
      strand: null,
      root: new THREE.Vector3(),
      nWorld: new THREE.Vector3(),
      tip: new THREE.Vector3(),
      tipVel: new THREE.Vector3(),
      target: new THREE.Vector3(),
      rest: new THREE.Vector3(),
      tension: 0,
      releaseT: 0,
      len: 0.27,
    };
    // 장난감 손: 엄지·검지로 집는 모양 (가닥을 가리지 않게 작게)
    const hand = new THREE.Group();
    const skin = toyMat(0xf2c4a0);
    const fist = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 1), skin);
    fist.position.set(0.035, -0.045, 0.03);
    fist.scale.set(1, 0.85, 1.1);
    const index = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.045, 3, 6), skin);
    index.position.set(0.016, -0.012, 0.012);
    index.rotation.z = 0.9;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.035, 3, 6), skin);
    thumb.position.set(0.022, -0.03, -0.004);
    thumb.rotation.z = 0.3;
    thumb.rotation.x = 0.6;
    hand.add(fist, index, thumb);
    this.tweezers = new THREE.Group();
    const tmat = new THREE.MeshStandardMaterial({ color: 0xe6ebf0, metalness: 0.85, roughness: 0.2 });
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.004, 0.11), tmat);
      arm.position.set(s * 0.006, 0, -0.07);
      arm.rotation.y = -s * 0.06;
      this.tweezers.add(arm);
    }
    hand.add(this.tweezers);
    hand.visible = false;
    shadowAll(hand, true, false);
    this.scene.add(hand);
    this.hand = hand;
  }

  beginPull(s) {
    const p = this.pull;
    p.active = true;
    p.releasing = false;
    p.strand = s;
    p.tension = 0;
    p.sx = null;
    p.sy = null;
    this.strandRootWorld(s, p.root);
    this.strandTipWorld(s, p.rest);
    p.tip.copy(p.rest);
    p.target.copy(p.rest);
    p.tipVel.set(0, 0, 0);
    p.nWorld.copy(s.normal).transformDirection(this.prof.hairpiece.matrixWorld);
    this.pullMesh.material = this.hairHl[s.grade === "pin" ? "pin" : s.grade];
    this.pullMesh.visible = s.grade !== "pin";
    s.mesh.visible = s.grade === "pin";
    this.hand.visible = true;
    this.rig.leanTarget = 1;
  }

  // 화면 좌표 → 가닥 앞 평면 위의 목표점, 장력 반환
  pullToScreen(clientX, clientY) {
    const p = this.pull;
    if (!p.active || p.releasing) return p.tension;
    p.sx = clientX;
    p.sy = clientY;
    this._pullTargetFromScreen();
    return p.tension;
  }

  _pullTargetFromScreen() {
    const p = this.pull;
    if (p.sx == null) return;
    this._rayFromClient(p.sx, p.sy);
    this.camera.getWorldDirection(_v1);
    _plane.setFromNormalAndCoplanarPoint(_v1.negate(), p.root);
    if (this.raycaster.ray.intersectPlane(_plane, _v2)) {
      _v3.subVectors(_v2, p.root);
      const effLen = p.strand?.grade === "pin" ? p.len * 1.28 : p.len;
      const maxL = effLen * 1.35 + 0.07;
      if (_v3.length() > maxL) _v3.setLength(maxL);
      p.target.copy(p.root).add(_v3);
    }
  }

  releasePull() {
    const p = this.pull;
    if (!p.active) return;
    p.releasing = true;
    p.releaseT = 0;
    p.target.copy(p.rest);
    this.rig.leanTarget = 0;
  }

  // 장력 100% → 뿅! (뽑힌 가닥 반환)
  popPull() {
    const p = this.pull;
    const s = p.strand;
    p.active = false;
    p.releasing = false;
    this.pullMesh.visible = false;
    this.hand.visible = false;
    this.rig.leanTarget = 0;
    p.strand = null;
    p.tension = 0;
    return s || null;
  }

  cancelPullImmediate() {
    const p = this.pull;
    const wasPin = p.strand?.grade === "pin";
    if (p.strand && !p.strand.pulled) {
      p.strand.mesh.visible = true;
      p.strand.mesh.position.copy(p.strand.rootLocal);
      this._setStrandMat(p.strand, false);
    }
    if (wasPin && !this._wigDetached) {
      this.prof.hairpiece.position.set(0, 0, 0);
      this.prof.hairpiece.rotation.set(0, 0, 0);
    }
    p.active = false;
    p.releasing = false;
    p.strand = null;
    p.tension = 0;
    this.pullMesh.visible = false;
    this.hand.visible = false;
    this.rig.leanTarget = 0;
  }

  _updatePull(dt) {
    const p = this.pull;
    if (!p.active) return;
    const s = p.strand;
    this.strandRootWorld(s, p.root);
    p.nWorld.copy(s.normal).transformDirection(this.prof.hairpiece.matrixWorld);
    if (p.releasing) this.strandTipWorld(s, p.target);
    else this._pullTargetFromScreen();
    // 스프링 (탄성 지연 → 고무줄 느낌)
    const k = p.releasing ? 520 : 760;
    const c = p.releasing ? 14 : 36;
    // 고정 서브스텝 (프레임이 떨어져도 스프링이 폭주하지 않게)
    const steps = Math.min(12, Math.max(1, Math.ceil(dt * 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      _v1.subVectors(p.target, p.tip).multiplyScalar(k);
      _v1.addScaledVector(p.tipVel, -c);
      p.tipVel.addScaledVector(_v1, h);
      p.tip.addScaledVector(p.tipVel, h);
    }

    _v2.subVectors(p.tip, p.root);
    const dist = _v2.length();
    const effLen = s.grade === "pin" ? p.len * 1.28 : p.len;
    let t = clamp((dist - 0.07) / effLen, 0, 1.2);
    // 머리 속으로 깊게 미는 방향만 덜 늘어난다
    if (_v2.dot(p.nWorld) < -0.6 * dist) t *= 0.6;
    p.tension = p.releasing ? 0 : Math.min(1, t);

    if (p.releasing) {
      p.releaseT += dt;
      if (p.releaseT > 0.45 || (p.releaseT > 0.25 && p.tipVel.lengthSq() < 0.02)) {
        this.cancelPullImmediate();
        return;
      }
    }

    if (s.grade !== "pin") {
      // 곡선: 뿌리 → 법선 방향으로 솟음 → 남은 컬 → 끝
      const curl = (1 - Math.min(1, t)) * 0.045;
      const pts = this.pullPts;
      pts[0].copy(p.root);
      pts[1].copy(p.root).addScaledVector(p.nWorld, 0.04 + 0.03 * (1 - t));
      pts[2].lerpVectors(pts[1], p.tip, 0.5).addScaledVector(p.nWorld, 0.02 * (1 - t));
      this.camera.getWorldDirection(_v3);
      _v1.crossVectors(_v2, _v3).normalize();
      pts[3].lerpVectors(pts[1], p.tip, 0.82).addScaledVector(_v1, curl);
      pts[4].copy(p.tip);
      // 팽팽할 때 떨림
      if (t > 0.75) {
        const j = (t - 0.75) * 0.012;
        pts[2].x += smoothNoise(this.clock * 60, 4) * j;
        pts[3].y += smoothNoise(this.clock * 60, 5) * j;
      }
      this.pullCurve.updateArcLengths();
      const base = s.grade === "gold" ? 0.0155 : 0.0115;
      const r0 = base * (1 - 0.45 * Math.min(1, t));
      this.pullTube.update(this.pullCurve, r0, r0 * 0.5);
    } else {
      // 실핀: 살짝 들리며 가발 전체가 덜덜 떨림 (놓으면 원위치, 무패널티)
      const lift = p.releasing ? clamp((dist - 0.07) / effLen, 0, 1) : p.tension;
      s.mesh.position.copy(s.rootLocal).addScaledVector(s.normal, lift * 0.035);
      this.prof.hairpiece.position.set(0, lift * 0.055, 0);
      this.prof.hairpiece.rotation.set(0, 0, Math.sin(this.clock * 48) * 0.09 * lift);
    }
    // 손 = 끝을 집은 위치 (카메라 쪽으로 살짝)
    this.hand.position.copy(p.tip);
    this.camera.getWorldDirection(_v3);
    this.hand.position.addScaledVector(_v3, -0.02);
    this.hand.quaternion.copy(this.camera.quaternion);
    this.tweezers.visible = !!this._hasTweezers;
  }

  // ------------------------------------------------------------------ 아이패드
  _buildIpad() {
    this.ipad = makeIpad();
    this.ipad.group.visible = false;
    this.scene.add(this.ipad.group);
    // 독서대 (아이패드 받침, 책상까지 내려감)
    const standMat = toyMat(0xc9935c, { flatShading: false, roughness: 0.5 });
    this.ipadStand = new THREE.Group();
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.03), standMat);
    leg.position.set(0, -0.5, 0);
    const leg2 = leg.clone();
    leg2.position.x = 0.0;
    leg2.rotation.x = -0.35;
    leg2.position.z = 0.12;
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.06), standMat);
    ledge.position.set(0, -0.16, 0.03);
    this.ipadStand.add(leg, leg2, ledge);
    shadowAll(this.ipadStand, true, false);
    this.ipad.group.add(this.ipadStand);
    // 알림 배지 (빨간 원 + 숫자)
    const bc = document.createElement("canvas");
    bc.width = bc.height = 128;
    this.badgeCanvas = bc;
    this.badgeTex = new THREE.CanvasTexture(bc);
    this.badgeTex.colorSpace = THREE.SRGBColorSpace;
    this.badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.badgeTex, depthTest: false, toneMapped: false, transparent: true }));
    this.badge.scale.setScalar(0.09);
    this.badge.renderOrder = 12;
    this.badge.visible = false;
    this.ipad.tilt.add(this.badge);
    this.badge.position.set(0.2, 0.15, 0.02);
    this._badgeCount = -1;
  }

  _drawBadge(n) {
    if (n === this._badgeCount) return;
    this._badgeCount = n;
    const ctx = this.badgeCanvas.getContext("2d");
    ctx.clearRect(0, 0, 128, 128);
    if (n <= 0) {
      this.badge.visible = false;
      return;
    }
    ctx.fillStyle = "#ff3b30";
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${n > 9 ? 58 : 72}px "Teko", ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(n > 9 ? "9+" : String(n), 64, 70);
    this.badgeTex.needsUpdate = true;
  }

  // 카메라 기준 우하단에 아이패드를 놓는다 (16:9·3:4·9:16 모두 잘리지 않게)
  _placeIpad() {
    if (!this.seat) return;
    const cam = this._tmpCam || (this._tmpCam = new THREE.PerspectiveCamera());
    cam.copy(this.camera);
    cam.fov = this.rig.fovBase;
    cam.position.copy(this.rig.basePos);
    cam.lookAt(this.rig.baseLook);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const aspect = this.camera.aspect;
    const nx = aspect < 0.7 ? 0.38 : aspect < 1.1 ? 0.46 : 0.54;
    const ny = aspect < 0.8 ? -0.60 : -0.54;
    const d = 0.98;
    _v1.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
    const pos = _v2.copy(cam.position).addScaledVector(_v1, d);
    const g = this.ipad.group;
    g.position.copy(pos);
    // 수평으로는 카메라를 보고, 화면은 시선 각도만큼 세운다
    const dx = cam.position.x - pos.x;
    const dz = cam.position.z - pos.z;
    g.rotation.set(0, Math.atan2(dx, dz), 0);
    const elev = Math.atan2(cam.position.y - pos.y, Math.hypot(dx, dz));
    this.ipad.tilt.rotation.x = -elev - 0.12;
    this.ipad.tilt.position.y = 0;
    // 화면 크기: 화면 높이의 약 32% (세로 화면은 폭 기준)
    const vfovRad = THREE.MathUtils.degToRad(cam.fov);
    const worldH = 2 * d * Math.tan(vfovRad / 2);
    const wantW = aspect < 1 ? worldH * aspect * 0.36 : worldH * 0.34;
    const s = clamp(wantW / 0.4, 0.3, 1.4);
    g.scale.setScalar(s);
    // 독서대 다리를 책상 높이까지
    const legLen = Math.max(0.05, (pos.y - DESK_TOP_Y) / s - 0.16);
    for (const c of this.ipadStand.children) {
      if (c.geometry && c.geometry.parameters && c.geometry.parameters.height === 1) {
        c.scale.y = legLen;
        c.position.y = -legLen / 2 - 0.16;
      }
    }
    g.updateMatrixWorld(true);
  }

  updateIpadTexture(summary, warnStage) {
    const ctx = this.ipad.ctx;
    const W = 512;
    const H = 372;
    ctx.fillStyle = "#f4f5f7";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = warnStage === "watch" || warnStage === "alert" ? "#c81e1e" : "#e5352b";
    ctx.fillRect(0, 0, W, 70);
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 34px ${FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("에타", 26, 38);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText("301호 암시장", 112, 40);
    // 시세 + 스파크라인
    ctx.fillStyle = "#111827";
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText("일반 1가닥", 26, 112);
    ctx.font = `700 64px "Teko", ${FONT}`;
    ctx.fillStyle = summary.trendUp ? "#e5352b" : "#2563eb";
    ctx.fillText(`₩${(summary.normalPrice / 1000).toFixed(1)}k`, 24, 170);
    const hist = summary.history || [];
    if (hist.length > 1) {
      const min = Math.min(...hist);
      const max = Math.max(...hist);
      const span = Math.max(1, max - min);
      ctx.strokeStyle = summary.trendUp ? "#e5352b" : "#2563eb";
      ctx.lineWidth = 5;
      ctx.lineJoin = "round";
      ctx.beginPath();
      hist.forEach((v, i) => {
        const x = 270 + (i / (hist.length - 1)) * 210;
        const y = 175 - ((v - min) / span) * 70;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    // 최신 글
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(18, 214, W - 36, 136);
    ctx.fillStyle = "#6b7280";
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText("익명 · 방금", 36, 244);
    ctx.fillStyle = "#111827";
    ctx.font = `800 25px ${FONT}`;
    const post = String(summary.topPost || "");
    const lines = [];
    let cur = "";
    for (const ch of post) {
      if (ctx.measureText(cur + ch).width > W - 80) {
        lines.push(cur);
        cur = ch;
        if (lines.length === 2) break;
      } else cur += ch;
    }
    if (lines.length < 2 && cur) lines.push(cur);
    lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, 36, 284 + i * 34));
    this.ipad.tex.needsUpdate = true;
    this._drawBadge(summary.unread || 0);
  }

  hitTestIpad(clientX, clientY) {
    if (!this.ipad.group.visible) return false;
    this._rayFromClient(clientX, clientY);
    return this.raycaster.intersectObject(this.ipad.hit, false).length > 0;
  }

  // ------------------------------------------------------------------ 집게팔 (뒷자리)
  _buildGrabber() {
    this.grab = makeGrabber(11);
    this.scene.add(this.grab.group);
    this.grabState = {
      active: false,
      phase: "idle", // extend | grab | retract
      t: 0,
      strand: null,
      target: new THREE.Vector3(),
      origin: new THREE.Vector3(),
      tip: new THREE.Vector3(),
      jaw: 0.6,
      onContact: null,
      carried: null,
      miss: false,
    };
    this._bar = new THREE.Object3D();
  }

  get grabberActive() {
    return this.grabState.active;
  }

  launchGrabber(strand, aimPoint, onContact) {
    const g = this.grabState;
    if (g.active) return false;
    g.active = true;
    g.phase = "extend";
    g.t = 0;
    g.strand = strand;
    g.miss = !strand;
    g.onContact = onContact;
    g.jaw = 0.65;
    if (strand) this.strandRootWorld(strand, g.target);
    else g.target.copy(aimPoint);
    this._grabOrigin(g.origin);
    g.tip.copy(g.origin);
    this.grab.group.visible = true;
    this.shake.add(0.12);
    return true;
  }

  abortGrabber() {
    const g = this.grabState;
    if (!g.active) return;
    g.active = false;
    g.phase = "idle";
    this.grab.group.visible = false;
    if (g.carried) {
      g.carried.visible = false;
      g.carried = null;
    }
  }

  _grabOrigin(out) {
    // 카메라 기준 오른쪽 아래 (책상 위에서 쏜다)
    const cam = this.camera;
    cam.getWorldDirection(_v1);
    _v2.crossVectors(_v1, _up).normalize();
    out.copy(this.rig.basePos).addScaledVector(_v2, 0.32).addScaledVector(_up, -0.3).addScaledVector(_v1, 0.25);
    return out;
  }

  _updateGrabber(dt) {
    const g = this.grabState;
    if (!g.active) return;
    g.t += dt;
    if (g.strand && !g.strand.pulled) this.strandRootWorld(g.strand, g.target);
    let frac;
    const EXT = 0.42;
    const RET = 0.5;
    if (g.phase === "extend") {
      const k = Math.min(1, g.t / EXT);
      frac = easeOutBack(k);
      if (k >= 1) {
        g.phase = "grab";
        g.t = 0;
        g.jaw = 0.04;
        if (g.onContact) g.onContact(g.strand);
      }
    } else if (g.phase === "grab") {
      frac = 1 + Math.sin(g.t * 40) * 0.01 * (1 - g.t / 0.12);
      if (g.t >= 0.12) {
        g.phase = "retract";
        g.t = 0;
      }
    } else {
      const k = Math.min(1, g.t / RET);
      frac = 1 - easeInOutCubic(k);
      if (k >= 1) {
        g.active = false;
        g.phase = "idle";
        this.grab.group.visible = false;
        if (g.carried) {
          g.carried.visible = false;
          g.carried = null;
        }
        return;
      }
    }
    if (g.phase === "extend") g.jaw = 0.65 - Math.max(0, (g.t / EXT - 0.8) * 1.5);
    this._grabOrigin(g.origin);
    g.tip.lerpVectors(g.origin, g.target, Math.max(0.02, frac));
    this._layoutGrabber(g.origin, g.tip, g.jaw, frac);
    if (g.carried) {
      g.carried.position.copy(this.grab.claw.position);
      g.carried.rotation.z += dt * 6;
    }
  }

  _layoutGrabber(O, T, jaw, frac) {
    const G = this.grab;
    const N = G.links;
    const dir = _v1.subVectors(T, O);
    const L = Math.max(0.05, dir.length());
    dir.normalize();
    const side = _v2.crossVectors(dir, _up);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const B = 0.78;
    const seg = L / N;
    const cosT = Math.min(0.999, seg / B);
    const w = B * Math.sqrt(1 - cosT * cosT);
    const sagAmp = 0.12 * (1 - Math.min(1, frac)) + 0.03;
    const obj = this._bar;
    let pinIdx = 0;
    for (let i = 0; i < N; i++) {
      const c = _v3.copy(O).addScaledVector(dir, seg * (i + 0.5));
      c.y -= sagAmp * Math.sin(Math.PI * ((i + 0.5) / N)) + Math.sin(this.clock * 9 + i) * 0.004;
      for (const [mesh, sgn] of [
        [G.barsA, 1],
        [G.barsB, -1],
      ]) {
        obj.position.copy(c);
        const end = _plane.normal.copy(dir).multiplyScalar(seg / 2).addScaledVector(side, (sgn * w) / 2);
        obj.lookAt(_ndcV3(c, end));
        obj.scale.set(1, 1, B);
        obj.updateMatrix();
        mesh.setMatrixAt(i, obj.matrix);
      }
      // 가운데 핀 + 양끝 핀
      for (const off of [0, -1, 1]) {
        obj.position.copy(c);
        if (off !== 0) obj.position.addScaledVector(dir, seg / 2).addScaledVector(side, (off * w) / 2);
        obj.rotation.set(0, 0, 0);
        obj.scale.set(1, 1, 1);
        obj.updateMatrix();
        if (pinIdx < G.pins.count) G.pins.setMatrixAt(pinIdx++, obj.matrix);
      }
    }
    G.barsA.instanceMatrix.needsUpdate = true;
    G.barsB.instanceMatrix.needsUpdate = true;
    G.pins.instanceMatrix.needsUpdate = true;
    // 집게발
    G.claw.position.copy(T);
    G.claw.lookAt(_v3.copy(T).add(dir));
    G.claw.rotateY(Math.PI);
    for (const j of G.jaws) j.pivot.rotation.y = j.side * Math.max(0.02, jaw);
    G.handle.position.copy(O);
    G.handle.lookAt(T);
  }

  // ------------------------------------------------------------------ 연출 소품
  _buildCinematicProps() {
    this.thrown = makeStudent({ shirt: 0x3b82c4, hair: 0x2a2420, style: 0, standing: true });
    this.thrown.group.visible = false;
    this.scene.add(this.thrown.group);
    this.scapeBubble = makeSpeechSprite("저 아닌데요?!", { bg: "#ffffff", fg: "#e11d48" });
    this.scapeBubble.visible = false;
    this.scene.add(this.scapeBubble);
    this.profBubble = makeSpeechSprite("…보았군.", { bg: "#1f2937", fg: "#ffffff" });
    this.profBubble.visible = false;
    this.scene.add(this.profBubble);
    // 날아오는 가닥 풀
    this.flyPool = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(this.curlGeos ? this.curlGeos[0] : new THREE.BoxGeometry(0.01, 0.1, 0.01), this.hairMats.normal);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this.flyPool.push({ mesh: m, alive: false, t: 0, start: new THREE.Vector3(), ctrl: new THREE.Vector3(), end: new THREE.Vector3(), spin: new THREE.Vector3() });
    }
  }

  _mergeStaticScene() {
    // 움직이는 것들 표시
    for (const o of [this.doorPivot, this.clockGroup, this.windowSash, this.scopeProp, this.prof.root, this.ipad.group, this.grab.group, this.hand, this.thrown.group]) {
      if (o) o.userData.dynamic = true;
    }
    for (const st of this.students) st.group.userData.dynamic = true;
    for (const k of ["front", "back"]) {
      const f = this.seatFx[k];
      for (const o of [f.glow, f.ring, f.disc]) o.userData.dynamic = true;
    }
    const roots = this.scene.children.filter((o) => !o.isLight && !o.isSprite && !o.isPoints && o !== this.dust);
    this.mergedCount = mergeStatic(roots, this.scene);
  }

  // ------------------------------------------------------------------ 매치 리셋
  resetForMatch(profCfg) {
    this.profCfg = profCfg;
    const P = this.prof;
    P.jacketMat.color.setHex(profCfg.jacketColor);
    P.tieMat.color.setHex(profCfg.tieColor);
    P.root.position.copy(PROF_POS);
    P.root.rotation.set(0, 0, 0);
    P.headPivot.rotation.set(0, 0, 0);
    P.head.scale.set(1, 1, 1);
    P.hairpiece.position.set(0, 0, 0);
    P.hairpiece.rotation.set(0, 0, 0);
    P.hairpiece.visible = true;
    P.wigSeam.visible = profCfg.id === "wig";
    this._wigDetached = false;
    this._wigTweening = false;
    P.warnMark.visible = false;
    P.skinMat.roughness = 0.55;
    for (const t of P.face.tears) t.visible = false;
    this.shineSprite.material.opacity = 0;
    this.profAnim = { yaw: 0, flinch: 0, squash: 1, headJerk: 0, writeT: 0, mood: 1 };
    this.cancelPullImmediate();
    this.abortGrabber();
    this.particles.clear();
    this.popups.clear();
    for (const f of this.flyPool) {
      f.alive = false;
      f.mesh.visible = false;
    }
    this.tweens.clear();
    this.cine = { mode: "none", t: 0 };
    this.thrown.group.visible = false;
    this.scapeBubble.visible = false;
    this.profBubble.visible = false;
    if (this.windowSash) this.windowSash.rotation.y = 0;
    this.doorPivot.rotation.y = 0;
    this.telescopeOn = false;
    this.hiding = false;
    this.locked = null;
    this.seat = null;
    this.ipad.group.visible = false;
    this.rig.hide = 0;
    this.rig.scope = 0;
    this.rig.lean = this.rig.leanTarget = 0;
    this.aim.target.set(0, 0);
    this.aim.cur.set(0, 0);
    this.aim.vel.set(0, 0);
    this.scopeProp.visible = true;
    this._rebuildHair(profCfg);
    this._setBoard(profCfg, 0);
    for (const k of ["front", "back"]) {
      const f = this.seatFx[k];
      f.on = 0;
    }
    this.setMode("title");
  }

  _setBoard(profCfg, set) {
    const sets = [
      [
        { text: profCfg.chalkLine, x: 44, y: 86, size: 50 },
        { text: profCfg.chalkSub, x: 44, y: 150, size: 36, color: "#ffe58a" },
        { text: "lim (성적) → A+ ?", x: 44, y: 222, size: 34 },
        { text: "기말 D-DAY", x: 700, y: 222, size: 42, color: "#ffb0b0", underline: true, rot: -0.04 },
      ],
      [
        { text: "∫ (밤샘) dt = 재수강", x: 44, y: 90, size: 46 },
        { text: "출석 ≠ 학점", x: 44, y: 160, size: 40, color: "#a5e3ff" },
        { text: "※ 범위: 1장 ~ 끝", x: 560, y: 160, size: 36, color: "#ffe58a" },
        { text: "E = F ?", x: 60, y: 238, size: 48, underline: true },
      ],
    ];
    this.board.setLines(sets[set % sets.length]);
    this.boardSet = set;
    this.boardReveal = 0;
    this.board.draw(0);
  }

  _seatSelectPose(aspect, posOut, lookOut) {
    if (aspect < 0.6) {
      posOut.set(1.3, 3.05, 5.3);
      lookOut.set(1.08, 0.55, -0.85);
    } else if (aspect < 1.2) {
      posOut.set(1.05, 3.0, 5.28);
      lookOut.set(0.76, 0.58, -1.0);
    } else {
      posOut.set(0.85, 2.75, 5.3);
      lookOut.set(0.7, 0.58, -0.65);
    }
  }

  // ------------------------------------------------------------------ 카메라 모드
  setMode(mode) {
    const r = this.rig;
    r.mode = mode;
    this.cine = this.cine || { mode: "none", t: 0 };
    if (mode === "title") {
      this.doorPivot.rotation.y = 0;
      this._titlePose(0);
      r.snap = true;
    } else if (mode === "seat") {
      if (this.cine.mode === "intro") this.cine = { mode: "none", t: 0 };
      this._seatSelectPose(this.camera.aspect, r.basePos, r.baseLook);
      for (const k of ["front", "back"]) this.seatFx[k].on = 1;
    } else if (mode === "front" || mode === "back") {
      for (const k of ["front", "back"]) this.seatFx[k].on = 0;
    }
  }

  _titlePose(t) {
    const r = this.rig;
    const a = this.camera.aspect;
    const sway = Math.sin(t * 0.12);
    if (a < 0.8) {
      r.basePos.set(3.4 + sway * 0.25, 1.95, 1.6 + Math.cos(t * 0.1) * 0.2);
      r.baseLook.set(-0.3, 1.75, -4.6);
    } else {
      r.basePos.set(3.6 + sway * 0.35, 2.15, 2.6 + Math.cos(t * 0.1) * 0.25);
      r.baseLook.set(-0.9, 1.55, -4.2);
    }
  }

  startDoorIntro() {
    this.cine = { mode: "intro", t: 0 };
    this.rig.mode = "cine";
    this.rig.snap = true;
    this.rig.basePos.set(2.1, 1.62, 8.6);
    this.rig.baseLook.set(2.1, 1.45, 5.0);
    this.doorPivot.rotation.y = 0;
  }

  sitAt(seat) {
    this.seat = seat;
    if (this.cine.mode === "intro") this.cine = { mode: "none", t: 0 };
    this.setMode(seat);
    const r = this.rig;
    const a = this.camera.aspect;
    if (seat === "front") {
      const z = a < 0.8 ? -2.72 : a < 1.2 ? -2.62 : -2.5;
      r.basePos.set(0.0, 1.55, z);
      r.baseLook.set(0.0, 2.06, -4.6);
    } else {
      r.basePos.set(BACK_DESK.x, 1.47, BACK_DESK.z + 0.45);
      r.baseLook.set(0.0, 1.95, -4.6);
      this.scopeProp.visible = false;
    }
    this.ipad.group.visible = true;
    this._placeIpad();
  }

  setTelescope(on) {
    this.telescopeOn = !!on && this.seat === "back";
    if (this.telescopeOn) {
      this.aim.target.set(0, 0.05);
    }
  }

  setHiding(h) {
    this.hiding = !!h;
    if (this.hiding) {
      this.telescopeOn = false;
      this.abortGrabber();
    }
  }

  // 조준 (망원경): 상대 이동량(px) 또는 절대 좌표(-1..1)
  aimBy(dxPx, dyPx) {
    const s = 1 / Math.max(240, Math.min(window.innerWidth, window.innerHeight) * 0.5);
    this.aim.target.x = clamp(this.aim.target.x + dxPx * s, -1, 1);
    this.aim.target.y = clamp(this.aim.target.y - dyPx * s, -1, 1);
  }

  aimAbsolute(nx, ny) {
    this.aim.target.set(clamp(nx, -1, 1), clamp(ny, -1, 1));
  }

  getAimWorld(out) {
    return out.copy(this.aim.world);
  }

  // ------------------------------------------------------------------ 연출 (손맛)
  addTrauma(a) {
    this.shake.add(a);
  }

  punchFov(deg) {
    this.rig.fovPunch = Math.min(10, this.rig.fovPunch + deg);
  }

  squashProf(amount = 0.86) {
    const head = this.prof.head;
    const counter = 1 / Math.sqrt(amount);
    this.tweens.tween(
      0.26,
      (t) => {
        const y = amount + (1 - amount) * t;
        const xz = counter + (1 - counter) * t;
        head.scale.set(xz, y, xz);
      },
      easeOutBack
    );
    this.profAnim.headJerk = 1;
  }

  completeStrand(s, fromWorld = null, fly = true) {
    if (!s || s.pulled) return;
    s.pulled = true;
    s.mesh.visible = false;
    if (this.hoverStrand === s) this.hoverStrand = null;
    // 패치 수축 → 대머리 노출
    const idx = s.patch;
    this.patches.getMatrixAt(idx, _m1);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    _m1.decompose(pos, quat, scl);
    const sx = scl.x;
    const sy = scl.y;
    this.tweens.tween(0.22, (t) => {
      const k = 1 - t;
      _m1.compose(pos, quat, _v1.set(sx * k + 1e-4, sy * k + 1e-4, sx * k + 1e-4));
      this.patches.setMatrixAt(idx, _m1);
      this.patches.instanceMatrix.needsUpdate = true;
    });
    const root = this.strandRootWorld(s, new THREE.Vector3());
    const col = s.grade === "gold" ? 0xffd34d : s.grade === "gray" ? 0xdff1ff : 0xffffff;
    this.particles.burst(root, { kind: "star", count: s.grade === "gold" ? 14 : 7, color: col, speed: 1.5, up: 1.4, gravity: 4, life: 0.65, size: s.grade === "gold" ? 0.07 : 0.05 });
    this.particles.burst(root, { kind: "dust", count: 5, color: 0xfff7e8, speed: 0.6, up: 0.4, gravity: -0.3, life: 0.9, size: 0.09, grow: 1.5 });
    if (s.grade === "gold") this.particles.burst(root, { kind: "glint", count: 6, color: 0xffe08a, speed: 1.1, up: 1, gravity: 0, life: 0.8, size: 0.14 });
    // 가닥이 내 쪽으로 날아옴
    if (s.grade !== "pin" && fly) this._flyStrand(s, fromWorld || root);
  }

  _flyStrand(s, from) {
    const f = this.flyPool.find((x) => !x.alive) || this.flyPool[0];
    f.alive = true;
    f.t = 0;
    f.mesh.geometry = s.mesh.geometry;
    f.mesh.material = this.hairMats[s.grade];
    f.mesh.visible = true;
    f.mesh.scale.setScalar(1.6);
    f.start.copy(from);
    this.camera.getWorldDirection(_v1);
    _v2.crossVectors(_v1, _up).normalize();
    f.end.copy(this.camera.position).addScaledVector(_v1, 0.45).addScaledVector(_up, -0.22).addScaledVector(_v2, -0.18);
    f.ctrl.lerpVectors(f.start, f.end, 0.5).addScaledVector(_up, 0.45);
    f.spin.set(rngRange(8, 14), rngRange(-6, 6), rngRange(6, 12));
  }

  _updateFlyers(dt) {
    for (const f of this.flyPool) {
      if (!f.alive) continue;
      f.t += dt * 2.4;
      if (f.t >= 1) {
        f.alive = false;
        f.mesh.visible = false;
        continue;
      }
      const t = easeOutCubic(f.t);
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      f.mesh.position.set(
        f.start.x * a + f.ctrl.x * b + f.end.x * c,
        f.start.y * a + f.ctrl.y * b + f.end.y * c,
        f.start.z * a + f.ctrl.z * b + f.end.z * c
      );
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.y += f.spin.y * dt;
      f.mesh.rotation.z += f.spin.z * dt;
      f.mesh.scale.setScalar(1.6 * (1 - f.t * 0.6));
    }
  }

  // 집게가 집은 가닥을 집게발에 매단다
  carryStrand(s) {
    const f = this.flyPool.find((x) => !x.alive) || this.flyPool[0];
    f.alive = false;
    f.mesh.geometry = s.mesh.geometry;
    f.mesh.material = this.hairMats[s.grade];
    f.mesh.visible = true;
    f.mesh.scale.setScalar(2.2);
    this.grabState.carried = f.mesh;
  }

  emitSweat(count = 2, tears = false) {
    const p = this.prof.head.getWorldPosition(_v1);
    _v1.y += 0.1;
    this.particles.burst(_v1, { kind: "drop", count, color: tears ? 0x6fbaff : 0xbfe4ff, speed: 0.9, up: 1.1, gravity: 6, life: 0.6, size: 0.06 });
  }

  emitChalk() {
    const h = this.prof.armR.hand.getWorldPosition(_v1);
    this.particles.burst(h, { kind: "dust", count: 2, color: 0xffffff, speed: 0.25, up: 0.1, gravity: -0.15, life: 0.9, size: 0.05, grow: 1.2 });
  }

  playCaught(type) {
    this.cancelPullImmediate();
    this.abortGrabber();
    this.telescopeOn = false;
    this.rig.mode = "cine";
    this.cine = { mode: type, t: 0 };
    if (type === "window_throw") {
      this.thrown.group.visible = true;
      this.thrown.group.position.copy(this.rig.basePos).setY(0.2);
      this.rig.basePos.set(1.8, 2.4, 1.6);
      this.rig.baseLook.set(-3.5, 2.0, -1.0);
    } else if (type === "cry_cancel") {
      this.rig.basePos.set(1.2, 2.0, -0.4);
      this.rig.baseLook.set(0.4, 1.6, -3.6);
    } else if (type === "wig_suspend") {
      this.rig.basePos.set(0.0, 1.95, -2.7);
      this.rig.baseLook.set(0.0, 2.05, -4.6);
      this.setWigDetached(true);
      this.profBubble.visible = true;
    } else if (type === "scapegoat") {
      this.rig.mode = this.seat || "front";
      this.cine = { mode: "scapegoat", t: 0 };
      this.scapeBubble.visible = true;
    }
  }

  setWigDetached(on) {
    const hp = this.prof.hairpiece;
    this._wigDetached = !!on;
    this._wigTweening = true;
    if (on) {
      this.tweens.tween(
        0.28,
        (t) => {
          hp.position.set(0.18 * t, 0.42 * t, 0.36 * t);
          hp.rotation.set(-0.6 * t, 0.4 * t, 0.5 * t);
        },
        easeOutBack,
        () => {
          this._wigTweening = false;
        }
      );
      this.particles.burst(this.prof.head.getWorldPosition(_v1).setY(_v1.y + 0.3), { kind: "glint", count: 8, color: 0xfff3b0, speed: 1.2, up: 0.8, gravity: 0, life: 0.7, size: 0.16 });
      this.shineSprite.material.opacity = 1;
    } else {
      const sx = hp.position.x;
      const sy = hp.position.y;
      const sz = hp.position.z;
      const rx = hp.rotation.x;
      const ry = hp.rotation.y;
      const rz = hp.rotation.z;
      this.tweens.tween(
        0.18,
        (t) => {
          hp.position.set(sx * (1 - t), sy * (1 - t), sz * (1 - t));
          hp.rotation.set(rx * (1 - t), ry * (1 - t), rz * (1 - t));
        },
        easeOutCubic,
        () => {
          this._wigTweening = false;
        }
      );
      this.squashProf(0.82);
    }
  }

  // ------------------------------------------------------------------ 피킹
  _rayFromClient(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    _ndc.set(((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1);
    this.raycaster.setFromCamera(_ndc, this.camera);
  }

  pickSeat(clientX, clientY) {
    this._rayFromClient(clientX, clientY);
    const hits = this.raycaster.intersectObjects(this.seatHits, false);
    return hits.length ? hits[0].object.userData.seat : null;
  }

  // 화면 투영 캐시 갱신 (매 프레임 1회)
  _projectStrands() {
    const w = this.viewW;
    const h = this.viewH;
    this.camera.getWorldPosition(_v3);
    this.prof.head.getWorldPosition(_v4);
    for (const s of this.strands) {
      const sc = s.screen;
      if (s.pulled) {
        sc.vis = false;
        continue;
      }
      this.strandRootWorld(s, _v1);
      this.strandTipWorld(s, _v5);
      // 정수리 황금 가닥처럼 실루엣 위로 솟아 보이는 가닥은 앞자리에서도 조준 가능
      _v2.copy(s.normal).transformDirection(this.prof.hairpiece.matrixWorld);
      const dotRoot = _v2.dot(_q2v(_v3, _v1));
      const tipOut = _v6.subVectors(_v5, _v4).normalize();
      const tipDot = tipOut.dot(_q2v(_v3, _v5));
      const facing = dotRoot > -0.35 || (s.normal.y > 0.5 && dotRoot > -0.52 && tipDot > -0.18);
      _v1.project(this.camera);
      sc.x = (_v1.x * 0.5 + 0.5) * w;
      sc.y = (-_v1.y * 0.5 + 0.5) * h;
      s.mesh.localToWorld(_v6.copy(s.midLocal)).project(this.camera);
      sc.mx = (_v6.x * 0.5 + 0.5) * w;
      sc.my = (-_v6.y * 0.5 + 0.5) * h;
      _v5.project(this.camera);
      sc.tx = (_v5.x * 0.5 + 0.5) * w;
      sc.ty = (-_v5.y * 0.5 + 0.5) * h;
      sc.z = _v5.z;
      sc.vis = facing && _v5.z < 1 && _v5.z > -1;
    }
  }

  pickStrandScreen(x, y, radiusPx) {
    const pri = { gold: 0, gray: 1, normal: 2, pin: 3 };
    const visibleMeshes = [];
    for (const m of this.pickableMeshes) {
      const st = m.userData.strand;
      if (st && !st.pulled && st.screen.vis) visibleMeshes.push(m);
    }
    if (visibleMeshes.length) {
      this._rayFromClient(x, y);
      const hits = this.raycaster.intersectObjects(visibleMeshes, false);
      if (hits.length) {
        const byStrand = new Map();
        for (const h of hits) {
          const st = h.object.userData.strand;
          if (!st) continue;
          const prev = byStrand.get(st);
          if (prev === undefined || h.distance < prev) byStrand.set(st, h.distance);
        }
        if (byStrand.size) {
          const entries = [...byStrand.entries()].sort((a, b) => a[1] - b[1]);
          const minDist = entries[0][1];
          const nonPins = entries.filter(([st, d]) => st.grade !== "pin" && d <= minDist + 0.03);
          if (nonPins.length) {
            const closeMin = nonPins[0][1];
            const cands = nonPins.filter(([, d]) => d <= closeMin + 0.08);
            cands.sort((a, b) => pri[a[0].grade] - pri[b[0].grade] || a[1] - b[1]);
            const bestHit = cands[0][0];
            if (bestHit.grade === "gold") return bestHit;
            const assistGold = this._findBestCloseGrade(x, y, "gold", this._hasTweezers ? 28 : 22);
            if (assistGold) return assistGold;
            if (bestHit.grade === "normal") {
              const assistGray = this._findBestCloseGrade(x, y, "gray", this._hasTweezers ? 18 : 14);
              if (assistGray) return assistGray;
            }
            return bestHit;
          }
          return entries[0][0];
        }
      }
    }

    let best = null;
    let bestScore = Infinity;
    const pinLimit = Math.min(radiusPx * 0.36, 20);
    for (const s of this.strands) {
      const sc = s.screen;
      if (!sc.vis || s.pulled) continue;
      const dTip = _ptSegDist(x, y, sc.mx, sc.my, sc.tx, sc.ty);
      const dRoot = _ptSegDist(x, y, sc.x, sc.y, sc.mx, sc.my) * 1.2;
      const rawDist = Math.min(dTip, dRoot);
      const limit = s.grade === "pin" ? pinLimit : radiusPx;
      if (rawDist > limit) continue;
      let score = rawDist;
      if (s.grade === "gold" && rawDist <= 36) score -= this._hasTweezers ? 14 : 10;
      else if (s.grade === "gray" && rawDist <= 30) score -= this._hasTweezers ? 9 : 6;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  _findBestCloseGrade(x, y, grade, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const s of this.strands) {
      const sc = s.screen;
      if (!sc.vis || s.pulled || s.grade !== grade) continue;
      const d = Math.min(_ptSegDist(x, y, sc.mx, sc.my, sc.tx, sc.ty), _ptSegDist(x, y, sc.x, sc.y, sc.mx, sc.my) * 1.2);
      if (d <= bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ 리사이즈
  _fovFor(aspect) {
    const hfov = THREE.MathUtils.degToRad(74);
    const v = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / aspect));
    return clamp(v, 48, 76);
  }

  resize(w, h) {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.camera.aspect = this.viewW / this.viewH;
    this.rig.fovBase = this._fovFor(this.camera.aspect);
    this.camera.updateProjectionMatrix();
    if (this.rig.mode === "seat") this.setMode("seat");
    if (this.seat && (this.rig.mode === "front" || this.rig.mode === "back")) this.sitAt(this.seat);
  }

  // ------------------------------------------------------------------ HUD 앵커
  projectToScreen(world) {
    _v1.copy(world).project(this.camera);
    return { x: (_v1.x * 0.5 + 0.5) * this.viewW, y: (-_v1.y * 0.5 + 0.5) * this.viewH, visible: _v1.z < 1 && _v1.z > -1 };
  }

  getAnchors() {
    const out = {};
    out.frontSeat = this.projectToScreen(_v2.set(FRONT_DESK.x, 1.05, FRONT_DESK.z));
    out.backSeat = this.projectToScreen(_v2.set(BACK_DESK.x, 1.05, BACK_DESK.z));
    out.ipad = this.ipad.group.visible ? this.projectToScreen(this.ipad.tilt.getWorldPosition(_v2)) : { x: 0, y: 0, visible: false };
    out.head = this.projectToScreen(this.prof.head.getWorldPosition(_v2));
    if (this.pull.active && this.pull.strand) out.pullRoot = this.projectToScreen(this.pull.root);
    if (this.locked) out.lock = { x: this.locked.screen.x, y: this.locked.screen.y, tx: this.locked.screen.tx, ty: this.locked.screen.ty, grade: this.locked.grade };
    if (this.seat === "front" && this.hoverStrand && !this.hoverStrand.pulled && !this.pull.active && this.hoverStrand.screen.vis) {
      const sc = this.hoverStrand.screen;
      out.hover = { x: sc.x, y: sc.y, tx: sc.tx, ty: sc.ty, grade: this.hoverStrand.grade };
    }
    return out;
  }

  // ------------------------------------------------------------------ 메인 업데이트
  // dt: 실제 델타 (카메라·트윈·파티클), gdt: 게임플레이 델타 (히트스톱 반영)
  update(dt, gdt, st) {
    this.clock += dt;
    this.tweens.update(dt);
    this._hasTweezers = st.hasTweezers;

    this._updateEnvironment(dt, st);
    this._updateProfessor(gdt, st);
    this._updateStudents(gdt);
    this._updateSeatFx(dt);
    this._updateCinematic(dt, st);
    this._updateCamera(dt, st);

    // 피킹/잠금은 최종 카메라 기준
    this.camera.updateMatrixWorld();
    this.prof.root.updateMatrixWorld(true);
    this._projectStrands();
    this._updateHair(dt, st);
    this._updatePull(dt);
    this._updateGrabber(gdt);
    this._updateLock();
    this._updateIpad(dt, st);
    this._updateFlyers(dt);
    this.particles.update(dt);
    this.popups.update(dt, this.camera, this.viewW, this.viewH);

    this.renderer.render(this.scene, this.camera);
  }

  _updateEnvironment(dt, st) {
    // 구름 흐름
    this.skyTex.offset.x = (this.skyTex.offset.x + dt * 0.004) % 1;
    // 햇살 일렁임
    for (let i = 0; i < this.rays.length; i++) {
      this.rays[i].material.opacity = 0.2 + 0.08 * Math.sin(this.clock * 0.6 + i * 1.3) + (this.telescopeOn ? -0.1 : 0);
    }
    // 먼지
    const pos = this.dust.geometry.attributes.position;
    const seeds = this.dustSeeds;
    for (let i = 0; i < pos.count; i++) {
      const s = seeds[i * 4 + 3];
      pos.setXYZ(
        i,
        seeds[i * 4] + Math.sin(this.clock * 0.21 + s) * 0.18,
        seeds[i * 4 + 1] + Math.sin(this.clock * 0.17 + s * 1.3) * 0.16,
        seeds[i * 4 + 2] + Math.cos(this.clock * 0.19 + s * 0.7) * 0.18
      );
    }
    pos.needsUpdate = true;

    // 벽시계: 1초 = 1분 (09:00 → 10:15). 타이틀은 08:58에서 실시간
    let minutes;
    if (st.phase === "TITLE" || st.phase === "INTRO_DOOR" || st.phase === "SEAT_SELECT") minutes = -2 + this.clock / 60;
    else minutes = st.elapsed;
    const total = 9 * 60 + minutes;
    this.minHand.rotation.z = -((total % 60) / 60) * Math.PI * 2;
    this.hourHand.rotation.z = -(((total / 60) % 12) / 12) * Math.PI * 2;
    this.secHand.rotation.z = st.phase === "PLAYING" ? -(st.elapsed % 1) * Math.PI * 2 : -((this.clock % 60) / 60) * Math.PI * 2;
    if (st.isSpurt) {
      const p = 0.5 + 0.5 * Math.sin(this.clock * 9);
      this.clockRimMat.color.setRGB(0.7 + 0.3 * p, 0.12, 0.1);
      this.clockRimMat.emissive.setRGB(0.5 * p, 0.02, 0.0);
    } else {
      this.clockRimMat.color.setHex(0x2b3440);
      this.clockRimMat.emissive.setHex(0x000000);
    }
  }

  _updateProfessor(dt, st) {
    const P = this.prof;
    const A = this.profAnim;
    if (this.cine.mode !== "none" && this.cine.mode !== "intro" && this.cine.mode !== "scapegoat") return;
    const ws = st.phase === "PLAYING" || st.phase === "WIG_QTE" ? st.warnStage : "writing";
    const spd = (st.prof?.writeSpeed || 1) * (st.isSpurt ? 1.35 : 1);
    let targetYaw = 0;
    let headYaw = 0;
    const writing = ws === "writing" && this.cine.mode !== "scapegoat";
    if (writing) {
      A.writeT += dt * spd;
      // 판서: 오른팔 위로 + 분필 원 그리기
      P.armR.shoulder.rotation.x = 2.2 + Math.sin(A.writeT * 7) * 0.12;
      P.armR.shoulder.rotation.z = 0.3 + Math.cos(A.writeT * 5.3) * 0.15;
      P.armR.elbow.rotation.x = 0.35 + Math.sin(A.writeT * 11) * 0.12;
      P.armL.shoulder.rotation.x = 0.35;
      P.armL.elbow.rotation.x = 1.1;
      P.torso.rotation.z = Math.sin(A.writeT * 2.4) * 0.03;
      P.root.position.x = PROF_POS.x + Math.sin(A.writeT * 0.3) * 0.28;
      headYaw = Math.sin(A.writeT * 1.3) * 0.12;
      // 판서 진행 → 칠판 글자
      this.boardReveal += dt * 0.045 * spd;
      if (this.boardReveal > 1.25) this._setBoard(this.profCfg, this.boardSet + 1);
      this.board.draw(Math.min(1, this.boardReveal));
      if (Math.floor(A.writeT * 6) !== Math.floor((A.writeT - dt * spd) * 6)) this.emitChalk();
    } else if (ws === "pre") {
      P.armR.shoulder.rotation.x = damp(P.armR.shoulder.rotation.x, 1.7, 10, dt);
    } else if (ws === "alert") {
      targetYaw = Math.sin(this.clock * 38) * 0.06;
      headYaw = 0.5;
      P.armR.shoulder.rotation.x = damp(P.armR.shoulder.rotation.x, 0.6, 8, dt);
    } else if (ws === "watch" || this.cine.mode === "scapegoat") {
      targetYaw = st.isFakeTurn ? Math.PI * 0.32 : Math.PI;
      if (this.cine.mode === "scapegoat") targetYaw = Math.PI * 0.85;
      P.armR.shoulder.rotation.x = damp(P.armR.shoulder.rotation.x, 0.25, 8, dt);
      P.armR.elbow.rotation.x = damp(P.armR.elbow.rotation.x, 0.5, 8, dt);
      P.armL.shoulder.rotation.x = damp(P.armL.shoulder.rotation.x, 0.3, 8, dt);
    }
    A.yaw = damp(A.yaw, targetYaw, ws === "watch" ? 14 : 9, dt);
    P.root.rotation.y = A.yaw;
    A.headJerk = Math.max(0, A.headJerk - dt * 5);
    P.headPivot.rotation.y = damp(P.headPivot.rotation.y, headYaw, 8, dt);
    P.headPivot.rotation.x = -A.headJerk * 0.18 + Math.sin(this.clock * 2.1) * 0.02;
    // 경고 !
    const showWarn = (ws === "alert" || (ws === "watch" && !st.isFakeTurn)) && st.phase === "PLAYING";
    if (showWarn && !P.warnMark.visible) {
      P.warnMark.visible = true;
      P.warnMark.scale.setScalar(0.01);
      this.tweens.tween(0.25, (t) => P.warnMark.scale.setScalar(Math.max(0.01, t)), easeOutBack);
    } else if (!showWarn) P.warnMark.visible = false;
    if (P.warnMark.visible) {
      P.warnMark.position.y = 2.55 + Math.sin(this.clock * 10) * 0.04;
      P.warnMark.rotation.y = -A.yaw + Math.sin(this.clock * 6) * 0.3;
    }
    // 표정 (3D 얼굴)
    const stage = st.mirrorStage || 1;
    const sad = stage >= 3 ? 1 : 0;
    P.face.brows[0].rotation.z = ws === "watch" && !st.isFakeTurn ? -0.35 : sad ? 0.35 : 0;
    P.face.brows[1].rotation.z = ws === "watch" && !st.isFakeTurn ? 0.35 : sad ? -0.35 : 0;
    const cry = stage >= 4 || (st.prof?.id === "crybaby" && st.pulledCount >= 10);
    for (const t of P.face.tears) {
      t.visible = cry;
      if (cry) t.position.y = -0.04 - ((this.clock * 0.6) % 0.12);
    }
    // 대머리 반짝 & 광택
    const ratio = clamp((st.pulledCount || 0) / 50, 0, 1);
    if (!st.wigOff) {
      this.shineSprite.material.opacity = Math.pow(ratio, 0.8) * (0.75 + 0.25 * Math.sin(this.clock * 5));
      this.shineSprite.scale.setScalar(0.12 + ratio * 0.22);
    }
    P.skinMat.roughness = lerp(0.55, 0.18, ratio);
    if (!st.wigOff && !this._wigDetached && !this._wigTweening && !(this.pull.active && this.pull.strand?.grade === "pin")) {
      if (st.prof?.id === "wig") {
        P.hairpiece.rotation.set(0, 0, Math.sin(this.clock * 2.7) * 0.028);
        P.hairpiece.position.set(0, Math.max(0, Math.sin(this.clock * 5.4)) * 0.006, 0);
      } else {
        P.hairpiece.rotation.set(0, 0, 0);
        P.hairpiece.position.set(0, 0, 0);
      }
    }
  }

  _updateHair(dt, st) {
    const t = this.clock;
    if (st.hasTweezers) {
      const pinGlow = 0.65 + 0.35 * Math.sin(t * 9);
      this.hairMats.pin.emissive.setHex(0xff2820);
      this.hairMats.pin.emissiveIntensity = pinGlow;
      this.hairHl.pin.emissive.setHex(0xff2820);
      this.hairHl.pin.emissiveIntensity = 1.15;
    } else {
      this.hairMats.pin.emissive.setHex(0x3b4859);
      this.hairMats.pin.emissiveIntensity = 0.38 + 0.12 * Math.sin(t * 4.5);
      this.hairHl.pin.emissive.setHex(0xff5245);
      this.hairHl.pin.emissiveIntensity = 0.85;
    }
    for (const s of this.strands) {
      if (s.pulled || (this.pull.active && this.pull.strand === s)) continue;
      s.wiggle = Math.max(0, s.wiggle - dt * 1.6);
      const hov = this.hoverStrand === s ? 1 : 0;
      const amp = 0.06 + s.wiggle * 0.25 + hov * 0.12;
      const f = 2.2 + hov * 9;
      _e1.set(Math.sin(t * f + s.phase) * amp, 0, Math.cos(t * f * 0.8 + s.phase) * amp * 0.7);
      _q1.setFromEuler(_e1);
      s.mesh.quaternion.copy(s.baseQuat).multiply(_q1);
      const pulse = s.grade === "gold" ? 1 + 0.08 * Math.sin(t * 6 + s.phase) : 1;
      s.mesh.scale.setScalar(s.baseScale * pulse * (hov ? 1.22 : 1));
    }
  }

  _updateLock() {
    if (!(this.seat === "back" && this.telescopeOn && this.rig.scope > 0.8)) {
      this.locked = null;
      return;
    }
    const cx = this.viewW / 2;
    const cy = this.viewH / 2;
    const r = Math.min(this.viewW, this.viewH) * 0.075;
    this.locked = this.pickStrandScreen(cx, cy, r);
  }

  _updateIpad(dt, st) {
    const g = this.ipad.group;
    if (!g.visible) return;
    const playing = st.phase === "PLAYING";
    const unread = st.ipadUnread || 0;
    this.ipadPulse += dt;
    const pulse = 0.5 + 0.5 * Math.sin(this.ipadPulse * 5);
    const base = unread > 0 ? 0.35 + 0.45 * pulse : 0.12 + 0.1 * pulse;
    this.ipad.glowMat.opacity = playing && !this.telescopeOn && !this.hiding ? base + (this.ipadHover ? 0.3 : 0) : 0;
    const k = this.ipadHover ? 1.06 : 1 + (unread > 0 ? 0.02 * pulse : 0);
    this.ipad.tilt.scale.setScalar(damp(this.ipad.tilt.scale.x, k, 14, dt));
    this.badge.visible = unread > 0;
    if (this.badge.visible) this.badge.scale.setScalar(0.085 + 0.012 * pulse);
    g.visible = !(this.seat === "back" && this.rig.scope > 0.5);
  }

  _updateSeatFx(dt) {
    for (const k of ["front", "back"]) {
      const f = this.seatFx[k];
      const target = this.rig.mode === "seat" ? 1 : 0;
      f.on = damp(f.on, target, 6, dt);
      f.hover = damp(f.hover, this.hoverSeat === k ? 1 : 0, 12, dt);
      const p = 0.5 + 0.5 * Math.sin(this.clock * 4 + (k === "back" ? 1.5 : 0));
      f.glow.material.opacity = f.on * (0.25 + 0.25 * p + 0.35 * f.hover);
      f.ringMat.opacity = f.on * (0.55 + 0.35 * f.hover);
      f.disc.material.opacity = f.on * (0.1 + 0.15 * f.hover);
      const sc = 1 + 0.06 * Math.sin(this.clock * 3) + f.hover * 0.12;
      f.ring.scale.set(sc, sc, 1);
    }
  }

  _updateStudents(dt) {
    for (const s of this.students) {
      s.phase += dt;
      const t = s.phase;
      if (s.mode === 1) {
        // 졸기
        s.headPivot.rotation.x = 0.35 + Math.max(0, Math.sin(t * 0.8)) * 0.35;
      } else if (s.mode === 2) {
        s.headPivot.rotation.x = 0.55;
        s.arms[1].elbow.rotation.x = 1.6;
      } else if (s.mode === 4) {
        s.headPivot.rotation.y = Math.sin(t * 0.7) * 0.5;
      } else {
        s.headPivot.rotation.x = 0.2 + Math.sin(t * 1.3) * 0.05;
        s.arms[1].elbow.rotation.x = 1.0 + Math.sin(t * 14) * 0.08;
      }
      s.torso.rotation.z = Math.sin(t * 0.9) * 0.03;
    }
  }

  _updateCinematic(dt, st) {
    const c = this.cine;
    if (c.mode === "none") return;
    c.t += dt;
    const P = this.prof;
    const r = this.rig;
    if (c.mode === "intro") {
      // 0~0.85s 문 열림 + 다가감, 0.85~1.7s 교실 안으로
      const t1 = clamp(c.t / 0.85, 0, 1);
      this.doorPivot.rotation.y = -easeOutCubic(t1) * 1.75;
      if (c.t < 0.85) {
        r.basePos.set(2.1, 1.62, 8.6 - easeInOutCubic(t1) * 2.2);
        r.baseLook.set(2.1, 1.45, 5.0);
      } else {
        const t2 = easeInOutCubic(clamp((c.t - 0.85) / 0.85, 0, 1));
        this._seatSelectPose(this.camera.aspect, _v1, _v2);
        r.basePos.set(lerp(2.1, _v1.x, t2), lerp(1.62, _v1.y, t2), lerp(6.4, _v1.z, t2));
        r.baseLook.set(lerp(2.1, _v2.x, t2), lerp(1.45, _v2.y, t2), lerp(5.0, _v2.z, t2));
      }
      return;
    }
    if (c.mode === "window_throw") {
      const p = clamp(c.t / 1.5, 0, 1);
      P.root.rotation.y = damp(P.root.rotation.y, Math.PI * 0.6, 10, dt);
      P.armR.shoulder.rotation.x = 2.6 * Math.min(1, c.t * 3);
      if (this.windowSash) this.windowSash.rotation.y = Math.min(1.4, c.t * 4);
      const g = this.thrown.group;
      const start = _v1.set(this.seat === "back" ? BACK_DESK.x : 0, 1.2, this.seat === "back" ? BACK_DESK.z : FRONT_DESK.z);
      g.position.set(lerp(start.x, -9, p), start.y + Math.sin(p * Math.PI) * 2.0 + p * 1.6, lerp(start.z, -0.6, p));
      g.rotation.x += dt * 9;
      g.rotation.z += dt * 12;
      if (p >= 1 && !c.sparkled) {
        c.sparkled = true;
        g.visible = false;
        this.particles.burst(_v2.set(-6.5, 3.4, -0.6), { kind: "glint", count: 10, color: 0xfff1a8, speed: 1.4, up: 0.5, gravity: 0, life: 0.9, size: 0.35 });
      }
    } else if (c.mode === "cry_cancel") {
      const p = clamp(c.t / 1.6, 0, 1);
      P.root.rotation.y = Math.PI * 0.75;
      P.root.position.set(lerp(PROF_POS.x, 2.1, p), PROF_POS.y + Math.abs(Math.sin(c.t * 16)) * 0.08, lerp(PROF_POS.z, 4.6, p));
      P.armR.shoulder.rotation.x = 2.6;
      P.armL.shoulder.rotation.x = 2.6;
      if (Math.floor(c.t * 8) !== Math.floor((c.t - dt) * 8)) this.emitSweat(3, true);
      this.rig.baseLook.copy(P.root.position).setY(1.6);
    } else if (c.mode === "wig_suspend") {
      P.root.rotation.y = damp(P.root.rotation.y, Math.PI, 12, dt);
      this.shineSprite.material.opacity = 0.8 + 0.2 * Math.sin(this.clock * 12);
      this.shineSprite.scale.setScalar(0.45 + 0.1 * Math.sin(this.clock * 8));
      this.profBubble.position.copy(P.head.getWorldPosition(_v1)).add(_v2.set(0.55, 0.35, 0.2));
    } else if (c.mode === "scapegoat") {
      if (this.scapegoat) {
        this.scapeBubble.position.copy(this.scapegoat.headPivot.getWorldPosition(_v1)).add(_v2.set(0, 0.55, 0));
        this.scapegoat.headPivot.rotation.y = Math.sin(this.clock * 20) * 0.3;
      }
      if (c.t > 2.0) {
        c.mode = "none";
        this.scapeBubble.visible = false;
      }
    }
  }

  _updateCamera(dt, st) {
    const r = this.rig;
    if (r.mode === "title") this._titlePose(this.clock);

    // 기준 자세 → 모드별 추가
    const pos = _v1.copy(r.basePos);
    const look = _v2.copy(r.baseLook);
    r.lean = damp(r.lean, r.leanTarget, r.leanTarget > r.lean ? 7 : 12, dt);
    r.hide = damp(r.hide, this.hiding ? 1 : 0, 14, dt);
    r.scope = damp(r.scope, this.telescopeOn ? 1 : 0, 10, dt);

    if (r.mode === "front") {
      // 당길 때 몸을 앞으로 숙임, 놓으면 원위치
      const pullT = this.pull.active && !this.pull.releasing ? this.pull.tension : 0;
      _v3.subVectors(look, pos).normalize();
      pos.addScaledVector(_v3, r.lean * 0.34 + pullT * 0.1);
      pos.y += r.lean * 0.06;
      const breathe = Math.sin(this.clock * 1.6) * 0.006;
      pos.y += breathe;
    } else if (r.mode === "back") {
      // 망원경 조준 (관성 + 손떨림)
      const a = this.aim;
      const k = 60;
      const c = 13;
      a.vel.x += ((a.target.x - a.cur.x) * k - a.vel.x * c) * dt;
      a.vel.y += ((a.target.y - a.cur.y) * k - a.vel.y * c) * dt;
      a.cur.x += a.vel.x * dt;
      a.cur.y += a.vel.y * dt;
      const head = _v3.set(PROF_POS.x, PROF_POS.y + 1.98, PROF_POS.z);
      _plane.normal.subVectors(head, pos).normalize();
      const fwd = _plane.normal;
      const right = _m3right(fwd);
      const upv = _m3up(fwd, right);
      const swayAmp = 0.022 + (st.isSpurt ? 0.008 : 0);
      const sx = smoothNoise(this.clock * 1.7, 11) * swayAmp + Math.sin(this.clock * 0.9) * swayAmp * 0.5;
      const sy = smoothNoise(this.clock * 1.9, 12) * swayAmp * 0.8 + Math.sin(this.clock * 1.3) * swayAmp * 0.4;
      a.world.copy(head).addScaledVector(right, a.cur.x * 0.55 + sx).addScaledVector(upv, a.cur.y * 0.4 + 0.12 + sy);
      look.lerp(a.world, r.scope);
      // 숨기: 엎드려 책상 보기
      if (r.hide > 0.001) {
        pos.y -= r.hide * 0.5;
        pos.z -= r.hide * 0.1;
        look.lerp(_v3.set(pos.x, 0.6, pos.z - 0.7), r.hide);
      }
    }

    if (r.snap) {
      r.pos.copy(pos);
      r.look.copy(look);
      r.snap = false;
    } else {
      const lam = r.mode === "cine" ? 7 : r.mode === "title" ? 3 : 13;
      r.pos.x = damp(r.pos.x, pos.x, lam, dt);
      r.pos.y = damp(r.pos.y, pos.y, lam, dt);
      r.pos.z = damp(r.pos.z, pos.z, lam, dt);
      const ll = r.scope > 0.5 ? 30 : lam * 1.3;
      r.look.x = damp(r.look.x, look.x, ll, dt);
      r.look.y = damp(r.look.y, look.y, ll, dt);
      r.look.z = damp(r.look.z, look.z, ll, dt);
    }

    // FOV: 기본(화면비) → 망원경 → 장력 줌 → 펀치
    r.fovPunch *= Math.exp(-dt / 0.18);
    r.zoom = damp(r.zoom, this.pull.tension * 6 * (this.pull.active ? 1 : 0), 10, dt);
    const scopeFov = 10.5;
    const fov = lerp(r.fovBase, scopeFov, r.scope) - r.zoom + r.fovPunch * (r.scope > 0.5 ? 0.25 : 1);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(r.pos);
    this.camera.lookAt(r.look);
    this.shake.apply(dt, this.camera);
  }
}

// --- 작은 헬퍼 (할당 없이) ---
const _hv = new THREE.Vector3();
const _rv = new THREE.Vector3();
const _uv = new THREE.Vector3();
function _q2v(camPos, p) {
  return _hv.subVectors(camPos, p).normalize();
}
function _m3right(fwd) {
  return _rv.crossVectors(fwd, _up).normalize();
}
function _m3up(fwd, right) {
  return _uv.crossVectors(right, fwd).normalize();
}
const _nv = new THREE.Vector3();
function _ndcV3(c, end) {
  return _nv.copy(c).add(end);
}
function _ptSegDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 1e-6 ? clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}
