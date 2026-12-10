// 교수님머리뽑기 메인 게임 컨트롤러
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
import {
  buildChallengeURL,
  copyTextSafe,
  downloadReportCardPNG,
  loadSave,
  parseChallengeFromURL,
  recordResult,
  unlockAchievement,
} from "./storage.js";
import { ExpressionMirror } from "./mirror.js";
import { EverytimeApp } from "./everytime.js";
import { ClassroomScene } from "./scene.js";

const $ = (id) => document.getElementById(id);

const dom = {
  app: $("app"),
  glCanvas: $("glCanvas"),
  scopeOverlay: $("scopeOverlay"),
  challengeBanner: $("challengeBanner"),
  titleScreen: $("titleScreen"),
  enterClassBtn: $("enterClassBtn"),
  openDexTitleBtn: $("openDexTitleBtn"),
  titleDexCount: $("titleDexCount"),
  muteTitleBtn: $("muteTitleBtn"),
  titleBestStrands: $("titleBestStrands"),
  introHint: $("introHint"),
  seatOverlay: $("seatOverlay"),
  seatFrontBtn: $("seatFrontBtn"),
  seatBackBtn: $("seatBackBtn"),
  playHud: $("playHud"),
  clockChip: $("clockChip"),
  hudClockTime: $("hudClockTime"),
  hudClockRem: $("hudClockRem"),
  hudStrands: $("hudStrands"),
  hudCash: $("hudCash"),
  profBadge: $("profBadge"),
  mirrorCanvas: $("mirrorCanvas"),
  mirrorLabel: $("mirrorLabel"),
  muteHudBtn: $("muteHudBtn"),
  warnStrip: $("warnStrip"),
  toast: $("toast"),
  pullGuide: $("pullGuide"),
  ipadAnchorBtn: $("ipadAnchorBtn"),
  ipadUnreadBadge: $("ipadUnreadBadge"),
  useQuestionBtn: $("useQuestionBtn"),
  badgeScapegoat: $("badgeScapegoat"),
  badgeTweezers: $("badgeTweezers"),
  scopeBtn: $("scopeBtn"),
  hideBtn: $("hideBtn"),
  ipadBtn: $("ipadBtn"),
  earlyNegoBtn: $("earlyNegoBtn"),
  wigQteOverlay: $("wigQteOverlay"),
  wigQteFill: $("wigQteFill"),
  wigReattachBtn: $("wigReattachBtn"),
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
  endSub: $("endSub"),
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
  errBox: $("errBox"),
};

// 아이패드 사파리 디버그 안전망
function showRuntimeError(msg) {
  dom.errBox.classList.remove("hidden");
  dom.errBox.textContent = (dom.errBox.textContent ? dom.errBox.textContent + "\n" : "") + msg;
}
window.addEventListener("error", (e) => {
  showRuntimeError(`오류: ${e.message} (${(e.filename || "").split("/").pop()}:${e.lineno})`);
});
window.addEventListener("unhandledrejection", (e) => {
  showRuntimeError(`비동기 오류: ${e.reason?.message || e.reason}`);
});

const sound = new SoundEngine();
const scene3D = new ClassroomScene(dom.glCanvas);
const mirror = new ExpressionMirror(dom.mirrorCanvas, dom.mirrorLabel);

const state = {
  phase: "TITLE", // TITLE | INTRO_DOOR | SEAT_SELECT | PLAYING | WIG_QTE | CAUGHT_CINEMATIC | ENDING
  prof: PROFESSORS.hothead,
  seat: "front",
  elapsed: 0,
  duration: GAME_DURATION,
  overtimeTriggered: false,
  spurtAnnounced: false,
  isSpurt: false,
  pulledCount: 0,      // 협상/표정용 현재 보유 가닥 값 (황금 +10 포함)
  totalPulled: 0,      // 이번 판 총 뽑은 가치 합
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

  warnStage: "writing", // writing | pre | alert | watch
  warnTimer: 0,
  nextTurnTimer: 3.5,
  isFakeTurn: false,
  questionTimer: 0,
  chalkTimer: 0,
  sobTimer: 0,
  milestones: new Set(),

  hiding: false,
  goldReactionGrace: 0,
  lastToastTimeout: null,
  lastResultData: null,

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
    onSellGrade: (grade, unitPrice) => sellGrade(grade, unitPrice),
    onSellAll: (prices) => sellAll(prices),
    onBuyItem: (id) => buyItem(id),
    onTriggerEtaRich: () => triggerEnding("eta_rich"),
    onClose: () => {
      updateHud();
    },
  }
);

function pickRandomProf() {
  const qs = new URLSearchParams(location.search);
  const forced = qs.get("prof");
  if (forced && PROFESSORS[forced]) return PROFESSORS[forced];
  const keys = Object.keys(PROFESSORS);
  return PROFESSORS[keys[Math.floor(Math.random() * keys.length)]];
}

