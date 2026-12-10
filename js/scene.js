// Three.js 얼빵한 로우폴리 3D 강의실·교수님·가닥·집게팔·책상 아이패드 씬
import * as THREE from "../vendor/three.module.min.js";
import { HAIR_GRADES, SPURT_TIME } from "./constants.js";

function flatMat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.78,
    metalness: 0.05,
    flatShading: true,
    ...extra,
  });
}

function makeWoodDesk(isHighlighted = false, accentColor = 0xfbbf24) {
  const g = new THREE.Group();
  const topMat = flatMat(isHighlighted ? 0xe7b978 : 0xc79252);
  const legMat = flatMat(0x566070);

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.74), topMat);
  top.position.y = 0.74;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.04, 0.56), flatMat(0x9a6d3a));
  shelf.position.y = 0.58;
  g.add(shelf);

  for (const lx of [-0.5, 0.5]) {
    for (const lz of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), legMat);
      leg.position.set(lx, 0.36, lz);
      g.add(leg);
    }
  }

  // 의자
  const chair = new THREE.Group();
  chair.position.set(0, 0, 0.58);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.48), flatMat(0x475569));
  seat.position.y = 0.44;
  chair.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.46, 0.06), flatMat(0x334155));
  back.position.set(0, 0.69, 0.21);
  chair.add(back);
  for (const cx of [-0.21, 0.21]) {
    for (const cz of [-0.18, 0.18]) {
      const cleg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.05), legMat);
      cleg.position.set(cx, 0.22, cz);
      chair.add(cleg);
    }
  }
  g.add(chair);

  // 책상 위 공책/책 소품
  const book = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.035, 0.26),
    flatMat(isHighlighted ? 0x60a5fa : 0x64748b)
  );
  book.position.set(-0.26, 0.79, -0.05);
  book.rotation.y = 0.09;
  g.add(book);

  if (isHighlighted) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 6),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.02, 0.15);
    g.add(ring);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.34, 5),
      new THREE.MeshBasicMaterial({ color: accentColor })
    );
    arrow.rotation.x = Math.PI;
    arrow.position.set(0, 1.38, 0.05);
    arrow.name = "seatArrow";
    g.add(arrow);
  }

  return g;
}

function makeClassmateNPC(shirtColor, hairColor) {
  const g = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), flatMat(shirtColor));
  torso.position.set(0, 0.72, 0.52);
  g.add(torso);

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), flatMat(0xf3c6a5));
  head.position.set(0, 1.15, 0.5);
  g.add(head);

  const hair = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 0), flatMat(hairColor));
  hair.position.set(0, 1.22, 0.51);
  hair.scale.set(1, 0.75, 1);
  g.add(hair);

  const bubble = new THREE.Group();
  bubble.position.set(0, 1.62, 0.5);
  bubble.visible = false;
  const bPlane = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.24, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  bubble.add(bPlane);
  g.add(bubble);

  return { group: g, head, torso, bubble };
}

