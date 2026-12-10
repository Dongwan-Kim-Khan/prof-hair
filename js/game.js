// 교수님머리뽑기 메인 컨트롤러: 상태 머신 · 손맛(히트스톱·셰이크·FOV·스쿼시·콤보) · 입력 · HUD
import {
  EARLY_NEGO_MIN,
  ENDINGS,
  GAME_DURATION,
  HAIR_GRADES,
  OVERTIME_BONUS,
  OVERTIME_CHANCE,
  OVERTIME_TRIGGER_TIME,
  PROFESSORS,
  SHOP_ITEMS,
  SPURT_TIME,
  TARGET_STRANDS,
  TUITION_GOAL,
  WIG_QTE_LIMIT,
} from "./constants.js";
import { SoundEngine } from "./audio.js";
import { buildChallengeURL, copyTextSafe, downloadReportCardPNG, loadSave, parseChallengeFromURL, recordResult, unlockAchievement } from "./storage.js";
import { ExpressionMirror } from "./mirror.js";
import { EverytimeApp } from "./everytime.js";
import { ClassroomScene } from "./scene.js";
import { rng, rngRange } from "./util.js";

const $ = (id) => document.getElementById(id);
const dom = {
  app: $("app"),
  glCanvas: $("glCanvas"),
  edge: $("edge"),
  scope: $("scope"),
  lockRing: $("lockRing"),
  popups: $("popups"),
  gauge: $("gauge"),
  gaugeArc: $("gaugeArc"),
  frontTarget: $("frontTarget"),
  seatTags: $("seatTags"),
  tagFront: $("tagFront"),
  tagBack: $("tagBack"),
  challengeBanner: $("challengeBanner"),
  titleScreen: $("titleScreen"),
  enterClassBtn: $("enterClassBtn"),
  openDexTitleBtn: $("openDexTitleBtn"),
  titleDexCount: $("titleDexCount"),
  muteTitleBtn: $("muteTitleBtn"),
  playHud: $("playHud"),
  clockChip: $("clockChip"),
  clockArc: $("clockArc"),
  hudClock: $("hudClock"),
  strandChip: $("strandChip"),
  hudStrands: $("hudStrands"),
  cashChip: $("cashChip"),
  hudCash: $("hudCash"),
  mirrorCanvas: $("mirrorCanvas"),
  profPill: $("profPill"),
  muteHudBtn: $("muteHudBtn"),
  useQuestionBtn: $("useQuestionBtn"),
  badgeScapegoat: $("badgeScapegoat"),
  badgeTweezers: $("badgeTweezers"),
  earlyNegoBtn: $("earlyNegoBtn"),
  hideBtn: $("hideBtn"),
  scopeBtn: $("scopeBtn"),
  banner: $("banner"),
  wigQteOverlay: $("wigQteOverlay"),
  wigReattachBtn: $("wigReattachBtn"),
  wigArc: $("wigArc"),
  etaBackdrop: $("etaBackdrop"),
  etaCloseBtn: $("etaCloseBtn"),
  etaCashBadge: $("etaCashBadge"),
  etaWarnBanner: $("etaWarnBanner"),
  etaBody: $("etaBody"),
  etaTabs: Array.from(document.querySelectorAll(".eta-tab")),
  endingScreen: $("endingScreen"),
  endTitle: $("endTitle"),
  endStamp: $("endStamp"),
  endQuote: $("endQuote"),
  endStrands: $("endStrands"),
  endTime: $("endTime"),
  endCash: $("endCash"),
  endBest: $("endBest"),
  endChallengeResult: $("endChallengeResult"),
  endAchievement: $("endAchievement"),
  endScapegoatPost: $("endScapegoatPost"),
  shareChallengeBtn: $("shareChallengeBtn"),
  savePngBtn: $("savePngBtn"),
  endDexBtn: $("endDexBtn"),
  endDexCount: $("endDexCount"),
  retryBtn: $("retryBtn"),
  endProfMeta: $("endProfMeta"),
  toast: $("toast"),
  errBox: $("errBox"),
};

const PROF_PILL_TEXT = {
  hothead: "🔥 다혈질",
  crybaby: "😢 소심·울보",
  wig: "🕶️ 가발 주의!",
};

// 아이패드 사파리 디버그 안전망 (평소 숨김)
function showRuntimeError(msg) {
  dom.errBox.classList.remove("hidden");
  dom.errBox.textContent = (dom.errBox.textContent ? dom.errBox.textContent + "\n" : "") + msg;
}
window.addEventListener("error", (e) => showRuntimeError(`오류: ${e.message} (${(e.filename || "").split("/").pop()}:${e.lineno})`));
window.addEventListener("unhandledrejection", (e) => showRuntimeError(`비동기 오류: ${e.reason?.message || e.reason}`));

const sound = new SoundEngine();
const scene3D = new ClassroomScene(dom.glCanvas, dom.popups);
const mirror = new ExpressionMirror(dom.mirrorCanvas);

const state = {
  phase: "TITLE",
  prof: PROFESSORS.hothead,
  seat: "front",
  elapsed: 0,
  duration: GAME_DURATION,
  overtimeTriggered: false,
  spurtAnnounced: false,
  isSpurt: false,
  pulledCount: 0,
  totalPulled: 0,
  inventory: { normal: 0, gray: 0, gold: 0 },
  pulledByGrade: { normal: 0, gray: 0, gold: 0 },
  cash: 0,
  cashEarned: 0,
  items: { scapegoat: 0, question: 0, tweezers: 0 },
  hasTweezers: false,
  usedScapegoat: false,
  hiddenPerfectCover: false,
  wigOff: false,
  wigQteTimer: 0,
  warnStage: "writing",
  warnTimer: 0,
  nextTurnTimer: 3.5,
  isFakeTurn: false,
  questionTimer: 0,
  chalkTimer: 0,
  sobTimer: 0,
  milestones: new Set(),
  hiding: false,
  goldReactionGrace: 0,
  lastResultData: null,
  combo: 0,
  comboTimer: 0,
  hitstop: 0,
  mirrorStage: 1,
  ipadUnread: 0,
  everPulled: false,
  everScoped: false,
  save: loadSave(),
  challenge: parseChallengeFromURL(),
};