function showToast(msg, ms = 2100) {
  dom.toast.textContent = msg;
  dom.toast.classList.remove("hidden");
  clearTimeout(state.lastToastTimeout);
  state.lastToastTimeout = setTimeout(() => {
    dom.toast.classList.add("hidden");
  }, ms);
}

function syncMuteButtons() {
  const m = sound.muted;
  dom.muteTitleBtn.textContent = m ? "🔇 소리 꺼짐" : "🔊 소리 켜짐";
  dom.muteHudBtn.textContent = m ? "🔇" : "🔊";
}

function updateChallengeBanner() {
  if (!state.challenge) {
    dom.challengeBanner.classList.add("hidden");
    document.body.classList.remove("has-challenge");
    return;
  }
  const ch = state.challenge;
  dom.challengeBanner.textContent = `⚔️ 친구 도전장: ${ch.strands}가닥 · ${ch.grade} (${ch.time}초) — 이 기록을 깨보세요!`;
  dom.challengeBanner.classList.remove("hidden");
  document.body.classList.add("has-challenge");
}

function resetMatchState() {
  state.prof = pickRandomProf();
  state.seat = "front";
  state.elapsed = 0;
  state.duration = GAME_DURATION;
  state.overtimeTriggered = false;
  state.spurtAnnounced = false;
  state.isSpurt = false;
  state.pulledCount = 0;
  state.totalPulled = 0;
  state.inventory = { normal: 0, gray: 0, gold: 0 };
  state.pulledByGrade = { normal: 0, gray: 0, gold: 0 };
  state.cash = 0;
  state.cashEarned = 0;
  state.items = { scapegoat: 0, question: 0, tweezers: 0 };
  state.hasTweezers = false;
  state.usedScapegoat = false;
  state.hiddenPerfectCover = false;
  state.wigOff = false;
  state.wigQteTimer = 0;

  state.warnStage = "writing";
  state.warnTimer = 0;
  state.nextTurnTimer = 2.8 + Math.random() * 1.4;
  state.isFakeTurn = false;
  state.questionTimer = 0;
  state.chalkTimer = 0;
  state.sobTimer = 0;
  state.milestones.clear();
  state.hiding = false;
  state.goldReactionGrace = 0;
  state.save = loadSave();

  eta.reset(state.prof);
  scene3D.resetForMatch(state.prof);
}

function initTitleScreen() {
  state.phase = "TITLE";
  state.save = loadSave();
  dom.titleDexCount.textContent = String(state.save.unlockedEndings.length);
  dom.titleBestStrands.textContent = `${state.save.bestStrands}가닥`;
  dom.titleScreen.classList.remove("hidden");
  dom.seatOverlay.classList.add("hidden");
  dom.playHud.classList.add("hidden");
  dom.endingScreen.classList.add("hidden");
  dom.scopeOverlay.classList.add("hidden");
  dom.wigQteOverlay.classList.add("hidden");
  dom.introHint.classList.add("hidden");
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
  dom.introHint.classList.remove("hidden");
  scene3D.startDoorIntro();
  sound.doorCreak();

  setTimeout(() => {
    if (state.phase !== "INTRO_DOOR") return;
    state.phase = "SEAT_SELECT";
    dom.introHint.classList.add("hidden");
    dom.seatOverlay.classList.remove("hidden");
    scene3D.setSeatSelectCamera();
    scene3D.update(0.016, state);
    updateProjectedLabels();
  }, 1250);
}

function selectSeat(seat) {
  if (state.phase !== "SEAT_SELECT") return;
  sound.unlock();
  sound.sitDown();
  state.seat = seat;
  state.phase = "PLAYING";
  scene3D.sitAt(seat);

  dom.seatOverlay.classList.add("hidden");
  dom.playHud.classList.remove("hidden");

  if (seat === "front") {
    dom.scopeBtn.classList.add("hidden");
    dom.hideBtn.classList.add("hidden");
    dom.pullGuide.textContent = "👆 뒤통수 가닥을 잡고 위로 쓱 당겨 뽑으세요!";
    dom.pullGuide.classList.remove("hidden");
  } else {
    dom.scopeBtn.classList.remove("hidden");
    dom.hideBtn.classList.remove("hidden");
    dom.scopeBtn.textContent = "🔭 망원경 켜기";
    dom.pullGuide.textContent = "🔭 망원경을 켜고 조준해 3D 집게팔을 쏘세요!";
    dom.pullGuide.classList.remove("hidden");
  }

  dom.profBadge.textContent = state.prof.badge;
  updateHud();
}

