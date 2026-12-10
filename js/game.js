// 교수님머리뽑기 v3 메인 컨트롤러: 앞자리 전용 · 10초 카운트다운 · 얼굴 들이대기 · 수업 후 정산 및 누적 통장
import {
  EARLY_NEGO_MIN,
  ENDINGS,
  GAME_DURATION,
  HAIR_GRADES,
  OVERTIME_BONUS,
  OVERTIME_CHANCE,
  OVERTIME_TRIGGER_TIME,
  PROFESSORS,
  PROF_LINES,
  SHOP_ITEMS,
  SPURT_TIME,
  SUSPICION,
  TARGET_STRANDS,
  WIG_QTE_LIMIT,
} from "./constants.js";
import { SoundEngine } from "./audio.js";
import {
  buildChallengeURL,
  copyTextSafe,
  downloadReportCardPNG,
  loadSave,
  parseChallengeFromURL,
  recordResult,
  saveWalletAndItems,
  unlockAchievement,
} from "./storage.js";
import { ExpressionMirror } from "./mirror.js";
import { EverytimeApp } from "./everytime.js";
import { ClassroomScene } from "./scene.js";
import { lerp, rng, rngRange } from "./util.js";

const $ = (id) => document.getElementById(id);
const dom = {
  app: $("app"),
  glCanvas: $("glCanvas"),
  edge: $("edge"),
  popups: $("popups"),
  gauge: $("gauge"),
  gaugeArc: $("gaugeArc"),
  frontTarget: $("frontTarget"),
  challengeBanner: $("challengeBanner"),
  titleScreen: $("titleScreen"),
  enterClassBtn: $("enterClassBtn"),
  openShopTitleBtn: $("openShopTitleBtn"),
  openDexTitleBtn: $("openDexTitleBtn"),
  titleDexCount: $("titleDexCount"),
  muteTitleBtn: $("muteTitleBtn"),
  playHud: $("playHud"),
  clockChip: $("clockChip"),
  clockArc: $("clockArc"),
  hudClock: $("hudClock"),
  hudRem: $("hudRem"),
  strandChip: $("strandChip"),
  hudStrands: $("hudStrands"),
  cashChip: $("cashChip"),
  hudCash: $("hudCash"),
  mirrorCanvas: $("mirrorCanvas"),
  profPill: $("profPill"),
  muteHudBtn: $("muteHudBtn"),
  finalCountdown: $("finalCountdown"),
  useQuestionBtn: $("useQuestionBtn"),
  badgeScapegoat: $("badgeScapegoat"),
  badgeTweezers: $("badgeTweezers"),
  earlyNegoBtn: $("earlyNegoBtn"),
  banner: $("banner"),
  finishOverlay: $("finishOverlay"),
  finishTitle: $("finishTitle"),
  finishSub: $("finishSub"),
  wigQteOverlay: $("wigQteOverlay"),
  wigReattachBtn: $("wigReattachBtn"),
  wigArc: $("wigArc"),
  etaBackdrop: $("etaBackdrop"),
  etaCloseBtn: $("etaCloseBtn"),
  etaRoomTitle: $("etaRoomTitle"),
  etaCashBadge: $("etaCashBadge"),
  etaWarnBanner: $("etaWarnBanner"),
  etaTabsEl: $("etaTabs"),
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
  endShopBtn: $("endShopBtn"),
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

function showRuntimeError(msg) {
  dom.errBox.classList.remove("hidden");
  dom.errBox.textContent = (dom.errBox.textContent ? dom.errBox.textContent + "\n" : "") + msg;
}
window.addEventListener("error", (e) => showRuntimeError(`오류: ${e.message} (${(e.filename || "").split("/").pop()}:${e.lineno})`));
window.addEventListener("unhandledrejection", (e) => showRuntimeError(`비동기 오류: ${e.reason?.message || e.reason}`));

const sound = new SoundEngine();
const scene3D = new ClassroomScene(dom.glCanvas, dom.popups);
const mirror = new ExpressionMirror(dom.mirrorCanvas);

const initialSave = loadSave();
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
  wallet: initialSave.wallet || 0,
  cashEarned: 0,
  soldThisRound: false,
  tweezersConsumed: false,
  items: { ...initialSave.ownedItems },
  hasTweezers: (initialSave.ownedItems?.tweezers || 0) > 0,
  usedScapegoat: false,
  hiddenPerfectCover: false,
  wigOff: false,
  wigQteTimer: 0,
  warnStage: "writing",
  warnTimer: 0,
  nextTurnTimer: 3.5,
  isFakeTurn: false,
  isLunge: false,
  isLungeForced: false,
  isFeint: false,
  lungeCooldown: 6,
  clutchPending: false,
  lastPluckT: -9,
  suspicion: 0,
  hesitateTime: 0,
  hesitateWarned: false,
  justPluckedTimer: 0,
  calmLockTimer: 0,
  questionTimer: 0,
  chalkTimer: 0,
  sobTimer: 0,
  milestones: new Set(),
  goldReactionGrace: 0,
  lastCountdownSec: 0,
  finishVariant: "",
  lastResultData: null,
  combo: 0,
  comboTimer: 0,
  hitstop: 0,
  mirrorStage: 1,
  ipadUnread: 0,
  everPulled: false,
  save: initialSave,
  challenge: parseChallengeFromURL(),
};

