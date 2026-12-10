// 우측 상단 '표정 거울' PIP: 뽑힌 가닥 수에 따른 5단계 실시간 로우폴리 표정 렌더러

const STAGE_META = [
  { max: 9, stage: 1, label: "1단계 · 진지·의기양양", color: "#34d399" },
  { max: 19, stage: 2, label: "2단계 · 갸우뚱·서늘", color: "#fbbf24" },
  { max: 31, stage: 3, label: "3단계 · 팔자눈썹·땀", color: "#fb923c" },
  { max: 42, stage: 4, label: "4단계 · 울먹·눈물", color: "#f87171" },
  { max: 999, stage: 5, label: "5단계 · 대성통곡·반짝", color: "#e879f9" },
];

export class ExpressionMirror {
  constructor(canvas, labelEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.labelEl = labelEl;
    this.flinchTimer = 0;
    this.lastPulled = -1;
    this.lastStage = 0;
  }

  getStageInfo(pulledCount, profId) {
    // 소심·울보 교수는 표정 변화가 한 박자 빠르게 슬퍼짐
    const effective = profId === "crybaby" ? pulledCount + 5 : pulledCount;
    for (const row of STAGE_META) {
      if (effective <= row.max) return row;
    }
    return STAGE_META[4];
  }

  triggerFlinch() {
    this.flinchTimer = 0.45;
  }

  update(dt, state) {
    if (this.flinchTimer > 0) this.flinchTimer = Math.max(0, this.flinchTimer - dt);

    const { pulledCount, profId, warnStage, wigOff, questionActive, time } = state;
    const meta = this.getStageInfo(pulledCount, profId);
    if (this.labelEl && this.lastStage !== meta.stage) {
      this.lastStage = meta.stage;
      this.labelEl.textContent = meta.label;
      this.labelEl.style.color = meta.color;
    }
    this.draw(meta.stage, {
      pulledCount,
      profId,
      warnStage,
      wigOff,
      questionActive,
      time,
      flinch: this.flinchTimer > 0,
    });
  }