function formatClock(elapsed) {
  const mins = Math.floor(elapsed);
  const hh = 9 + Math.floor(mins / 60);
  const mm = mins % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function updateHud() {
  const rem = Math.max(0, Math.ceil(state.duration - state.elapsed));
  dom.hudClockTime.textContent = formatClock(state.elapsed);
  dom.hudClockRem.textContent = `${rem}초 남음`;
  dom.clockChip.classList.toggle("spurt", state.isSpurt);

  dom.hudStrands.innerHTML = `모은 가닥 <b>${state.pulledCount}</b>/${TARGET_STRANDS}`;
  dom.hudCash.textContent = `₩${state.cash.toLocaleString("ko-KR")}`;

  dom.earlyNegoBtn.classList.toggle(
    "hidden",
    state.pulledCount < EARLY_NEGO_MIN || state.phase !== "PLAYING"
  );
  dom.pullGuide.classList.toggle("hidden", state.pulledCount >= 1 || scene3D.telescopeOn);
  dom.useQuestionBtn.classList.toggle("hidden", state.items.question <= 0);
  dom.badgeScapegoat.classList.toggle("hidden", state.items.scapegoat <= 0);
  dom.badgeTweezers.classList.toggle("hidden", !state.hasTweezers);

  if (state.seat === "back") {
    dom.scopeBtn.textContent = scene3D.telescopeOn ? "🔭 망원경 내리기" : "🔭 망원경 켜기";
    dom.hideBtn.textContent = state.hiding ? "👀 고개 들기" : "🙈 엎드려 자는 척";
  }

  dom.scopeOverlay.classList.toggle("hidden", !(scene3D.telescopeOn && state.phase === "PLAYING"));

  // 경고 바
  if (state.warnStage === "alert") {
    dom.warnStrip.textContent = "❗ 어깨 움찔! 지금 멈추세요!";
    dom.warnStrip.className = "warn-strip alert";
  } else if (state.warnStage === "watch") {
    dom.warnStrip.textContent = state.isFakeTurn
      ? "👀 훼이크! 고개만 갸우뚱하는 중…"
      : "🚨 교수님 감시 중! 움직이지 마세요!";
    dom.warnStrip.className = "warn-strip watch";
  } else if (state.questionTimer > 0) {
    dom.warnStrip.textContent = `🙋 질문 찬스 발동! (${state.questionTimer.toFixed(1)}초 안전)`;
    dom.warnStrip.className = "warn-strip alert";
  } else {
    dom.warnStrip.className = "warn-strip hidden";
  }

  eta.setWarningBanner(state.warnStage);

  const unread = eta.unreadFeed;
  dom.ipadUnreadBadge.textContent = String(unread);
  dom.ipadUnreadBadge.classList.toggle("hidden", unread <= 0);

  if (eta.open) {
    dom.etaCashBadge.textContent = `보유 ₩${state.cash.toLocaleString("ko-KR")}`;
  }
}

const _projCache = new Map();
function setCssPosIfChanged(el, x, y) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const prev = _projCache.get(el);
  if (!prev || prev.x !== rx || prev.y !== ry) {
    _projCache.set(el, { x: rx, y: ry });
    el.style.left = `${rx}px`;
    el.style.top = `${ry}px`;
  }
}

function updateProjectedLabels() {
  const anchors = scene3D.getHudAnchors();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampX = (x, pad = 112) => Math.min(vw - pad, Math.max(pad, x));
  if (state.phase === "SEAT_SELECT") {
    if (anchors.frontSeat.visible) {
      setCssPosIfChanged(
        dom.seatFrontBtn,
        clampX(anchors.frontSeat.x),
        Math.max(124, Math.min(vh * 0.65, anchors.frontSeat.y))
      );
    }
    if (anchors.backSeat.visible) {
      setCssPosIfChanged(
        dom.seatBackBtn,
        clampX(anchors.backSeat.x),
        Math.max(170, Math.min(vh - 28, anchors.backSeat.y))
      );
    }
  }
  if (state.phase === "PLAYING" && !scene3D.telescopeOn && anchors.ipad.visible) {
    dom.ipadAnchorBtn.classList.remove("hidden");
    setCssPosIfChanged(
      dom.ipadAnchorBtn,
      clampX(anchors.ipad.x, 60),
      Math.min(vh - 96, Math.max(80, anchors.ipad.y))
    );
  } else {
    dom.ipadAnchorBtn.classList.add("hidden");
  }
}