const eta = new EverytimeApp(
  {
    backdrop: dom.etaBackdrop,
    closeBtn: dom.etaCloseBtn,
    roomTitle: dom.etaRoomTitle,
    cashBadge: dom.etaCashBadge,
    warnBanner: dom.etaWarnBanner,
    tabsEl: dom.etaTabsEl,
    body: dom.etaBody,
    tabs: dom.etaTabs,
  },
  {
    onTapSound: () => sound.uiTap(),
    onSellAll: (prices) => sellAllSettlement(prices),
    onNegotiate: () => {
      sound.bellRing();
      const { endingId, gradeOverride } = evaluateNegotiationEnding();
      triggerEnding(endingId, gradeOverride);
    },
    onBuyItem: (id) => buyItem(id),
    onTriggerEtaRich: () => triggerEnding("eta_rich"),
    onNextClass: () => enterClassroom(),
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

let finishTimer = null;
function showFinishBanner(title, sub, variant, ms, onDone) {
  clearTimeout(finishTimer);
  state.phase = "FINISH_BANNER";
  state.finishVariant = variant;
  input.pointerId = null;
  scene3D.cancelPullImmediate();
  eta.hide();
  dom.finalCountdown.classList.add("hidden");
  dom.gauge.classList.add("hidden");
  dom.frontTarget.classList.add("hidden");
  dom.finishTitle.textContent = title;
  dom.finishSub.textContent = sub;
  dom.finishOverlay.className = `finish-overlay ${variant}`;
  dom.finishOverlay.classList.remove("hidden");
  finishTimer = setTimeout(() => {
    dom.finishOverlay.classList.add("hidden");
    onDone();
  }, ms);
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

function pickProfLine(category) {
  const profList = PROF_LINES[state.prof.id]?.[category] || [];
  const commonList = PROF_LINES.common?.[category] || [];
  const pool = profList.length ? [...profList, ...commonList] : commonList;
  if (!pool.length) return "";
  return pool[Math.floor(rng() * pool.length)];
}

// ------------------------------------------------------------ 매치
function pickRandomProf() {
  const forced = new URLSearchParams(location.search).get("prof");
  if (forced && PROFESSORS[forced]) return PROFESSORS[forced];
  const keys = Object.keys(PROFESSORS);
  return PROFESSORS[keys[Math.floor(rng() * keys.length)]];
}

function resetMatchState() {
  const save = loadSave();
  const owned = save.ownedItems || { scapegoat: 0, question: 0, tweezers: 0 };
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
    wallet: save.wallet || 0,
    cashEarned: 0,
    soldThisRound: false,
    tweezersConsumed: false,
    items: {
      scapegoat: owned.scapegoat || 0,
      question: owned.question || 0,
      tweezers: owned.tweezers || 0,
    },
    hasTweezers: (owned.tweezers || 0) > 0,
    usedScapegoat: false,
    hiddenPerfectCover: false,
    wigOff: false,
    wigQteTimer: 0,
    warnStage: "writing",
    warnTimer: 0,
    nextTurnTimer: 2.6 + rng() * 1.2,
    isFakeTurn: false,
    isLunge: false,
    isLungeForced: false,
    isFeint: false,
    lungeCooldown: 6,
    clutchPending: false,
    lastPluckT: -9,
    suspicion: 0,
    hesitateTime: 0,
    hesitateWarned: false,
    justPluckedTimer: 0,
    calmLockTimer: 0,
    questionTimer: 0,
    chalkTimer: 0,
    sobTimer: 0,
    goldReactionGrace: 0,
    lastCountdownSec: 0,
    combo: 0,
    comboTimer: 0,
    hitstop: 0,
    mirrorStage: 1,
    save,
  });
  state.milestones.clear();
  input.pointerId = null;
  clearTimeout(finishTimer);
  dom.finishOverlay.classList.add("hidden");
  dom.finalCountdown.classList.add("hidden");
  eta.reset(state.prof);
  scene3D.resetForMatch(state.prof);
  hudCache = {};
}

function initTitleScreen() {
  state.phase = "TITLE";
  state.save = loadSave();
  state.wallet = state.save.wallet || 0;
  state.items = { ...state.save.ownedItems };
  dom.titleDexCount.textContent = `${state.save.unlockedEndings.length}/8`;
  dom.titleScreen.classList.remove("hidden");
  dom.playHud.classList.add("hidden");
  dom.endingScreen.classList.add("hidden");
  dom.finishOverlay.classList.add("hidden");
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
    enterFrontSeatPlay();
  }, 1350);
}

