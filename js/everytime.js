// 책상 위 3D 아이패드 속 가짜 에타 앱 (시세·판매 · 피드 · 아이템 3종 · 엔딩 도감)
import { ENDINGS, ENDING_ORDER, HAIR_GRADES, INITIAL_ETA_POSTS, SHOP_ITEMS, TUITION_GOAL } from "./constants.js";
import { rng } from "./util.js";

const won = (n) => `₩${Math.round(n).toLocaleString("ko-KR")}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const GRADE_ROWS = [
  { key: "normal", name: "일반", dot: "#24252b" },
  { key: "gray", name: "새치", dot: "#dfe7f1" },
  { key: "gold", name: "황금", dot: "#ffc83d" },
];

export class EverytimeApp {
  constructor(dom, callbacks) {
    this.dom = dom;
    this.cb = callbacks;
    this.activeTab = "market";
    this.prices = { normal: 15000, gray: 36000, gold: 125000 };
    this.history = [15000, 15000];
    this.posts = [];
    this.unreadFeed = 0;
    this.priceTimer = 0;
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
      this.cb.onTapSound();
      this.hide();
    });
    this.dom.backdrop.addEventListener("pointerdown", (e) => {
      if (e.target === this.dom.backdrop) {
        this.cb.onTapSound();
        this.hide();
      }
    });
    // 이벤트 위임 (매 렌더마다 리스너를 다시 달지 않음)
    this.dom.body.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      if (b.dataset.sell) {
        this.cb.onSellGrade(b.dataset.sell, this.prices[b.dataset.sell]);
      } else if (b.dataset.buy) {
        this.cb.onBuyItem(b.dataset.buy);
      } else if (b.id === "etaSellAllBtn") {
        this.cb.onSellAll(this.prices);
      } else if (b.id === "etaRetireBtn") {
        this.hide();
        this.cb.onTriggerEtaRich();
        return;
      }
      this.render();
    });
  }

  reset(profCfg) {
    const m = profCfg?.priceMult || 1;
    this.prices = {
      normal: Math.round(HAIR_GRADES.normal.basePrice * m),
      gray: Math.round(HAIR_GRADES.gray.basePrice * m),
      gold: Math.round(HAIR_GRADES.gold.basePrice * m),
    };
    this.history = [this.prices.normal, this.prices.normal];
    this.posts = INITIAL_ETA_POSTS.map((p) => ({ ...p }));
    this.unreadFeed = 1;
    this.priceTimer = 0;
    this.activeTab = "market";
  }

  addPost(title, body, { author = "익명", hot = false } = {}) {
    this.posts.unshift({ author, time: "방금", title, body, hot });
    if (this.posts.length > 24) this.posts.length = 24;
    if (!this.open || this.activeTab !== "feed") this.unreadFeed += 1;
    if (this.open) this.render();
  }

  update(dt, st) {
    this._st = st;
    if (st.phase !== "PLAYING") return;
    this.priceTimer += dt;
    if (this.priceTimer >= 3) {
      this.priceTimer = 0;
      const m = st.prof?.priceMult || 1;
      const boost = st.isSpurt ? 1.55 : 1;
      for (const g of ["normal", "gray", "gold"]) {
        const base = HAIR_GRADES[g].basePrice * m * boost;
        this.prices[g] = Math.round((base * (0.8 + rng() * 0.45)) / 500) * 500;
      }
      this.history.push(this.prices.normal);
      if (this.history.length > 14) this.history.shift();
      if (this.open && this.activeTab === "market") this.render();
    }
  }

  show(st, tab = null) {
    this._st = st;
    if (tab) this.activeTab = tab;
    if (this.activeTab === "feed") this.unreadFeed = 0;
    this.open = true;
    this.dom.backdrop.classList.remove("hidden");
    this.dom.backdrop.classList.remove("closing");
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
    const h = this.history;
    return {
      normalPrice: this.prices.normal,
      unread: this.unreadFeed,
      topPost: this.posts[0]?.title || "",
      history: h.slice(-10),
      trendUp: h.length < 2 || h[h.length - 1] >= h[h.length - 2],
    };
  }

  render() {
    const st = this._st;
    if (!st) return;
    this.dom.tabs.forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === this.activeTab);
      if (b.dataset.tab === "feed") b.dataset.count = this.unreadFeed > 0 ? String(this.unreadFeed) : "";
    });
    this.dom.cashBadge.textContent = won(st.cash);
    if (this.activeTab === "market") this._market(st);
    else if (this.activeTab === "feed") this._feed();
    else if (this.activeTab === "shop") this._shop(st);
    else this._dex(st);
  }

  _market(st) {
    const inv = st.inventory;
    const hold = inv.normal * this.prices.normal + inv.gray * this.prices.gray + inv.gold * this.prices.gold;
    const pct = Math.min(100, Math.round((st.cash / TUITION_GOAL) * 100));
    const canRetire = st.cash >= TUITION_GOAL && st.phase === "PLAYING";
    const h = this.history;
    const up = h.length < 2 || h[h.length - 1] >= h[h.length - 2];
    this.dom.body.innerHTML = `
      <div class="eta-ticker">
        <div>
          <div class="eta-ticker-label">일반 1가닥 ${st.isSpurt ? '<span class="eta-fire">피크</span>' : ""}</div>
          <div class="eta-ticker-price ${up ? "up" : "down"}">${won(this.prices.normal)}<i>${up ? "▲" : "▼"}</i></div>
        </div>
        <canvas class="eta-spark" width="240" height="84"></canvas>
      </div>
      <div class="eta-rows">
        ${GRADE_ROWS.map(
          (r) => `
          <div class="eta-row">
            <span class="eta-dot" style="background:${r.dot}"></span>
            <span class="eta-row-name">${r.name}</span>
            <span class="eta-row-meta">${won(this.prices[r.key])}<b>× ${inv[r.key]}</b></span>
            <button class="eta-btn" data-sell="${r.key}" ${inv[r.key] <= 0 || st.phase !== "PLAYING" ? "disabled" : ""}>팔기</button>
          </div>`
        ).join("")}
      </div>
      <button class="eta-btn wide" id="etaSellAllBtn" ${hold <= 0 || st.phase !== "PLAYING" ? "disabled" : ""}>전부 팔기 +${won(hold)}</button>
      <div class="eta-goal">
        <div class="eta-goal-top"><span>휴학 자금</span><b>${pct}%</b></div>
        <div class="eta-bar"><i style="width:${pct}%"></i></div>
        ${canRetire ? `<button class="eta-btn wide hot" id="etaRetireBtn">휴학계 내기</button>` : ""}
      </div>`;
    this._spark();
  }

  _spark() {
    const c = this.dom.body.querySelector(".eta-spark");
    if (!c) return;
    const ctx = c.getContext("2d");
    const arr = this.history;
    const w = c.width;
    const hgt = c.height;
    ctx.clearRect(0, 0, w, hgt);
    if (arr.length < 2) return;
    const min = Math.min(...arr) * 0.96;
    const max = Math.max(...arr) * 1.04;
    const span = Math.max(100, max - min);
    const up = arr[arr.length - 1] >= arr[arr.length - 2];
    const col = up ? "#e5352b" : "#2563eb";
    const pts = arr.map((v, i) => [(i / (arr.length - 1)) * (w - 10) + 5, hgt - 6 - ((v - min) / span) * (hgt - 14)]);
    const g = ctx.createLinearGradient(0, 0, 0, hgt);
    g.addColorStop(0, up ? "rgba(229,53,43,0.25)" : "rgba(37,99,235,0.25)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], hgt);
    pts.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.lineTo(pts[pts.length - 1][0], hgt);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    const [lx, ly] = pts[pts.length - 1];
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(lx, ly, 6, 0, Math.PI * 2);
    ctx.fill();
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
    this.dom.body.innerHTML = `<div class="eta-shop">${SHOP_ITEMS.map((it) => {
      const owned = st.items[it.id] > 0;
      const can = st.cash >= it.price && !owned && st.phase === "PLAYING";
      return `
        <div class="eta-shop-item ${owned ? "owned" : ""}">
          <span class="eta-shop-ico">${it.icon}</span>
          <div class="eta-shop-txt"><b>${esc(it.name)}</b><span>${esc(it.desc)}</span></div>
          <button class="eta-btn" data-buy="${it.id}" ${can ? "" : "disabled"}>${owned ? "보유" : `₩${it.price / 1000}k`}</button>
        </div>`;
    }).join("")}</div>`;
  }

  _dex(st) {
    const unlocked = new Set(st.save.unlockedEndings || []);
    const cover = (st.save.achievements || []).includes("perfect_cover");
    this.dom.body.innerHTML = `
      <div class="eta-dex-head"><b>${unlocked.size}<small>/8</small></b><span>최고 ${st.save.bestStrands}가닥</span>${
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
      }).join("")}</div>`;
  }
}