const eta = new EverytimeApp(
  {
    backdrop: dom.etaBackdrop,
    closeBtn: dom.etaCloseBtn,
    cashBadge: dom.etaCashBadge,
    warnBanner: dom.etaWarnBanner,
    body: dom.etaBody,
    tabs: dom.etaTabs,
  },
  {
    onTapSound: () => sound.uiTap(),
    onSellGrade: (g, p) => sellGrade(g, p),
    onSellAll: (prices) => sellAll(prices),
    onBuyItem: (id) => buyItem(id),
    onTriggerEtaRich: () => triggerEnding("eta_rich"),
    onClose: () => updateHud(true),
  }
);

// ------------------------------------------------------------ 유틸 UI
let bannerTimer = null;
function showBanner(text, cls = "", ms = 1300) {
  dom.banner.textContent = text;
  dom.banner.className = `banner ${cls}`;
  void dom.banner.offsetWidth;
  dom.banner.classList.add("go");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => dom.banner.classList.add("hidden"), ms);
}

let toastTimer = null;
function showToast(msg, ms = 2400) {
  dom.toast.textContent = msg;
  dom.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.add("hidden"), ms);
}

function punch(el) {
  try {
    el.animate([{ transform: "scale(1.28)" }, { transform: "scale(1)" }], { duration: 180, easing: "cubic-bezier(.2,1.6,.4,1)" });
  } catch (_) {}
}

function syncMuteButtons() {
  for (const b of [dom.muteTitleBtn, dom.muteHudBtn]) b.classList.toggle("muted", sound.muted);
}