function handleStrandSuccess(strand) {
  if (!strand || strand.pulled || state.phase !== "PLAYING") return;

  if (strand.grade === "pin") {
    strand.pulled = true;
    strand.visual.visible = false;
    strand.hitMesh.visible = false;
    scene3D.cancelFrontPull();
    sound.pluck("pin");
    mirror.triggerFlinch();
    startWigQte();
    return;
  }

  scene3D.completeStrandPull(strand);
  sound.pluck(strand.grade);
  mirror.triggerFlinch();

  const meta = HAIR_GRADES[strand.grade];
  state.inventory[strand.grade] += 1;
  state.pulledByGrade[strand.grade] += 1;
  state.pulledCount += meta.value;
  state.totalPulled += meta.value;

  if (strand.grade === "gold") {
    showToast("✨ 황금 정수리 가닥 SSR (+10)! 교수님이 즉시 뒤돌아봅니다!!", 2200);
    eta.addPost("방금 301호 교수님 정수리에서 황금빛 번쩍인 거 뭐임??", "누가 SSR 뽑아간 듯 미쳤다ㅋㅋ", {
      hot: true,
    });
    // 황금 가닥은 뽑는 즉시 100% 뒤돌아봄 (0.38초 내 손 떼거나 망원경 내리면 생존)
    state.goldReactionGrace = 0.38;
    state.warnStage = "alert";
    state.warnTimer = 0.36;
    state.isFakeTurn = false;
    sound.warnAlert();
  } else if (strand.grade === "gray") {
    showToast(`새치(R) +1 뽑기! (보유 ${state.pulledCount}가닥)`, 1200);
  } else {
    showToast(`뿅! +1가닥 (${state.pulledCount}/${TARGET_STRANDS})`, 1000);
  }

  // 마일스톤 에타 드립
  if (state.pulledCount >= 10 && !state.milestones.has(10)) {
    state.milestones.add(10);
    eta.addPost("교수님 앞머리 슬슬 비어 보이는데 나만 느낌?", "지금 10가닥은 빠진 거 같은데ㅋㅋ");
  }
  if (state.pulledCount >= 30 && !state.milestones.has(30)) {
    state.milestones.add(30);
    eta.addPost("교수님 판서하다가 혼자 훌쩍이시는 중;;", "누가 진짜 머리 뽑고 있나 봄 ㄷㄷ", { hot: true });
  }

  if (state.pulledCount >= TARGET_STRANDS && state.phase === "PLAYING") {
    // 50가닥 무적발 완주 -> 대학원 납치 엔딩!
    triggerEnding("grad_kidnap");
    return;
  }

  updateHud();
}

function startWigQte() {
  state.phase = "WIG_QTE";
  state.wigOff = true;
  state.wigQteTimer = WIG_QTE_LIMIT;
  scene3D.setWigDetached(true);
  scene3D.setTelescope(false);
  dom.wigQteOverlay.classList.remove("hidden");
  eta.hide();
  showToast("😱 쩍—! 가발 고정핀을 건드렸다! 0.8초 내 다시 씌우세요!", 1200);
}

function completeWigQte() {
  if (state.phase !== "WIG_QTE") return;
  state.phase = "PLAYING";
  state.wigOff = false;
  state.hiddenPerfectCover = true;
  unlockAchievement("perfect_cover");
  scene3D.setWigDetached(false);
  dom.wigQteOverlay.classList.add("hidden");
  sound.wigCoverSuccess();
  showToast("🕶️ 히든 업적 달성: [완벽한 은폐]!!", 2600);
  eta.addPost("방금 301호 가발 날아갔다가 0.5초 만에 다시 붙은 거 본 사람??", "기적의 은폐 실화냐 → (작성자가 삭제함)", {
    hot: true,
  });
  updateHud();
}

function failWigQte() {
  dom.wigQteOverlay.classList.add("hidden");
  state.wigOff = true;
  triggerCaught("wig_suspend");
}

function triggerCaught(forcedEndingId = null) {
  if (state.phase !== "PLAYING" && state.phase !== "WIG_QTE") return;
  activePullPointerId = null;

  // 앞자리 친구 희생양 1회 방어! (가발 QTE 실패 제외)
  if (forcedEndingId !== "wig_suspend" && state.items.scapegoat > 0) {
    state.items.scapegoat -= 1;
    state.usedScapegoat = true;
    state.warnStage = "writing";
    state.nextTurnTimer = 3.6;
    scene3D.cancelFrontPull();
    scene3D.abortGrabber();
    scene3D.setTelescope(false);
    scene3D.playCaughtCinematic("scapegoat");
    sound.uiTap();
    showToast('🫵 "어? 앞자리 쟤가 뽑았는데요?!" — 희생양 방어 성공!', 2600);
    eta.addPost("방금 301호 나한테 뒤집어씌운 XX 당장 나와라 ㅡㅡ", "억울해 미치겠네 진짜", { hot: true });
    updateHud();
    return;
  }

  const endingId = forcedEndingId || state.prof.caughtEnding;
  state.phase = "CAUGHT_CINEMATIC";
  dom.scopeOverlay.classList.add("hidden");
  eta.hide();
  scene3D.playCaughtCinematic(endingId);

  if (endingId === "window_throw") {
    sound.windowThrow();
    showToast("🔥 적발! 교수님이 창문 밖 하늘로 던져 버렸습니다! 슝— ✨", 2000);
  } else if (endingId === "cry_cancel") {
    sound.sob();
    showToast("😢 적발! 교수님이 서럽게 울며 즉석 휴강 선언!", 2000);
  } else {
    sound.turnAround(false);
    showToast("🕶️ 가발 비밀 발각! 교무처 호출…", 1800);
  }

  setTimeout(() => {
    triggerEnding(endingId);
  }, 1550);
}