export class ClassroomScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdbe7f3);
    this.scene.fog = new THREE.Fog(0xdbe7f3, 12, 26);

    this.camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.1, 45);
    this.baseFov = 56;
    this.currentFov = 56;
    this.camPos = new THREE.Vector3(1.5, 1.66, 5.75);
    this.camLook = new THREE.Vector3(0.1, 1.5, -2.5);
    this.targetCamPos = this.camPos.clone();
    this.targetCamLook = this.camLook.clone();

    this.raycaster = new THREE.Raycaster();
    this.clock = 0;

    this.strands = [];
    this.hairHitMeshes = [];
    this.flyingStrands = [];
    this.sparkles = [];

    this.pullState = {
      activeStrand: null,
      progress: 0,
    };

    this.grabberState = {
      active: false,
      phase: "idle", // idle | extend | retract
      t: 0,
      targetStrand: null,
      targetPos: new THREE.Vector3(),
      caughtStrandMesh: null,
    };

    this.cinematic = {
      mode: "none", // none | intro_door | thrown | cry_exit | wig_shock | scapegoat
      t: 0,
    };

    this.telescopeOn = false;
    this.hiding = false;
    this.seat = "front";

    this._buildLights();
    this._buildClassroom();
    this._buildDoor();
    this._buildDesksAndNPCs();
    this._buildDeskIpad();
    this._buildProfessor();
    this._buildFrontHand();
    this._buildGrabberArm();
    this._buildThrownStudent();

    this.resize(window.innerWidth, window.innerHeight);
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xfef9ec, 0x6b7c93, 1.05);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e0, 1.2);
    key.position.set(-4.5, 6.2, 2.5);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xc7e0ff, 0.55);
    fill.position.set(4.5, 3.8, 3.0);
    this.scene.add(fill);
  }

  _buildClassroom() {
    // 바닥 (따뜻한 나무 타일)
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 0.2, 11.4),
      flatMat(0xd3a974)
    );
    floor.position.set(0, -0.1, -0.1);
    this.scene.add(floor);

    // 천장 & 벽
    const wallMat = flatMat(0xf4efe4);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 4.8, 0.25), wallMat);
    backWall.position.set(0, 2.4, -5.68);
    this.scene.add(backWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.8, 11.4), wallMat);
    rightWall.position.set(5.25, 2.4, -0.1);
    this.scene.add(rightWall);

    // 뒤쪽 벽 (문 구멍 남기기)
    const rearLeft = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.8, 0.25), wallMat);
    rearLeft.position.set(-1.9, 2.4, 5.2);
    this.scene.add(rearLeft);

    const rearRight = new THREE.Mesh(new THREE.BoxGeometry(2.1, 4.8, 0.25), wallMat);
    rearRight.position.set(4.2, 2.4, 5.2);
    this.scene.add(rearRight);

    const rearTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.9, 0.25), wallMat);
    rearTop.position.set(2.35, 3.85, 5.2);
    this.scene.add(rearTop);

    // 왼쪽 창문 벽 (개방형 창틀 + 바깥 하늘)
    const leftLower = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.25, 11.4), wallMat);
    leftLower.position.set(-5.25, 0.625, -0.1);
    this.scene.add(leftLower);

    const leftUpper = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.15, 11.4), wallMat);
    leftUpper.position.set(-5.25, 4.225, -0.1);
    this.scene.add(leftUpper);

    const leftPillarFront = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.4, 2.2), wallMat);
    leftPillarFront.position.set(-5.25, 2.45, -4.5);
    this.scene.add(leftPillarFront);

    const leftPillarBack = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.4, 4.8), wallMat);
    leftPillarBack.position.set(-5.25, 2.45, 3.0);
    this.scene.add(leftPillarBack);

    // 바깥 하늘 & 뭉게구름
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 7),
      new THREE.MeshBasicMaterial({ color: 0x6ec3ff, side: THREE.DoubleSide })
    );
    sky.rotation.y = Math.PI / 2;
    sky.position.set(-6.4, 2.7, -1.6);
    this.scene.add(sky);

    for (let i = 0; i < 3; i++) {
      const cloud = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.65 - i * 0.1, 0),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      cloud.position.set(-6.1, 3.1 + (i % 2) * 0.4, -3.2 + i * 1.4);
      cloud.scale.set(0.4, 0.7, 1.4);
      this.scene.add(cloud);
    }

    // 열리는 창문 패널
    this.windowPivot = new THREE.Group();
    this.windowPivot.position.set(-5.15, 2.45, -3.25);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 2.3, 3.5),
      flatMat(0x94a3b8, { transparent: true, opacity: 0.32 })
    );
    frame.position.set(0, 0, 1.75);
    this.windowPivot.add(frame);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 3.55), flatMat(0xe2e8f0));
    sill.position.set(0, -1.12, 1.75);
    this.windowPivot.add(sill);
    this.scene.add(this.windowPivot);

    // 교단
    const podium = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 1.7), flatMat(0xb6864f));
    podium.position.set(0, 0.08, -4.45);
    this.scene.add(podium);

    const lectern = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.06, 0.62), flatMat(0x8c5f32));
    lectern.position.set(-2.15, 0.69, -4.15);
    this.scene.add(lectern);

    // 칠판 프레임 + CanvasTexture
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.02, 0.1), flatMat(0x7c532c));
    boardFrame.position.set(0, 2.05, -5.5);
    this.scene.add(boardFrame);

    this.boardCanvas = document.createElement("canvas");
    this.boardCanvas.width = 1024;
    this.boardCanvas.height = 384;
    this.boardCtx = this.boardCanvas.getContext("2d");
    this.boardTex = new THREE.CanvasTexture(this.boardCanvas);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;

    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(5.52, 1.78),
      new THREE.MeshBasicMaterial({ map: this.boardTex })
    );
    boardFace.position.set(0, 2.05, -5.43);
    this.scene.add(boardFace);

    // 칠판 위 3D 벽시계
    this.wallClockGroup = new THREE.Group();
    this.wallClockGroup.position.set(0, 3.36, -5.43);

    this.clockRimMat = flatMat(0x334155);
    const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16), this.clockRimMat);
    clockRim.rotation.x = Math.PI / 2;
    this.wallClockGroup.add(clockRim);

    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.11, 16),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.z = 0.01;
    this.wallClockGroup.add(clockFace);

    this.hourPivot = new THREE.Group();
    this.hourPivot.position.z = 0.08;
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.17, 0.02), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
    hourHand.position.y = 0.075;
    this.hourPivot.add(hourHand);
    this.wallClockGroup.add(this.hourPivot);

    this.minPivot = new THREE.Group();
    this.minPivot.position.z = 0.09;
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.26, 0.02), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
    minHand.position.y = 0.11;
    this.minPivot.add(minHand);
    this.wallClockGroup.add(this.minPivot);

    this.scene.add(this.wallClockGroup);
  }

  _buildDoor() {
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(1.5, 0, 5.15);

    const woodMat = flatMat(0x8d5b33);
    // 창문 구멍이 실제로 뚫린 교실 문 프레임
    const leftStile = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.85, 0.1), woodMat);
    leftStile.position.set(0.225, 1.425, 0);
    const rightStile = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.85, 0.1), woodMat);
    rightStile.position.set(1.425, 1.425, 0);
    const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.59, 0.1), woodMat);
    bottomRail.position.set(0.825, 0.795, 0);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.48, 0.1), woodMat);
    topRail.position.set(0.825, 2.61, 0);
    this.doorPivot.add(leftStile, rightStile, bottomRail, topRail);

    // 교실 문 위 반투명 유리창
    const doorGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.78, 0.04),
      flatMat(0xbae6fd, { transparent: true, opacity: 0.28 })
    );
    doorGlass.position.set(0.825, 1.98, 0);
    this.doorPivot.add(doorGlass);

    // 문 손잡이 & 301호 팻말
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.18), flatMat(0xfbbf24));
    handle.position.set(1.42, 1.15, 0.06);
    this.doorPivot.add(handle);

    const plateCanvas = document.createElement("canvas");
    plateCanvas.width = 256;
    plateCanvas.height = 96;
    const pctx = plateCanvas.getContext("2d");
    pctx.fillStyle = "#1e293b";
    pctx.fillRect(0, 0, 256, 96);
    pctx.strokeStyle = "#fbbf24";
    pctx.lineWidth = 6;
    pctx.strokeRect(6, 6, 244, 84);
    pctx.fillStyle = "#f8fafc";
    pctx.font = 'bold 42px "NotoKR", sans-serif';
    pctx.textAlign = "center";
    pctx.textBaseline = "middle";
    pctx.fillText("301호", 128, 48);
    const plateTex = new THREE.CanvasTexture(plateCanvas);
    plateTex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.65, 0.24),
      new THREE.MeshBasicMaterial({ map: plateTex })
    );
    plate.position.set(0.825, 2.52, 0.06);
    this.doorPivot.add(plate);

    this.scene.add(this.doorPivot);
  }

  _buildDesksAndNPCs() {
    this.seatTargets = [];

    // 선택 가능한 빈 책상 1: 맨 앞자리 (교수님 바로 뒤)
    this.frontDesk = makeWoodDesk(true, 0xf97316);
    this.frontDesk.position.set(0.0, 0, -1.95);
    this.frontDesk.userData.seat = "front";
    this.scene.add(this.frontDesk);

    const frontHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.5, 1.25),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    frontHit.position.set(0, 0.78, 0.12);
    frontHit.userData.seat = "front";
    this.frontDesk.add(frontHit);
    this.seatTargets.push(frontHit);

    // 선택 가능한 빈 책상 2곳: 맨 뒷줄 오른쪽 구석 (망원경 소품 포함)
    this.backDesk = makeWoodDesk(true, 0x38bdf8);
    this.backDesk.position.set(1.35, 0, 1.85);
    this.backDesk.userData.seat = "back";
    this.scene.add(this.backDesk);

    const scopeProp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.38, 8), flatMat(0x0284c7));
    scopeProp.rotation.x = Math.PI / 2 - 0.15;
    scopeProp.position.set(-0.22, 0.85, -0.05);
    this.backDesk.add(scopeProp);

    const backHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.5, 1.25),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    backHit.position.set(0, 0.78, 0.12);
    backHit.userData.seat = "back";
    this.backDesk.add(backHit);
    this.seatTargets.push(backHit);

    // 나머지 책상 + 얼빵한 NPC 동급생들
    const otherCoords = [
      [-2.15, -1.95, 0x3b82f6, 0x1e293b],
      [2.15, -1.95, 0x10b981, 0x451a03],
      [-2.25, 0.05, 0xec4899, 0x27272a],
      [-0.95, 0.05, 0xf59e0b, 0x3f2310],
      [2.15, 0.05, 0x8b5cf6, 0x18181b],
      [-1.85, 2.05, 0x06b6d4, 0x292524],
    ];
    this.npcs = [];
    otherCoords.forEach(([x, z, shirt, hair], idx) => {
      const desk = makeWoodDesk(false);
      desk.position.set(x, 0, z);
      this.scene.add(desk);
      const npc = makeClassmateNPC(shirt, hair);
      npc.group.position.set(x, 0, z);
      this.scene.add(npc.group);
      this.npcs.push(npc);
      if (idx === 1) this.scapegoatNPC = npc; // 앞자리 옆 친구 (희생양 타겟)
    });
  }

  _buildDeskIpad() {
    this.deskIpadGroup = new THREE.Group();
    this.ipadCanvas = document.createElement("canvas");
    this.ipadCanvas.width = 256;
    this.ipadCanvas.height = 192;
    this.ipadCtx = this.ipadCanvas.getContext("2d");
    this.ipadTex = new THREE.CanvasTexture(this.ipadCanvas);
    this.ipadTex.colorSpace = THREE.SRGBColorSpace;

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.31, 0.026), flatMat(0x1e293b));
    this.deskIpadGroup.add(body);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.37, 0.26),
      new THREE.MeshBasicMaterial({ map: this.ipadTex })
    );
    screen.position.z = 0.015;
    this.deskIpadGroup.add(screen);

    // 터치하기 쉽게 넉넉한 히트 박스
    this.ipadHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.44, 0.16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    this.ipadHitMesh.userData.isIpad = true;
    this.deskIpadGroup.add(this.ipadHitMesh);

    // 3D 아이패드 받침 스탠드
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.14), flatMat(0x64748b));
    stand.position.set(0, -0.14, -0.05);
    this.deskIpadGroup.add(stand);

    this.deskIpadGroup.visible = false;
    this.scene.add(this.deskIpadGroup);
  }

  _buildProfessor() {
    this.profGroup = new THREE.Group();
    this.profGroup.position.set(0, 0.16, -3.55);

    // 다리
    const legMat = flatMat(0x1e293b);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.22), legMat);
    legL.position.set(-0.15, 0.36, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.22), legMat);
    legR.position.set(0.15, 0.36, 0);
    this.profGroup.add(legL, legR);

    // 몸통 (자켓)
    this.profJacketMat = flatMat(0x3b4d63);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.78, 0.38), this.profJacketMat);
    torso.position.set(0, 1.08, 0);
    this.profGroup.add(torso);

    // 넥타이 (앞면에만 보임 -> 뒤돌아봤을 때 확실한 포인트)
    this.profTieMat = flatMat(0xd93838);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.06), this.profTieMat);
    tie.position.set(0, 1.12, -0.2);
    this.profGroup.add(tie);

    // 오른팔 (분필 판서 관절)
    this.profRightArm = new THREE.Group();
    this.profRightArm.position.set(0.4, 1.38, 0);
    const upperR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), this.profJacketMat);
    upperR.position.set(0, -0.18, -0.16);
    upperR.rotation.x = 0.72;
    const chalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 6), flatMat(0xffffff));
    chalk.position.set(0, -0.34, -0.34);
    chalk.rotation.x = Math.PI / 2;
    this.profRightArm.add(upperR, chalk);
    this.profGroup.add(this.profRightArm);

    // 왼팔
    this.profLeftArm = new THREE.Group();
    this.profLeftArm.position.set(-0.4, 1.38, 0);
    const upperL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), this.profJacketMat);
    upperL.position.set(0, -0.22, 0);
    this.profLeftArm.add(upperL);
    this.profGroup.add(this.profLeftArm);

    // 머리 그룹 (뒤통수·정수리·얼굴·가발)
    this.profHeadGroup = new THREE.Group();
    this.profHeadGroup.position.set(0, 1.72, 0);
    this.profGroup.add(this.profHeadGroup);

    // 각진 얼굴/머리통
    this.profSkinMat = flatMat(0xf4c7a3);
    const headBase = new THREE.Mesh(new THREE.DodecahedronGeometry(0.31, 0), this.profSkinMat);
    headBase.scale.set(0.96, 1.08, 0.96);
    this.profHeadGroup.add(headBase);

    // 안경 + 눈 (교수님이 칠판 볼 때 -Z 방향이 앞면!)
    const glassMat = flatMat(0x0f172a);
    const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.04), glassMat);
    lensL.position.set(-0.1, 0.03, -0.28);
    const lensR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.04), glassMat);
    lensR.position.set(0.1, 0.03, -0.28);
    this.profHeadGroup.add(lensL, lensR);

    // 정수리 반짝 하이라이트 (4~5단계 또는 가발 벗겨짐 시 빛남)
    this.crownShine = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.crownShine.position.set(0.08, 0.39, 0.04);
    this.crownShine.visible = false;
    this.profHeadGroup.add(this.crownShine);

    // 가발/모발 캡 (가발핀 걸리면 통째로 위로 들림!)
    this.wigCapGroup = new THREE.Group();
    this.profHairMat = flatMat(0x22252e);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.325, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.62),
      this.profHairMat
    );
    cap.position.y = 0.03;
    this.wigCapGroup.add(cap);
    this.profHeadGroup.add(this.wigCapGroup);

    // 귀 옆 머리 (가발 벗겨져도 남는 옆머리)
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.16), this.profHairMat);
    sideL.position.set(-0.29, 0.02, 0.04);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.16), this.profHairMat);
    sideR.position.set(0.29, 0.02, 0.04);
    this.profHeadGroup.add(sideL, sideR);

    // 머리카락 가닥 부모 (머리 회전을 따라감)
    this.hairContainer = new THREE.Group();
    this.profHeadGroup.add(this.hairContainer);

    // 3D 경고 `!` 표식
    this.warnMark = new THREE.Group();
    this.warnMark.position.set(0, 2.38, 0);
    this.warnMark.visible = false;
    const exTop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.1), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    exTop.position.y = 0.16;
    const exDot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    exDot.position.y = -0.1;
    this.warnMark.add(exTop, exDot);
    this.profGroup.add(this.warnMark);

    this.scene.add(this.profGroup);
  }

  _buildFrontHand() {
    // 앞자리 드래그 때 튀어나오는 얼빵한 로우폴리 손 (+ 고급 핀셋)
    this.frontHandGroup = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.22), flatMat(0xf4c7a3));
    const finger1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), flatMat(0xf4c7a3));
    finger1.position.set(-0.03, 0.03, -0.15);
    const finger2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), flatMat(0xf4c7a3));
    finger2.position.set(0.03, -0.02, -0.15);
    this.frontHandGroup.add(palm, finger1, finger2);

    this.tweezersMesh = new THREE.Group();
    const armA = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.22), flatMat(0xe2e8f0, { metalness: 0.7 }));
    armA.position.set(0, 0.025, -0.22);
    armA.rotation.x = -0.08;
    const armB = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.22), flatMat(0xe2e8f0, { metalness: 0.7 }));
    armB.position.set(0, -0.01, -0.22);
    armB.rotation.x = 0.08;
    this.tweezersMesh.add(armA, armB);
    this.tweezersMesh.visible = false;
    this.frontHandGroup.add(this.tweezersMesh);

    this.frontHandGroup.visible = false;
    this.scene.add(this.frontHandGroup);
  }

  _buildGrabberArm() {
    // 뒷자리 얼빵한 3D 긴 자바라(가위식) 집게팔
    this.grabberGroup = new THREE.Group();
    this.grabberLinks = [];
    const linkMatA = flatMat(0xfacc15);
    const linkMatB = flatMat(0xf97316);
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Group();
      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.72), linkMatA);
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.72), linkMatB);
      bar1.rotation.y = 0.35;
      bar2.rotation.y = -0.35;
      seg.add(bar1, bar2);
      this.grabberGroup.add(seg);
      this.grabberLinks.push(seg);
    }

    this.grabberClaw = new THREE.Group();
    const clawBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), flatMat(0xef4444));
    this.clawLeft = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.22), flatMat(0xef4444));
    this.clawLeft.position.set(-0.07, 0, -0.15);
    this.clawRight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.22), flatMat(0xef4444));
    this.clawRight.position.set(0.07, 0, -0.15);
    this.grabberClaw.add(clawBase, this.clawLeft, this.clawRight);
    this.grabberGroup.add(this.grabberClaw);

    this.grabberGroup.visible = false;
    this.scene.add(this.grabberGroup);
  }

  _buildThrownStudent() {
    // 다혈질 적발 시 창밖으로 빙글빙글 날아가는 각진 학생 인형
    this.thrownStudent = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.25), flatMat(0x3b82f6));
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 0), flatMat(0xf4c7a3));
    head.position.y = 0.52;
    const arms = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.14), flatMat(0x60a5fa));
    arms.position.y = 0.22;
    this.thrownStudent.add(body, head, arms);
    this.thrownStudent.visible = false;
    this.scene.add(this.thrownStudent);
  }

  _redrawBoard(profCfg) {
    const ctx = this.boardCtx;
    const W = this.boardCanvas.width;
    const H = this.boardCanvas.height;
    ctx.fillStyle = "#184632";
    ctx.fillRect(0, 0, W, H);

    // 칠판 분필 얼룩 질감
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    for (let i = 0; i < 18; i++) {
      ctx.fillRect((i * 73) % W, (i * 41) % H, 90, 22);
    }

    ctx.fillStyle = "#f8fafc";
    ctx.font = 'bold 48px "NotoKR", "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(profCfg.chalkLine, 48, 94);

    ctx.fillStyle = "#fde68a";
    ctx.font = 'bold 34px "NotoKR", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText(profCfg.chalkSub, 48, 162);

    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = '600 28px "NotoKR", sans-serif';
    ctx.fillText("lim (성적) -> A+ ?   |   기말고사 D-DAY", 48, 236);
    ctx.fillText("∫ (수면시간) dx = 0   |   재수강 주의", 48, 294);

    this.boardTex.needsUpdate = true;
  }

  _rebuildHairStrands(profCfg) {
    while (this.hairContainer.children.length > 0) {
      const ch = this.hairContainer.children[0];
      this.hairContainer.remove(ch);
    }
    this.strands = [];
    this.hairHitMeshes = [];

    // 50개 일반/새치 + 2개 황금(SSR) + 가발 고정핀
    const grades = [];
    for (let i = 0; i < profCfg.grayCount; i++) grades.push("gray");
    for (let i = 0; i < profCfg.goldCount; i++) grades.push("gold");
    while (grades.length < 52) grades.push("normal");

    // 셔플
    for (let i = grades.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [grades[i], grades[j]] = [grades[j], grades[i]];
    }
    for (let i = 0; i < profCfg.pinCount; i++) {
      grades.push("pin");
    }

    const total = grades.length;
    for (let i = 0; i < total; i++) {
      const grade = grades[i];
      const meta = HAIR_GRADES[grade];
      const isPin = grade === "pin";

      // 뒤통수(+Z 방향)와 정수리 위쪽에 고르게 배치해 앞/뒷자리 모두 잘 보이고 집기 편하게
      const phi = 0.25 + (i / total) * 1.1; // 정수리->뒤통수
      const theta = ((i * 2.39996) % (Math.PI * 1.18)) - Math.PI * 0.59; // 좌우 부채꼴(+Z 뒤통수 중심)

      const nx = Math.sin(phi) * Math.sin(theta);
      const ny = Math.cos(phi) * 0.92 + 0.08;
      const nz = Math.sin(phi) * Math.cos(theta);
      const normal = new THREE.Vector3(nx, Math.max(-0.08, ny), Math.max(0.22, nz)).normalize();

      const anchor = new THREE.Group();
      anchor.position.copy(normal).multiplyScalar(0.305);
      anchor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);

      const color = grade === "normal" ? profCfg.hairTint : meta.color;
      const mat = flatMat(color, {
        emissive: meta.emissive,
        emissiveIntensity: grade === "gold" ? 0.85 : 0.2,
      });

      const visual = new THREE.Group();
      if (isPin) {
        const pinBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.025), mat);
        pinBar.position.y = 0.04;
        const pinHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), mat);
        pinHead.position.y = 0.07;
        visual.add(pinBar, pinHead);
      } else {
        // 굵고 얼빵한 스프링 가닥 (3단 꺾임)
        const len = grade === "gold" ? 0.25 : 0.2 + (i % 3) * 0.022;
        const rad = grade === "gold" ? 0.022 : 0.018;
        const s1 = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.1, len * 0.42, 5), mat);
        s1.position.y = len * 0.21;
        s1.rotation.z = 0.22;
        const s2 = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.95, rad, len * 0.42, 5), mat);
        s2.position.set(-0.02, len * 0.56, 0.01);
        s2.rotation.z = -0.26;
        const s3 = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.95, len * 0.34, 5), mat);
        s3.position.set(0.01, len * 0.88, 0);
        visual.add(s1, s2, s3);
      }

      // 손가락·마우스 터치 친화적 투명 히트 실린더
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.34, 6),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitMesh.position.y = 0.14;

      anchor.add(visual, hitMesh);
      this.hairContainer.add(anchor);

      const strandObj = {
        id: i,
        grade,
        pulled: false,
        anchor,
        visual,
        hitMesh,
        mat,
        baseColor: color,
      };
      hitMesh.userData.strand = strandObj;
      this.strands.push(strandObj);
      this.hairHitMeshes.push(hitMesh);
    }
  }

  resetForMatch(profCfg) {
    this.profCfg = profCfg;
    this.profJacketMat.color.setHex(profCfg.jacketColor);
    this.profTieMat.color.setHex(profCfg.tieColor);
    this.profHairMat.color.setHex(profCfg.hairTint);

    this.frontDesk.children.forEach((c) => {
      if (c.name === "seatArrow") c.visible = true;
    });
    this.backDesk.children.forEach((c) => {
      if (c.name === "seatArrow") c.visible = true;
    });

    this.profGroup.position.set(0, 0.16, -3.55);
    this.profGroup.rotation.set(0, 0, 0);
    this.profHeadGroup.rotation.set(0, 0, 0);
    this.wigCapGroup.position.set(0, 0, 0);
    this.wigCapGroup.rotation.set(0, 0, 0);
    this.wigCapGroup.visible = true;
    this.crownShine.visible = false;
    this.warnMark.visible = false;

    this.windowPivot.rotation.y = 0;
    this.thrownStudent.visible = false;
    this.frontHandGroup.visible = false;
    this.grabberGroup.visible = false;
    this.deskIpadGroup.visible = false;
    if (this.scapegoatNPC) this.scapegoatNPC.bubble.visible = false;

    this.pullState = { activeStrand: null, progress: 0 };
    this.grabberState = {
      active: false,
      phase: "idle",
      t: 0,
      targetStrand: null,
      targetPos: new THREE.Vector3(),
      caughtStrandMesh: null,
    };
    this.cinematic = { mode: "none", t: 0 };
    this.telescopeOn = false;
    this.hiding = false;

    this._redrawBoard(profCfg);
    this._rebuildHairStrands(profCfg);
    this.setClockProgress(0, false);
    this.setCameraTitle();
  }

  setCameraTitle() {
    this.cinematic = { mode: "none", t: 0 };
    this.doorPivot.rotation.y = 0.85;
    this.camPos.set(2.2, 1.72, 6.25);
    this.camLook.set(0.15, 1.55, -2.5);
    this.targetCamPos.copy(this.camPos);
    this.targetCamLook.copy(this.camLook);
    this.telescopeOn = false;
    this._updateFovTarget();
  }

  startDoorIntro() {
    this.cinematic = { mode: "intro_door", t: 0 };
    this.doorPivot.rotation.y = 0.85;
  }

  setSeatSelectCamera() {
    this.cinematic = { mode: "none", t: 0 };
    this.doorPivot.rotation.y = 1.48;
    this.targetCamPos.set(0.45, 2.55, 5.15);
    this.targetCamLook.set(0.45, 1.15, -1.6);
    this.camPos.copy(this.targetCamPos);
    this.camLook.copy(this.targetCamLook);
    this.telescopeOn = false;
    this._updateFovTarget();
  }

  sitAt(seat) {
    this.seat = seat;
    this.frontDesk.children.forEach((c) => {
      if (c.name === "seatArrow") c.visible = false;
    });
    this.backDesk.children.forEach((c) => {
      if (c.name === "seatArrow") c.visible = false;
    });

    this.deskIpadGroup.visible = true;
    if (seat === "front") {
      this.targetCamPos.set(0.0, 1.44, -1.48);
      this.targetCamLook.set(0.0, 1.78, -4.4);
      // 앞자리 책상 우측 앞 코너에 아이패드 세팅
      this.deskIpadGroup.position.set(0.32, 1.0, -2.58);
      this.deskIpadGroup.lookAt(0.0, 1.44, -1.48);
    } else {
      this.targetCamPos.set(1.48, 1.46, 2.48);
      this.targetCamLook.set(0.0, 1.78, -3.55);
      // 뒷자리 책상 우측 앞 코너에 아이패드 세팅 (카메라 시선 기준)
      this.deskIpadGroup.position.set(1.38, 1.0, 1.28);
      this.deskIpadGroup.lookAt(1.48, 1.46, 2.48);
    }
    this._updateFovTarget();
  }

  setTelescope(on) {
    this.telescopeOn = on && this.seat === "back";
    this._updateFovTarget();
  }

  setHiding(hiding) {
    this.hiding = hiding;
    if (hiding) {
      this.cancelFrontPull();
      if (this.seat === "back") {
        this.telescopeOn = false;
        this._updateFovTarget();
      }
    }
  }

  _updateFovTarget() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);

    if (aspect >= 1.35) this.baseFov = 62;
    else if (aspect >= 0.85) this.baseFov = 68;
    else if (aspect >= 0.68) this.baseFov = 72;
    else this.baseFov = 76;
  }

  resize(w, h) {
    const width = Math.max(1, w);
    const height = Math.max(1, h);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this._updateFovTarget();
    this.camera.fov = this.telescopeOn ? 20 : this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  setClockProgress(elapsed, isSpurt) {
    // 09:00 -> 10:15 (1초 = 1분)
    const totalMinutes = elapsed;
    const minAngle = -(totalMinutes / 60) * Math.PI * 2;
    const hourAngle = -((9 + totalMinutes / 60) / 12) * Math.PI * 2;
    this.minPivot.rotation.z = minAngle;
    this.hourPivot.rotation.z = hourAngle;

    if (isSpurt) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 10);
      this.clockRimMat.color.setRGB(0.85 + 0.15 * pulse, 0.12, 0.12);
    } else {
      this.clockRimMat.color.setHex(0x334155);
    }
  }

  updateIpadTexture(summary, warnStage) {
    const ctx = this.ipadCtx;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 192);

    ctx.fillStyle = warnStage === "watch" ? "#dc2626" : "#f91f15";
    ctx.fillRect(0, 0, 256, 40);
    ctx.fillStyle = "#ffffff";
    ctx.font = 'bold 20px "NotoKR", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("에브리타임", 14, 27);

    if (summary.unread > 0) {
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(232, 20, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#991b1b";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(summary.unread), 232, 25);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a";
    ctx.font = 'bold 18px "NotoKR", sans-serif';
    ctx.fillText(`📈 일반 ₩${(summary.normalPrice / 1000).toFixed(1)}k`, 14, 72);

    ctx.fillStyle = "#334155";
    ctx.font = '14px "NotoKR", sans-serif';
    const post = String(summary.topPost || "").slice(0, 18);
    ctx.fillText(post, 14, 104);

    ctx.fillStyle = "#fef2f2";
    ctx.fillRect(14, 126, 228, 48);
    ctx.fillStyle = "#dc2626";
    ctx.font = 'bold 16px "NotoKR", sans-serif';
    ctx.fillText("👆 탭해서 암시장·상점 열기", 26, 156);

    this.ipadTex.needsUpdate = true;
  }

  // Raycast helpers
  _ndcFromClient(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
  }

  pickSeat(clientX, clientY) {
    const ndc = this._ndcFromClient(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.seatTargets, false);
    if (hits.length > 0) return hits[0].object.userData.seat;
    return null;
  }

  hitTestIpad(clientX, clientY) {
    if (!this.deskIpadGroup.visible) return false;
    const ndc = this._ndcFromClient(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.ipadHitMesh, false);
    return hits.length > 0;
  }

  pickHairStrand(clientX, clientY, maxScreenDistPx = 78) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = this._ndcFromClient(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const activeHits = this.hairHitMeshes.filter((m) => !m.userData.strand.pulled);
    const hits = this.raycaster.intersectObjects(activeHits, false);
    if (hits.length > 0) return hits[0].object.userData.strand;

    // 터치 보정: 정확히 빗나가도 화면상 가장 가까운 가닥을 넉넉하게 잡아줌
    let best = null;
    let bestD = maxScreenDistPx * maxScreenDistPx;
    const tmp = new THREE.Vector3();
    for (const s of this.strands) {
      if (s.pulled) continue;
      s.anchor.getWorldPosition(tmp);
      tmp.project(this.camera);
      if (tmp.z > 1) continue;
      const sx = rect.left + (tmp.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-tmp.y * 0.5 + 0.5) * rect.height;
      const d2 = (sx - clientX) ** 2 + (sy - clientY) ** 2;
      if (d2 < bestD) {
        bestD = d2;
        best = s;
      }
    }
    return best;
  }

  pickHairAtCrosshair(clientX = null, clientY = null) {
    if (clientX != null && clientY != null) {
      const direct = this.pickHairStrand(clientX, clientY, 46);
      if (direct) return direct;
    }
    const rect = this.canvas.getBoundingClientRect();
    return this.pickHairStrand(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 62);
  }

  startFrontPull(strand) {
    this.pullState.activeStrand = strand;
    this.pullState.progress = 0;
    this.frontHandGroup.visible = true;
  }

  updateFrontPull(progress, hasTweezers) {
    const s = this.pullState.activeStrand;
    if (!s || s.pulled) return;
    this.pullState.progress = Math.max(0, Math.min(1.25, progress));
    s.visual.scale.set(1, 1 + this.pullState.progress * 1.45, 1);

    const wp = new THREE.Vector3();
    s.anchor.getWorldPosition(wp);
    this.frontHandGroup.visible = true;
    this.frontHandGroup.position.copy(wp).add(new THREE.Vector3(0.06, 0.14 + this.pullState.progress * 0.16, 0.2));
    this.frontHandGroup.lookAt(wp);
    this.tweezersMesh.visible = !!hasTweezers;
  }

  cancelFrontPull() {
    if (this.pullState.activeStrand && !this.pullState.activeStrand.pulled) {
      this.pullState.activeStrand.visual.scale.set(1, 1, 1);
    }
    this.pullState.activeStrand = null;
    this.pullState.progress = 0;
    this.frontHandGroup.visible = false;
  }

  completeStrandPull(strand) {
    if (!strand || strand.pulled) return;
    strand.pulled = true;
    strand.visual.visible = false;
    strand.hitMesh.visible = false;
    this.cancelFrontPull();

    const wp = new THREE.Vector3();
    strand.anchor.getWorldPosition(wp);
    this._spawnPluckEffect(wp, strand.grade);
  }

  launchGrabber(strand) {
    if (this.grabberState.active) return false;
    const wp = new THREE.Vector3();
    if (strand) {
      strand.anchor.getWorldPosition(wp);
    } else {
      wp.set(0, 1.94, -3.28);
    }
    this.grabberState = {
      active: true,
      phase: "extend",
      t: 0,
      targetStrand: strand,
      targetPos: wp,
      caughtStrandMesh: null,
    };
    this.grabberGroup.visible = true;
    return true;
  }

  abortGrabber() {
    if (!this.grabberState.active) return;
    this.grabberState.phase = "retract";
    this.grabberState.t = Math.max(this.grabberState.t, 0.05);
  }

  _spawnPluckEffect(worldPos, grade) {
    const col = grade === "gold" ? 0xfacc15 : grade === "gray" ? 0xe2e8f0 : 0x38bdf8;
    for (let i = 0; i < 7; i++) {
      const sp = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.045, 0),
        new THREE.MeshBasicMaterial({ color: col })
      );
      sp.position.copy(worldPos);
      this.scene.add(sp);
      this.sparkles.push({
        mesh: sp,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 1.4),
        life: 0.55,
      });
    }

    // 뽑힌 가닥이 플레이어 쪽으로 날아옴
    const fly = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.24, 5),
      flatMat(HAIR_GRADES[grade]?.color || 0x22242c)
    );
    fly.position.copy(worldPos);
    this.scene.add(fly);
    this.flyingStrands.push({
      mesh: fly,
      start: worldPos.clone(),
      end: this.camPos.clone().add(new THREE.Vector3(0, -0.32, -0.5)),
      t: 0,
    });
  }

  playCaughtCinematic(type) {
    this.cancelFrontPull();
    this.telescopeOn = false;
    this._updateFovTarget();

    if (type === "window_throw") {
      this.cinematic = { mode: "thrown", t: 0 };
      this.targetCamPos.set(1.6, 2.2, 0.8);
      this.targetCamLook.set(-3.2, 2.3, -2.5);
      this.thrownStudent.visible = true;
      this.thrownStudent.position.set(0, 1.1, -2.1);
    } else if (type === "cry_cancel") {
      this.cinematic = { mode: "cry_exit", t: 0 };
      this.targetCamPos.set(0.4, 1.9, -0.4);
      this.targetCamLook.set(1.4, 1.5, -2.8);
    } else if (type === "wig_suspend") {
      this.cinematic = { mode: "wig_shock", t: 0 };
      this.wigCapGroup.visible = false;
      this.crownShine.visible = true;
      this.targetCamPos.set(0.0, 1.85, -1.8);
      this.targetCamLook.set(0.0, 1.85, -3.55);
    } else if (type === "scapegoat") {
      this.cinematic = { mode: "scapegoat", t: 0 };
      if (this.scapegoatNPC) this.scapegoatNPC.bubble.visible = true;
    }
  }

  setWigDetached(detached) {
    if (detached) {
      this.wigCapGroup.position.set(0.12, 0.48, 0.36);
      this.wigCapGroup.rotation.set(-0.35, 0.2, 0.25);
      this.crownShine.visible = true;
    } else {
      this.wigCapGroup.position.set(0, 0, 0);
      this.wigCapGroup.rotation.set(0, 0, 0);
    }
  }

  getHudAnchors() {
    const rect = this.canvas.getBoundingClientRect();
    const project = (vec) => {
      const p = vec.clone().project(this.camera);
      return {
        x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
        visible: p.z < 1,
      };
    };

    return {
      frontSeat: project(new THREE.Vector3(0.0, 0.92, -1.95)),
      backSeat: project(new THREE.Vector3(1.35, 0.96, 1.85)),
      ipad: this.deskIpadGroup.visible
        ? project(this.deskIpadGroup.position.clone().add(new THREE.Vector3(0, 0.21, 0)))
        : { x: 0, y: 0, visible: false },
      profHead: project(this.profHeadGroup.getWorldPosition(new THREE.Vector3())),
      hairCenter: project(this.profHeadGroup.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.26, 0.16))),
    };
  }

  update(dt, gameState, onGrabberHit) {
    this.clock += dt;

    // 1. 시네마틱 카메라 & 연출
    if (this.cinematic.mode === "intro_door") {
      this.cinematic.t += dt;
      const p = Math.min(1, this.cinematic.t / 1.2);
      const ease = 1 - Math.pow(1 - p, 3);
      this.doorPivot.rotation.y = 0.85 + ease * 0.68;
      this.targetCamPos.set(2.2 - ease * 1.75, 1.72 + ease * 0.83, 6.25 - ease * 1.1);
      this.targetCamLook.set(0.15 + ease * 0.3, 1.55 - ease * 0.4, -2.5 + ease * 0.9);
    } else if (this.cinematic.mode === "thrown") {
      this.cinematic.t += dt;
      const p = Math.min(1, this.cinematic.t / 1.5);
      this.windowPivot.rotation.y = Math.min(1.3, p * 3.5);
      this.thrownStudent.position.set(-p * 7.8, 1.1 + Math.sin(p * Math.PI) * 2.4 + p * 1.4, -2.1 - p * 1.1);
      this.thrownStudent.rotation.x += dt * 10;
      this.thrownStudent.rotation.z += dt * 13;
      this.profGroup.rotation.y = Math.PI * 0.55;
    } else if (this.cinematic.mode === "cry_exit") {
      this.cinematic.t += dt;
      const p = Math.min(1, this.cinematic.t / 1.6);
      this.profGroup.rotation.y = Math.PI * 0.35;
      this.profGroup.position.x = p * 2.2;
      this.profGroup.position.z = -3.55 + p * 6.5;
      this.profGroup.position.y = 0.16 + Math.abs(Math.sin(this.clock * 14)) * 0.09;
    } else if (this.cinematic.mode === "scapegoat") {
      this.cinematic.t += dt;
      this.profGroup.rotation.y = Math.PI * 0.82;
      if (this.cinematic.t > 2.1) {
        this.cinematic.mode = "none";
        if (this.scapegoatNPC) this.scapegoatNPC.bubble.visible = false;
      }
    }

    // 2. 교수님 관절 & 뒤돌아보기 & 고급 핀셋 발광
    if (this.cinematic.mode === "none" || this.cinematic.mode === "intro_door") {
      const ws = gameState.warnStage;
      const spd = (gameState.prof?.writeSpeed || 1) * (gameState.isSpurt ? 1.35 : 1);
      if (ws === "writing") {
        this.profGroup.rotation.y = THREE.MathUtils.lerp(this.profGroup.rotation.y, 0, dt * 8);
        this.profHeadGroup.rotation.y = THREE.MathUtils.lerp(this.profHeadGroup.rotation.y, 0, dt * 8);
        this.profRightArm.rotation.z = Math.sin(this.clock * 8 * spd) * 0.24;
        this.profRightArm.rotation.x = Math.cos(this.clock * 12 * spd) * 0.12;
        this.warnMark.visible = false;
      } else if (ws === "pre") {
        this.profRightArm.rotation.z = THREE.MathUtils.lerp(this.profRightArm.rotation.z, 0, dt * 10);
        this.warnMark.visible = false;
      } else if (ws === "alert") {
        // 어깨 움찔 + ! 경고
        this.profGroup.rotation.y = THREE.MathUtils.lerp(
          this.profGroup.rotation.y,
          Math.sin(this.clock * 40) * 0.12,
          dt * 12
        );
        this.profHeadGroup.rotation.y = THREE.MathUtils.lerp(this.profHeadGroup.rotation.y, 0.38, dt * 9);
        this.warnMark.visible = true;
      } else if (ws === "watch") {
        const targetYaw = gameState.isFakeTurn ? Math.PI * 0.34 : Math.PI;
        this.profGroup.rotation.y = THREE.MathUtils.lerp(this.profGroup.rotation.y, targetYaw, dt * 12);
        this.profHeadGroup.rotation.y = THREE.MathUtils.lerp(this.profHeadGroup.rotation.y, 0, dt * 10);
        this.warnMark.visible = !gameState.isFakeTurn;
      }

      // 4~5단계 또는 가발 벗겨짐 시 정수리 반짝
      const showCrown = gameState.pulledCount >= 32 || gameState.wigOff;
      this.crownShine.visible = showCrown;
      if (showCrown) {
        this.crownShine.rotation.y += dt * 4.5;
        const sc = 0.85 + Math.sin(this.clock * 8) * 0.25;
        this.crownShine.scale.setScalar(sc);
      }

      // 고급 핀셋 보유 시 고정핀 붉게 반짝
      for (const s of this.strands) {
        if (s.grade === "pin" && !s.pulled) {
          if (gameState.hasTweezers) {
            const glow = 0.55 + 0.45 * Math.sin(this.clock * 9);
            s.mat.emissive.setHex(0xef4444);
            s.mat.emissiveIntensity = glow * 1.4;
          } else {
            s.mat.emissive.setHex(0x000000);
            s.mat.emissiveIntensity = 0;
          }
        }
      }
    }

    // 3. 3D 긴 집게팔 애니메이션 (뒷자리)
    if (this.grabberState.active) {
      const gs = this.grabberState;
      const origin = new THREE.Vector3(1.24, 1.18, 1.48);
      const extendDur = 0.38;
      const retractDur = 0.38;
      gs.t += dt;

      let frac = 0;
      if (gs.phase === "extend") {
        frac = Math.min(1, gs.t / extendDur);
        if (frac >= 1) {
          gs.phase = "retract";
          gs.t = 0;
          if (onGrabberHit && gs.targetStrand) {
            onGrabberHit(gs.targetStrand);
          }
        }
      } else {
        frac = Math.max(0, 1 - gs.t / retractDur);
        if (frac <= 0) {
          gs.active = false;
          gs.phase = "idle";
          this.grabberGroup.visible = false;
        }
      }

      if (this.grabberGroup.visible) {
        const tip = new THREE.Vector3().lerpVectors(origin, gs.targetPos, frac);
        const dir = new THREE.Vector3().subVectors(tip, origin);
        const dist = Math.max(0.05, dir.length());
        const step = dist / this.grabberLinks.length;
        this.grabberLinks.forEach((seg, idx) => {
          const pos = new THREE.Vector3().lerpVectors(origin, tip, (idx + 0.5) / this.grabberLinks.length);
          seg.position.copy(pos);
          seg.lookAt(tip);
          seg.scale.z = step * 1.45;
        });
        this.grabberClaw.position.copy(tip);
        this.grabberClaw.lookAt(gs.targetPos.clone().add(dir));
        const pinch = gs.phase === "extend" && frac > 0.85 ? 0.02 : 0.075;
        this.clawLeft.position.x = -pinch;
        this.clawRight.position.x = pinch;
      }
    }

    // 4. 뽑혀 날아가는 가닥 & 파티클
    for (let i = this.flyingStrands.length - 1; i >= 0; i--) {
      const f = this.flyingStrands[i];
      f.t += dt * 2.5;
      if (f.t >= 1) {
        this.scene.remove(f.mesh);
        this.flyingStrands.splice(i, 1);
      } else {
        f.mesh.position.lerpVectors(f.start, f.end, f.t);
        f.mesh.position.y += Math.sin(f.t * Math.PI) * 0.45;
        f.mesh.rotation.z += dt * 15;
      }
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        this.sparkles.splice(i, 1);
      } else {
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.vel.y -= dt * 4.5;
        sp.mesh.scale.setScalar(sp.life * 1.6);
      }
    }

    // 5. 자리 선택 화살표 통통 애니메이션
    for (const desk of [this.frontDesk, this.backDesk]) {
      const arr = desk.getObjectByName("seatArrow");
      if (arr && arr.visible) {
        arr.position.y = 1.38 + Math.sin(this.clock * 4.5) * 0.1;
        arr.rotation.y += dt * 1.6;
      }
    }

    // 6. 카메라 스무딩 + 망원경 손떨림 + 엎드리기
    const hideOffset = this.hiding ? new THREE.Vector3(0, -0.45, 0.06) : new THREE.Vector3();
    const desiredPos = this.targetCamPos.clone().add(hideOffset);
    if (this.camPos.distanceToSquared(desiredPos) < 0.00001) {
      this.camPos.copy(desiredPos);
    } else {
      this.camPos.lerp(desiredPos, Math.min(1, dt * 8));
    }

    let look = this.targetCamLook.clone();
    if (this.hiding) {
      look.y -= 0.72;
    } else if (this.telescopeOn) {
      // 뒷자리 망원경: 뒤통수 가닥 정중앙 조준 + 미세 손떨림
      look.y += 0.24;
      look.x += Math.sin(this.clock * 2.3) * 0.095 + Math.cos(this.clock * 5.7) * 0.032;
      look.y += Math.cos(this.clock * 3.1) * 0.075 + Math.sin(this.clock * 6.3) * 0.024;
    }
    this.camLook.lerp(look, Math.min(1, dt * 10));

    const targetFov = this.telescopeOn ? 20 : this.baseFov;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 10));
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    if (gameState.phase === "PLAYING" || gameState.phase === "WIG_QTE") {
      this.setClockProgress(gameState.elapsed, gameState.elapsed >= SPURT_TIME);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
