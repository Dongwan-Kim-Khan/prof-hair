// 에브리타임 앱: 수업 후 정산 · 고정가 암시장 · 피드 · 누적 통장 상점 · 엔딩 도감
import { EARLY_NEGO_MIN, ENDINGS, ENDING_ORDER, INITIAL_ETA_POSTS, SHOP_ITEMS, TUITION_GOAL } from "./constants.js";
import { getFixedPrices } from "./storage.js";

const won = (n) => `₩${Math.round(n).toLocaleString("ko-KR")}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export class EverytimeApp {
  constructor(dom, callbacks) {
    this.dom = dom;
    this.cb = callbacks;
    this.activeTab = "settlement";
    this.prices = getFixedPrices(null);
    this.posts = [];
    this.unreadFeed = 0;
    this.open = false;
    this._st = null;
    this._bind();
  }

  _bind() {
    this.dom.tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.cb.onTapSound();
        this.activeTab = btn.dataset.tab;
        if (this.activeTab === "feed") this.unreadFeed = 0;
        this.render();
      });
    });
    this.dom.closeBtn.addEventListener("click", () => {
      if (this._st?.phase === "SETTLEMENT") return;
      this.cb.onTapSound();
      this.hide();
    });
    this.dom.backdrop.addEventListener("pointerdown", (e) => {
      if (e.target === this.dom.backdrop && this._st?.phase !== "SETTLEMENT") {
        this.cb.onTapSound();
        this.hide();
      }
    });
    this.dom.body.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      if (b.dataset.buy) {
        this.cb.onBuyItem(b.dataset.buy);
      } else if (b.id === "etaSellAllBtn") {
        this.cb.onSellAll(this.prices);
      } else if (b.id === "etaNegoBtn") {
        this.hide();
        this.cb.onNegotiate();
        return;
      } else if (b.id === "etaRetireBtn") {
        this.hide();
        this.cb.onTriggerEtaRich();
        return;
      } else if (b.id === "etaNextClassBtn") {
        this.hide();
        this.cb.onNextClass();
        return;
      }
      this.render();
    });
  }

  reset(profCfg) {
    this.prices = getFixedPrices(profCfg);
    this.posts = INITIAL_ETA_POSTS.map((p) => ({ ...p }));
    this.unreadFeed = 1;
    this.activeTab = "settlement";
  }

  addPost(title, body, { author = "익명", hot = false } = {}) {
    this.posts.unshift({ author, time: "방금", title, body, hot });
    if (this.posts.length > 24) this.posts.length = 24;
    if (!this.open || this.activeTab !== "feed") this.unreadFeed += 1;
    if (this.open) this.render();
  }

  show(st, tab = null) {
    this._st = st;
    const isSettle = st.phase === "SETTLEMENT";
    if (tab) this.activeTab = tab;
    else if (!isSettle && this.activeTab === "settlement") this.activeTab = "shop";
    if (this.activeTab === "feed") this.unreadFeed = 0;
    this.open = true;
    this.dom.backdrop.classList.remove("hidden");
    this.render();
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    this.dom.backdrop.classList.add("hidden");
    this.cb.onClose?.();
  }

  setWarning(stage) {
    const el = this.dom.warnBanner;
    if (!el) return;
    const on = stage === "alert" || stage === "watch";
    el.classList.toggle("hidden", !on);
    el.classList.toggle("watch", stage === "watch");
    if (on) el.textContent = stage === "watch" ? "뒤돌아봤다!" : "! 어깨 움찔";
  }

  getIpadPreviewSummary() {
    return {
      normalPrice: this.prices.normal,
      unread: this.unreadFeed,
      topPost: this.posts[0]?.title || "",
    };
  }

  render() {
    const st = this._st;
    if (!st) return;
    const isSettle = st.phase === "SETTLEMENT";
    if (!isSettle && this.activeTab === "settlement") this.activeTab = "shop";
    if (this.dom.tabsEl) this.dom.tabsEl.classList.toggle("cols-3", !isSettle);
    if (this.dom.closeBtn) this.dom.closeBtn.classList.toggle("hidden", isSettle);
    if (this.dom.roomTitle) {
      this.dom.roomTitle.textContent = isSettle ? "🔔 301호 수업 종료" : "301호 암시장";
    }
    this.dom.tabs.forEach((b) => {
      const isSettleTab = b.dataset.tab === "settlement";
      b.classList.toggle("hidden", isSettleTab && !isSettle);
      b.classList.toggle("active", b.dataset.tab === this.activeTab);
      if (b.dataset.tab === "feed") b.dataset.count = this.unreadFeed > 0 ? String(this.unreadFeed) : "";
    });
    this.dom.cashBadge.textContent = `통장 ${won(st.wallet || 0)}`;
    if (this.activeTab === "settlement" && isSettle) this._settlement(st);
    else if (this.activeTab === "feed") this._feed();
    else if (this.activeTab === "shop") this._shop(st);
    else this._dex(st);
  }

  _estimateNego(st) {
    const inv = st.inventory;
    const by = st.pulledByGrade;
    if (by.normal === 0 && by.gold === 0 && by.gray >= 3 && inv.gray >= 3) {
      return { canNego: true, label: "효자 A+" };
    }
    const c = st.pulledCount || 0;
    if (c >= 48) return { canNego: true, label: "A+" };
    if (c >= 40) return { canNego: true, label: "A0" };
    if (c >= 30) return { canNego: true, label: "B+" };
    if (c >= 20) return { canNego: true, label: "B0" };
    if (c >= EARLY_NEGO_MIN) return { canNego: true, label: "C+" };
    return { canNego: false, label: `미달 (${EARLY_NEGO_MIN}+필요)` };
  }

  _shopRowsHtml(st) {
    const wallet = st.wallet || 0;
    const canBuyPhase = st.phase === "SETTLEMENT" || st.phase === "TITLE" || st.phase === "ENDING";
    return `<div class="eta-shop">${SHOP_ITEMS.map((it) => {
      const owned = (st.items?.[it.id] || 0) > 0;
      const can = wallet >= it.price && !owned && canBuyPhase;
      return `
        <div class="eta-shop-item ${owned ? "owned" : ""}">
          <span class="eta-shop-ico">${it.icon}</span>
          <div class="eta-shop-txt"><b>${esc(it.name)}</b><span>${esc(it.desc)}</span></div>
          <button class="eta-btn" data-buy="${it.id}" ${can ? "" : "disabled"}>${owned ? "보유 중" : `₩${it.price / 1000}k`}</button>
        </div>`;
    }).join("")}</div>`;
  }

  _settlement(st) {
    const inv = st.inventory;
    const p = this.prices;
    const hold = inv.normal * p.normal + inv.gray * p.gray + inv.gold * p.gold;
    const wallet = st.wallet || 0;
    const pct = Math.min(100, Math.round((wallet / TUITION_GOAL) * 100));
    const nego = this._estimateNego(st);
    const canRetire = wallet >= TUITION_GOAL;
    const miniPosts = this.posts.slice(0, 2);

    this.dom.body.innerHTML = `
      <div class="eta-settle-card">
        <div class="eta-settle-top">
          <span>${esc(st.prof?.name || "교수님")} · 고정 매입가</span>
          <b>수확 ${st.pulledCount}가닥</b>
        </div>
        <div class="eta-harvest-chips">
          <div class="eta-hchip"><small>일반(N)</small><b>×${inv.normal}</b><em>${won(p.normal)}</em></div>
          <div class="eta-hchip"><small>새치(R)</small><b>×${inv.gray}</b><em>${won(p.gray)}</em></div>
          <div class="eta-hchip gold"><small>황금(SSR)</small><b>×${inv.gold}</b><em>${won(p.gold)}</em></div>
        </div>
        <div class="eta-choice-grid">
          <button class="eta-choice-btn eta-nego-btn" id="etaNegoBtn" ${nego.canNego ? "" : "disabled"}>
            <span>🤝 성적 협상하기</span>
            <small>${esc(nego.label)}</small>
          </button>
          <button class="eta-choice-btn eta-sell-btn" id="etaSellAllBtn" ${hold > 0 ? "" : "disabled"}>
            <span>💸 에타에 전량 매각</span>
            <small>${hold > 0 ? `+${won(hold)}` : st.soldThisRound ? "매각 완료!" : "수확 없음"}</small>
          </button>
        </div>
      </div>

      <div class="eta-goal">
        <div class="eta-goal-top"><span>휴학 자금 (${won(wallet)} / ${won(TUITION_GOAL)})</span><b>${pct}%</b></div>
        <div class="eta-bar"><i style="width:${pct}%"></i></div>
        ${canRetire ? `<button class="eta-retire-btn" id="etaRetireBtn">✈️ 50만 원 달성! 휴학계 내기</button>` : ""}
      </div>

      <div class="eta-mini-feed">
        ${miniPosts
          .map(
            (post) => `
          <article class="eta-post ${post.hot ? "hot" : ""}">
            <div class="eta-post-meta"><span>${esc(post.author)}</span><span>${esc(post.time)}</span></div>
            <div class="eta-post-title">${esc(post.title)}</div>
            <div class="eta-post-body">${esc(post.body)}</div>
          </article>`
          )
          .join("")}
      </div>

      <div class="eta-section-title">🛒 쉬는 시간 상점 (다음 교시 자동 장착)</div>
      ${this._shopRowsHtml(st)}

      <button class="eta-next-btn" id="etaNextClassBtn">🚪 다음 교시 들어가기</button>
    `;
  }

  _feed() {
    this.dom.body.innerHTML = `<div class="eta-feed">${this.posts
      .map(
        (p) => `
        <article class="eta-post ${p.hot ? "hot" : ""}">
          <div class="eta-post-meta"><span>${esc(p.author)}</span><span>${esc(p.time)}</span></div>
          <div class="eta-post-title">${esc(p.title)}</div>
          <div class="eta-post-body">${esc(p.body)}</div>
        </article>`
      )
      .join("")}</div>`;
  }

  _shop(st) {
    const wallet = st.wallet || 0;
    const pct = Math.min(100, Math.round((wallet / TUITION_GOAL) * 100));
    this.dom.body.innerHTML = `
      <div class="eta-goal" style="margin-top:0;margin-bottom:10px">
        <div class="eta-goal-top"><span>누적 통장 · 휴학 자금 (${won(wallet)} / ${won(TUITION_GOAL)})</span><b>${pct}%</b></div>
        <div class="eta-bar"><i style="width:${pct}%"></i></div>
        ${wallet >= TUITION_GOAL ? `<button class="eta-retire-btn" id="etaRetireBtn">✈️ 50만 원 달성! 휴학계 내기</button>` : ""}
      </div>
      ${this._shopRowsHtml(st)}
    `;
  }

  _dex(st) {
    const unlocked = new Set(st.save.unlockedEndings || []);
    const cover = (st.save.achievements || []).includes("perfect_cover");
    this.dom.body.innerHTML = `
      <div class="eta-dex-head"><b>${unlocked.size}<small>/8</small></b><span>최고 ${st.save.bestStrands}가닥 · 통장 ${won(st.wallet || 0)}</span>${
        cover ? '<span class="eta-ach">완벽한 은폐</span>' : ""
      }</div>
      <div class="eta-dex">${ENDING_ORDER.map((id) => {
        const e = ENDINGS[id];
        const ok = unlocked.has(id);
        return `
          <div class="eta-dex-card ${ok ? "on" : ""}" style="--c:${e.stampColor}">
            <span class="eta-dex-stamp">${ok ? esc(e.grade) : "?"}</span>
            <b>${ok ? esc(e.title) : "???"}</b>
            <small>${ok ? "" : esc(e.hint)}</small>
          </div>`;
      }).join("")}</div>
      <div class="eta-credit">BGM: "Fluffing a Duck" — Kevin MacLeod (incompetech.com · CC BY 4.0)</div>`;
  }
}