function evaluateNegotiationEnding() {
  // 효자 엔딩: 검은/황금 가닥 하나도 안 뽑고 새치만 3가닥+ 뽑아서 협상
  if (
    state.pulledByGrade.normal === 0 &&
    state.pulledByGrade.gold === 0 &&
    state.pulledByGrade.gray >= 3 &&
    state.inventory.gray >= 3
  ) {
    return { endingId: "filial_aplus", gradeOverride: "A+" };
  }
  if (state.pulledCount >= 48) {
    return { endingId: "aplus_nego", gradeOverride: "A+" };
  }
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
  dom.wigQteOverlay.classList.add("hidden");
  dom.scopeOverlay.classList.add("hidden");
  dom.playHud.classList.add("hidden");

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

  sound.stampSlam(meta.good);

  let quote = meta.quote;
  if (meta.id === "compromise") {
    quote = `"${state.pulledCount}가닥 돌려드릴 테니 ${finalGrade}만 주세요…!"`;
  }

  let challengeSummary = "";
  if (state.challenge) {
    const ch = state.challenge;
    const won = state.totalPulled > ch.strands || (state.totalPulled === ch.strands && state.elapsed >= ch.time);
    challengeSummary = won
      ? `🏆 친구 도전장(${ch.strands}가닥·${ch.grade}) 격파 성공!`
      : `⚔️ 친구 기록(${ch.strands}가닥·${ch.grade})에 아쉽게 패배!`;
  }

  const resultData = {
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
    seatLabel: state.seat === "front" ? "앞자리" : "뒷자리(망원경)",
    usedScapegoat: state.usedScapegoat,
    hiddenPerfectCover: state.hiddenPerfectCover,
    challengeSummary,
  };
  state.lastResultData = resultData;

  dom.endTitle.textContent = meta.title;
  dom.endStamp.textContent = finalGrade;
  dom.endStamp.style.color = meta.stampColor;
  dom.endStamp.style.borderColor = meta.stampColor;
  dom.endQuote.textContent = quote;
  dom.endSub.textContent = meta.sub;
  dom.endStrands.textContent = `${state.totalPulled}가닥`;
  dom.endTime.textContent = `${state.elapsed.toFixed(1)}초`;
  dom.endCash.textContent = `₩${state.cashEarned.toLocaleString("ko-KR")}`;
  dom.endBest.textContent = `${save.bestStrands}가닥`;
  dom.endDexCount.textContent = String(save.unlockedEndings.length);
  dom.endProfMeta.textContent = `${state.prof.name} · ${resultData.seatLabel}`;

  dom.endChallengeResult.classList.toggle("hidden", !challengeSummary);
  dom.endChallengeResult.textContent = challengeSummary;

  dom.endAchievement.classList.toggle("hidden", !state.hiddenPerfectCover);
  dom.endAchievement.textContent = "🕶️ 히든 업적 달성: [완벽한 은폐] (0.8초 내 가발 재착용)";

  dom.endScapegoatPost.classList.toggle("hidden", !state.usedScapegoat);
  dom.endScapegoatPost.textContent =
    '📱 에타 저격글: "방금 301호 나한테 뒤집어씌운 XX 당장 나와라 ㅡㅡ"';

  dom.endingScreen.classList.remove("hidden");
}

function sellGrade(grade, unitPrice) {
  const count = state.inventory[grade] || 0;
  if (count <= 0) return 0;
  const val = HAIR_GRADES[grade].value;
  const earned = count * unitPrice;
  state.inventory[grade] = 0;
  state.pulledCount = Math.max(0, state.pulledCount - count * val);
  state.cash += earned;
  state.cashEarned += earned;
  sound.coinSell();
  showToast(`💰 ${HAIR_GRADES[grade].shortLabel} ${count}개 판매! +₩${earned.toLocaleString("ko-KR")}`, 1600);
  updateHud();
  return earned;
}

function sellAll(prices) {
  let total = 0;
  for (const g of ["normal", "gray", "gold"]) {
    total += sellGrade(g, prices[g]);
  }
  return total;
}

