// '표정 거울' PIP: 뽑힌 가닥 수에 따른 5단계 표정 (고해상도 캔버스, 글자 없음)

const STAGES = [
  { max: 9, stage: 1, color: "#3ddc97" },
  { max: 19, stage: 2, color: "#ffd23f" },
  { max: 31, stage: 3, color: "#ff9f43" },
  { max: 42, stage: 4, color: "#ff6b6b" },
  { max: 999, stage: 5, color: "#e879f9" },
];

const PROF_LOOK = {
  hothead: { jacket: "#7a2e2e", tie: "#e03b3b", hair: "#26232a" },
  crybaby: { jacket: "#3b526b", tie: "#6ca6d9", hair: "#3a404a" },
  wig: { jacket: "#2f3542", tie: "#8b5cf6", hair: "#1c1c22" },
};

export class ExpressionMirror {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.S = 128;
    this.dpr = 2;
    canvas.width = this.S * this.dpr;
    canvas.height = this.S * this.dpr;
    this.flinch = 0;
    this.lastStage = 0;
    this.blinkT = 2;
    this.blink = 0;
    this.stageBump = 0;
  }

  getStageInfo(pulledCount, profId) {
    const eff = profId === "crybaby" ? pulledCount + 5 : pulledCount;
    for (const row of STAGES) if (eff <= row.max) return row;
    return STAGES[4];
  }

  triggerFlinch() {
    this.flinch = 0.42;
  }

  update(dt, st) {
    this.flinch = Math.max(0, this.flinch - dt);
    this.stageBump = Math.max(0, this.stageBump - dt * 2.5);
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blink = 0.14;
      this.blinkT = 2.2 + Math.random() * 2.6;
    }
    this.blink = Math.max(0, this.blink - dt);
    const meta = this.getStageInfo(st.pulledCount, st.profId);
    if (meta.stage !== this.lastStage) {
      if (this.lastStage) this.stageBump = 1;
      this.lastStage = meta.stage;
    }
    this.draw(meta, st);
  }

  draw(meta, o) {
    const ctx = this.ctx;
    const S = this.S;
    const stage = meta.stage;
    const t = o.time || 0;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    const watch = o.warnStage === "watch" && !o.isFakeTurn;
    const alert = o.warnStage === "alert";
    const look = PROF_LOOK[o.profId] || PROF_LOOK.hothead;

    // 배경
    const bg = ctx.createRadialGradient(S / 2, S * 0.42, 8, S / 2, S / 2, S * 0.75);
    if (watch) {
      bg.addColorStop(0, "#ff7a6b");
      bg.addColorStop(1, "#8e1d1d");
    } else if (alert) {
      bg.addColorStop(0, "#ffd58a");
      bg.addColorStop(1, "#b5651d");
    } else {
      bg.addColorStop(0, "#e9f3f0");
      bg.addColorStop(1, "#9fc2b8");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    const shakeX = this.flinch > 0 ? Math.sin(t * 70) * 3 : stage === 5 ? Math.sin(t * 22) * 1.4 : alert ? Math.sin(t * 50) * 1.2 : 0;
    const bob = Math.sin(t * 2.4) * 1.2;
    const sq = 1 + this.stageBump * 0.12;
    ctx.save();
    ctx.translate(S / 2 + shakeX, S * 0.6 + bob);
    ctx.scale(sq, 2 - sq);

    // 어깨·재킷
    ctx.fillStyle = look.jacket;
    ctx.beginPath();
    ctx.moveTo(-56, 64);
    ctx.quadraticCurveTo(-50, 26, -20, 22);
    ctx.lineTo(20, 22);
    ctx.quadraticCurveTo(50, 26, 56, 64);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f4f1ea";
    ctx.beginPath();
    ctx.moveTo(-14, 22);
    ctx.lineTo(0, 42);
    ctx.lineTo(14, 22);
    ctx.fill();
    ctx.fillStyle = look.tie;
    ctx.beginPath();
    ctx.moveTo(-4, 26);
    ctx.lineTo(4, 26);
    ctx.lineTo(6, 48);
    ctx.lineTo(0, 54);
    ctx.lineTo(-6, 48);
    ctx.fill();

    // 귀
    const skin = watch ? "#f59f86" : "#f6c9a2";
    ctx.fillStyle = skin;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 38, -6, 8, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 얼굴
    const fg = ctx.createRadialGradient(-10, -24, 6, 0, -8, 44);
    fg.addColorStop(0, watch ? "#ffb59f" : "#ffdcbd");
    fg.addColorStop(1, skin);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(0, -8, 37, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    if (watch || stage >= 4) {
      ctx.fillStyle = watch ? "rgba(255,60,60,0.25)" : "rgba(255,110,140,0.22)";
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 22, 8, 8, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 머리숱 (남은 가닥 비율만큼 컬)
    const remain = Math.max(0, 1 - (o.pulledCount || 0) / 50);
    if (!o.wigOff) {
      ctx.fillStyle = look.hair;
      ctx.strokeStyle = look.hair;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 34, -18, 7, 16, s * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      const curls = Math.round(remain * 11);
      ctx.lineWidth = 4.2;
      ctx.lineCap = "round";
      for (let i = 0; i < curls; i++) {
        const a = Math.PI * (1.12 + (i / 10) * 0.76);
        const x = Math.cos(a) * 30;
        const y = -8 + Math.sin(a) * 36;
        const sway = Math.sin(t * 3 + i) * 0.25;
        ctx.beginPath();
        ctx.arc(x + 3, y - 4, 5.5, Math.PI * (0.6 + sway), Math.PI * (2.3 + sway));
        ctx.stroke();
      }
    } else {
      // 공중에 뜬 가발
      ctx.fillStyle = look.hair;
      ctx.save();
      ctx.translate(14, -66 + Math.sin(t * 12) * 2);
      ctx.rotate(0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 12, 0, Math.PI, 0);
      ctx.fill();
      ctx.restore();
    }
    // 대머리 반짝
    const shine = o.wigOff ? 1 : Math.pow(1 - remain, 0.8);
    if (shine > 0.05) {
      ctx.fillStyle = `rgba(255,255,255,${0.55 * shine})`;
      ctx.beginPath();
      ctx.ellipse(-8, -38, 10 * shine + 3, 4 * shine + 1.5, -0.3, 0, Math.PI * 2);
      ctx.fill();
      if (stage === 5 || o.wigOff) {
        const p = 0.6 + 0.4 * Math.sin(t * 9);
        ctx.save();
        ctx.translate(12, -44);
        ctx.rotate(t * 2);
        ctx.fillStyle = `rgba(255,248,170,${p})`;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? 10 : 3;
          const a = (i / 8) * Math.PI * 2;
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.fill();
        ctx.restore();
      }
    }

    // 안경
    ctx.strokeStyle = "#1c1f26";
    ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.arc(s * 15, -6, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-4, -7);
    ctx.quadraticCurveTo(0, -10, 4, -7);
    ctx.stroke();

    // 눈
    const happy = o.questionActive;
    const shock = this.flinch > 0 || o.wigOff;
    ctx.fillStyle = "#14161c";
    ctx.strokeStyle = "#14161c";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (const s of [-1, 1]) {
      const ex = s * 15;
      const ey = -6;
      ctx.beginPath();
      if (shock) {
        ctx.moveTo(ex - 6, ey - 4);
        ctx.lineTo(ex + 1 * s, ey);
        ctx.lineTo(ex - 6, ey + 4);
        if (s > 0) {
          ctx.moveTo(ex + 6, ey - 4);
          ctx.lineTo(ex - 1, ey);
          ctx.lineTo(ex + 6, ey + 4);
        }
        ctx.stroke();
      } else if (happy) {
        ctx.arc(ex, ey + 3, 5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (stage === 5) {
        ctx.moveTo(ex - 6, ey);
        ctx.lineTo(ex + 6, ey);
        ctx.stroke();
      } else if (this.blink > 0 && !watch) {
        ctx.moveTo(ex - 5, ey);
        ctx.lineTo(ex + 5, ey);
        ctx.stroke();
      } else {
        const r = watch ? 5 : stage >= 4 ? 5.2 : 3.6;
        const dx = stage === 2 ? 2.5 : 0;
        ctx.arc(ex + dx, ey, r, 0, Math.PI * 2);
        ctx.fill();
        if (stage >= 4 || watch) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(ex + dx - 1.5, ey - 1.8, 1.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#14161c";
        }
        if (stage === 1 && !watch) {
          // 의기양양: 윗눈꺼풀
          ctx.fillStyle = skin;
          ctx.fillRect(ex - 7, ey - 7, 14, 5);
          ctx.fillStyle = "#14161c";
        }
      }
    }

    // 눈썹
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = look.hair;
    const brow = (x1, y1, x2, y2) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    if (watch) {
      brow(-26, -24, -7, -17);
      brow(7, -17, 26, -24);
    } else if (stage === 1) {
      brow(-25, -21, -7, -22);
      brow(7, -22, 25, -21);
    } else if (stage === 2) {
      brow(-25, -20, -7, -20);
      brow(7, -25, 25, -27);
    } else {
      brow(-25, -18, -7, -26);
      brow(7, -26, 25, -18);
    }

    // 코 + 콧수염
    ctx.fillStyle = "#e9a07a";
    ctx.beginPath();
    ctx.ellipse(0, 6, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = look.hair;
    ctx.beginPath();
    ctx.ellipse(-8, 14, 9, 3.6, 0.15, 0, Math.PI * 2);
    ctx.ellipse(8, 14, 9, 3.6, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // 입
    ctx.strokeStyle = "#6b1d12";
    ctx.fillStyle = "#6b1d12";
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (happy) {
      ctx.arc(0, 20, 8, 0.1, Math.PI - 0.1);
      ctx.fill();
    } else if (watch) {
      ctx.ellipse(0, 24, 8, 5 + Math.abs(Math.sin(t * 14)) * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (stage === 5 || shock) {
      ctx.ellipse(0, 26, 10, 8 + Math.abs(Math.sin(t * 16)) * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff7d8c";
      ctx.beginPath();
      ctx.ellipse(0, 30, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (stage === 1) {
      ctx.moveTo(-8, 22);
      ctx.quadraticCurveTo(2, 26, 10, 19);
      ctx.stroke();
    } else if (stage === 2) {
      ctx.moveTo(-8, 23);
      ctx.lineTo(8, 22);
      ctx.stroke();
    } else if (stage === 3) {
      ctx.moveTo(-9, 24);
      for (let i = 0; i <= 6; i++) ctx.lineTo(-9 + i * 3, 24 + (i % 2 ? -2 : 1));
      ctx.stroke();
    } else {
      // 4: 입 삐죽 + 떨림
      const q = Math.sin(t * 30) * 0.8;
      ctx.moveTo(-9, 26 + q);
      ctx.quadraticCurveTo(0, 18, 9, 26 - q);
      ctx.stroke();
    }

    // 땀·눈물
    if (stage >= 3 && !watch) {
      ctx.fillStyle = "#8fd0ff";
      const dy = (t * 14) % 10;
      ctx.beginPath();
      ctx.moveTo(32, -26 + dy);
      ctx.quadraticCurveTo(38, -16 + dy, 32, -12 + dy);
      ctx.quadraticCurveTo(26, -16 + dy, 32, -26 + dy);
      ctx.fill();
    }
    if (stage === 4 || (o.profId === "crybaby" && o.pulledCount >= 10 && stage < 5)) {
      ctx.fillStyle = "#5fb3ff";
      for (const s of [-1, 1]) {
        const d = (t * 18 + (s > 0 ? 5 : 0)) % 14;
        ctx.beginPath();
        ctx.arc(s * 15, 6 + d, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (stage === 5) {
      ctx.fillStyle = "rgba(95,179,255,0.9)";
      const w = 5 + Math.sin(t * 20);
      for (const s of [-1, 1]) {
        ctx.fillRect(s * 15 - w / 2, -2, w, 40);
      }
    }
    ctx.restore();

    // ! 표시
    if (alert || watch) {
      ctx.fillStyle = watch ? "#ffffff" : "#c2410c";
      ctx.font = '900 30px "Teko", "NotoKR", sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("!", 10, 4 + (alert ? Math.sin(t * 30) * 1.5 : 0));
    }

    // 단계 점 5개
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(S / 2 - 24 + i * 12, S - 9, i < stage ? 3.6 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = i < stage ? meta.color : "rgba(0,0,0,0.22)";
      ctx.fill();
    }
  }
}