  draw(stage, opts) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    // 거울 내부 배경
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    if (opts.warnStage === "watch") {
      bg.addColorStop(0, "#4c1d24");
      bg.addColorStop(1, "#2a1216");
    } else if (stage >= 4) {
      bg.addColorStop(0, "#24304a");
      bg.addColorStop(1, "#161d2e");
    } else {
      bg.addColorStop(0, "#273749");
      bg.addColorStop(1, "#18222e");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const t = opts.time || 0;
    const wobbleX = opts.flinch ? Math.sin(t * 55) * 4 : stage >= 4 ? Math.sin(t * 20) * 1.4 : 0;
    const wobbleY = opts.flinch ? -3 : stage === 5 ? Math.sin(t * 14) * 2 : 0;
    const tilt = stage === 2 ? -0.09 : opts.flinch ? 0.08 : 0;

    ctx.save();
    ctx.translate(W / 2 + wobbleX, H * 0.57 + wobbleY);
    ctx.rotate(tilt);

    // 어깨/양복 칼라 (각진 로우폴리)
    const jacketCol =
      opts.profId === "hothead" ? "#7c2d2d" : opts.profId === "crybaby" ? "#3b526b" : "#303642";
    ctx.fillStyle = jacketCol;
    ctx.beginPath();
    ctx.moveTo(-64, 72);
    ctx.lineTo(-42, 32);
    ctx.lineTo(42, 32);
    ctx.lineTo(64, 72);
    ctx.closePath();
    ctx.fill();

    // 와이셔츠 + 넥타이
    ctx.fillStyle = "#f1f5f9";
    ctx.beginPath();
    ctx.moveTo(-16, 32);
    ctx.lineTo(0, 58);
    ctx.lineTo(16, 32);
    ctx.closePath();
    ctx.fill();

    // 목
    ctx.fillStyle = "#e8b896";
    ctx.fillRect(-13, 18, 26, 20);

    // 각진 얼굴 (로우폴리 8각형)
    ctx.fillStyle = opts.profId === "hothead" && opts.warnStage === "watch" ? "#f49c88" : "#f4c7a3";
    ctx.beginPath();
    ctx.moveTo(-36, -34);
    ctx.lineTo(0, -48);
    ctx.lineTo(36, -34);
    ctx.lineTo(40, 12);
    ctx.lineTo(22, 34);
    ctx.lineTo(-22, 34);
    ctx.lineTo(-40, 12);
    ctx.closePath();
    ctx.fill();

    // 얼굴 우측 음영(flatShading 느낌)
    ctx.fillStyle = "rgba(120, 62, 30, 0.11)";
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(36, -34);
    ctx.lineTo(40, 12);
    ctx.lineTo(22, 34);
    ctx.lineTo(0, 34);
    ctx.closePath();
    ctx.fill();

    // 정수리 남은 머리카락 (단계 올라갈수록 적어짐, 가발 벗겨지면 없음)
    if (!opts.wigOff) {
      const sideHairColor = opts.profId === "crybaby" ? "#475569" : "#22252e";
      ctx.fillStyle = sideHairColor;
      // 옆머리
      ctx.fillRect(-42, -24, 9, 24);
      ctx.fillRect(33, -24, 9, 24);
      if (stage <= 3) {
        const capH = stage === 1 ? 18 : stage === 2 ? 12 : 7;
        ctx.beginPath();
        ctx.moveTo(-36, -32);
        ctx.lineTo(0, -48 - capH * 0.4);
        ctx.lineTo(36, -32);
        ctx.lineTo(26, -24);
        ctx.lineTo(-26, -24);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 정수리 반짝 하이라이트 (4~5단계 또는 가발 벗겨짐)
    if (stage >= 4 || opts.wigOff) {
      const pulse = 0.65 + 0.35 * Math.sin(t * 7);
      ctx.save();
      ctx.translate(14, -40);
      ctx.fillStyle = `rgba(255, 250, 170, ${pulse})`;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? (stage === 5 || opts.wigOff ? 13 : 8) : 3;
        ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 안경 프레임
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 3.2;
    ctx.strokeRect(-30, -14, 22, 16);
    ctx.strokeRect(8, -14, 22, 16);
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.lineTo(8, -7);
    ctx.stroke();

    // 눈 & 눈썹 (표정 5단계)
    ctx.strokeStyle = "#111827";
    ctx.fillStyle = "#111827";
    ctx.lineWidth = 3;

    if (opts.flinch || opts.wigOff) {
      // > < 충격 눈
      ctx.beginPath();
      ctx.moveTo(-24, -10);
      ctx.lineTo(-14, -6);
      ctx.lineTo(-24, -2);
      ctx.moveTo(24, -10);
      ctx.lineTo(14, -6);
      ctx.lineTo(24, -2);
      ctx.stroke();
    } else if (stage === 5) {
      // 대성통곡 ㅠㅠ
      ctx.beginPath();
      ctx.moveTo(-26, -5);
      ctx.lineTo(-12, -5);
      ctx.moveTo(12, -5);
      ctx.lineTo(26, -5);
      ctx.stroke();
      // 쏟아지는 눈물 물줄기
      ctx.fillStyle = "#60a5fa";
      const drip = (t * 28) % 10;
      ctx.fillRect(-23, -3, 6, 26 + drip * 0.4);
      ctx.fillRect(17, -3, 6, 26 + drip * 0.4);
    } else {
      // 눈동자
      const pupilR = opts.warnStage === "watch" ? 4.2 : 3.2;
      ctx.beginPath();
      ctx.arc(-19, -6, pupilR, 0, Math.PI * 2);
      ctx.arc(19, -6, pupilR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 눈썹
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (stage === 1 && opts.warnStage !== "watch") {
      // 진지·의기양양
      ctx.moveTo(-29, -20);
      ctx.lineTo(-10, -18);
      ctx.moveTo(10, -18);
      ctx.lineTo(29, -20);
    } else if (stage === 2 && opts.warnStage !== "watch") {
      // 갸우뚱·서늘 (한쪽 올림)
      ctx.moveTo(-29, -18);
      ctx.lineTo(-10, -21);
      ctx.moveTo(10, -17);
      ctx.lineTo(29, -16);
    } else if (opts.warnStage === "watch" || opts.warnStage === "alert") {
      // 찌푸린 분노 눈썹
      ctx.moveTo(-29, -22);
      ctx.lineTo(-10, -15);
      ctx.moveTo(10, -15);
      ctx.lineTo(29, -22);
    } else {
      // 3~5단계: 팔자 눈썹
      ctx.moveTo(-29, -15);
      ctx.lineTo(-10, -23);
      ctx.moveTo(10, -23);
      ctx.lineTo(29, -15);
    }
    ctx.stroke();

    // 땀방울 (3단계+) & 눈물 글썽 (4단계 또는 소심 교수)
    if (stage >= 3) {
      ctx.fillStyle = "#93c5fd";
      ctx.beginPath();
      ctx.moveTo(33, -22);
      ctx.lineTo(38, -11);
      ctx.arc(33, -11, 5, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    }
    if (stage === 4 || (opts.profId === "crybaby" && opts.pulledCount >= 10 && stage < 5)) {
      ctx.fillStyle = "#60a5fa";
      ctx.beginPath();
      ctx.arc(-20, 3, 3.6, 0, Math.PI * 2);
      ctx.arc(20, 3, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 코 & 콧수염
    ctx.fillStyle = "#d99d76";
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(5, 8);
    ctx.lineTo(-4, 8);
    ctx.closePath();
    ctx.fill();

    // 입 모양
    ctx.strokeStyle = "#7c2d12";
    ctx.fillStyle = "#7c2d12";
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (opts.questionActive) {
      // 신나서 설명 중 ^^
      ctx.arc(0, 16, 8, 0.1, Math.PI - 0.1);
      ctx.stroke();
    } else if (opts.flinch || opts.wigOff || stage === 5) {
      // 크게 벌린 통곡 입
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.moveTo(-12, 16);
      ctx.lineTo(12, 16);
      ctx.lineTo(9, 28);
      ctx.lineTo(-9, 28);
      ctx.closePath();
      ctx.fill();
    } else if (stage === 1) {
      ctx.moveTo(-9, 19);
      ctx.lineTo(9, 18);
      ctx.stroke();
    } else if (stage === 2) {
      ctx.moveTo(-10, 20);
      ctx.lineTo(9, 17);
      ctx.stroke();
    } else {
      // 3~4단계: 입 삐죽/시무룩
      ctx.moveTo(-10, 23);
      ctx.lineTo(0, 17);
      ctx.lineTo(10, 23);
      ctx.stroke();
    }

    ctx.restore();

    // 거울 내 작은 상태 배지
    if (opts.warnStage === "alert" || opts.warnStage === "watch") {
      ctx.fillStyle = opts.warnStage === "watch" ? "#ef4444" : "#f59e0b";
      ctx.font = '900 22px "NotoKR", sans-serif';
      ctx.textAlign = "left";
      ctx.fillText(opts.warnStage === "watch" ? "👁️ 감시!" : "!", 12, 28);
    }
  }
}