function buyItem(itemId) {
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item || state.cash < item.price || state.items[itemId] > 0) return false;
  state.cash -= item.price;
  state.items[itemId] = 1;
  if (itemId === "tweezers") state.hasTweezers = true;
  sound.buyItem();
  showToast(`${item.icon} ${item.name} 구매 완료!`, 1600);
  updateHud();
  return true;
}

function useQuestionChance() {
  if (state.items.question <= 0 || state.phase !== "PLAYING") return;
  state.items.question -= 1;
  state.questionTimer = 3.5;
  state.warnStage = "writing";
  state.warnTimer = 0;
  state.isFakeTurn = false;
  sound.uiTap();
  showToast('🙋 "교수님, 이거 시험에 나오나요?" — 3.5초간 시선 고정!', 2000);
  updateHud();
}

// ---------- 포인터 입력 (아이패드 터치 & 데스크톱 마우스 통합) ----------
let activePullPointerId = null;
let pullStartY = 0;

dom.glCanvas.addEventListener("pointerdown", (e) => {
  sound.unlock();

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

  // 책상 위 3D 아이패드 탭 확인
  if (!scene3D.telescopeOn && scene3D.hitTestIpad(e.clientX, e.clientY)) {
    sound.uiTap();
    eta.show(state);
    return;
  }

  if (state.hiding) {
    showToast("🙈 엎드려 숨는 중입니다! 고개를 들어야 뽑을 수 있어요.", 1100);
    return;
  }

  if (state.seat === "front") {
    const strand = scene3D.pickHairStrand(e.clientX, e.clientY, 78);
    if (!strand) return;
    activePullPointerId = e.pointerId;
    pullStartY = e.clientY;
    scene3D.startFrontPull(strand);
    sound.stretch(0.2);
    try {
      dom.glCanvas.setPointerCapture(e.pointerId);
    } catch (_) {}
  } else if (state.seat === "back") {
    if (!scene3D.telescopeOn) {
      showToast("🔭 먼저 [망원경 켜기] 버튼을 눌러 조준하세요!", 1200);
      return;
    }
    if (scene3D.grabberState.active) return;
    const strand = scene3D.pickHairAtCrosshair(e.clientX, e.clientY);
    if (!strand) {
      showToast("🎯 조준점을 교수님 머리 쪽으로 맞춰 보세요!", 950);
      return;
    }
    sound.grabberExtend();
    scene3D.launchGrabber(strand);
  }
});

dom.glCanvas.addEventListener("pointermove", (e) => {
  if (state.phase !== "PLAYING" || state.seat !== "front") return;
  if (activePullPointerId !== e.pointerId || !scene3D.pullState.activeStrand) return;

  const dy = pullStartY - e.clientY; // 위로 당기기
  const progress = Math.max(0, dy / 46);
  scene3D.updateFrontPull(progress, state.hasTweezers);

  if (progress >= 1.0) {
    const strand = scene3D.pullState.activeStrand;
    activePullPointerId = null;
    handleStrandSuccess(strand);
  }
});

const releaseFrontPull = (e) => {
  if (activePullPointerId !== e.pointerId) return;
  if (scene3D.pullState.activeStrand && scene3D.pullState.progress > 0.12 && scene3D.pullState.progress < 1.0) {
    showToast("💡 가닥을 잡고 위로 쭉 당기면 뽑힙니다!", 1100);
  }
  activePullPointerId = null;
  scene3D.cancelFrontPull();
};
dom.glCanvas.addEventListener("pointerup", releaseFrontPull);
dom.glCanvas.addEventListener("pointercancel", releaseFrontPull);

// ---------- 버튼 & 키보드 이벤트 ----------
dom.enterClassBtn.addEventListener("click", enterClassroom);
dom.retryBtn.addEventListener("click", enterClassroom);

dom.openDexTitleBtn.addEventListener("click", () => {
  sound.unlock();
  sound.uiTap();
  state.save = loadSave();
  eta.show(state, "dex");
});
dom.endDexBtn.addEventListener("click", () => {
  sound.uiTap();
  state.save = loadSave();
  eta.show(state, "dex");
});

const onMuteClick = () => {
  sound.unlock();
  sound.toggleMute();
  syncMuteButtons();
};
dom.muteTitleBtn.addEventListener("click", onMuteClick);
dom.muteHudBtn.addEventListener("click", onMuteClick);

dom.seatFrontBtn.addEventListener("click", () => selectSeat("front"));
dom.seatBackBtn.addEventListener("click", () => selectSeat("back"));

