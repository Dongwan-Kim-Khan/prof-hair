// localStorage 저장 · 도전장 URL 파싱/생성 · 클립보드 복사 · 성적표 PNG 생성
import { ENDING_ORDER, HAIR_GRADES } from "./constants.js";

const STORAGE_KEY = "prof_hair_save_v1";

function defaultSave() {
  return {
    plays: 0,
    bestStrands: 0,
    bestCash: 0,
    bestSurvival: 0,
    wallet: 0,
    totalCashEarned: 0,
    ownedItems: { scapegoat: 0, question: 0, tweezers: 0 },
    unlockedEndings: [],
    achievements: [],
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const items = parsed.ownedItems || {};
    return {
      ...defaultSave(),
      ...parsed,
      wallet: Math.max(0, Number(parsed.wallet) || 0),
      totalCashEarned: Math.max(0, Number(parsed.totalCashEarned) || 0),
      ownedItems: {
        scapegoat: Math.max(0, Number(items.scapegoat) || 0),
        question: Math.max(0, Number(items.question) || 0),
        tweezers: Math.max(0, Number(items.tweezers) || 0),
      },
      unlockedEndings: Array.isArray(parsed.unlockedEndings)
        ? parsed.unlockedEndings.filter((id) => ENDING_ORDER.includes(id))
        : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
    };
  } catch (_) {
    return defaultSave();
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch (_) {}
}

export function getFixedPrices(profCfg) {
  const m = profCfg?.priceMult || 1;
  const out = {};
  for (const g of ["normal", "gray", "gold"]) {
    out[g] = Math.round((HAIR_GRADES[g].basePrice * m) / 500) * 500;
  }
  return out;
}

export function saveWalletAndItems(wallet, ownedItems, addEarned = 0) {
  const save = loadSave();
  save.wallet = Math.max(0, Math.round(wallet || 0));
  if (addEarned > 0) save.totalCashEarned = (save.totalCashEarned || 0) + Math.round(addEarned);
  save.bestCash = Math.max(save.bestCash || 0, save.wallet);
  save.ownedItems = {
    scapegoat: Math.max(0, Number(ownedItems?.scapegoat) || 0),
    question: Math.max(0, Number(ownedItems?.question) || 0),
    tweezers: Math.max(0, Number(ownedItems?.tweezers) || 0),
  };
  writeSave(save);
  return save;
}

export function recordResult({ endingId, strands, totalCash, elapsed, hiddenPerfectCover }) {
  const save = loadSave();
  save.plays += 1;
  if (strands > save.bestStrands) save.bestStrands = strands;
  save.bestCash = Math.max(save.bestCash || 0, totalCash || 0, save.wallet || 0);
  if (elapsed > save.bestSurvival) save.bestSurvival = Number(elapsed.toFixed(1));
  if (endingId && !save.unlockedEndings.includes(endingId)) {
    save.unlockedEndings.push(endingId);
  }
  if (hiddenPerfectCover && !save.achievements.includes("perfect_cover")) {
    save.achievements.push("perfect_cover");
  }
  writeSave(save);
  return save;
}

export function unlockAchievement(key) {
  const save = loadSave();
  if (!save.achievements.includes(key)) {
    save.achievements.push(key);
    writeSave(save);
  }
  return save;
}

export function parseChallengeFromURL() {
  try {
    const qs = new URLSearchParams(location.search);
    if (!qs.has("challenge")) return null;
    const strands = Math.max(0, Math.min(999, Number(qs.get("challenge")) || 0));
    const grade = (qs.get("grade") || "B+").slice(0, 12);
    const time = Math.max(0, Math.min(120, Number(qs.get("t")) || 0));
    return { strands, grade, time };
  } catch (_) {
    return null;
  }
}

export function buildChallengeURL({ strands, grade, time }) {
  try {
    const url = new URL(location.href);
    url.search = "";
    url.searchParams.set("challenge", String(Math.round(strands)));
    url.searchParams.set("grade", String(grade || "F"));
    url.searchParams.set("t", String(Number(time || 0).toFixed(1)));
    return url.toString();
  } catch (_) {
    return `?challenge=${Math.round(strands)}&grade=${encodeURIComponent(grade || "F")}&t=${Number(time || 0).toFixed(1)}`;
  }
}

export async function copyTextSafe(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderReportCardCanvas(data) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 배경: 시험지 노트 + 칠판 포인트
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#182230");
  grad.addColorStop(1, "#0f1722");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 외곽 성적표 종이 카드
  roundRect(ctx, 64, 70, W - 128, H - 170, 36);
  ctx.fillStyle = "#faf8f2";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#d9d2c3";
  ctx.stroke();

  // 상단 헤더 띠
  roundRect(ctx, 64, 70, W - 128, 138, 36);
  ctx.fillStyle = "#1f3a2e";
  ctx.fill();
  ctx.fillRect(64, 150, W - 128, 58);

  ctx.fillStyle = "#f7f3e8";
  ctx.font = '700 44px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText("교수님머리뽑기 · 공식 성적표", 112, 154);

  ctx.fillStyle = "#bfe3cd";
  ctx.font = '700 28px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.textAlign = "right";
  ctx.fillText(`도감 ${data.unlockedCount}/8`, W - 112, 152);

  // 교수 성향 / 좌석 칩
  ctx.textAlign = "left";
  ctx.fillStyle = "#4b5563";
  ctx.font = '700 28px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText(`담당: ${data.profName}  |  ${data.seatLabel || "앞자리"}`, 112, 268);

  // 엔딩 제목
  ctx.fillStyle = "#111827";
  {
    // 도장(오른쪽)과 겹치지 않게 글자 크기를 줄여 한 줄에 맞춘다
    const maxW = W - 112 - 400;
    let fs = 58;
    do {
      ctx.font = `700 ${fs}px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
      fs -= 2;
    } while (fs > 34 && ctx.measureText(data.endingTitle).width > maxW);
    ctx.fillText(data.endingTitle, 112, 350);
  }

  // 대사 말풍선
  roundRect(ctx, 108, 386, W - 216, 138, 22);
  ctx.fillStyle = "#f1ece0";
  ctx.fill();
  ctx.fillStyle = "#1f2937";
  ctx.font = '700 32px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const quoteLines = wrapText(ctx, data.quote, W - 270);
  quoteLines.slice(0, 2).forEach((ln, idx) => {
    ctx.fillText(ln, 136, 444 + idx * 46);
  });

  // 쾅! 도장
  ctx.save();
  ctx.translate(W - 245, 315);
  ctx.rotate(-0.16);
  ctx.strokeStyle = data.stampColor || "#dc2626";
  ctx.lineWidth = 11;
  roundRect(ctx, -110, -78, 220, 156, 22);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.84)";
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = data.stampColor || "#dc2626";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const gradeStr = String(data.grade || "F");
  ctx.font = `900 ${gradeStr.length >= 3 ? 52 : 76}px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  ctx.fillText(gradeStr, 0, 2);
  ctx.restore();

  // 4개 지표 카드
  const stats = [
    ["총 뽑은 가닥", `${data.totalPulled}가닥`],
    ["버틴 시간", `${Number(data.elapsed).toFixed(1)}초`],
    ["누적 통장", `₩${Number(data.wallet ?? data.cashEarned ?? 0).toLocaleString("ko-KR")}`],
    ["내 최고 기록", `${data.bestStrands}가닥`],
  ];
  const cardW = (W - 244) / 2;
  stats.forEach(([label, val], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 108 + col * (cardW + 28);
    const y = 562 + row * 158;
    roundRect(ctx, x, y, cardW, 134, 22);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#e5dfd0";
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#6b7280";
    ctx.font = '700 26px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText(label, x + 28, y + 48);

    ctx.fillStyle = "#111827";
    ctx.font = '800 46px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText(val, x + 28, y + 106);
  });

  let nextY = 910;

  // 희생양 보너스 에타 저격글
  if (data.usedScapegoat) {
    roundRect(ctx, 108, nextY, W - 216, 136, 22);
    ctx.fillStyle = "#fff1f2";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fecdd3";
    ctx.stroke();

    ctx.fillStyle = "#e11d48";
    ctx.font = '800 24px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText("📱 에타 실시간 HOT 게시물", 136, nextY + 42);

    ctx.fillStyle = "#881337";
    ctx.font = '700 28px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText('"방금 301호 나한테 뒤집어씌운 XX 당장 나와라 ㅡㅡ"', 136, nextY + 94);
    nextY += 156;
  }

  // 히든 업적 배지 / 도전장 결과
  if (data.hiddenPerfectCover) {
    roundRect(ctx, 108, nextY, W - 216, 76, 18);
    ctx.fillStyle = "#fef3c7";
    ctx.fill();
    ctx.fillStyle = "#92400e";
    ctx.font = '800 28px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText("🕶️ 히든 업적 달성: [완벽한 은폐] (0.8초 내 가발 재착용)", 136, nextY + 48);
    nextY += 96;
  }

  if (data.challengeSummary) {
    roundRect(ctx, 108, nextY, W - 216, 78, 18);
    ctx.fillStyle = "#eff6ff";
    ctx.fill();
    ctx.fillStyle = "#1d4ed8";
    ctx.font = '800 28px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText(data.challengeSummary, 136, nextY + 49);
  }

  // 하단 작은 @dongwan.zip 표기
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = '700 28px "NotoKR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText("@dongwan.zip  ·  교수님머리뽑기", W / 2, H - 42);

  return canvas;
}

function wrapText(ctx, text, maxWidth) {
  const chars = [...String(text || "")];
  const lines = [];
  let cur = "";
  for (const ch of chars) {
    if (ctx.measureText(cur + ch).width > maxWidth && cur) {
      lines.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function downloadReportCardPNG(data) {
  const canvas = renderReportCardCanvas(data);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `교수님머리뽑기_${data.grade || "결과"}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      resolve(true);
    }, "image/png");
  });
}