function enterFrontSeatPlay() {
  state.seat = "front";
  state.phase = "PLAYING";
  scene3D.sitAt("front");
  sound.sitDown();
  scene3D.addTrauma(0.18);
  dom.playHud.classList.remove("hidden");
  dom.app.classList.toggle("hint-drag", !state.everPulled);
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
  // 75초 타이머: 남은 초를 그대로 보여 주고, 고리도 줄어든다
  const rem = Math.max(0, state.duration - state.elapsed);
  const remInt = Math.max(0, Math.ceil(rem - 1e-6));
  setText(dom.hudClock, "clock", `${remInt}초`);
  setClass(dom.hudRem, "hudrem", "hidden", true);

  const prog = Math.min(1, state.elapsed / state.duration);
  const off = String(Math.round(prog * 1000) / 10);
  if (hudCache.arc !== off) {
    hudCache.arc = off;
    dom.clockArc.style.strokeDashoffset = off;
  }
  setClass(dom.clockChip, "clock", "spurt", state.isSpurt);
  setText(dom.hudStrands, "strands", String(state.pulledCount));
  setText(dom.hudCash, "cash", formatCash(state.wallet));
  setText(dom.profPill, "profPill", PROF_PILL_TEXT[state.prof.id] || "");
  setClass(dom.profPill, "profPill", "wig", state.prof.id === "wig");
  setClass(dom.earlyNegoBtn, "nego", "hidden", !(state.pulledCount >= EARLY_NEGO_MIN && state.phase === "PLAYING"));
  setClass(dom.useQuestionBtn, "q", "hidden", state.items.question <= 0);
  setClass(dom.badgeScapegoat, "goat", "hidden", state.items.scapegoat <= 0);
  setClass(dom.badgeTweezers, "tw", "hidden", !state.hasTweezers);

  const ws = state.phase === "PLAYING" ? state.warnStage : "writing";
  const isWatch = ws === "watch" && !state.isFakeTurn;
  setClass(dom.edge, "edge", "alert", ws === "alert");
  setClass(dom.edge, "edge", "watch", isWatch);
  setClass(dom.edge, "edge", "lunge", isWatch && state.isLunge);
  setClass(dom.edge, "edge", "safe", state.questionTimer > 0);
  setClass(dom.edge, "edge", "countdown", ws === "writing" && state.questionTimer <= 0 && rem <= 10.0 && rem > 0);
  setClass(dom.edge, "edge", "spurt", ws === "writing" && state.questionTimer <= 0 && rem > 10.0 && state.isSpurt);

  eta.setWarning(ws === "watch" && state.isFakeTurn ? "writing" : ws);
  if (eta.open) setText(dom.etaCashBadge, "etacash", `통장 ₩${state.wallet.toLocaleString("ko-KR")}`);
}