dom.ipadBtn.addEventListener("click", () => {
  sound.unlock();
  sound.uiTap();
  eta.show(state);
});
dom.ipadAnchorBtn.addEventListener("click", () => {
  sound.unlock();
  sound.uiTap();
  eta.show(state);
});

dom.scopeBtn.addEventListener("click", () => {
  sound.unlock();
  sound.uiTap();
  if (state.hiding) {
    state.hiding = false;
    scene3D.setHiding(false);
  }
  scene3D.setTelescope(!scene3D.telescopeOn);
  updateHud();
});

dom.hideBtn.addEventListener("click", () => {
  sound.unlock();
  sound.uiTap();
  state.hiding = !state.hiding;
  scene3D.setHiding(state.hiding);
  if (state.hiding) scene3D.abortGrabber();
  updateHud();
});

dom.useQuestionBtn.addEventListener("click", useQuestionChance);

dom.earlyNegoBtn.addEventListener("click", () => {
  if (state.phase !== "PLAYING" || state.pulledCount < EARLY_NEGO_MIN) return;
  sound.bellRing();
  const { endingId, gradeOverride } = evaluateNegotiationEnding();
  triggerEnding(endingId, gradeOverride);
});

dom.wigReattachBtn.addEventListener("click", completeWigQte);

dom.shareChallengeBtn.addEventListener("click", async () => {
  sound.uiTap();
  const res = state.lastResultData;
  if (!res) return;
  const url = buildChallengeURL({
    strands: res.totalPulled,
    grade: res.grade,
    time: res.elapsed,
  });
  const ok = await copyTextSafe(url);
  dom.shareChallengeBtn.textContent = ok
    ? "✅ 도전장 링크 복사 완료!"
    : "🔗 아래 링크로 도전장 공유 가능";
  if (!ok) showToast(url, 2600);
  setTimeout(() => {
    dom.shareChallengeBtn.textContent = "🔥 친구에게 도전장 보내기";
  }, 2600);
});

dom.savePngBtn.addEventListener("click", async () => {
  sound.uiTap();
  if (!state.lastResultData) return;
  const ok = await downloadReportCardPNG(state.lastResultData);
  showToast(ok ? "📸 성적표 PNG 저장 완료!" : "PNG 생성에 실패했습니다.", 1800);
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && state.phase === "PLAYING" && state.seat === "back") {
    e.preventDefault();
    dom.scopeBtn.click();
  } else if (e.code === "Escape" && eta.open) {
    eta.hide();
  }
});

window.addEventListener("resize", () => {
  scene3D.resize(window.innerWidth, window.innerHeight);
});

// ---------- 교수님 AI 3단 경고 & 타이머 ----------
function tickProfessorAI(dt) {
  if (state.questionTimer > 0) {
    state.questionTimer = Math.max(0, state.questionTimer - dt);
    state.warnStage = "writing";
  }

  // 판서 분필 소리 + 울보 훌쩍임
  if (state.warnStage === "writing") {
    state.chalkTimer -= dt;
    if (state.chalkTimer <= 0) {
      sound.chalkTick();
      state.chalkTimer = (state.prof.id === "hothead" ? 0.16 : 0.24) + Math.random() * 0.12;
    }
    if (state.prof.id === "crybaby" && state.pulledCount >= 30) {
      state.sobTimer -= dt;
      if (state.sobTimer <= 0) {
        sound.sob();
        state.sobTimer = 3.2;
      }
    }
  }

  if (state.questionTimer <= 0) {
    if (state.warnStage === "writing") {
      state.nextTurnTimer -= dt * (state.isSpurt ? 1.55 : 1.0);
      if (state.nextTurnTimer <= 0) {
        // 1단계: 분필 소리 멈춤 (0.32초 전조)
        state.warnStage = "pre";
        state.warnTimer = 0.32;
      }
    } else if (state.warnStage === "pre") {
      state.warnTimer -= dt;
      if (state.warnTimer <= 0) {
        // 2단계: 어깨 움찔 + ! 경고
        state.warnStage = "alert";
        state.warnTimer = state.seat === "front" ? state.prof.warnFront : state.prof.warnBack;
        state.isFakeTurn = Math.random() < state.prof.fakeChance;
        sound.warnAlert();
      }
    } else if (state.warnStage === "alert") {
      state.warnTimer -= dt;
      if (state.warnTimer <= 0) {
        // 3단계: 정면 확 뒤돌아봄
        state.warnStage = "watch";
        const [minW, maxW] = state.prof.watchDur;
        state.warnTimer = state.isFakeTurn ? 0.85 : minW + Math.random() * (maxW - minW);
        sound.turnAround(state.isFakeTurn);
        if (state.isFakeTurn) {
          showToast('🕶️ "흠… 기분 탓인가?" (훼이크!)', 1100);
        }
      }
    } else if (state.warnStage === "watch") {
      state.warnTimer -= dt;
      if (state.goldReactionGrace > 0) {
        state.goldReactionGrace -= dt;
      }

      // 진짜 뒤돌아봤을 때 적발 판정!
      if (!state.isFakeTurn && state.goldReactionGrace <= 0) {
        const frontCaught = state.seat === "front" && !!scene3D.pullState.activeStrand;
        const backCaught =
          state.seat === "back" &&
          (scene3D.telescopeOn || (scene3D.grabberState.active && !state.hiding));
        if (frontCaught || backCaught) {
          triggerCaught();
          return;
        }
      }

      if (state.warnTimer <= 0) {
        state.warnStage = "writing";
        const [minI, maxI] = state.prof.turnInterval;
        state.nextTurnTimer = minI + Math.random() * (maxI - minI);
        state.isFakeTurn = false;
      }
    }
  }
}