function updateChallengeBanner() {
  const ch = state.challenge;
  dom.challengeBanner.classList.toggle("hidden", !ch);
  if (ch) dom.challengeBanner.innerHTML = `<b>도전장</b> ${ch.strands}가닥 · ${escapeHtml(ch.grade)} · ${ch.time}s`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

// ------------------------------------------------------------ 매치
function pickRandomProf() {
  const forced = new URLSearchParams(location.search).get("prof");
  if (forced && PROFESSORS[forced]) return PROFESSORS[forced];
  const keys = Object.keys(PROFESSORS);
  return PROFESSORS[keys[Math.floor(rng() * keys.length)]];
}

function resetMatchState() {
  Object.assign(state, {
    prof: pickRandomProf(),
    seat: "front",
    elapsed: 0,
    duration: GAME_DURATION,
    overtimeTriggered: false,
    spurtAnnounced: false,
    isSpurt: false,
    pulledCount: 0,
    totalPulled: 0,
    inventory: { normal: 0, gray: 0, gold: 0 },
    pulledByGrade: { normal: 0, gray: 0, gold: 0 },
    cash: 0,
    cashEarned: 0,
    items: { scapegoat: 0, question: 0, tweezers: 0 },
    hasTweezers: false,
    usedScapegoat: false,
    hiddenPerfectCover: false,
    wigOff: false,
    wigQteTimer: 0,
    warnStage: "writing",
    warnTimer: 0,
    nextTurnTimer: 2.8 + rng() * 1.4,
    isFakeTurn: false,
    questionTimer: 0,
    chalkTimer: 0,
    sobTimer: 0,
    hiding: false,
    goldReactionGrace: 0,
    combo: 0,
    comboTimer: 0,
    hitstop: 0,
    mirrorStage: 1,
    save: loadSave(),
  });
  state.milestones.clear();
  input.pointerId = null;
  eta.reset(state.prof);
  scene3D.resetForMatch(state.prof);
  hudCache = {};
}

function initTitleScreen() {
  state.phase = "TITLE";
  state.save = loadSave();
  dom.titleDexCount.textContent = `${state.save.unlockedEndings.length}/8`;
  dom.titleScreen.classList.remove("hidden");
  dom.seatTags.classList.add("hidden");
  dom.playHud.classList.add("hidden");
  dom.endingScreen.classList.add("hidden");
  dom.scope.classList.add("hidden");
  dom.wigQteOverlay.classList.add("hidden");
  dom.frontTarget.classList.add("hidden");
  updateChallengeBanner();
  syncMuteButtons();
}

function enterClassroom() {
  sound.unlock();
  sound.uiTap();
  resetMatchState();
  state.phase = "INTRO_DOOR";
  dom.titleScreen.classList.add("hidden");
  dom.endingScreen.classList.add("hidden");
  dom.challengeBanner.classList.add("hidden");
  eta.hide();
  scene3D.startDoorIntro();
  sound.doorCreak();
  setTimeout(() => {
    if (state.phase !== "INTRO_DOOR") return;
    state.phase = "SEAT_SELECT";
    scene3D.setMode("seat");
    dom.seatTags.classList.remove("hidden");
  }, 1750);
}

function selectSeat(seat) {
  if (state.phase !== "SEAT_SELECT") return;
  sound.unlock();
  sound.sitDown();
  state.seat = seat;
  state.phase = "PLAYING";
  scene3D.sitAt(seat);
  scene3D.hoverSeat = null;
  scene3D.addTrauma(0.25);
  dom.seatTags.classList.add("hidden");
  dom.playHud.classList.remove("hidden");
  dom.playHud.classList.toggle("seat-back", seat === "back");
  dom.playHud.classList.toggle("seat-front", seat === "front");
  dom.scopeBtn.classList.toggle("hidden", seat !== "back");
  dom.hideBtn.classList.toggle("hidden", seat !== "back");
  dom.scopeBtn.classList.toggle("nudge", seat === "back" && !state.everScoped);
  dom.app.classList.toggle("hint-drag", seat === "front" && !state.everPulled);
  updateHud(true);
}

// ------------------------------------------------------------ HUD
let hudCache = {};
function setText(el, key, val) {
  if (hudCache[key] !== val) {
    hudCache[key] = val;
    el.textContent = val;
  }
}
function setClass(el, key, cls, on) {
  const k = `${key}:${cls}`;
  if (hudCache[k] !== on) {
    hudCache[k] = on;
    el.classList.toggle(cls, on);
  }
}

function formatClock(elapsed) {
  const mins = Math.floor(elapsed);
  const hh = 9 + Math.floor(mins / 60);
  const mm = mins % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function formatCash(n) {
  if (n < 1000) return `₩${n}`;
  if (n < 100000) return `₩${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return `₩${Math.round(n / 1000)}k`;
}

function updateHud(force = false) {
  if (force) hudCache = {};
  setText(dom.hudClock, "clock", formatClock(state.elapsed));
  const prog = Math.min(1, state.elapsed / state.duration);
  const off = String(Math.round((1 - prog) * 1000) / 10);
  if (hudCache.arc !== off) {
    hudCache.arc = off;
    dom.clockArc.style.strokeDashoffset = off;
  }
  setClass(dom.clockChip, "clock", "spurt", state.isSpurt);
  setText(dom.hudStrands, "strands", String(state.pulledCount));
  setText(dom.hudCash, "cash", formatCash(state.cash));
  setText(dom.profPill, "profPill", PROF_PILL_TEXT[state.prof.id] || "");
  setClass(dom.profPill, "profPill", "wig", state.prof.id === "wig");
  setClass(dom.earlyNegoBtn, "nego", "hidden", !(state.pulledCount >= EARLY_NEGO_MIN && state.phase === "PLAYING"));
  setClass(dom.useQuestionBtn, "q", "hidden", state.items.question <= 0);
  setClass(dom.badgeScapegoat, "goat", "hidden", state.items.scapegoat <= 0);
  setClass(dom.badgeTweezers, "tw", "hidden", !state.hasTweezers);
  setClass(dom.scopeBtn, "scope", "on", scene3D.telescopeOn);
  setClass(dom.hideBtn, "hide", "on", state.hiding);
  const danger = state.warnStage === "alert" || (state.warnStage === "watch" && !state.isFakeTurn);
  setClass(dom.hideBtn, "hide", "urgent", state.seat === "back" && danger && !state.hiding && (scene3D.telescopeOn || scene3D.grabberActive));
  setClass(dom.scope, "scopeov", "hidden", !(scene3D.telescopeOn && state.phase === "PLAYING"));
  // 화면 가장자리 경고
  const ws = state.phase === "PLAYING" ? state.warnStage : "writing";
  setClass(dom.edge, "edge", "alert", ws === "alert");
  setClass(dom.edge, "edge", "watch", ws === "watch" && !state.isFakeTurn);
  setClass(dom.edge, "edge", "safe", state.questionTimer > 0);
  eta.setWarning(ws === "watch" && state.isFakeTurn ? "writing" : ws);
  if (eta.open) setText(dom.etaCashBadge, "etacash", `₩${state.cash.toLocaleString("ko-KR")}`);
}

// 월드에 붙는 DOM (자리 태그 · 장력 게이지 · 락온 링)
const _pos = (el, x, y) => {
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
};
function updateProjectedUI() {
  const a = scene3D.getAnchors();
  const W = window.innerWidth;
  const H = window.innerHeight;
  if (state.phase === "SEAT_SELECT") {
    const clampX = (x) => Math.min(W - 70, Math.max(70, x));
    _pos(dom.tagFront, clampX(a.frontSeat.x), Math.max(90, Math.min(H - 60, a.frontSeat.y - 40)));
    _pos(dom.tagBack, clampX(a.backSeat.x), Math.max(90, Math.min(H - 60, a.backSeat.y - 40)));
    dom.tagFront.classList.toggle("hover", scene3D.hoverSeat === "front");
    dom.tagBack.classList.toggle("hover", scene3D.hoverSeat === "back");
  }
  // 장력 게이지
  const p = scene3D.pull;
  if (state.phase === "PLAYING" && p.active && !p.releasing && a.pullRoot) {
    dom.gauge.classList.remove("hidden");
    _pos(dom.gauge, a.pullRoot.x, a.pullRoot.y);
    dom.gaugeArc.style.strokeDashoffset = String(100 - Math.round(p.tension * 100));
    dom.gauge.setAttribute("class", `gauge g-${p.strand.grade}${p.tension > 0.8 ? " hot" : ""}`);
  } else if (!dom.gauge.classList.contains("hidden")) {
    dom.gauge.classList.add("hidden");
  }
  // 락온 링 (망원경)
  if (state.phase === "PLAYING" && scene3D.telescopeOn && a.lock) {
    dom.lockRing.classList.remove("hidden");
    const x = (a.lock.x + a.lock.tx) / 2;
    const y = (a.lock.y + a.lock.ty) / 2;
    _pos(dom.lockRing, x, y);
    let g = a.lock.grade;
    if (g === "pin") g = state.hasTweezers ? "pin" : "normal";
    dom.lockRing.className = `lock-ring l-${g}`;
  } else {
    dom.lockRing.classList.add("hidden");
  }
  // 앞자리 조준 링
  if (state.phase === "PLAYING" && state.seat === "front" && !scene3D.pull.active && !state.hiding && !eta.open && a.hover) {
    dom.frontTarget.classList.remove("hidden");
    const tx = a.hover.x * 0.35 + a.hover.tx * 0.65;
    const ty = a.hover.y * 0.35 + a.hover.ty * 0.65;
    _pos(dom.frontTarget, tx, ty);
    dom.frontTarget.className = `front-target ft-${a.hover.grade}`;
  } else if (!dom.frontTarget.classList.contains("hidden")) {
    dom.frontTarget.classList.add("hidden");
  }
}

// ------------------------------------------------------------ 뽑기 성공 (손맛)
function hitstop(ms) {
  state.hitstop = Math.max(state.hitstop, ms / 1000);
}

function handleStrandSuccess(strand, { via = "hand" } = {}) {
  if (!strand || strand.pulled || state.phase !== "PLAYING") return;
  if (!state.everPulled) {
    state.everPulled = true;
    dom.app.classList.remove("hint-drag");
  }
  const rootW = scene3D.strandRootWorld(strand, new scene3D.camera.position.constructor());

  if (strand.grade === "pin") {
    strand.pulled = true;
    strand.mesh.visible = false;
    scene3D.cancelPullImmediate();
    sound.wigRip();
    mirror.triggerFlinch();
    hitstop(90);
    scene3D.addTrauma(0.55);
    scene3D.punchFov(5);
    scene3D.popups.spawn(rootW, "쩍—!", "pin big");
    startWigQte();
    return;
  }

  scene3D.completeStrand(strand, via === "hand" ? scene3D.pull.tip : null, via !== "grabber");
  state.combo = state.comboTimer > 0 ? state.combo + 1 : 0;
  state.comboTimer = 1.8;
  sound.pluck(strand.grade, state.combo);
  sound.comboTick(state.combo);
  mirror.triggerFlinch();

  const meta = HAIR_GRADES[strand.grade];
  state.inventory[strand.grade] += 1;
  state.pulledByGrade[strand.grade] += 1;
  state.pulledCount += meta.value;
  state.totalPulled += meta.value;

  const inScope = scene3D.telescopeOn;
  const gold = strand.grade === "gold";
  hitstop(gold ? 70 : strand.grade === "gray" ? 48 : 40);
  scene3D.addTrauma(inScope ? (gold ? 0.18 : 0.08) : gold ? 0.45 : 0.2);
  scene3D.punchFov(gold ? 6 : 3);
  scene3D.squashProf(gold ? 0.76 : 0.87);
  const st = mirror.getStageInfo(state.pulledCount, state.prof.id).stage;
  if (st >= 3) scene3D.emitSweat(st >= 4 ? 3 : 2, st >= 4);

  let txt = "+1";
  let cls = "normal";
  if (gold) {
    txt = "SSR +10!";
    cls = "gold big";
  } else if (strand.grade === "gray") {
    txt = "새치!";
    cls = "gray";
  }
  if (state.combo >= 2 && !gold) txt += ` ×${state.combo + 1}`;
  scene3D.popups.spawn(rootW, txt, cls);
  punch(dom.strandChip);

  if (gold) {
    eta.addPost("방금 301호 교수님 정수리에서 황금빛 번쩍인 거 뭐임??", "누가 SSR 뽑아간 듯ㅋㅋ", { hot: true });
    state.goldReactionGrace = 0.38;
    state.warnStage = "alert";
    state.warnTimer = 0.36;
    state.isFakeTurn = false;
    sound.warnAlert();
  }
  if (state.pulledCount >= 10 && !state.milestones.has(10)) {
    state.milestones.add(10);
    eta.addPost("교수님 뒤통수 슬슬 비어 보이는데 나만 느낌?", "벌써 10가닥은 빠진 듯ㅋㅋ");
  }
  if (state.pulledCount >= 30 && !state.milestones.has(30)) {
    state.milestones.add(30);
    eta.addPost("교수님 판서하다가 혼자 훌쩍이시는 중;;", "누가 진짜 머리 뽑고 있나 봄 ㄷㄷ", { hot: true });
  }
  if (state.pulledCount >= TARGET_STRANDS && state.phase === "PLAYING") {
    triggerEnding("grad_kidnap");
    return;
  }
  updateHud();
}

function startWigQte() {
  state.phase = "WIG_QTE";
  state.wigOff = true;
  state.wigQteTimer = WIG_QTE_LIMIT;
  input.pointerId = null;
  scene3D.setWigDetached(true);
  scene3D.setTelescope(false);
  scene3D.abortGrabber();
  dom.wigQteOverlay.classList.remove("hidden");
  eta.hide();
}

function completeWigQte() {
  if (state.phase !== "WIG_QTE") return;
  state.phase = "PLAYING";
  state.wigOff = false;
  state.hiddenPerfectCover = true;
  unlockAchievement("perfect_cover");
  scene3D.setWigDetached(false);
  dom.wigQteOverlay.classList.add("hidden");
  sound.wigCover();
  hitstop(60);
  scene3D.addTrauma(0.2);
  showBanner("완벽한 은폐", "gold", 1500);
  eta.addPost("방금 301호 가발 날아갔다가 0.5초 만에 다시 붙은 거 본 사람??", "기적의 은폐 → (작성자가 삭제함)", { hot: true });
  updateHud();
}

function failWigQte() {
  dom.wigQteOverlay.classList.add("hidden");
  state.wigOff = true;
  state.phase = "PLAYING";
  triggerCaught("wig_suspend");
}

function triggerCaught(forcedEndingId = null) {
  if (state.phase !== "PLAYING" && state.phase !== "WIG_QTE") return;
  input.pointerId = null;
  if (forcedEndingId !== "wig_suspend" && state.items.scapegoat > 0) {
    state.items.scapegoat -= 1;
    state.usedScapegoat = true;
    state.warnStage = "writing";
    state.nextTurnTimer = 3.6;
    scene3D.cancelPullImmediate();
    scene3D.abortGrabber();
    scene3D.setTelescope(false);
    scene3D.playCaught("scapegoat");
    sound.turnAround(false);
    scene3D.addTrauma(0.3);
    showBanner("희생양 방어!", "rose", 1600);
    eta.addPost("방금 301호 나한테 뒤집어씌운 XX 당장 나와라 ㅡㅡ", "억울해 미치겠네 진짜", { hot: true });
    updateHud();
    return;
  }
  const endingId = forcedEndingId || state.prof.caughtEnding;
  state.phase = "CAUGHT_CINEMATIC";
  dom.scope.classList.add("hidden");
  dom.gauge.classList.add("hidden");
  dom.frontTarget.classList.add("hidden");
  dom.edge.className = "edge watch";
  eta.hide();
  scene3D.playCaught(endingId);
  hitstop(120);
  scene3D.addTrauma(0.7);
  scene3D.punchFov(8);
  if (endingId === "window_throw") sound.windowThrow();
  else if (endingId === "cry_cancel") sound.sob();
  else sound.turnAround(false);
  setTimeout(() => triggerEnding(endingId), 1650);
}

function evaluateNegotiationEnding() {
  if (state.pulledByGrade.normal === 0 && state.pulledByGrade.gold === 0 && state.pulledByGrade.gray >= 3 && state.inventory.gray >= 3) {
    return { endingId: "filial_aplus", gradeOverride: "A+" };
  }
  if (state.pulledCount >= 48) return { endingId: "aplus_nego", gradeOverride: "A+" };
  let grade = "C0";
  if (state.pulledCount >= 40) grade = "A0";
  else if (state.pulledCount >= 30) grade = "B+";
  else if (state.pulledCount >= 20) grade = "B0";
  else if (state.pulledCount >= 10) grade = "C+";
  return { endingId: "compromise", gradeOverride: grade };
}

function triggerEnding(endingId, gradeOverride = null) {
  if (state.phase === "ENDING") return;
  state.phase = "ENDING";
  eta.hide();
  scene3D.cancelPullImmediate();
  scene3D.abortGrabber();
  scene3D.setTelescope(false);
  dom.wigQteOverlay.classList.add("hidden");
  dom.scope.classList.add("hidden");
  dom.gauge.classList.add("hidden");
  dom.frontTarget.classList.add("hidden");
  dom.playHud.classList.add("hidden");
  dom.edge.className = "edge";
  dom.app.classList.remove("hint-drag");

  const meta = ENDINGS[endingId] || ENDINGS.compromise;
  const finalGrade = gradeOverride || meta.grade;
  const save = recordResult({
    endingId: meta.id,
    strands: state.totalPulled,
    totalCash: state.cashEarned,
    elapsed: state.elapsed,
    hiddenPerfectCover: state.hiddenPerfectCover,
  });
  state.save = save;

  let quote = meta.quote;
  if (meta.id === "compromise") quote = `"${state.pulledCount}가닥 돌려드릴 테니 ${finalGrade}만 주세요…!"`;

  let challengeSummary = "";
  if (state.challenge) {
    const ch = state.challenge;
    const won = state.totalPulled > ch.strands || (state.totalPulled === ch.strands && state.elapsed >= ch.time);
    challengeSummary = won ? `도전장 격파 (${ch.strands}가닥 · ${ch.grade})` : `도전 실패 (상대 ${ch.strands}가닥 · ${ch.grade})`;
  }

  const seatLabel = state.seat === "front" ? "앞자리" : "뒷자리";
  state.lastResultData = {
    endingId: meta.id,
    endingTitle: meta.title,
    grade: finalGrade,
    stampColor: meta.stampColor,
    quote,
    sub: meta.sub,
    totalPulled: state.totalPulled,
    elapsed: state.elapsed,
    cashEarned: state.cashEarned,
    bestStrands: save.bestStrands,
    unlockedCount: save.unlockedEndings.length,
    profName: state.prof.name,
    seatLabel,
    usedScapegoat: state.usedScapegoat,
    hiddenPerfectCover: state.hiddenPerfectCover,
    challengeSummary,
  };

  dom.endTitle.textContent = meta.title;
  dom.endStamp.textContent = finalGrade;
  dom.endStamp.style.setProperty("--stamp", meta.stampColor);
  dom.endStamp.classList.toggle("long", finalGrade.length >= 3);
  dom.endQuote.textContent = quote;
  dom.endStrands.textContent = String(state.totalPulled);
  dom.endTime.textContent = `${state.elapsed.toFixed(1)}s`;
  dom.endCash.textContent = formatCash(state.cashEarned);
  dom.endBest.textContent = String(save.bestStrands);
  dom.endDexCount.textContent = `${save.unlockedEndings.length}/8`;
  dom.endProfMeta.textContent = `${state.prof.name} · ${seatLabel}`;
  dom.endChallengeResult.classList.toggle("hidden", !challengeSummary);
  dom.endChallengeResult.textContent = challengeSummary;
  dom.endAchievement.classList.toggle("hidden", !state.hiddenPerfectCover);
  dom.endAchievement.textContent = "히든 업적 · 완벽한 은폐";
  dom.endScapegoatPost.classList.toggle("hidden", !state.usedScapegoat);
  dom.endScapegoatPost.textContent = '에타 HOT "방금 301호 나한테 뒤집어씌운 XX 당장 나와라 ㅡㅡ"';
  dom.endingScreen.classList.remove("hidden");
  dom.endingScreen.classList.remove("slam");
  void dom.endingScreen.offsetWidth;
  dom.endingScreen.classList.add("slam");
  setTimeout(() => sound.stampSlam(meta.good), 380);
}

// ------------------------------------------------------------ 에타 경제
function sellGrade(grade, unitPrice) {
  const count = state.inventory[grade] || 0;
  if (count <= 0 || state.phase !== "PLAYING") return 0;
  const earned = count * unitPrice;
  state.inventory[grade] = 0;
  state.pulledCount = Math.max(0, state.pulledCount - count * HAIR_GRADES[grade].value);
  state.cash += earned;
  state.cashEarned += earned;
  sound.coinSell();
  punch(dom.cashChip);
  updateHud();
  return earned;
}

function sellAll(prices) {
  let total = 0;
  for (const g of ["normal", "gray", "gold"]) total += sellGrade(g, prices[g]);
  return total;
}

function buyItem(id) {
  const item = SHOP_ITEMS.find((i) => i.id === id);
  if (!item || state.cash < item.price || state.items[id] > 0 || state.phase !== "PLAYING") return false;
  state.cash -= item.price;
  state.items[id] = 1;
  if (id === "tweezers") state.hasTweezers = true;
  sound.buyItem();
  punch(dom.cashChip);
  updateHud();
  return true;
}

function useQuestionChance() {
  if (state.items.question <= 0 || state.phase !== "PLAYING") return;
  sound.unlock();
  state.items.question -= 1;
  state.questionTimer = 3.5;
  state.warnStage = "writing";
  state.warnTimer = 0;
  state.isFakeTurn = false;
  sound.buyItem();
  showBanner("질문 찬스 3.5s", "safe", 1400);
  updateHud();
}

// ------------------------------------------------------------ 입력 (터치·마우스 통합)
const input = {
  pointerId: null,
  type: "mouse",
  downX: 0,
  downY: 0,
  lastX: 0,
  lastY: 0,
  downT: 0,
  moved: 0,
  hoverX: -1,
  hoverY: -1,
  lastStretchStep: 0,
};

function openEta(tab = null) {
  sound.unlock();
  sound.uiTap();
  state.save = loadSave();
  eta.show(state, tab);
}

function fireGrabber() {
  if (scene3D.grabberActive) return;
  const target = scene3D.locked;
  const aim = scene3D.getAimWorld(new scene3D.camera.position.constructor());
  const ok = scene3D.launchGrabber(target, aim, (s) => {
    if (state.phase !== "PLAYING") return;
    if (s && !s.pulled) {
      sound.grabberSnap();
      if (s.grade !== "pin") scene3D.carryStrand(s);
      handleStrandSuccess(s, { via: "grabber" });
      if (state.phase === "PLAYING") sound.grabberRetract();
    } else {
      sound.grabberMiss();
      scene3D.addTrauma(0.06);
      scene3D.popups.spawn(aim, "헛손질", "miss");
      state.combo = 0;
      state.comboTimer = 0;
    }
  });
  if (ok) sound.grabberExtend();
}

dom.glCanvas.addEventListener("pointerdown", (e) => {
  sound.unlock();
  input.type = e.pointerType || "mouse";
  input.downX = input.lastX = e.clientX;
  input.downY = input.lastY = e.clientY;
  input.downT = performance.now();
  input.moved = 0;

  if (state.phase === "SEAT_SELECT") {
    const seat = scene3D.pickSeat(e.clientX, e.clientY);
    if (seat) selectSeat(seat);
    return;
  }
  if (state.phase === "WIG_QTE") {
    completeWigQte();
    return;
  }
  if (state.phase !== "PLAYING") return;

  if (!scene3D.telescopeOn && !state.hiding && scene3D.hitTestIpad(e.clientX, e.clientY)) {
    openEta();
    return;
  }

  if (state.seat === "front") {
    if (input.type !== "mouse") {
      input.hoverX = -1;
      input.hoverY = -1;
    }
    const radius = input.type === "mouse" ? 54 : 78;
    const s = scene3D.pickStrandScreen(e.clientX, e.clientY, radius);
    if (!s) return;
    input.pointerId = e.pointerId;
    input.lastStretchStep = 0;
    scene3D.setHoverStrand(s);
    scene3D.beginPull(s);
    scene3D.pullToScreen(e.clientX, e.clientY);
    if (s.grade === "pin") {
      sound.pinWarn();
      const rw = scene3D.strandRootWorld(s, new scene3D.camera.position.constructor());
      scene3D.popups.spawn(rw, "⚠️ 가발핀!", "pin");
    } else {
      sound.stretch(0.05);
    }
    try {
      dom.glCanvas.setPointerCapture(e.pointerId);
    } catch (_) {}
  } else if (scene3D.telescopeOn) {
    input.pointerId = e.pointerId;
    try {
      dom.glCanvas.setPointerCapture(e.pointerId);
    } catch (_) {}
  }
});

dom.glCanvas.addEventListener("pointermove", (e) => {
  const x = e.clientX;
  const y = e.clientY;
  input.type = e.pointerType || input.type;
  if (input.type === "mouse") {
    input.hoverX = x;
    input.hoverY = y;
  } else {
    input.hoverX = -1;
    input.hoverY = -1;
  }
  if (state.phase === "SEAT_SELECT") {
    scene3D.hoverSeat = scene3D.pickSeat(x, y);
    dom.glCanvas.style.cursor = scene3D.hoverSeat ? "pointer" : "";
    return;
  }
  if (state.phase !== "PLAYING") return;

  if (state.seat === "front") {
    if (input.pointerId === e.pointerId && scene3D.pull.active) {
      scene3D.pullToScreen(x, y);
    }
  } else if (scene3D.telescopeOn) {
    if (input.pointerId === e.pointerId) {
      input.moved += Math.abs(x - input.lastX) + Math.abs(y - input.lastY);
      if (e.pointerType !== "mouse") scene3D.aimBy(x - input.lastX, y - input.lastY);
    }
    if (e.pointerType === "mouse") {
      const W = window.innerWidth;
      const H = window.innerHeight;
      scene3D.aimAbsolute((x - W / 2) / (W * 0.38), -(y - H / 2) / (H * 0.38));
    }
  }
  input.lastX = x;
  input.lastY = y;
});

function endPointer(e) {
  if (input.pointerId !== e.pointerId) return;
  input.pointerId = null;
  if (state.phase !== "PLAYING") return;
  if (state.seat === "front") {
    if (scene3D.pull.active && !scene3D.pull.releasing) {
      if (scene3D.pull.tension > 0.18) sound.snapBack();
      scene3D.releasePull();
    }
  } else if (scene3D.telescopeOn && e.type === "pointerup") {
    const dt = performance.now() - input.downT;
    const isTap = input.type === "mouse" ? input.moved < 40 : input.moved < 14 && dt < 380;
    if (isTap) fireGrabber();
  }
}
dom.glCanvas.addEventListener("pointerup", endPointer);
dom.glCanvas.addEventListener("pointercancel", endPointer);
dom.glCanvas.addEventListener("pointerleave", () => {
  input.hoverX = -1;
  input.hoverY = -1;
  scene3D.setHoverStrand(null);
});
dom.glCanvas.addEventListener("lostpointercapture", (e) => {
  if (input.pointerId === e.pointerId) endPointer({ pointerId: e.pointerId, type: "pointercancel" });
});
window.addEventListener("blur", () => {
  if (input.pointerId !== null) endPointer({ pointerId: input.pointerId, type: "pointercancel" });
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && input.pointerId !== null) endPointer({ pointerId: input.pointerId, type: "pointercancel" });
});

// 앞자리 마우스 호버: 매 프레임 가장 가까운 가닥 하이라이트
function updateHover() {
  if (state.phase !== "PLAYING" || state.hiding || eta.open) {
    scene3D.setHoverStrand(null);
    scene3D.ipadHover = false;
    return;
  }
  const overIpad = !scene3D.telescopeOn && input.hoverX >= 0 && scene3D.hitTestIpad(input.hoverX, input.hoverY);
  scene3D.ipadHover = overIpad;
  if (state.seat === "front") {
    if (scene3D.pull.active) {
      dom.glCanvas.style.cursor = "grabbing";
      return;
    }
    const s = input.type === "mouse" && input.hoverX >= 0 && !overIpad ? scene3D.pickStrandScreen(input.hoverX, input.hoverY, 54) : null;
    scene3D.setHoverStrand(s);
    dom.glCanvas.style.cursor = overIpad ? "pointer" : s ? "grab" : "";
  } else {
    scene3D.setHoverStrand(null);
    dom.glCanvas.style.cursor = scene3D.telescopeOn ? "crosshair" : overIpad ? "pointer" : "";
  }
}

// ------------------------------------------------------------ 버튼
dom.enterClassBtn.addEventListener("click", enterClassroom);
dom.retryBtn.addEventListener("click", enterClassroom);
dom.openDexTitleBtn.addEventListener("click", () => openEta("dex"));
dom.endDexBtn.addEventListener("click", () => openEta("dex"));
const onMute = () => {
  sound.unlock();
  sound.toggleMute();
  syncMuteButtons();
  sound.uiTap();
};
dom.muteTitleBtn.addEventListener("click", onMute);
dom.muteHudBtn.addEventListener("click", onMute);
dom.tagFront.addEventListener("click", () => selectSeat("front"));
dom.tagBack.addEventListener("click", () => selectSeat("back"));
for (const [el, k] of [
  [dom.tagFront, "front"],
  [dom.tagBack, "back"],
]) {
  el.addEventListener("pointerenter", () => (scene3D.hoverSeat = k));
  el.addEventListener("pointerleave", () => (scene3D.hoverSeat = null));
}

function toggleScope() {
  if (state.phase !== "PLAYING" || state.seat !== "back") return;
  sound.unlock();
  sound.uiTap();
  if (state.hiding) {
    state.hiding = false;
    scene3D.setHiding(false);
  }
  const on = !scene3D.telescopeOn;
  scene3D.setTelescope(on);
  if (on && !state.everScoped) {
    state.everScoped = true;
    dom.scopeBtn.classList.remove("nudge");
  }
  if (!on) scene3D.abortGrabber();
  updateHud();
}

function toggleHide() {
  if (state.phase !== "PLAYING" || state.seat !== "back") return;
  sound.unlock();
  state.hiding = !state.hiding;
  scene3D.setHiding(state.hiding);
  if (state.hiding) {
    scene3D.abortGrabber();
    sound.sitDown();
  } else sound.uiTap();
  updateHud();
}

dom.scopeBtn.addEventListener("click", toggleScope);
dom.hideBtn.addEventListener("click", toggleHide);
dom.useQuestionBtn.addEventListener("click", useQuestionChance);
dom.earlyNegoBtn.addEventListener("click", () => {
  if (state.phase !== "PLAYING" || state.pulledCount < EARLY_NEGO_MIN) return;
  sound.bellRing();
  const { endingId, gradeOverride } = evaluateNegotiationEnding();
  triggerEnding(endingId, gradeOverride);
});
dom.wigReattachBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  completeWigQte();
});

const SHARE_LABEL = "도전장 보내기";
dom.shareChallengeBtn.addEventListener("click", async () => {
  sound.uiTap();
  const res = state.lastResultData;
  if (!res) return;
  const url = buildChallengeURL({ strands: res.totalPulled, grade: res.grade, time: res.elapsed });
  const ok = await copyTextSafe(url);
  const label = dom.shareChallengeBtn.querySelector("span");
  label.textContent = ok ? "링크 복사됨" : "복사 실패";
  if (!ok) showToast(url, 4000);
  setTimeout(() => (label.textContent = SHARE_LABEL), 2200);
});

dom.savePngBtn.addEventListener("click", async () => {
  sound.uiTap();
  if (!state.lastResultData) return;
  const ok = await downloadReportCardPNG(state.lastResultData);
  const label = dom.savePngBtn.querySelector("span");
  label.textContent = ok ? "저장됨" : "실패";
  setTimeout(() => (label.textContent = "PNG"), 2000);
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && state.phase === "PLAYING" && state.seat === "back") {
    e.preventDefault();
    toggleScope();
  } else if ((e.code === "KeyH" || e.code === "ArrowDown") && state.phase === "PLAYING" && state.seat === "back") {
    e.preventDefault();
    toggleHide();
  } else if (e.code === "Escape" && eta.open) {
    eta.hide();
  } else if (e.code === "Enter" && state.phase === "TITLE") {
    enterClassroom();
  }
});

window.addEventListener("resize", () => scene3D.resize(window.innerWidth, window.innerHeight));

// ------------------------------------------------------------ 교수님 AI (3단 경고)
function tickProfessorAI(dt) {
  if (state.questionTimer > 0) {
    state.questionTimer = Math.max(0, state.questionTimer - dt);
    state.warnStage = "writing";
  }
  if (state.warnStage === "writing") {
    state.chalkTimer -= dt;
    if (state.chalkTimer <= 0) {
      sound.chalkTick();
      state.chalkTimer = (state.prof.id === "hothead" ? 0.16 : 0.24) + rng() * 0.12;
    }
    if (state.prof.id === "crybaby" && state.pulledCount >= 30) {
      state.sobTimer -= dt;
      if (state.sobTimer <= 0) {
        sound.sob();
        scene3D.emitSweat(2, true);
        state.sobTimer = 3.2;
      }
    }
  }
  if (state.questionTimer > 0) return;
  if (state.warnStage === "writing") {
    state.nextTurnTimer -= dt * (state.isSpurt ? 1.55 : 1);
    if (state.nextTurnTimer <= 0) {
      state.warnStage = "pre";
      state.warnTimer = 0.32;
    }
  } else if (state.warnStage === "pre") {
    state.warnTimer -= dt;
    if (state.warnTimer <= 0) {
      state.warnStage = "alert";
      state.warnTimer = state.seat === "front" ? state.prof.warnFront : state.prof.warnBack;
      state.isFakeTurn = rng() < state.prof.fakeChance;
      sound.warnAlert();
    }
  } else if (state.warnStage === "alert") {
    state.warnTimer -= dt;
    if (state.warnTimer <= 0) {
      state.warnStage = "watch";
      const [a, b] = state.prof.watchDur;
      state.warnTimer = state.isFakeTurn ? 0.85 : rngRange(a, b);
      sound.turnAround(state.isFakeTurn);
      if (!state.isFakeTurn) scene3D.addTrauma(0.12);
    }
  } else if (state.warnStage === "watch") {
    state.warnTimer -= dt;
    if (state.goldReactionGrace > 0) state.goldReactionGrace -= dt;
    if (!state.isFakeTurn && state.goldReactionGrace <= 0) {
      const frontCaught = state.seat === "front" && scene3D.pull.active && !scene3D.pull.releasing;
      const backCaught = state.seat === "back" && !state.hiding && (scene3D.telescopeOn || scene3D.grabberActive);
      if (frontCaught || backCaught) {
        triggerCaught();
        return;
      }
    }
    if (state.warnTimer <= 0) {
      state.warnStage = "writing";
      const [a, b] = state.prof.turnInterval;
      state.nextTurnTimer = rngRange(a, b);
      state.isFakeTurn = false;
    }
  }
}

// ------------------------------------------------------------ 메인 루프
let ipadRedraw = 0;
let lastTs = performance.now();

function frame(ts) {
  const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  let timeScale = 1;
  if (state.hitstop > 0) {
    state.hitstop -= dt;
    timeScale = 0.05;
  }
  const gdt = dt * timeScale;

  if (state.phase === "PLAYING") {
    state.elapsed += gdt;
    if (state.comboTimer > 0) state.comboTimer -= dt;
    if (state.elapsed >= SPURT_TIME && !state.spurtAnnounced) {
      state.spurtAnnounced = true;
      state.isSpurt = true;
      sound.overtimeAlert();
      showBanner("스퍼트", "spurt", 1500);
      eta.addPost("종 치기 20분 전 스퍼트!! 시세 폭등ㄷㄷ", "지금 팔면 개이득", { hot: true });
    }
    if (state.elapsed >= OVERTIME_TRIGGER_TIME && !state.overtimeTriggered) {
      state.overtimeTriggered = true;
      if (rng() < OVERTIME_CHANCE) {
        state.duration += OVERTIME_BONUS;
        sound.overtimeAlert();
        showBanner("+10분 연장", "spurt", 1600);
        eta.addPost("아 교수님 연장 수업 실화냐 ㅠㅠ (+10분)", "집에 좀 가자고요…");
      }
    }
    tickProfessorAI(gdt);

    // 앞자리 장력 100% → 뿅!
    const p = scene3D.pull;
    if (state.phase === "PLAYING" && p.active && !p.releasing) {
      const step = Math.floor(p.tension * 8);
      if (step > input.lastStretchStep) sound.stretch(p.tension);
      input.lastStretchStep = step;
      if (p.tension >= 1) {
        const tip = p.tip.clone();
        const s = scene3D.popPull();
        if (s) scene3D.pull.tip.copy(tip);
        input.pointerId = null;
        handleStrandSuccess(s, { via: "hand" });
      }
    }

    if (state.elapsed >= state.duration && state.phase === "PLAYING") {
      sound.bellRing();
      if (state.cash >= TUITION_GOAL && state.pulledCount < 48) triggerEnding("eta_rich");
      else {
        const { endingId, gradeOverride } = evaluateNegotiationEnding();
        triggerEnding(endingId, gradeOverride);
      }
    }
  } else if (state.phase === "WIG_QTE") {
    state.wigQteTimer -= dt;
    const pct = Math.max(0, state.wigQteTimer / WIG_QTE_LIMIT);
    dom.wigArc.style.strokeDashoffset = String(Math.round((1 - pct) * 100));
    if (state.wigQteTimer <= 0) failWigQte();
  }

  state.mirrorStage = mirror.getStageInfo(state.pulledCount, state.prof.id).stage;
  state.ipadUnread = eta.unreadFeed;
  eta.update(gdt, state);
  ipadRedraw += dt;
  if (ipadRedraw >= 0.4 && scene3D.ipad.group.visible) {
    ipadRedraw = 0;
    scene3D.updateIpadTexture(eta.getIpadPreviewSummary(), state.warnStage);
  }
  updateHover();
  sound.setBgmMood({
    phase: state.phase,
    warnStage: state.warnStage,
    isFakeTurn: state.isFakeTurn,
    isSpurt: state.isSpurt,
    etaOpen: eta.open,
    wigOff: state.wigOff,
  });
  scene3D.update(dt, gdt, state);

  if (state.phase === "PLAYING" || state.phase === "WIG_QTE") {
    mirror.update(dt, {
      pulledCount: state.pulledCount,
      profId: state.prof.id,
      warnStage: state.warnStage,
      isFakeTurn: state.isFakeTurn,
      wigOff: state.wigOff,
      questionActive: state.questionTimer > 0,
      time: ts / 1000,
    });
    updateHud();
  }
  updateProjectedUI();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------ 검증 훅
window.__GAME__ = {
  getState: () => ({
    phase: state.phase,
    prof: state.prof.id,
    seat: state.seat,
    elapsed: Number(state.elapsed.toFixed(2)),
    duration: state.duration,
    pulledCount: state.pulledCount,
    totalPulled: state.totalPulled,
    inventory: { ...state.inventory },
    cash: state.cash,
    cashEarned: state.cashEarned,
    warnStage: state.warnStage,
    telescopeOn: scene3D.telescopeOn,
    grabberActive: scene3D.grabberActive,
    hiding: state.hiding,
    etaOpen: eta.open,
    combo: state.combo,
    tension: Number(scene3D.pull.tension.toFixed(2)),
    pulling: scene3D.pull.active && !scene3D.pull.releasing,
    locked: scene3D.locked ? scene3D.locked.grade : null,
    unlockedEndings: [...state.save.unlockedEndings],
    achievements: [...state.save.achievements],
    usedScapegoat: state.usedScapegoat,
    hiddenPerfectCover: state.hiddenPerfectCover,
    audio: sound.ctx ? sound.ctx.state : "none",
    popLoaded: !!sound.popBuf,
    bgmLoaded: !!sound.bgmBuf,
    bgmPlaying: !!sound.bgmSource,
    wigOff: state.wigOff,
    anchors: scene3D.getAnchors(),
  }),
  // 화면에 보이는 가닥 하나의 화면 좌표 (뿌리 x,y / 끝 tx,ty)
  strandScreen: (grade = null) => {
    const list = scene3D.strands.filter((s) => !s.pulled && s.screen.vis && (!grade || s.grade === grade));
    if (!list.length) return null;
    const W = window.innerWidth;
    const H = window.innerHeight;
    list.sort((a, b) => Math.hypot(a.screen.tx - W / 2, a.screen.ty - H / 2) - Math.hypot(b.screen.tx - W / 2, b.screen.ty - H / 2));
    const s = list[0];
    return { x: s.screen.x, y: s.screen.y, tx: s.screen.tx, ty: s.screen.ty, grade: s.grade };
  },
  pluckFirstOfGrade: (grade) => {
    const s = scene3D.strands.find((x) => !x.pulled && x.grade === grade);
    if (!s) return false;
    handleStrandSuccess(s, { via: "test" });
    return true;
  },
  setAim: (x, y) => {
    scene3D.aimAbsolute(x, y);
    return true;
  },
  getMirrorStage: () => mirror.lastStage,
  advanceTime: (sec) => {
    state.elapsed = Math.min(state.duration - 0.1, state.elapsed + sec);
  },
  triggerBellEnd: () => {
    state.elapsed = state.duration;
  },
  forceWarn: (stage) => {
    state.warnStage = stage;
    state.warnTimer = 2;
    state.isFakeTurn = false;
    state.goldReactionGrace = 0;
  },
  calmProfessor: (sec = 30) => {
    state.warnStage = "writing";
    state.nextTurnTimer = sec;
  },
  giveCash: (n) => {
    state.cash += n;
    state.cashEarned += n;
  },
  camInfo: () => {
    const r = scene3D.rig;
    const f = (v) => [v.x, v.y, v.z].map((n) => +n.toFixed(3));
    return { mode: r.mode, pos: f(scene3D.camera.position), base: f(r.basePos), look: f(r.look), fov: +scene3D.camera.fov.toFixed(2), fovBase: r.fovBase, lean: +r.lean.toFixed(3), zoom: +r.zoom.toFixed(3), punch: +r.fovPunch.toFixed(3), ipad: f(scene3D.ipad.group.position), trauma: +scene3D.shake.trauma.toFixed(3) };
  },
  hitIpad: (x, y) => ({ hit: scene3D.hitTestIpad(x, y), el: (document.elementFromPoint(x, y) || {}).id || "" }),
  renderInfo: () => ({ ...scene3D.renderer.info.render, geometries: scene3D.renderer.info.memory.geometries, textures: scene3D.renderer.info.memory.textures }),
};

resetMatchState();
initTitleScreen();
if (document.fonts && document.fonts.ready) {
  document.fonts.ready
    .then(() => {
      scene3D.board.lastKey = "";
      scene3D.board.draw(Math.min(1, scene3D.boardReveal));
    })
    .catch(() => {});
}
requestAnimationFrame(frame);