const _pos = (el, x, y) => {
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
};
function updateProjectedUI() {
  const a = scene3D.getAnchors();
  const p = scene3D.pull;
  if (state.phase === "PLAYING" && p.active && !p.releasing && a.pullRoot) {
    dom.gauge.classList.remove("hidden");
    _pos(dom.gauge, a.pullRoot.x, a.pullRoot.y);
    const prog = p.tension < 0.55 ? p.tension * 0.12 : Math.max(0.066, p.progress);
    dom.gaugeArc.style.strokeDashoffset = String(100 - Math.round(prog * 100));
    dom.gauge.setAttribute("class", `gauge g-${p.strand.grade}${p.progress > 0.7 ? " hot" : ""}${p.tension >= 0.55 ? " live" : ""}`);
  } else if (!dom.gauge.classList.contains("hidden")) {
    dom.gauge.classList.add("hidden");
  }
  if (state.phase === "PLAYING" && !scene3D.pull.active && !eta.open && a.hover) {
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

  scene3D.completeStrand(strand, via === "hand" ? scene3D.pull.tip : null, true);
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
  const quick = state.elapsed - state.lastPluckT < 1.0;
  state.lastPluckT = state.elapsed;
  state.suspicion = Math.min(100, state.suspicion + (SUSPICION.pluck[strand.grade] || 9) + (quick ? SUSPICION.comboExtra : 0));
  state.justPluckedTimer = 0.22;

  const gold = strand.grade === "gold";
  hitstop(gold ? 70 : strand.grade === "gray" ? 48 : 40);
  scene3D.addTrauma(gold ? 0.45 : 0.2);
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
    // 황금은 뽑는 순간 100% 돌아본다 (얼굴 들이대기). 손은 이미 빠졌으니 버티면 산다
    eta.addPost("방금 301호 교수님 정수리에서 황금빛 번쩍인 거 뭐임??", "누가 SSR 뽑아간 듯ㅋㅋ", { hot: true });
    state.goldReactionGrace = 0.0;
    if (state.warnStage !== "watch") {
      state.warnTimer = state.warnStage === "alert" ? Math.min(state.warnTimer, 0.5) : 0.5;
      state.warnStage = "alert";
      sound.warnAlert();
    }
    state.isFakeTurn = false;
    state.isLungeForced = true;
    scene3D.showProfSpeech(pickProfLine("gold"), { bg: "#fef3c7", fg: "#92400e", dur: 1.4 });
  } else if (state.warnStage === "pre" || state.warnStage === "alert") {
    // 돌아보기 직전에 뽑음: 0.22초 안에 고개가 돌아오면 걸리고, 아니면 아슬아슬 세이프
    state.clutchPending = true;
  } else if (
    (state.prof.id === "crybaby" && (state.pulledCount === 20 || state.pulledCount >= 30)) ||
    rng() < 0.28
  ) {
    scene3D.showProfSpeech(pickProfLine("pluck"), { bg: "#ffffff", fg: "#14161c", dur: 1.35 });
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
    sound.bellRing();
    showFinishBanner("🎓 50가닥 완주!!", "교수님이 정교한 손재주에 반했습니다...", "complete", 1350, () => triggerEnding("grad_kidnap"));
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

function startCaughtCinematic(endingId) {
  state.phase = "CAUGHT_CINEMATIC";
  dom.gauge.classList.add("hidden");
  dom.frontTarget.classList.add("hidden");
  dom.edge.className = "edge watch";
  eta.hide();
  scene3D.playCaught(endingId);
  hitstop(100);
  scene3D.addTrauma(0.7);
  scene3D.punchFov(8);
  if (endingId === "window_throw") sound.windowThrow();
  else if (endingId === "cry_cancel") sound.sob();
  else sound.turnAround(false);
  setTimeout(() => triggerEnding(endingId), 1550);
}

function triggerCaught(forcedEndingId = null) {
  if (state.phase !== "PLAYING" && state.phase !== "WIG_QTE") return;
  input.pointerId = null;
  if (forcedEndingId !== "wig_suspend" && state.items.scapegoat > 0) {
    state.items.scapegoat -= 1;
    state.save = saveWalletAndItems(state.wallet, state.items);
    state.usedScapegoat = true;
    state.warnStage = "writing";
    state.isLunge = false;
    state.isLungeForced = false;
    state.clutchPending = false;
    state.suspicion = 0;
    state.nextTurnTimer = 3.6;
    scene3D.cancelPullImmediate();
    scene3D.playCaught("scapegoat");
    sound.turnAround(false);
    scene3D.addTrauma(0.3);
    showBanner("희생양 방어!", "rose", 1600);
    eta.addPost("방금 301호 나한테 뒤집어씌운 XX 당장 나와라 ㅡㅡ", "억울해 미치겠네 진짜", { hot: true });
    updateHud();
    return;
  }
  const endingId = forcedEndingId || state.prof.caughtEnding;
  hitstop(90);
  sound.turnAround(false);
  showFinishBanner("🚨 딱 걸렸다!!", "교수님과 눈이 마주쳤습니다…", "caught", 550, () => startCaughtCinematic(endingId));
}

function consumeLectureTweezers() {
  if (state.tweezersConsumed) return;
  state.tweezersConsumed = true;
  if (state.items.tweezers > 0) {
    state.items.tweezers = 0;
    state.hasTweezers = false;
    state.save = saveWalletAndItems(state.wallet, state.items);
  }
}

function openSettlement() {
  state.phase = "SETTLEMENT";
  consumeLectureTweezers();
  scene3D.cancelPullImmediate();
  scene3D.hideProfSpeech();
  dom.playHud.classList.add("hidden");
  dom.wigQteOverlay.classList.add("hidden");
  dom.finalCountdown.classList.add("hidden");
  dom.edge.className = "edge";
  dom.app.classList.remove("hint-drag");
  state.save = loadSave();
  eta.show(state, "settlement");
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
  if (state.phase === "ENDING" && state.lastResultData?.endingId === endingId) return;
  state.phase = "ENDING";
  consumeLectureTweezers();
  eta.hide();
  scene3D.cancelPullImmediate();
  dom.finishOverlay.classList.add("hidden");
  dom.wigQteOverlay.classList.add("hidden");
  dom.finalCountdown.classList.add("hidden");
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
    totalCash: state.wallet,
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
    wallet: state.wallet,
    bestStrands: save.bestStrands,
    unlockedCount: save.unlockedEndings.length,
    profName: state.prof.name,
    seatLabel: "앞자리",
    usedScapegoat: state.usedScapegoat,
    hiddenPerfectCover: state.hiddenPerfectCover,
    challengeSummary,
  };

  {
    // "양심의 가책 (D0·휴강)" → 큰 제목 + 작은 둘째 줄 (한 단어가 줄 끝에서 쪼개지지 않게)
    const m = /^(.*?)\s*\((.+)\)\s*$/.exec(meta.title);
    dom.endTitle.textContent = m ? m[1] : meta.title;
    if (m) {
      const sub = document.createElement("small");
      sub.className = "report-title-sub";
      sub.textContent = m[2];
      dom.endTitle.appendChild(sub);
    }
  }
  dom.endStamp.textContent = finalGrade;
  dom.endStamp.style.setProperty("--stamp", meta.stampColor);
  dom.endStamp.classList.toggle("long", finalGrade.length >= 3);
  dom.endStamp.classList.toggle("zero", /0/.test(finalGrade)); // D0의 0이 알파벳 o처럼 안 보이게
  dom.endQuote.textContent = quote;
  dom.endStrands.textContent = String(state.totalPulled);
  dom.endTime.textContent = `${state.elapsed.toFixed(1)}s`;
  dom.endCash.textContent = formatCash(state.wallet);
  dom.endBest.textContent = String(save.bestStrands);
  dom.endDexCount.textContent = `${save.unlockedEndings.length}/8`;
  dom.endProfMeta.textContent = `${state.prof.name} · 앞자리`;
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

// ------------------------------------------------------------ 에타 정산 · 누적 통장 경제
function sellAllSettlement(prices) {
  let total = 0;
  for (const g of ["normal", "gray", "gold"]) {
    const cnt = state.inventory[g] || 0;
    if (cnt > 0) total += cnt * (prices[g] || 0);
  }
  if (total <= 0) return 0;
  state.inventory = { normal: 0, gray: 0, gold: 0 };
  state.pulledCount = 0;
  state.soldThisRound = true;
  state.wallet += total;
  state.cashEarned += total;
  state.save = saveWalletAndItems(state.wallet, state.items, total);
  sound.coinSell();
  updateHud();
  return total;
}

function buyItem(id) {
  const allowed = state.phase === "TITLE" || state.phase === "SETTLEMENT" || state.phase === "ENDING";
  const item = SHOP_ITEMS.find((i) => i.id === id);
  if (!allowed || !item || state.wallet < item.price || state.items[id] > 0) return false;
  state.wallet -= item.price;
  state.items[id] = 1;
  if (id === "tweezers") state.hasTweezers = true;
  state.save = saveWalletAndItems(state.wallet, state.items);
  sound.buyItem();
  updateHud();
  return true;
}

function useQuestionChance() {
  if (state.items.question <= 0 || state.phase !== "PLAYING") return;
  sound.unlock();
  state.items.question -= 1;
  state.save = saveWalletAndItems(state.wallet, state.items);
  state.questionTimer = 3.5;
  state.warnStage = "writing";
  state.warnTimer = 0;
  state.isFakeTurn = false;
  state.isLunge = false;
  state.isLungeForced = false;
  sound.buyItem();
  showBanner("질문 찬스 3.5s", "safe", 1400);
  scene3D.showProfSpeech(pickProfLine("question"), { bg: "#dcfce7", fg: "#14532d", dur: 2.0 });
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
  state.wallet = state.save.wallet || 0;
  state.items = { ...state.save.ownedItems };
  eta.show(state, tab);
}

dom.glCanvas.addEventListener("pointerdown", (e) => {
  sound.unlock();
  input.type = e.pointerType || "mouse";
  input.downX = input.lastX = e.clientX;
  input.downY = input.lastY = e.clientY;
  input.downT = performance.now();
  input.moved = 0;

  if (state.phase === "WIG_QTE") {
    completeWigQte();
    return;
  }
  if (state.phase !== "PLAYING") return;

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
  if (state.phase !== "PLAYING") return;

  if (input.pointerId === e.pointerId && scene3D.pull.active) {
    scene3D.pullToScreen(x, y);
  }
  input.lastX = x;
  input.lastY = y;
});

function endPointer(e) {
  if (input.pointerId !== e.pointerId) return;
  input.pointerId = null;
  if (state.phase !== "PLAYING") return;
  if (scene3D.pull.active && !scene3D.pull.releasing) {
    const prevT = scene3D.pull.tension;
    const prevP = scene3D.pull.progress;
    const isPin = scene3D.pull.strand?.grade === "pin";
    if (prevT > 0.18) sound.snapBack();
    scene3D.releasePull();
    // 덜 뽑고 놓으면 고무줄이 튕겨서 교수님이 움찔 (의심↑)
    if (prevT > 0.3 && !isPin) {
      state.suspicion = Math.min(100, state.suspicion + SUSPICION.snapBase + prevP * SUSPICION.snapByProgress);
      if (prevP > 0.5 && state.warnStage === "writing") {
        scene3D.showProfSpeech(rng() < 0.5 ? "아얏?!" : "…응?", { bg: "#ffffff", fg: "#14161c", dur: 0.9 });
      }
    }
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

function updateHover() {
  if (state.phase !== "PLAYING" || eta.open) {
    scene3D.setHoverStrand(null);
    return;
  }
  if (scene3D.pull.active) {
    dom.glCanvas.style.cursor = "grabbing";
    return;
  }
  const s = input.type === "mouse" && input.hoverX >= 0 ? scene3D.pickStrandScreen(input.hoverX, input.hoverY, 54) : null;
  scene3D.setHoverStrand(s);
  dom.glCanvas.style.cursor = s ? "grab" : "";
}

// ------------------------------------------------------------ 버튼
dom.enterClassBtn.addEventListener("click", enterClassroom);
dom.retryBtn.addEventListener("click", enterClassroom);
dom.openShopTitleBtn.addEventListener("click", () => openEta("shop"));
dom.openDexTitleBtn.addEventListener("click", () => openEta("dex"));
dom.endShopBtn.addEventListener("click", () => openEta("shop"));
dom.endDexBtn.addEventListener("click", () => openEta("dex"));
const onMute = () => {
  sound.unlock();
  sound.toggleMute();
  syncMuteButtons();
  sound.uiTap();
};
dom.muteTitleBtn.addEventListener("click", onMute);
dom.muteHudBtn.addEventListener("click", onMute);
dom.useQuestionBtn.addEventListener("click", useQuestionChance);
dom.earlyNegoBtn.addEventListener("click", () => {
  if (state.phase !== "PLAYING" || state.pulledCount < EARLY_NEGO_MIN) return;
  sound.bellRing();
  const { endingId, gradeOverride } = evaluateNegotiationEnding();
  showFinishBanner("🤝 성적 협상 요청!!", "모은 가닥으로 교수님과 협상에 들어갑니다", "nego", 950, () => triggerEnding(endingId, gradeOverride));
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
  if (e.code === "Escape" && eta.open && state.phase !== "SETTLEMENT") {
    eta.hide();
  } else if (e.code === "Enter" && state.phase === "TITLE") {
    enterClassroom();
  }
});

window.addEventListener("resize", () => scene3D.resize(window.innerWidth, window.innerHeight));

// ------------------------------------------------------------ 교수님 AI (긴장감 · 의심도 · 들이대기)
function startAlert(dur, { forceLunge = false } = {}) {
  state.warnStage = "alert";
  state.warnTimer = dur;
  state.isFakeTurn = forceLunge || state.isLungeForced ? false : rng() < state.prof.fakeChance;
  if (forceLunge) state.isLungeForced = true;
  sound.warnAlert();
  if (rng() < 0.6 || forceLunge) {
    scene3D.showProfSpeech(pickProfLine("alert"), { bg: "#fff3cd", fg: "#14161c", dur: 1.1 });
  }
}

function tickProfessorAI(dt) {
  if (state.questionTimer > 0) {
    state.questionTimer = Math.max(0, state.questionTimer - dt);
    state.warnStage = "writing";
  }
  if (state.lungeCooldown > 0) state.lungeCooldown -= dt;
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
    // 의심이 꽉 차면 예고 없이(분필 멈춤 생략) 바로 돌아본다
    if (state.suspicion >= SUSPICION.burstAt && state.calmLockTimer <= 0) {
      state.suspicion = 85;
      state.lungeCooldown = 0;
      startAlert(0.3, { forceLunge: true });
      return;
    }
    // 의심이 높을수록, 수업 후반일수록 더 자주 돌아본다
    const late = lerp(0.9, 1.2, Math.min(1, state.elapsed / GAME_DURATION));
    const pace = (state.isSpurt ? 1.45 : 1) * late * (1 + state.suspicion / 75);
    state.nextTurnTimer -= dt * pace;
    if (state.nextTurnTimer <= 0) {
      state.warnStage = "pre";
      state.warnTimer = rngRange(0.18, 0.32);
      state.isFeint = !state.isLungeForced && rng() < (state.prof.feintChance || 0);
    }
  } else if (state.warnStage === "pre") {
    // 분필 소리가 멈춘 순간. 가끔은 그냥 다시 쓴다 (페인트)
    state.warnTimer -= dt;
    if (state.warnTimer <= 0) {
      if (state.isFeint) {
        state.isFeint = false;
        state.warnStage = "writing";
        state.nextTurnTimer = rngRange(0.7, 1.6);
        if (rng() < 0.5) scene3D.showProfSpeech(pickProfLine("feint"), { bg: "#ffffff", fg: "#14161c", dur: 0.9 });
      } else {
        const base = state.isSpurt ? state.prof.warnFrontSpurt : state.prof.warnFront;
        startAlert(base * rngRange(0.85, 1.15));
      }
    }
  } else if (state.warnStage === "alert") {
    state.warnTimer -= dt;
    if (state.warnTimer <= 0) {
      state.warnStage = "watch";
      const [a, b] = state.prof.watchDur;
      // 얼굴 들이대기는 '벌을 받을 때'만: 황금을 뽑았거나 의심이 ?! 단계일 때 (쿨다운)
      const earned = state.isLungeForced || (state.suspicion >= SUSPICION.lungeAt && state.lungeCooldown <= 0);
      state.isLunge = !state.isFakeTurn && earned;
      state.isLungeForced = false;
      state.warnTimer = state.isFakeTurn ? 0.85 : state.isLunge ? rngRange(b, b + 0.5) : rngRange(a, b);
      if (state.isLunge) state.lungeCooldown = SUSPICION.lungeCooldown;
      sound.turnAround(state.isFakeTurn);
      if (state.isFakeTurn) {
        scene3D.showProfSpeech(pickProfLine("fake"), { bg: "#ffffff", fg: "#14161c", dur: 1.1 });
      } else if (state.isLunge) {
        sound.lungeSting();
        hitstop(60);
        scene3D.rig.fovPunch = -6;
        scene3D.addTrauma(0.42);
        scene3D.showProfSpeech(pickProfLine("lunge"), { bg: "#fee2e2", fg: "#991b1b", dur: 1.8 });
      } else {
        scene3D.addTrauma(0.12);
        if (rng() < 0.55) scene3D.showProfSpeech(pickProfLine("watch"), { bg: "#ffffff", fg: "#14161c", dur: 1.3 });
      }
    }
  } else if (state.warnStage === "watch") {
    state.warnTimer -= dt;
    if (state.goldReactionGrace > 0) state.goldReactionGrace -= dt;
    if (!state.isFakeTurn) sound.heartbeat(state.isLunge ? 0.95 : 0.65);
    if (!state.isFakeTurn && state.goldReactionGrace <= 0) {
      const handExposed = scene3D.pull.active && (!scene3D.pull.releasing || scene3D.pull.releaseT < 0.22);
      if (handExposed || state.justPluckedTimer > 0) {
        triggerCaught();
        return;
      }
      if (state.clutchPending) {
        // 돌아보기 직전에 뽑고 무사히 손을 뺐다
        state.clutchPending = false;
        sound.comboTick(4);
        const hp = scene3D.prof.head.getWorldPosition(new scene3D.camera.position.constructor());
        scene3D.popups.spawn(hp, "아슬아슬 세이프!", "safe big");
      }
      state.suspicion = Math.max(0, state.suspicion - SUSPICION.decayWatch * dt);
    }
    if (state.warnTimer <= 0) {
      const survivedLunge = state.isLunge && !state.isFakeTurn;
      state.warnStage = "writing";
      state.clutchPending = false;
      const [a, b] = state.prof.turnInterval;
      state.nextTurnTimer = rngRange(a, b);
      state.isFakeTurn = false;
      state.isLunge = false;
      if (survivedLunge) {
        state.suspicion = Math.min(state.suspicion, 20);
        scene3D.showProfSpeech(pickProfLine("survive"), { bg: "#ffffff", fg: "#14161c", dur: 1.4 });
        const hp = scene3D.prof.head.getWorldPosition(new scene3D.camera.position.constructor());
        scene3D.popups.spawn(hp, "휴… 살았다!", "safe");
      }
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
    if (state.justPluckedTimer > 0) state.justPluckedTimer = Math.max(0, state.justPluckedTimer - gdt);
    if (state.calmLockTimer > 0) state.calmLockTimer = Math.max(0, state.calmLockTimer - gdt);

    // 의심도: 어정쩡하게 잡고만 있으면(덜 당긴 채 0.6초+) 쌓이고, 손 떼고 있으면 식는다
    const pl = scene3D.pull;
    const holding = pl.active && !pl.releasing && pl.strand?.grade !== "pin";
    if (holding && pl.tension > 0.12 && pl.tension < 0.55) {
      state.hesitateTime += gdt;
      if (state.hesitateTime >= 0.6) {
        if (!state.hesitateWarned) {
          state.hesitateWarned = true;
          scene3D.profAnim.headJerk = 0.7;
          scene3D.showProfSpeech("…어? 누가 손대나?", { bg: "#fef3c7", fg: "#14161c", dur: 1.2 });
        }
        state.suspicion = Math.min(100, state.suspicion + SUSPICION.hesitatePerSec * gdt);
      }
    } else {
      state.hesitateTime = 0;
      if (!holding) state.hesitateWarned = false;
      if (state.warnStage === "writing") {
        const decay = holding ? SUSPICION.decayPulling : SUSPICION.decayWriting;
        state.suspicion = Math.max(0, state.suspicion - decay * gdt);
      }
    }

    if (state.elapsed >= SPURT_TIME && !state.spurtAnnounced) {
      state.spurtAnnounced = true;
      state.isSpurt = true;
      sound.overtimeAlert();
      showBanner("🔥 막판 20초!! 스퍼트!", "spurt", 1500);
      scene3D.showProfSpeech(pickProfLine("spurt"), { bg: "#fee2e2", fg: "#991b1b", dur: 1.5 });
      eta.addPost("종 치기 20분 전 스퍼트!! 교수님 판서 속도 미쳤음ㄷㄷ", "마지막 기회다!", { hot: true });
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

    // 마지막 10초 카운트다운
    const rem = Math.max(0, state.duration - state.elapsed);
    if (rem <= 10.0 && rem > 0) {
      const sec = Math.max(1, Math.min(10, Math.ceil(rem)));
      if (sec !== state.lastCountdownSec) {
        state.lastCountdownSec = sec;
        dom.finalCountdown.textContent = String(sec);
        dom.finalCountdown.classList.remove("hidden", "pop");
        dom.finalCountdown.classList.toggle("urgent", sec <= 3);
        void dom.finalCountdown.offsetWidth;
        dom.finalCountdown.classList.add("pop");
        sound.clockTick(sec);
        sound.heartbeat(sec <= 3 ? 1.05 : 0.72);
        scene3D.addTrauma(sec <= 3 ? 0.14 : 0.06);
        scene3D.kickWallClock(sec <= 3 ? 1.0 : 0.65);
      }
    } else if (!dom.finalCountdown.classList.contains("hidden")) {
      dom.finalCountdown.classList.add("hidden");
    }

    tickProfessorAI(gdt);

    // 앞자리 장력 100% → 뿅!
    const p = scene3D.pull;
    if (state.phase === "PLAYING" && p.active && !p.releasing) {
      const step = p.tension < 0.55 ? Math.floor(p.tension * 4) : 3 + Math.floor(p.progress * 6);
      if (step > input.lastStretchStep) sound.stretch(p.tension < 0.55 ? p.tension * 0.5 : 0.35 + p.progress * 0.65);
      input.lastStretchStep = step;
      if (p.progress > 0.4) sound.heartbeat(0.5 + p.progress * 0.5);
      if (p.progress >= 1) {
        const tip = p.tip.clone();
        const s = scene3D.popPull();
        if (s) scene3D.pull.tip.copy(tip);
        input.pointerId = null;
        handleStrandSuccess(s, { via: "hand" });
      }
    }

    if (state.elapsed >= state.duration && state.phase === "PLAYING") {
      sound.bellRing();
      hitstop(110);
      showFinishBanner("🔔 수업 종료!!", `수확한 ${state.pulledCount}가닥 정산으로 이동합니다`, "bell", 1350, openSettlement);
    }
  } else if (state.phase === "WIG_QTE") {
    state.wigQteTimer -= dt;
    const pct = Math.max(0, state.wigQteTimer / WIG_QTE_LIMIT);
    dom.wigArc.style.strokeDashoffset = String(Math.round((1 - pct) * 100));
    if (state.wigQteTimer <= 0) failWigQte();
  }

  state.mirrorStage = mirror.getStageInfo(state.pulledCount, state.prof.id).stage;
  state.ipadUnread = eta.unreadFeed;
  ipadRedraw += dt;
  if (ipadRedraw >= 0.6 && scene3D.ipad.group.visible) {
    ipadRedraw = 0;
    scene3D.updateIpadTexture(eta.getIpadPreviewSummary(), state.warnStage);
  }
  updateHover();
  sound.setBgmMood({
    phase: state.phase,
    warnStage: state.warnStage,
    isFakeTurn: state.isFakeTurn,
    isSpurt: state.isSpurt,
    remaining: Math.max(0, state.duration - state.elapsed),
    isLunge: state.phase === "PLAYING" && state.warnStage === "watch" && state.isLunge && !state.isFakeTurn,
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
    remaining: Number(Math.max(0, state.duration - state.elapsed).toFixed(2)),
    pulledCount: state.pulledCount,
    totalPulled: state.totalPulled,
    inventory: { ...state.inventory },
    wallet: state.wallet,
    cashEarned: state.cashEarned,
    items: { ...state.items },
    hasTweezers: state.hasTweezers,
    warnStage: state.warnStage,
    isLunge: state.isLunge,
    suspicion: Number(state.suspicion.toFixed(1)),
    etaOpen: eta.open,
    combo: state.combo,
    tension: Number(scene3D.pull.tension.toFixed(2)),
    progress: Number(scene3D.pull.progress.toFixed(2)),
    lungeCooldown: Number(state.lungeCooldown.toFixed(2)),
    pulling: scene3D.pull.active && !scene3D.pull.releasing,
    releasing: scene3D.pull.active && scene3D.pull.releasing,
    releaseT: Number((scene3D.pull.releaseT || 0).toFixed(3)),
    profZ: Number(scene3D.prof.root.position.z.toFixed(3)),
    profBubbleVisible: !!scene3D.profBubble?.visible,
    profBubbleText: scene3D.profBubble?.userData?.text || "",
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
  getVisibleCount: () => {
    const total = scene3D.strands.length;
    const nonPinUnpulled = scene3D.strands.filter((s) => !s.pulled && s.grade !== "pin").length;
    const nonPinVisible = scene3D.strands.filter((s) => !s.pulled && s.grade !== "pin" && s.screen.vis).length;
    const pinVisible = scene3D.strands.filter((s) => !s.pulled && s.grade === "pin" && s.screen.vis).length;
    return { total, nonPinUnpulled, nonPinVisible, pinVisible };
  },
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
  getMirrorStage: () => mirror.lastStage,
  showEnding: (id) => triggerEnding(id),
  say: (text = "어디까지 했더라… 칠판 봐요", dur = 5) => scene3D.showProfSpeech(text, { dur }),
  setElapsed: (sec) => {
    state.elapsed = Math.max(0, Math.min(state.duration - 0.05, sec));
    if (state.elapsed >= SPURT_TIME) {
      state.spurtAnnounced = true;
      state.isSpurt = true;
    }
    if (state.elapsed >= OVERTIME_TRIGGER_TIME) {
      state.overtimeTriggered = true;
    }
    updateHud(true);
  },
  triggerBellEnd: () => {
    state.elapsed = state.duration;
  },
  forceLunge: (dur = 2.0) => {
    state.warnStage = "watch";
    state.warnTimer = dur;
    state.isFakeTurn = false;
    state.isLunge = true;
    state.goldReactionGrace = 0;
    sound.lungeSting();
    scene3D.rig.fovPunch = -6;
    scene3D.addTrauma(0.35);
    scene3D.showProfSpeech(pickProfLine("lunge"), { bg: "#fee2e2", fg: "#991b1b", dur: 1.8 });
    updateHud(true);
  },
  forceAlert: (dur = 0.5, lunge = true) => {
    state.warnStage = "alert";
    state.warnTimer = dur;
    state.isFakeTurn = false;
    state.isLungeForced = lunge;
    updateHud(true);
  },
  forceWatch: (dur = 1.2, lunge = false) => {
    state.warnStage = "watch";
    state.warnTimer = dur;
    state.isFakeTurn = false;
    state.isLunge = lunge;
    state.goldReactionGrace = 0;
    updateHud(true);
  },
  setSuspicion: (n) => {
    state.suspicion = Math.max(0, Math.min(100, n));
  },
  calmProfessor: (sec = 30) => {
    state.warnStage = "writing";
    state.isLunge = false;
    state.isLungeForced = false;
    state.suspicion = 0;
    state.justPluckedTimer = 0;
    state.calmLockTimer = sec;
    state.nextTurnTimer = sec;
    scene3D.hideProfSpeech();
    updateHud(true);
  },
  setWallet: (n) => {
    state.wallet = Math.max(0, Math.round(n));
    state.save = saveWalletAndItems(state.wallet, state.items);
    if (eta.open) eta.render();
    updateHud(true);
  },
  camInfo: () => {
    const r = scene3D.rig;
    const f = (v) => [v.x, v.y, v.z].map((n) => +n.toFixed(3));
    return {
      mode: r.mode,
      pos: f(scene3D.camera.position),
      base: f(r.basePos),
      look: f(r.look),
      fov: +scene3D.camera.fov.toFixed(2),
      fovBase: r.fovBase,
      lean: +r.lean.toFixed(3),
      zoom: +r.zoom.toFixed(3),
      punch: +r.fovPunch.toFixed(3),
      trauma: +scene3D.shake.trauma.toFixed(3),
    };
  },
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
