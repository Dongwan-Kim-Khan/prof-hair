// 책상 위 3D 아이패드 속 가짜 에타 앱 (실시간 시세·판매·드립 피드·아이템 3종·엔딩 도감)
import {
  ENDINGS,
  ENDING_ORDER,
  HAIR_GRADES,
  INITIAL_ETA_POSTS,
  SHOP_ITEMS,
  TUITION_GOAL,
} from "./constants.js";

export class EverytimeApp {
  constructor(dom, callbacks) {
    this.dom = dom;
    this.cb = callbacks;
    this.activeTab = "market";
    this.prices = { normal: 15000, gray: 36000, gold: 125000 };
    this.history = [15000, 15500, 14800, 16200, 15900];
    this.posts = [];
    this.unreadFeed = 0;
    this.priceTimer = 0;
    this.open = false;
    this._lastStateRef = null;

    this._bindTabs();
  }

  _bindTabs() {
    this.dom.tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.cb.onTapSound();
        this.activeTab = btn.dataset.tab;
        if (this.activeTab === "feed") this.unreadFeed = 0;
        this.render();
      });
    });

    this.dom.closeBtn.addEventListener("click", () => {
      this.cb.onTapSound();
      this.hide();
    });

    this.dom.backdrop.addEventListener("click", (e) => {
      if (e.target === this.dom.backdrop) {
        this.cb.onTapSound();
        this.hide();
      }
    });
  }

  reset(profCfg) {
    const mult = profCfg?.priceMult || 1.0;
    this.prices = {
      normal: Math.round(HAIR_GRADES.normal.basePrice * mult),
      gray: Math.round(HAIR_GRADES.gray.basePrice * mult),
      gold: Math.round(HAIR_GRADES.gold.basePrice * mult),
    };
    this.history = [this.prices.normal, this.prices.normal, this.prices.normal];
    this.posts = INITIAL_ETA_POSTS.map((p) => ({ ...p }));
    this.unreadFeed = 0;
    this.priceTimer = 0;
    this.activeTab = "market";
  }

  addPost(title, body, { author = "익명", hot = false } = {}) {
    this.posts.unshift({ author, time: "방금", title, body, hot });
    if (this.posts.length > 24) this.posts.length = 24;
    if (!this.open || this.activeTab !== "feed") {
      this.unreadFeed += 1;
    }
    if (this.open) this.render();
  }

  update(dt, state) {
    this._lastStateRef = state;
    this.priceTimer += dt;
    if (this.priceTimer >= 3.0) {
      this.priceTimer = 0;
      const mult = state.prof?.priceMult || 1.0;
      const spurtBoost = state.isSpurt ? 1.55 : 1.0;
      for (const grade of ["normal", "gray", "gold"]) {
        const base = HAIR_GRADES[grade].basePrice * mult * spurtBoost;
        const swing = 0.8 + Math.random() * 0.45;
        this.prices[grade] = Math.round((base * swing) / 500) * 500;
      }
      this.history.push(this.prices.normal);
      if (this.history.length > 14) this.history.shift();
      if (this.open && this.activeTab === "market") {
        this.render();
      }
    }
  }

  show(state, tab = null) {
    this._lastStateRef = state;
    if (tab) this.activeTab = tab;
    if (this.activeTab === "feed") this.unreadFeed = 0;
    this.open = true;
    this.dom.backdrop.classList.remove("hidden");
    this.render();
  }

  hide() {
    this.open = false;
    this.dom.backdrop.classList.add("hidden");
    this.cb.onClose?.();
  }

  setWarningBanner(warnStage) {
    const el = this.dom.warnBanner;
    if (!el) return;
    if (warnStage === "alert") {
      el.textContent = "⚠️ 교수님 어깨 움찔! 곧 뒤돌아봅니다 — 아이패드 닫고 숨으세요!";
      el.className = "eta-warn alert";
    } else if (warnStage === "watch") {
      el.textContent = "🚨 뒤돌아보셨다! 조심하세요!";
      el.className = "eta-warn watch";
    } else {
      el.className = "eta-warn hidden";
    }
  }

  getIpadPreviewSummary() {
    return {
      normalPrice: this.prices.normal,
      unread: this.unreadFeed,
      topPost: this.posts[0]?.title || "에타 암시장 접속 중",
    };
  }

  render() {
    const st = this._lastStateRef;
    if (!st) return;

    this.dom.tabs.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === this.activeTab);
    });
    const feedTab = this.dom.tabs.find((b) => b.dataset.tab === "feed");
    if (feedTab) {
      feedTab.textContent = this.unreadFeed > 0 ? `💬 피드 (${this.unreadFeed})` : "💬 피드";
    }
    this.dom.cashBadge.textContent = `보유 ₩${st.cash.toLocaleString("ko-KR")}`;

    if (this.activeTab === "market") this._renderMarket(st);
    else if (this.activeTab === "feed") this._renderFeed();
    else if (this.activeTab === "shop") this._renderShop(st);
    else if (this.activeTab === "dex") this._renderDex(st);
  }

  _renderMarket(st) {
    const inv = st.inventory;
    const totalHoldValue =
      inv.normal * this.prices.normal +
      inv.gray * this.prices.gray +
      inv.gold * this.prices.gold;
    const goalPct = Math.min(100, Math.round((st.cash / TUITION_GOAL) * 100));
    const canRetire = st.cash >= TUITION_GOAL && st.phase === "PLAYING";

    const rows = [
      { key: "normal", name: "일반 검은 가닥 (N)", count: inv.normal, price: this.prices.normal },
      { key: "gray", name: "새치 (R · 희귀)", count: inv.gray, price: this.prices.gray },
      { key: "gold", name: "황금 정수리 가닥 (SSR)", count: inv.gold, price: this.prices.gold },
    ];

    this.dom.body.innerHTML = `
      <div class="eta-card">
        <div class="eta-row-between">
          <div>
            <div class="eta-muted">실시간 모발 암시장 시세 ${st.isSpurt ? '<span class="eta-hot">🔥 스퍼트 피크!</span>' : ""}</div>
            <div class="eta-big-price">일반 1가닥 ₩${this.prices.normal.toLocaleString("ko-KR")}</div>
          </div>
          <canvas id="etaSparkCanvas" width="136" height="46" class="eta-spark"></canvas>
        </div>
        <div class="eta-goal-wrap">
          <div class="eta-row-between">
            <span>휴학 등록금 목표 (₩500,000)</span>
            <b>₩${st.cash.toLocaleString("ko-KR")} (${goalPct}%)</b>
          </div>
          <div class="eta-bar"><i style="width:${goalPct}%"></i></div>
          ${
            canRetire
              ? `<button class="eta-btn danger full" id="etaRetireBtn">📄 목표 달성! 휴학계 제출하기 (벼락부자 엔딩)</button>`
              : ""
          }
        </div>
      </div>

      <div class="eta-list">
        ${rows
          .map(
            (r) => `
          <div class="eta-item">
            <div>
              <div class="eta-item-title">${r.name}</div>
              <div class="eta-muted">시세 ₩${r.price.toLocaleString("ko-KR")} · 보유 <b>${r.count}개</b></div>
            </div>
            <button class="eta-btn primary" data-sell="${r.key}" ${r.count <= 0 ? "disabled" : ""}>판매</button>
          </div>
        `
          )
          .join("")}
      </div>

      <button class="eta-btn accent full" id="etaSellAllBtn" ${totalHoldValue <= 0 ? "disabled" : ""}>
        전부 암시장에 팔기 (+₩${totalHoldValue.toLocaleString("ko-KR")})
      </button>
      <p class="eta-tip">※ 에타에 판 가닥은 성적 협상 보유 가닥에서 차감됩니다!</p>
    `;

    this._drawSparkline();

    this.dom.body.querySelectorAll("[data-sell]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.sell;
        this.cb.onSellGrade(key, this.prices[key]);
        this.render();
      });
    });

    const sellAll = this.dom.body.querySelector("#etaSellAllBtn");
    if (sellAll) {
      sellAll.addEventListener("click", () => {
        this.cb.onSellAll(this.prices);
        this.render();
      });
    }

    const retireBtn = this.dom.body.querySelector("#etaRetireBtn");
    if (retireBtn) {
      retireBtn.addEventListener("click", () => {
        this.hide();
        this.cb.onTriggerEtaRich();
      });
    }
  }

  _drawSparkline() {
    const c = this.dom.body.querySelector("#etaSparkCanvas");
    if (!c) return;
    const ctx = c.getContext("2d");
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);
    const arr = this.history;
    if (arr.length < 2) return;
    const min = Math.min(...arr) * 0.94;
    const max = Math.max(...arr) * 1.06;
    const span = Math.max(100, max - min);
    ctx.strokeStyle = "#f91f15";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    arr.forEach((v, i) => {
      const x = (i / (arr.length - 1)) * (w - 8) + 4;
      const y = h - 5 - ((v - min) / span) * (h - 10);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  _renderFeed() {
    this.dom.body.innerHTML = `
      <div class="eta-feed">
        ${this.posts
          .map(
            (p) => `
          <article class="eta-post ${p.hot ? "hot" : ""}">
            <div class="eta-post-meta">
              <span>${p.author}</span>
              <span>${p.time}</span>
            </div>
            <div class="eta-post-title">${p.title}</div>
            <div class="eta-post-body">${p.body}</div>
          </article>
        `
          )
          .join("")}
      </div>
    `;
  }

  _renderShop(st) {
    this.dom.body.innerHTML = `
      <div class="eta-list">
        ${SHOP_ITEMS.map((item) => {
          const owned = st.items[item.id] > 0;
          const canBuy = st.cash >= item.price && !owned && st.phase === "PLAYING";
          return `
            <div class="eta-item shop">
              <div>
                <div class="eta-item-title">${item.icon} ${item.name}</div>
                <div class="eta-muted">${item.desc}</div>
              </div>
              <button class="eta-btn ${owned ? "owned" : "primary"}" data-buy="${item.id}" ${
            canBuy ? "" : "disabled"
          }>
                ${owned ? "보유중" : `₩${(item.price / 1000).toFixed(0)}k`}
              </button>
            </div>
          `;
        }).join("")}
      </div>
      <p class="eta-tip">팁: 가닥을 뽑아 시세 탭에서 판 돈으로 아이템을 살 수 있습니다.</p>
    `;

    this.dom.body.querySelectorAll("[data-buy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.buy;
        this.cb.onBuyItem(id);
        this.render();
      });
    });
  }

  _renderDex(st) {
    const unlocked = new Set(st.save.unlockedEndings || []);
    const hasPerfectCover = (st.save.achievements || []).includes("perfect_cover");
    this.dom.body.innerHTML = `
      <div class="eta-dex-head">
        <span>엔딩 도감 <b>${unlocked.size} / ${ENDING_ORDER.length}</b></span>
        <span>최고 기록 <b>${st.save.bestStrands}가닥</b></span>
      </div>
      <div class="eta-dex-ach ${hasPerfectCover ? "done" : ""}">
        🕶️ 히든 업적 [완벽한 은폐] ${hasPerfectCover ? "— 달성 완료!" : "— 가발 벗겨진 뒤 0.8초 내 재착용"}
      </div>
      <div class="eta-dex-grid">
        ${ENDING_ORDER.map((id) => {
          const e = ENDINGS[id];
          const ok = unlocked.has(id);
          return `
            <div class="eta-dex-card ${ok ? "unlocked" : "locked"}">
              <div class="eta-dex-stamp" style="border-color:${ok ? e.stampColor : "#cbd5e1"};color:${
            ok ? e.stampColor : "#94a3b8"
          }">${ok ? e.grade : "?"}</div>
              <div class="eta-dex-title">${ok ? e.title : "미해금 엔딩"}</div>
              <div class="eta-dex-hint">${ok ? e.sub : `힌트: ${e.hint}`}</div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }
}