let ipadRedrawTimer = 0;
let lastTs = performance.now();

function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (state.phase === "PLAYING") {
    state.elapsed += dt;

    if (state.elapsed >= SPURT_TIME && !state.spurtAnnounced) {
      state.spurtAnnounced = true;
      state.isSpurt = true;
      sound.overtimeAlert();
      showToast('⏰ "시간 없으니 마무리합시다!" (스퍼트 + 에타 시세 피크!)', 2400);
      eta.addPost("종 치기 20분 전 스퍼트 돌입!! 시세 폭등함ㄷㄷ", "지금 팔면 개이득", { hot: true });
    }

    if (state.elapsed >= OVERTIME_TRIGGER_TIME && !state.overtimeTriggered) {
      state.overtimeTriggered = true;
      if (Math.random() < OVERTIME_CHANCE) {
        state.duration += OVERTIME_BONUS;
        sound.overtimeAlert();
        showToast('📢 "한 문제만 더 풀고 끝냅시다!" (+10초 연장 수업)', 2600);
        eta.addPost("아 교수님 연장 수업 실화냐 ㅠㅠ (+10분)", "집에 좀 가자고요…");
      }
    }

    tickProfessorAI(dt);

    if (state.elapsed >= state.duration && state.phase === "PLAYING") {
      sound.bellRing();
      if (state.cash >= TUITION_GOAL && state.pulledCount < 48) {
        triggerEnding("eta_rich");
      } else {
        const { endingId, gradeOverride } = evaluateNegotiationEnding();
        triggerEnding(endingId, gradeOverride);
      }
    }
  } else if (state.phase === "WIG_QTE") {
    state.wigQteTimer -= dt;
    const pct = Math.max(0, (state.wigQteTimer / WIG_QTE_LIMIT) * 100);
    dom.wigQteFill.style.width = `${pct}%`;
    if (state.wigQteTimer <= 0) {
      failWigQte();
    }
  }

  eta.update(dt, state);
  ipadRedrawTimer += dt;
  if (ipadRedrawTimer >= 0.35) {
    ipadRedrawTimer = 0;
    scene3D.updateIpadTexture(eta.getIpadPreviewSummary(), state.warnStage);
  }

  scene3D.update(dt, state, (hitStrand) => {
    // 3D 집게팔이 교수님 머리에 닿았을 때
    if (state.phase !== "PLAYING") return;
    handleStrandSuccess(hitStrand);
    sound.grabberRetract();
  });

  if (state.phase === "PLAYING" || state.phase === "WIG_QTE") {
    mirror.update(dt, {
      pulledCount: state.pulledCount,
      profId: state.prof.id,
      warnStage: state.warnStage,
      wigOff: state.wigOff,
      questionActive: state.questionTimer > 0,
      time: ts / 1000,
    });
    updateHud();
  }

  updateProjectedLabels();
  requestAnimationFrame(frame);
}

// 검증 및 자동화 테스트용 읽기·상태 인터페이스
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
    grabberActive: scene3D.grabberState.active,
    etaOpen: eta.open,
    unlockedEndings: [...state.save.unlockedEndings],
    achievements: [...state.save.achievements],
    usedScapegoat: state.usedScapegoat,
    hiddenPerfectCover: state.hiddenPerfectCover,
    anchors: scene3D.getHudAnchors(),
  }),
  pluckFirstOfGrade: (grade) => {
    const s = scene3D.strands.find((x) => !x.pulled && x.grade === grade);
    if (!s) return false;
    handleStrandSuccess(s);
    return true;
  },
  getMirrorStage: () => mirror.lastStage,
  advanceTime: (sec) => {
    state.elapsed = Math.min(state.duration - 0.1, state.elapsed + sec);
  },
  triggerBellEnd: () => {
    state.elapsed = state.duration;
  },
};

resetMatchState();
initTitleScreen();
requestAnimationFrame(frame);
