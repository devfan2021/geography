// 期末复习网站 · 交互逻辑

/* ===== 基础工具 ===== */
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}
function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}
function highlightHTML(text, tokens) {
  if (!tokens || !tokens.length) return esc(text);
  const pattern = tokens
    .filter(Boolean)
    .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .sort((a, b) => b.length - a.length)
    .join("|");
  if (!pattern) return esc(text);
  const re = new RegExp(pattern, "gi");
  let out = "", last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index === re.lastIndex) re.lastIndex++;
    out += esc(text.slice(last, m.index)) + "<mark>" + esc(m[0]) + "</mark>";
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}
// 用题目文本生成稳定 key，卡片增删位置变化也不会错位
function cardKey(c) {
  const s = c.q + "|" + c.a;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
function findCard(unitId, key) {
  const u = UNITS.find(x => x.id === Number(unitId));
  if (!u) return null;
  return u.cards.find(c => cardKey(c) === key) || null;
}
function toast(msg) {
  let t = document.getElementById("geoToast");
  if (!t) {
    t = el("div", "toast");
    t.id = "geoToast";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._id);
  toast._id = setTimeout(() => t.classList.remove("show"), 2400);
}

/* ===== 进度存储 ===== */
// v2 结构：
// { units: { u1: { cards: { [key]: 0|1|2 }, quiz: 最佳答对数, quizBest: {score,total} } },
//   pages: { fileKey: { page, scale } },
//   wrong: { "u1:key": { u, k, at } },
//   exam: { best, taken, last }, last: { u, tab, at } }
const STORE_KEY = "geo-7a-final-v2";
const LEGACY_KEY = "geo-7a-final-v1";

function emptyStore() {
  return { units: {}, pages: {}, wrong: {}, exam: { best: 0, taken: 0 }, last: null };
}
function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      const base = emptyStore();
      return {
        units: d && typeof d.units === "object" && d.units ? d.units : base.units,
        pages: d && typeof d.pages === "object" && d.pages ? d.pages : base.pages,
        wrong: d && typeof d.wrong === "object" && d.wrong ? d.wrong : base.wrong,
        exam: { ...base.exam, ...(d && typeof d.exam === "object" ? d.exam : {}) },
        last: d ? d.last || null : null
      };
    }
    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (legacyRaw) {
      const old = JSON.parse(legacyRaw);
      const data = emptyStore();
      data.pages = old && typeof old.pages === "object" && old.pages ? old.pages : {};
      UNITS.forEach(u => {
        const ou = old && old.units && old.units["u" + u.id];
        if (!ou) return;
        const st = { cards: {}, quiz: typeof ou.quiz === "number" ? ou.quiz : 0 };
        if (Array.isArray(ou.cards)) {
          ou.cards.forEach((v, i) => { if (v && u.cards[i]) st.cards[cardKey(u.cards[i])] = 2; });
        }
        data.units["u" + u.id] = st;
      });
      try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* 忽略 */ }
      return data;
    }
  } catch (e) {
    /* localStorage 不可用或数据损坏：退回内存状态，不影响使用 */
  }
  return emptyStore();
}

const store = {
  data: loadStore(),
  save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); } catch (e) { /* 忽略 */ }
  },
  unit(n) {
    const key = "u" + n;
    if (!this.data.units[key]) this.data.units[key] = { cards: {}, quiz: 0 };
    const st = this.data.units[key];
    if (!st.cards || Array.isArray(st.cards)) st.cards = {};
    if (typeof st.quiz !== "number") st.quiz = 0;
    return st;
  },
  cardState(n, key) {
    return this.unit(n).cards[key] || 0;
  },
  setCard(n, key, v) {
    const st = this.unit(n);
    if (v > 0) st.cards[key] = v; else delete st.cards[key];
    this.save();
  },
  unitStats(n) {
    const u = UNITS.find(x => x.id === n);
    const st = this.unit(n);
    let known = 0, fuzzy = 0;
    u.cards.forEach(c => {
      const v = st.cards[cardKey(c)] || 0;
      if (v === 2) known++;
      else if (v === 1) fuzzy++;
    });
    const total = u.cards.length;
    return {
      total, known, fuzzy, unknown: total - known - fuzzy,
      mastery: Math.round(100 * known / Math.max(1, total))
    };
  },
  totalStats() {
    const sum = { total: 0, known: 0, fuzzy: 0, unknown: 0, mastery: 0 };
    UNITS.forEach(u => {
      const s = this.unitStats(u.id);
      sum.total += s.total; sum.known += s.known; sum.fuzzy += s.fuzzy; sum.unknown += s.unknown;
    });
    sum.mastery = Math.round(100 * sum.known / Math.max(1, sum.total));
    return sum;
  },
  totalMastery() { return this.totalStats().mastery; },
  /* ---- 错题本 ---- */
  wrongFor(n) {
    return Object.entries(this.data.wrong || {})
      .map(([id, w]) => ({ id, u: Number(w.u), k: w.k, at: w.at || 0 }))
      .filter(w => w.u === Number(n))
      .sort((a, b) => b.at - a.at);
  },
  wrongCount(n) {
    const list = Object.values(this.data.wrong || {});
    if (n === undefined) return list.length;
    return list.filter(w => Number(w.u) === Number(n)).length;
  },
  addWrong(n, card) {
    const k = cardKey(card);
    const id = "u" + n + ":" + k;
    if (!this.data.wrong[id]) {
      this.data.wrong[id] = { u: Number(n), k, at: Date.now() };
      this.save();
    }
  },
  removeWrong(n, card) {
    const id = "u" + n + ":" + cardKey(card);
    if (this.data.wrong[id]) { delete this.data.wrong[id]; this.save(); }
  },
  clearWrong(n) {
    Object.keys(this.data.wrong || {}).forEach(id => {
      if (Number(this.data.wrong[id].u) === Number(n)) delete this.data.wrong[id];
    });
    this.save();
  },
  /* ---- 成绩 ---- */
  recordQuiz(n, score, total) {
    const st = this.unit(n);
    const u = UNITS.find(x => x.id === n);
    const prev = st.quizBest && st.quizBest.total ? st.quizBest
      : (st.quiz > 0 ? { score: st.quiz, total: u.cards.length } : null);
    st.quiz = Math.max(st.quiz || 0, score);
    const pctNew = score / Math.max(1, total);
    const pctOld = prev ? prev.score / Math.max(1, prev.total) : -1;
    if (pctNew >= pctOld) st.quizBest = { score, total };
    this.save();
    return st.quizBest;
  },
  quizBest(n) {
    const st = this.unit(n);
    if (st.quizBest && st.quizBest.total) return st.quizBest;
    if (st.quiz > 0) {
      const u = UNITS.find(x => x.id === n);
      return { score: st.quiz, total: u.cards.length };
    }
    return null;
  },
  recordExam(score) {
    const ex = this.data.exam || (this.data.exam = { best: 0, taken: 0 });
    ex.taken = (ex.taken || 0) + 1;
    if (score > (ex.best || 0)) ex.best = score;
    ex.last = score;
    this.save();
    return ex;
  },
  setLast(u, tab) {
    this.data.last = { u, tab, at: Date.now() };
    this.save();
  },
  /* ---- 备份 / 重置 ---- */
  reset() {
    this.data = emptyStore();
    this.save();
  },
  exportData() {
    return JSON.stringify({
      app: "geo-7a-final", version: 2, exportedAt: new Date().toISOString(), data: this.data
    }, null, 2);
  },
  importData(raw) {
    const obj = JSON.parse(raw);
    const d = obj && obj.data ? obj.data : obj;
    if (!d || typeof d !== "object" || !d.units || typeof d.units !== "object") throw new Error("格式不正确");
    this.data = {
      units: d.units || {},
      pages: d.pages || {},
      wrong: d.wrong || {},
      exam: { best: 0, taken: 0, ...(d.exam || {}) },
      last: d.last || null
    };
    this.save();
  }
};

/* ===== 通用：返回按钮 ===== */
function wireBack() {
  const b = document.getElementById("backBtn");
  if (!b) return;
  b.onclick = () => {
    let sameSite = false;
    try {
      sameSite = !!document.referrer && new URL(document.referrer).origin === location.origin;
    } catch (e) { /* 忽略 */ }
    if (history.length > 1 && sameSite) history.back();
    else location.href = "index.html";
  };
}

/* ===== 首页 ===== */
const SEARCH_INDEX = (() => {
  const idx = [];
  UNITS.forEach(u => {
    u.points.forEach(p => {
      p.items.forEach(it => {
        idx.push({
          u: u.id, uname: u.name, type: "考点", title: p.t, text: it,
          href: `unit.html?u=${u.id}&tab=points`
        });
      });
    });
    u.cards.forEach(c => {
      idx.push({
        u: u.id, uname: u.name, type: "闪卡", title: c.q,
        text: c.q + "　答案：" + c.a + (c.why ? "　" + c.why : ""),
        href: `unit.html?u=${u.id}&tab=cards`
      });
    });
  });
  return idx;
})();

const TAB_LABEL = { cards: "记忆闪卡", quiz: "模拟小测", points: "考点速览", wrong: "错题本" };

function renderIndex() {
  document.querySelector(".topbar .sub").textContent = "上海七年级地理 · 上册期末复习";
  wireBack();
  const wrap = document.querySelector(".wrap");
  wrap.innerHTML = `
    <div class="hero">
      <h1>📚 地理期末冲刺站</h1>
      <p>根据《期末核心考点》和电子版课本整理：先看<b>考点速览</b>，再玩<b>记忆闪卡</b>，然后做<b>模拟小测</b>和<b>综合模拟</b>，拿高分！</p>
    </div>
    <div class="card progress-card" style="margin-top:18px">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <b>🏆 总体复习进度</b>
        <div class="progress-outer" style="flex:1;min-width:160px"><div class="progress-inner" id="globalBar" style="width:0%"></div></div>
        <b id="globalPct" style="min-width:52px;text-align:right">0%</b>
      </div>
      <div class="progress-stats" id="progressStats"></div>
      <div class="progress-actions">
        <a class="btn" href="exam.html">🎯 综合模拟（25 题 · 100 分）</a>
        <a class="btn secondary" id="continueBtn" href="#" hidden>▶ 继续上次复习</a>
      </div>
      <div class="search-row">
        <input class="search-input" id="searchInput" type="search" placeholder="🔍 搜索考点或题目，例如：秦岭—淮河、长江、人口" aria-label="搜索考点或题目">
        <button class="btn ghost small" id="searchClear" hidden>清空</button>
      </div>
    </div>
    <div id="searchResults" hidden></div>
    <section class="block"><h2>🧭 五个单元</h2><div class="grid cols2" id="unitGrid"></div></section>
    <section class="block"><h2>📝 培优卷（原卷 + 解析）</h2><div class="grid cols2" id="peiyouGrid"></div></section>
    <section class="block"><h2>📖 电子课本</h2><div class="grid cols2" id="bookGrid"></div></section>
    <details class="card manage-card">
      <summary>⚙️ 进度管理（备份 / 导入 / 重置）</summary>
      <p class="manage-tip">复习进度保存在这台设备的浏览器里。换设备或清理浏览器前，建议先导出备份。</p>
      <div class="actions">
        <button class="btn secondary small" id="btnExport">⬇️ 导出备份</button>
        <button class="btn secondary small" id="btnImport">⬆️ 导入备份</button>
        <input type="file" id="importFile" accept=".json,application/json" hidden>
        <button class="btn ghost small" id="btnReset" style="color:var(--bad);border-color:#f3c4cf">🗑 重置进度</button>
      </div>
    </details>`;

  const grid = document.getElementById("unitGrid");
  UNITS.forEach(u => {
    const c = el("div", "card unit-card");
    const wrongN = store.wrongCount(u.id);
    c.innerHTML = `
      <div class="head"><div class="emoji">${u.emoji}</div>
        <div><h3>${esc(u.name)}</h3>
        <div class="meta" data-u-meta="${u.id}"></div></div>
      </div>
      <div class="progress-outer"><div class="progress-inner" data-u-bar="${u.id}" style="width:0%;background:${u.color}"></div></div>
      <div class="actions">
        <a class="btn" href="unit.html?u=${u.id}">开始复习</a>
        <a class="btn secondary" href="unit.html?u=${u.id}&tab=quiz">直接测验</a>
        <a class="btn ghost" href="reader.html?file=u${u.id}">读考点 PDF</a>
        ${wrongN ? `<a class="btn ghost wrong-link" href="unit.html?u=${u.id}&tab=wrong">错题本 ${wrongN}</a>` : ""}
      </div>`;
    grid.appendChild(c);
  });

  const pg = document.getElementById("peiyouGrid");
  UNITS.forEach(u => {
    const c = el("div", "card unit-card peiyou-card");
    c.innerHTML = `
      <div class="head"><div class="emoji">📝</div>
        <div><h3>${esc(G.peiyou[u.id - 1])}</h3>
        <div class="meta">期末复习培优卷 · 原卷版 + 解析版</div></div>
      </div>
      <div class="actions">
        <a class="btn secondary" href="reader.html?file=py${u.id}a">原卷版</a>
        <a class="btn ghost" href="reader.html?file=py${u.id}b">解析版</a>
      </div>`;
    pg.appendChild(c);
  });

  const bg = document.getElementById("bookGrid");
  const books = [
    { f: "textbook", emoji: "📘", name: "地理教科书 · 七年级上册", desc: "电子版课本（140 页）" },
    { f: "atlas", emoji: "🗺️", name: "地理图册 · 七年级上册", desc: "电子版图册（60 页，地图、景观图齐全）" }
  ];
  books.forEach(b => {
    const saved = store.data.pages[b.f];
    const pageTip = saved && saved.page > 1 ? ` · 上次读到第 ${saved.page} 页` : "";
    const c = el("div", "card unit-card");
    c.innerHTML = `
      <div class="head"><div class="emoji">${b.emoji}</div>
        <div><h3>${b.name}</h3><div class="meta">${b.desc}${pageTip}</div></div></div>
      <div class="actions"><a class="btn" href="reader.html?file=${b.f}">打开阅读</a></div>`;
    bg.appendChild(c);
  });

  refreshIndexProgress();
  wireSearch();
  wireManage();
}

function refreshIndexProgress() {
  const bar = document.getElementById("globalBar");
  if (!bar) return;
  const ts = store.totalStats();
  bar.style.width = ts.mastery + "%";
  const pct = document.getElementById("globalPct");
  if (pct) pct.textContent = ts.mastery + "%";
  const stats = document.getElementById("progressStats");
  if (stats) {
    const wrongN = store.wrongCount();
    stats.innerHTML = `
      <span class="chip good">已掌握 ${ts.known} / ${ts.total}</span>
      <span class="chip warn">模糊 ${ts.fuzzy}</span>
      <span class="chip">未掌握 ${ts.unknown}</span>
      <span class="chip bad">错题本 ${wrongN} 题</span>`;
  }
  const cont = document.getElementById("continueBtn");
  if (cont) {
    const last = store.data.last;
    const lu = last && UNITS.find(u => u.id === Number(last.u));
    if (lu) {
      const tab = last.tab || "cards";
      cont.hidden = false;
      cont.href = `unit.html?u=${lu.id}${tab === "cards" ? "" : "&tab=" + tab}`;
      cont.textContent = `▶ 继续：${lu.name.split("·")[0].trim()} · ${TAB_LABEL[tab] || "记忆闪卡"}`;
    } else {
      cont.hidden = true;
    }
  }
  UNITS.forEach(u => {
    const s = store.unitStats(u.id);
    const b = document.querySelector(`[data-u-bar="${u.id}"]`);
    if (b) b.style.width = s.mastery + "%";
    const meta = document.querySelector(`[data-u-meta="${u.id}"]`);
    if (meta) {
      const wn = store.wrongCount(u.id);
      meta.textContent = `${s.total} 张记忆卡 · ${u.points.length} 组考点${wn ? " · 错题 " + wn : ""}`;
    }
  });
}

function wireSearch() {
  const input = document.getElementById("searchInput");
  const clearBtn = document.getElementById("searchClear");
  const box = document.getElementById("searchResults");
  if (!input || !box) return;
  let timer = null;
  function run() {
    const q = input.value.trim();
    clearBtn.hidden = !q;
    if (!q) { box.hidden = true; box.innerHTML = ""; return; }
    const tokens = q.split(/\s+/).filter(Boolean);
    const lowerTokens = tokens.map(t => t.toLowerCase());
    const hits = SEARCH_INDEX.filter(item => {
      const hay = (item.title + " " + item.text).toLowerCase();
      return lowerTokens.every(t => hay.includes(t));
    });
    box.hidden = false;
    if (!hits.length) {
      box.innerHTML = `<div class="card search-empty">没有找到与“${esc(q)}”相关的内容，换个关键词试试。</div>`;
      return;
    }
    const shown = hits.slice(0, 40);
    box.innerHTML = `<div class="card">
      <div class="search-count">找到 ${hits.length} 条结果${hits.length > shown.length ? "（仅显示前 " + shown.length + " 条）" : ""}</div>
      <ul class="search-list">
        ${shown.map(h => `<li>
          <a href="${h.href}">
            <span class="page-tag">${esc(h.uname.split("·")[0].trim())} · ${h.type}</span>
            <span class="search-title">${highlightHTML(h.title, tokens)}</span>
            <span class="snip">${highlightHTML(h.text, tokens)}</span>
          </a>
        </li>`).join("")}
      </ul></div>`;
  }
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(run, 120);
  });
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); run(); }
  });
  clearBtn.onclick = () => { input.value = ""; input.focus(); run(); };
}

function wireManage() {
  const exportBtn = document.getElementById("btnExport");
  const importBtn = document.getElementById("btnImport");
  const importFile = document.getElementById("importFile");
  const resetBtn = document.getElementById("btnReset");
  if (exportBtn) exportBtn.onclick = () => {
    const blob = new Blob([store.exportData()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `地理期末冲刺-进度备份-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast("已导出进度备份");
  };
  if (importBtn && importFile) {
    importBtn.onclick = () => { importFile.value = ""; importFile.click(); };
    importFile.onchange = () => {
      const f = importFile.files && importFile.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const obj = JSON.parse(reader.result);
          const d = obj && obj.data ? obj.data : obj;
          if (!d || typeof d !== "object" || !d.units) throw new Error("bad");
          if (!confirm("导入会覆盖当前设备上的复习进度，确定继续吗？")) return;
          store.importData(reader.result);
          toast("导入成功");
          renderIndex();
        } catch (e) {
          toast("导入失败：文件格式不正确");
        }
      };
      reader.readAsText(f);
    };
  }
  if (resetBtn) resetBtn.onclick = () => {
    if (!confirm("确定重置全部复习进度？闪卡记录、测验成绩、错题本、阅读页码都会清空，且无法恢复。")) return;
    store.reset();
    toast("进度已重置");
    renderIndex();
  };
}

/* ===== 单元页 ===== */
function renderUnit(unitId) {
  const u = UNITS.find(x => x.id === unitId);
  if (!u) { location.href = "index.html"; return; }
  const params = new URLSearchParams(location.search);
  const tab = params.get("tab") || "cards";
  const quizMode = params.get("mode") || "";
  document.querySelector(".topbar .sub").textContent = u.name;
  document.title = u.name + " · 期末冲刺";
  store.setLast(u.id, tab);

  wireBack();
  const wrap = document.querySelector(".wrap");
  const wrongN = store.wrongCount(u.id);
  wrap.innerHTML = `
    <div class="hero" style="background:linear-gradient(120deg, ${u.color}, #7f5af0)">
      <h1>${u.emoji} ${esc(u.name)}</h1>
      <p>先速览考点，再翻闪卡，最后测验。全部记住就赢啦！</p>
    </div>
    <div class="tab-row">
      <a class="btn ${tab === "cards" ? "" : "ghost"}" href="unit.html?u=${u.id}">🃏 记忆闪卡</a>
      <a class="btn ${tab === "quiz" ? "" : "ghost"}" href="unit.html?u=${u.id}&tab=quiz">✏️ 模拟小测</a>
      <a class="btn ${tab === "points" ? "" : "ghost"}" href="unit.html?u=${u.id}&tab=points">📝 考点速览</a>
      <a class="btn ${tab === "wrong" ? "" : "ghost"}" href="unit.html?u=${u.id}&tab=wrong">📕 错题本<span id="wrongBadge">${wrongN ? " " + wrongN : ""}</span></a>
    </div>
    <div class="unit-links">
      <a class="btn secondary small" href="reader.html?file=u${u.id}">📄 读考点 PDF</a>
      <a class="btn ghost small" href="reader.html?file=py${u.id}a">📝 培优卷 · 原卷</a>
      <a class="btn ghost small" href="reader.html?file=py${u.id}b">📈 培优卷 · 解析</a>
    </div>
    <div class="unit-nav" id="unitNav"></div>
    <div id="main"></div>`;
  const nav = document.getElementById("unitNav");
  const idx = u.id - 1;
  const prev = UNITS[idx - 1], next = UNITS[idx + 1];
  if (prev) nav.appendChild(linkBtn("btn ghost small", `← 上一单元（${prev.name.split("·")[1].trim()}）`, `unit.html?u=${prev.id}`));
  nav.appendChild(linkBtn("btn ghost small", "🏠 全部单元", "index.html"));
  if (next) nav.appendChild(linkBtn("btn ghost small", `下一单元（${next.name.split("·")[1].trim()}）→`, `unit.html?u=${next.id}`));

  let node;
  if (tab === "points") node = renderPoints(u);
  else if (tab === "quiz") node = renderQuiz(u, { onlyWrong: quizMode === "wrong" });
  else if (tab === "wrong") node = renderWrong(u);
  else node = renderFlash(u);
  document.getElementById("main").appendChild(node);
}

function linkBtn(cls, label, href) {
  const a = document.createElement("a");
  a.className = cls; a.textContent = label; a.href = href;
  return a;
}
function updateWrongBadge(u) {
  const b = document.getElementById("wrongBadge");
  if (b) { const n = store.wrongCount(u.id); b.textContent = n ? " " + n : ""; }
}

/* ===== 考点速览 ===== */
function renderPoints(u) {
  const box = el("div");
  const note = el("div", "source-note",
    "📖 本页整理自《2026-2027学年上海七年级地理上学期期末核心考点》本单元 PDF 的文字部分（课标要求 / 知识点梳理 / 难点突破）。PDF 里的结构图、地图等纯图片页无法显示在这里，建议点上方「读考点 PDF」对照看图。");
  box.appendChild(note);
  u.points.forEach(p => {
    const c = el("div", "card point-card");
    c.style.marginTop = "14px";
    c.innerHTML = `<h4>${esc(p.t)}</h4><ul>${p.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
    box.appendChild(c);
  });
  return box;
}

/* ===== 记忆闪卡 ===== */
function renderFlash(u) {
  let onlyUnknown = false;
  let order = [];
  let pos = 0;
  let flipped = false;

  const zone = el("div", "flash-zone");
  const toolbar = el("div", "flash-toolbar");
  const filterBtn = el("button", "btn ghost small", "🎯 只练未掌握");
  filterBtn.setAttribute("aria-pressed", "false");
  toolbar.appendChild(filterBtn);

  const card = el("div", "flash-card");
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  const inner = el("div", "flash-inner");
  const front = el("div", "flash-face flash-front");
  const back = el("div", "flash-face flash-back");
  inner.append(front, back);
  card.appendChild(inner);

  const progress = el("div", "flash-progress");
  progress.setAttribute("aria-live", "polite");
  const controls = el("div", "flash-controls");
  const bAgain = el("button", "btn bad", "😅 不会");
  const bFuzzy = el("button", "btn warn", "🤔 模糊");
  const bGood = el("button", "btn good", "✅ 会了");
  const shuffleBtn = el("button", "btn ghost", "🔀 重新打乱");
  bAgain.title = "快捷键 1"; bFuzzy.title = "快捷键 2"; bGood.title = "快捷键 3";
  controls.append(bAgain, bFuzzy, bGood, shuffleBtn);
  const kbdHint = el("div", "kbd-hint", "快捷键：空格翻面 · 1 不会 · 2 模糊 · 3 会了");

  const doneBox = el("div", "card flash-done");
  doneBox.hidden = true;
  zone.append(toolbar, card, progress, controls, kbdHint, doneBox);

  function buildQueue() {
    let idxs = u.cards.map((_, i) => i);
    if (onlyUnknown) {
      idxs = idxs.filter(i => store.cardState(u.id, cardKey(u.cards[i])) < 2);
    }
    order = shuffle(idxs);
    pos = 0;
    flipped = false;
  }
  function draw() {
    if (!order.length) { showDone(true); return; }
    const c = u.cards[order[pos]];
    front.innerHTML = `<div class="q">${esc(c.q)}</div><div class="hint">👆 点卡片或按空格翻面看答案</div>`;
    back.innerHTML = `<div class="a">${esc(c.a)}</div>` +
      (c.why ? `<div class="why">${esc(c.why)}</div>` : "") +
      `<div class="hint">记得告诉网站你记住了吗 😊</div>`;
    card.classList.toggle("flipped", flipped);
    card.setAttribute("aria-label", flipped ? "答案：" + c.a + "。点击翻回题目" : "题目：" + c.q + "。点击查看答案");
    const s = store.unitStats(u.id);
    progress.textContent = `第 ${pos + 1} / ${order.length} 张 · 已掌握 ${s.known} · 模糊 ${s.fuzzy} · 未掌握 ${s.unknown}`;
    filterBtn.setAttribute("aria-pressed", String(onlyUnknown));
    filterBtn.textContent = onlyUnknown ? "🎯 只练未掌握（已开启）" : "🎯 只练未掌握";
    filterBtn.classList.toggle("active", onlyUnknown);
  }
  function showDone(allMastered) {
    card.style.display = "none";
    controls.style.display = "none";
    kbdHint.style.display = "none";
    progress.textContent = allMastered ? "🎉 本单元已全部掌握！" : "🎉 本轮闪卡过完啦！";
    const s = store.unitStats(u.id);
    doneBox.hidden = false;
    doneBox.innerHTML = `
      <h3>${allMastered ? "🏆 太棒了，全部掌握！" : "👍 本轮完成"}</h3>
      <p class="done-stats">已掌握 ${s.known} / ${s.total} · 模糊 ${s.fuzzy} · 未掌握 ${s.unknown}</p>
      <div class="grid" style="margin-top:10px">
        <button class="btn" id="againAll">再来一轮</button>
        <button class="btn secondary" id="goQuiz">去做模拟小测 →</button>
        <a class="btn ghost" href="unit.html?u=${u.id}&tab=wrong">看错题本</a>
      </div>`;
    doneBox.querySelector("#againAll").onclick = () => { buildQueue(); showCards(); };
    doneBox.querySelector("#goQuiz").onclick = () => { location.href = "unit.html?u=" + u.id + "&tab=quiz"; };
  }
  function showCards() {
    card.style.display = "";
    controls.style.display = "";
    kbdHint.style.display = "";
    doneBox.hidden = true;
    if (!order.length) { showDone(true); return; }
    draw();
  }
  function mark(v) {
    if (card.style.display === "none" || !order.length) return;
    const c = u.cards[order[pos]];
    store.setCard(u.id, cardKey(c), v);
    document.dispatchEvent(new CustomEvent("geo-progress"));
    pos++;
    flipped = false;
    if (pos >= order.length) {
      showDone(store.unitStats(u.id).known === u.cards.length);
      return;
    }
    draw();
  }
  function flip() {
    if (!order.length || card.style.display === "none") return;
    flipped = !flipped;
    draw();
  }
  card.onclick = flip;
  card.onkeydown = e => {
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); }
  };
  bAgain.onclick = () => mark(0);
  bFuzzy.onclick = () => mark(1);
  bGood.onclick = () => mark(2);
  shuffleBtn.onclick = () => { buildQueue(); showCards(); };
  filterBtn.onclick = () => { onlyUnknown = !onlyUnknown; buildQueue(); showCards(); };
  document.addEventListener("keydown", e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (/^[123]$/.test(e.key)) {
      if (card.style.display === "none" || !order.length) return;
      e.preventDefault();
      mark(Number(e.key) - 1);
    }
  });

  buildQueue();
  showCards();
  return zone;
}

/* ===== 模拟小测 ===== */
function renderQuiz(u, opts) {
  const onlyWrong = !!(opts && opts.onlyWrong);
  let qs = [];
  let i = 0, score = 0, answered = false, wrongThisRound = [];
  let currentOpts = [];

  const wrap = el("div");
  if (onlyWrong) {
    wrap.appendChild(el("div", "source-note", "🎯 错题专练：只测答错过的题；答对会自动移出错题本。"));
  }
  const box = el("div", "card quiz-card");
  wrap.appendChild(box);

  function buildPool() {
    let pool = u.cards.slice();
    if (onlyWrong) {
      const keys = store.wrongFor(u.id).map(w => w.k);
      pool = u.cards.filter(c => keys.includes(cardKey(c)));
    }
    qs = shuffle(pool);
  }
  function start() {
    buildPool();
    i = 0; score = 0; wrongThisRound = []; answered = false;
    if (!qs.length) { showEmpty(); return; }
    draw();
  }
  function showEmpty() {
    box.innerHTML = `
      <div class="empty-card">
        <h3>🎉 本单元暂无错题</h3>
        <p class="muted">去正常小测里答错的题会自动收集到这里。</p>
        <div class="flash-controls">
          <a class="btn" href="unit.html?u=${u.id}&tab=quiz">去正常小测</a>
          <a class="btn ghost" href="unit.html?u=${u.id}">回闪卡</a>
        </div>
      </div>`;
  }
  function draw() {
    answered = false;
    if (i >= qs.length) { finish(); return; }
    const c = qs[i];
    currentOpts = shuffle([c.a, ...c.wrong]);
    const best = store.quizBest(u.id);
    box.innerHTML = `
      <div class="quiz-meta">
        <span>第 ${i + 1} / ${qs.length} 题${onlyWrong ? " · 错题专练" : ""}</span>
        <span>得分 ${score}${best && !onlyWrong ? ` · 历史最佳 ${best.score}/${best.total}` : ""}</span>
      </div>
      <div class="q">${esc(c.q)}</div>
      <div class="opt-list" role="group" aria-label="选项"></div>
      <div class="fb" aria-live="polite"></div>
      <div class="quiz-foot">
        <span class="kbd-hint">按 1–4 选答案 · Enter 下一题</span>
        <span style="flex:1"></span>
        <button class="btn" id="nextBtn" hidden>下一题 →</button>
      </div>`;
    const optBox = box.querySelector(".opt-list");
    currentOpts.forEach((text, k) => {
      const b = el("button", "opt", `<span class="opt-idx">${k + 1}</span><span>${esc(text)}</span>`);
      b.dataset.value = text;
      b.onclick = () => choose(text);
      optBox.appendChild(b);
    });
  }
  function choose(text) {
    if (answered) return;
    answered = true;
    const c = qs[i];
    const correct = text === c.a;
    const btns = box.querySelectorAll(".opt");
    btns.forEach(b => {
      b.disabled = true;
      const val = b.dataset.value;
      if (val === c.a) b.classList.add("right");
      if (val === text && !correct) b.classList.add("wrong");
    });
    if (correct) {
      score++;
      store.removeWrong(u.id, c);
    } else {
      wrongThisRound.push({ q: c.q, picked: text, a: c.a, why: c.why || "" });
      store.addWrong(u.id, c);
    }
    updateWrongBadge(u);
    const meta = box.querySelector(".quiz-meta span:last-child");
    if (meta) meta.textContent = "得分 " + score;
    const fb = box.querySelector(".fb");
    fb.innerHTML =
      `<div class="fb-line ${correct ? "good" : "bad"}">${correct ? "✔ 答对啦！" : "✘ 不对哦，正确答案是：" + esc(c.a)}</div>` +
      (c.why ? `<div class="fb-why">解析：${esc(c.why)}</div>` : "") +
      (!correct && onlyWrong ? `<div class="fb-note">这道题继续留在错题本，下次再练。</div>` : "");
    const nextBtn = box.querySelector("#nextBtn");
    nextBtn.hidden = false;
    nextBtn.textContent = i + 1 >= qs.length ? "查看结果 →" : "下一题 →";
    try { nextBtn.focus({ preventScroll: true }); } catch (e) { nextBtn.focus(); }
  }
  function next() { i++; draw(); }
  function finish() {
    const total = qs.length;
    const pct = Math.round(100 * score / total);
    const best = store.recordQuiz(u.id, score, total);
    const wrongHtml = wrongThisRound.length
      ? `<details class="wrong-review" open>
          <summary>本轮错题 ${wrongThisRound.length} 道（已加入错题本）</summary>
          <ul>${wrongThisRound.map(w => `<li>
            <div class="wq">${esc(w.q)}</div>
            <div class="wa">你的答案：<s>${esc(w.picked)}</s>　正确答案：<b>${esc(w.a)}</b></div>
            ${w.why ? `<div class="ww">解析：${esc(w.why)}</div>` : ""}
          </li>`).join("")}</ul>
        </details>`
      : `<p class="quiz-perfect">🎉 全部答对，没有错题！</p>`;
    box.innerHTML = `
      <h3 class="quiz-result">${pct >= 80 ? "🏆" : pct >= 60 ? "🎯" : "💪"} ${score} / ${total} 题答对（${pct} 分）</h3>
      <p class="quiz-msg">${pct >= 80 ? "快可以去考试啦！" : pct >= 60 ? "不错！把错的再翻一遍闪卡" : "没关系，回到闪卡多翻几遍再来"}
        ${best ? `　历史最佳：${best.score}/${best.total}` : ""}</p>
      ${wrongHtml}
      <div class="flash-controls" style="margin-top:14px">
        <button class="btn" id="re">再测一次</button>
        <a class="btn secondary" href="unit.html?u=${u.id}">回闪卡</a>
        <a class="btn ghost" href="unit.html?u=${u.id}&tab=wrong">错题本${store.wrongCount(u.id) ? "（" + store.wrongCount(u.id) + "）" : ""}</a>
        <a class="btn ghost" href="index.html">回首页</a>
      </div>`;
    box.querySelector("#re").onclick = start;
    updateWrongBadge(u);
    document.dispatchEvent(new CustomEvent("geo-progress"));
  }
  box.addEventListener("click", e => {
    const nb = e.target.closest && e.target.closest("#nextBtn");
    if (nb && !nb.hidden) next();
  });
  document.addEventListener("keydown", e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (!document.body.contains(box)) return;
    if (!answered && /^[1-4]$/.test(e.key)) {
      const btns = box.querySelectorAll(".opt");
      const b = btns[Number(e.key) - 1];
      if (b) { e.preventDefault(); b.click(); }
    } else if (answered && (e.key === "Enter" || e.key === " ")) {
      const nb = box.querySelector("#nextBtn");
      if (nb && !nb.hidden) { e.preventDefault(); nb.click(); }
    }
  });

  start();
  return wrap;
}

/* ===== 错题本 ===== */
function renderWrong(u) {
  const root = el("div");
  function draw() {
    root.innerHTML = "";
    root.appendChild(el("div", "source-note", "📕 小测和综合模拟中答错的题会自动记到这里；在测验里答对会自动移出，也可以手动点「已掌握，移出」。"));
    const list = store.wrongFor(u.id);
    if (!list.length) {
      const empty = el("div", "card empty-card");
      empty.innerHTML = `
        <h3>🎉 本单元还没有错题</h3>
        <p class="muted">去小测里练练手，答错的题会自动收集到这里。</p>
        <div class="flash-controls">
          <a class="btn" href="unit.html?u=${u.id}&tab=quiz">去模拟小测</a>
          <a class="btn ghost" href="unit.html?u=${u.id}">回闪卡</a>
        </div>`;
      root.appendChild(empty);
      updateWrongBadge(u);
      return;
    }
    const bar = el("div", "wrong-bar");
    bar.appendChild(linkBtn("btn", `✏️ 只测这些错题（${list.length}）`, `unit.html?u=${u.id}&tab=quiz&mode=wrong`));
    const clearBtn = el("button", "btn ghost small", "清空本单元错题");
    clearBtn.onclick = () => {
      if (!confirm("确定清空本单元的错题本吗？")) return;
      store.clearWrong(u.id);
      draw();
    };
    bar.appendChild(clearBtn);
    root.appendChild(bar);

    list.forEach(w => {
      const c = findCard(u.id, w.k);
      if (!c) return;
      const item = el("div", "card wrong-item");
      item.innerHTML = `
        <div class="wrong-head">
          <span class="tag">错题</span>
          <div class="wq">${esc(c.q)}</div>
        </div>
        <div class="wa">正确答案：<b>${esc(c.a)}</b></div>
        ${c.why ? `<div class="ww">解析：${esc(c.why)}</div>` : ""}`;
      const rm = el("button", "btn ghost small wrong-remove", "已掌握，移出");
      rm.onclick = () => { store.removeWrong(u.id, c); draw(); };
      item.appendChild(rm);
      root.appendChild(item);
    });
    updateWrongBadge(u);
  }
  draw();
  return root;
}

/* ===== 综合模拟（exam.html） ===== */
const EXAM_N = 25;
const EXAM_MIN = 15;
const EXAM_PER = 4; // 25 题 × 4 分 = 100 分

function renderExam() {
  document.querySelector(".topbar .sub").textContent = "综合模拟 · 七上地理";
  wireBack();
  const wrap = document.querySelector(".wrap");
  wrap.innerHTML = `
    <div class="hero">
      <h1>🎯 综合模拟测试</h1>
      <p>从 5 个单元均衡抽题，共 ${EXAM_N} 题，每题 ${EXAM_PER} 分，满分 100 分，限时 ${EXAM_MIN} 分钟。答题过程中不显示对错，交卷后统一评分并给出解析。</p>
    </div>
    <div class="card exam-head" id="examHead">
      <div class="exam-stats">
        <span>第 <b id="exPos">1</b> / ${EXAM_N} 题</span>
        <span>已答 <b id="exDone">0</b> / ${EXAM_N}</span>
      </div>
      <div class="exam-timer" id="exTimer">⏱ ${EXAM_MIN}:00</div>
      <button class="btn secondary small" id="exSubmit">提前交卷</button>
    </div>
    <div id="examBody"></div>
    <div class="exam-navgrid" id="exNav" aria-label="题号导航"></div>`;

  const body = document.getElementById("examBody");
  const nav = document.getElementById("exNav");
  const head = document.getElementById("examHead");
  const timerEl = document.getElementById("exTimer");
  const exPos = document.getElementById("exPos");
  const exDone = document.getElementById("exDone");

  let qs = [], answers = [], idx = 0, submitted = false;
  let remaining = EXAM_MIN * 60, timerId = null, autoTimer = null, startedAt = 0;

  function pickExamCards(n) {
    const pools = UNITS.map(u => shuffle(u.cards.map(c => ({ u, c, opts: shuffle([c.a, ...c.wrong]) }))));
    const out = [];
    while (out.length < n) {
      let added = false;
      pools.forEach(p => {
        if (p.length && out.length < n) { out.push(p.shift()); added = true; }
      });
      if (!added) break;
    }
    return shuffle(out);
  }

  function updateMeta() {
    exPos.textContent = Math.min(idx + 1, qs.length);
    exDone.textContent = answers.filter(Boolean).length;
  }
  function drawNav() {
    nav.innerHTML = qs.map((_, k) => {
      const cls = ["nav-num"];
      if (answers[k]) cls.push("answered");
      if (k === idx) cls.push("current");
      return `<button class="${cls.join(" ")}" data-k="${k}" aria-label="第 ${k + 1} 题">${k + 1}</button>`;
    }).join("");
  }
  nav.addEventListener("click", e => {
    const b = e.target.closest ? e.target.closest(".nav-num") : null;
    if (!b || submitted) return;
    clearTimeout(autoTimer);
    idx = Number(b.dataset.k);
    drawExam();
  });

  function drawExam() {
    const item = qs[idx];
    const chosen = answers[idx];
    const unitShort = item.u.name.split("·")[0].trim();
    body.innerHTML = `
      <div class="card quiz-card exam-card">
        <div class="quiz-meta"><span>第 ${idx + 1} / ${qs.length} 题 · ${esc(unitShort)}</span><span>${EXAM_PER} 分</span></div>
        <div class="q">${esc(item.c.q)}</div>
        <div class="opt-list" id="exOpts" role="group" aria-label="选项"></div>
        <div class="exam-card-foot">
          <button class="btn ghost small" id="exPrev" ${idx === 0 ? "disabled" : ""}>← 上一题</button>
          <span style="flex:1"></span>
          <button class="btn secondary small" id="exNext" ${idx === qs.length - 1 ? "disabled" : ""}>下一题 →</button>
        </div>
      </div>`;
    const optBox = body.querySelector("#exOpts");
    item.opts.forEach((text, k) => {
      const selected = chosen === text;
      const b = el("button", "opt" + (selected ? " selected" : ""),
        `<span class="opt-idx">${k + 1}</span><span>${esc(text)}</span>`);
      b.dataset.value = text;
      b.setAttribute("aria-pressed", String(selected));
      b.onclick = () => chooseExam(text);
      optBox.appendChild(b);
    });
    body.querySelector("#exPrev").onclick = () => {
      if (idx > 0) { clearTimeout(autoTimer); idx--; drawExam(); }
    };
    body.querySelector("#exNext").onclick = () => {
      if (idx < qs.length - 1) { clearTimeout(autoTimer); idx++; drawExam(); }
    };
    updateMeta();
    drawNav();
  }

  function chooseExam(text) {
    if (submitted) return;
    const first = !answers[idx];
    answers[idx] = text;
    drawExam();
    if (first && idx < qs.length - 1) {
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => {
        if (!submitted && idx < qs.length - 1) { idx++; drawExam(); }
      }, 280);
    }
  }

  function updateTimer() {
    timerEl.textContent = "⏱ " + fmtTime(Math.max(0, remaining));
    timerEl.classList.toggle("low", remaining <= 60);
  }
  function startTimer() {
    startedAt = Date.now();
    remaining = EXAM_MIN * 60;
    updateTimer();
    clearInterval(timerId);
    timerId = setInterval(() => {
      if (submitted) return;
      remaining--;
      updateTimer();
      if (remaining <= 0) {
        clearInterval(timerId);
        submit(true);
      }
    }, 1000);
  }

  function submit(auto) {
    if (submitted) return;
    const unanswered = answers.filter(a => !a).length;
    if (!auto && unanswered > 0 && !confirm(`还有 ${unanswered} 道题没答，确定交卷吗？`)) return;
    submitted = true;
    clearInterval(timerId);
    clearTimeout(autoTimer);
    const used = Math.min(EXAM_MIN * 60, Math.round((Date.now() - startedAt) / 1000));
    let score = 0;
    const wrongs = [];
    qs.forEach((item, k) => {
      const picked = answers[k] || "";
      if (picked === item.c.a) {
        score++;
        store.removeWrong(item.u.id, item.c);
      } else {
        wrongs.push({ item, picked });
        store.addWrong(item.u.id, item.c);
      }
    });
    const ex = store.recordExam(score);
    const pct = Math.round(100 * score / qs.length);
    timerEl.textContent = "已交卷";
    timerEl.classList.remove("low");
    nav.hidden = true;
    document.getElementById("exSubmit").hidden = true;
    const wrongHtml = wrongs.length
      ? `<details class="wrong-review" open>
          <summary>错题 ${wrongs.length} 道（已加入各单元错题本，可在单元页「错题本」中复习）</summary>
          <ul>${wrongs.map(w => `<li>
            <div class="wq"><span class="tag">${esc(w.item.u.name.split("·")[0].trim())}</span>${esc(w.item.c.q)}</div>
            <div class="wa">你的答案：${w.picked ? "<s>" + esc(w.picked) + "</s>" : "<i>未作答</i>"}　正确答案：<b>${esc(w.item.c.a)}</b></div>
            ${w.item.c.why ? `<div class="ww">解析：${esc(w.item.c.why)}</div>` : ""}
          </li>`).join("")}</ul>
        </details>`
      : `<p class="quiz-perfect">🎉 全部答对，太厉害了！</p>`;
    body.innerHTML = `
      <div class="card quiz-card exam-result">
        <h3 class="quiz-result">${pct >= 85 ? "🏆" : pct >= 60 ? "🎯" : "💪"} ${score} / ${qs.length} 题答对（${pct} 分）</h3>
        <p class="quiz-msg">${pct >= 85 ? "状态很好，考试稳住！" : pct >= 60 ? "基础不错，把错题弄懂还能再提分。" : "别灰心，先把错题本和闪卡过一遍再来。"}</p>
        <div class="exam-result-stats">
          <div><b>${score}</b><span>得分（满分 100）</span></div>
          <div><b>${pct}%</b><span>正确率</span></div>
          <div><b>${fmtTime(used)}</b><span>用时</span></div>
          <div><b>${ex.best}</b><span>历史最佳</span></div>
        </div>
        ${wrongHtml}
        <div class="flash-controls" style="margin-top:14px">
          <button class="btn" id="exAgain">再考一次</button>
          <a class="btn secondary" href="index.html">回首页</a>
        </div>
      </div>`;
    body.querySelector("#exAgain").onclick = init;
    document.dispatchEvent(new CustomEvent("geo-progress"));
  }

  document.getElementById("exSubmit").onclick = () => submit(false);
  document.addEventListener("keydown", e => {
    if (submitted) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (/^[1-4]$/.test(e.key)) {
      const b = body.querySelectorAll(".opt")[Number(e.key) - 1];
      if (b) { e.preventDefault(); b.click(); }
    } else if (e.key === "ArrowRight") {
      const nb = body.querySelector("#exNext");
      if (nb && !nb.disabled) { e.preventDefault(); clearTimeout(autoTimer); nb.click(); }
    } else if (e.key === "ArrowLeft") {
      const pb = body.querySelector("#exPrev");
      if (pb && !pb.disabled) { e.preventDefault(); clearTimeout(autoTimer); pb.click(); }
    }
  });

  function init() {
    submitted = false;
    qs = pickExamCards(EXAM_N);
    answers = new Array(qs.length).fill("");
    idx = 0;
    nav.hidden = false;
    head.hidden = false;
    const btn = document.getElementById("exSubmit");
    if (btn) btn.hidden = false;
    drawExam();
    startTimer();
  }
  init();
}

/* ===== PDF 阅读器 ===== */
async function renderReader() {
  const pdfjsLib = window.pdfjsLib;
  const params = new URLSearchParams(location.search);
  const file = params.get("file") || "u1";
  const base = await detectResourceBase();
  let rel = "", title = "";
  if (file === "textbook") { rel = "7上/" + G.textbook; title = "地理教科书 · 七上"; }
  else if (file === "atlas") { rel = "7上/" + G.atlas; title = "地理图册 · 七上"; }
  else if (/^py[1-5][ab]$/.test(file)) {
    const n = Number(file[2]);
    const isAnswer = file[3] === "b";
    const u = UNITS.find(x => x.id === n);
    rel = "7上/" + peiyouPath(n, isAnswer ? "answer" : "exam");
    title = (u ? u.name.split("·")[0].trim() : "第" + n + "单元") + " 培优卷 · " + (isAnswer ? "解析版" : "原卷版");
  } else {
    const u = UNITS.find(x => "u" + x.id === file);
    if (!u) { location.href = "index.html"; return; }
    rel = "7上/" + G.coreDir + G.units[u.id - 1];
    title = u.name + " · 核心考点";
  }
  const href = base + encPath(rel);

  document.querySelector(".topbar .sub").textContent = title;
  document.title = title + " · 阅读";
  wireBack();

  const shell = document.querySelector(".reader-shell");
  shell.innerHTML = `
    <div class="reader-bar">
      <span class="title" title="${esc(title)}">${esc(title)}</span>
      <button class="btn ghost small" id="prev" aria-label="上一页">‹</button>
      <input class="page-input" id="pageIn" type="number" min="1" value="1" aria-label="页码">
      <span class="page-total">/ <span id="pageTotal">…</span> 页</span>
      <button class="btn ghost small" id="next" aria-label="下一页">›</button>
      <button class="btn ghost small" id="zoomOut" aria-label="缩小">−</button>
      <button class="btn ghost small" id="zoomIn" aria-label="放大">＋</button>
      <button class="btn ghost small" id="fitBtn" title="切换到适应整页">整页</button>
      <button class="btn ghost small" id="outlineBtn" hidden>目录</button>
      <button class="btn ghost small" id="searchBtn">搜索</button>
      <span class="spacer"></span>
      <span class="zoom-hint" id="zoomHint"></span>
    </div>
    <div class="reader-search" id="searchBar" hidden>
      <input id="searchInput" type="search" placeholder="输入关键词搜索本 PDF 的文字…" aria-label="搜索 PDF 文字">
      <button class="btn small" id="searchGo">搜索</button>
      <button class="btn ghost small" id="searchClose">收起</button>
      <span class="search-status" id="searchStatus"></span>
    </div>
    <div class="reader-main">
      <div id="pdfCanvasHolder"><div id="pdfSpinner">⏳ 正在打开文件，大文件可能需要稍等…</div></div>
      <div class="outline-panel" id="outlinePanel" hidden></div>
      <div class="search-results" id="searchResults" hidden></div>
    </div>`;

  const holder = document.getElementById("pdfCanvasHolder");
  const pageIn = document.getElementById("pageIn");
  const pageTotal = document.getElementById("pageTotal");
  const zoomHint = document.getElementById("zoomHint");
  const fitBtn = document.getElementById("fitBtn");
  const outlineBtn = document.getElementById("outlineBtn");
  const outlinePanel = document.getElementById("outlinePanel");
  const searchBar = document.getElementById("searchBar");
  const searchInput = document.getElementById("searchInput");
  const searchResults = document.getElementById("searchResults");

  let pdf = null;
  let scale = 0;           // 0 = 适应宽度，-1 = 适应整页，>0 = 手动缩放
  let page = 1;
  let rendering = false;
  let pending = false;
  let lastScale = 1;
  let searchToken = 0;

  function savePage() {
    if (!pdf) return;
    store.data.pages[file] = { page, scale };
    store.save();
  }
  const saved = store.data.pages[file];
  if (saved) {
    page = Math.max(1, parseInt(saved.page, 10) || 1);
    if (typeof saved.scale === "number" && (saved.scale === 0 || saved.scale === -1 || saved.scale > 0)) scale = saved.scale;
  }
  const startPage = parseInt(params.get("p") || "0", 10);
  if (startPage) page = startPage;

  function updateFitLabel() {
    fitBtn.textContent = scale === -1 ? "宽度" : "整页";
    fitBtn.title = scale === -1 ? "切换到适应宽度" : "切换到适应整页";
  }
  function updateZoomHint(s) {
    const mode = scale > 0 ? "手动缩放" : scale === -1 ? "适应整页" : "适应宽度";
    zoomHint.textContent = `${mode} ${Math.round(s * 100)}% · 自动记住进度`;
  }
  function computeScale(vpFit) {
    const availW = Math.max(260, holder.clientWidth - 24);
    const availH = Math.max(260, holder.clientHeight - 24);
    if (scale > 0) return clamp(scale, 0.25, 4);
    if (scale === -1) return clamp(Math.min(availW / vpFit.width, availH / vpFit.height), 0.2, 3);
    return clamp(availW / vpFit.width, 0.35, 1.6);
  }

  async function loadPage() {
    if (!pdf) return;
    if (rendering) { pending = true; return; }
    rendering = true;
    try {
      page = clamp(page, 1, pdf.numPages);
      pageIn.value = page;
      pageTotal.textContent = pdf.numPages;
      const p = await pdf.getPage(page);
      const vpFit = p.getViewport({ scale: 1 });
      const s = computeScale(vpFit);
      lastScale = s;
      updateZoomHint(s);
      const vp = p.getViewport({ scale: s });
      const dpr = window.devicePixelRatio > 1.5 ? 1.5 : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(vp.width * dpr);
      canvas.height = Math.floor(vp.height * dpr);
      canvas.style.width = Math.floor(vp.width) + "px";
      canvas.style.height = Math.floor(vp.height) + "px";
      const ctx = canvas.getContext("2d");
      await p.render({
        canvasContext: ctx, viewport: vp,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null
      }).promise;
      holder.querySelectorAll("canvas").forEach(c => c.remove());
      holder.prepend(canvas);
      canvas.style.marginLeft = Math.max(0, (holder.clientWidth - canvas.offsetWidth) / 2) + "px";
      canvas.style.marginTop = Math.max(0, (holder.clientHeight - canvas.offsetHeight) / 2) + "px";
      savePage();
      // 预热相邻页，翻页更顺滑
      if (page < pdf.numPages) pdf.getPage(page + 1).catch(() => {});
    } catch (err) {
      console.error(err);
    } finally {
      rendering = false;
      if (pending) { pending = false; loadPage(); }
    }
  }
  function go(delta) {
    if (!pdf) return;
    page = clamp(page + delta, 1, pdf.numPages);
    loadPage();
  }
  function goTo(p) {
    if (!pdf) return;
    page = clamp(p, 1, pdf.numPages);
    loadPage();
  }

  document.getElementById("prev").onclick = () => go(-1);
  document.getElementById("next").onclick = () => go(1);
  document.getElementById("zoomIn").onclick = () => {
    scale = clamp((scale > 0 ? scale : lastScale) * 1.2, 0.25, 4);
    updateFitLabel();
    loadPage();
  };
  document.getElementById("zoomOut").onclick = () => {
    const ns = (scale > 0 ? scale : lastScale) / 1.2;
    scale = ns <= 0.35 ? 0 : clamp(ns, 0.25, 4);
    updateFitLabel();
    loadPage();
  };
  fitBtn.onclick = () => {
    scale = scale === -1 ? 0 : -1;
    updateFitLabel();
    loadPage();
  };
  pageIn.onchange = () => { goTo(parseInt(pageIn.value, 10) || 1); };

  /* 目录 */
  outlineBtn.onclick = () => {
    outlinePanel.hidden = !outlinePanel.hidden;
    searchResults.hidden = true;
  };
  async function loadOutline() {
    try {
      const outline = await pdf.getOutline();
      if (!outline || !outline.length) return;
      outlineBtn.hidden = false;
      outlinePanel.innerHTML = `<div class="panel-head"><b>目录</b><button class="btn ghost small panel-close" aria-label="关闭目录">×</button></div><ul class="outline-list"></ul>`;
      outlinePanel.querySelector(".panel-close").onclick = () => { outlinePanel.hidden = true; };
      const ul = outlinePanel.querySelector(".outline-list");
      const addItems = (items, depth) => {
        items.forEach(item => {
          const li = document.createElement("li");
          li.style.paddingLeft = (8 + depth * 14) + "px";
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = item.title || "(未命名)";
          b.onclick = async () => {
            try {
              let dest = item.dest;
              if (typeof dest === "string") dest = await pdf.getDestination(dest);
              if (!dest || !dest[0]) return;
              const pageIdx = await pdf.getPageIndex(dest[0]);
              outlinePanel.hidden = true;
              goTo(pageIdx + 1);
            } catch (e) { console.error(e); }
          };
          li.appendChild(b);
          ul.appendChild(li);
          if (item.items && item.items.length) addItems(item.items, depth + 1);
        });
      };
      addItems(outline, 0);
    } catch (e) { /* 该 PDF 没有目录 */ }
  }

  /* 文字搜索 */
  document.getElementById("searchBtn").onclick = () => {
    searchBar.hidden = !searchBar.hidden;
    if (!searchBar.hidden) searchInput.focus();
  };
  document.getElementById("searchClose").onclick = () => {
    searchToken++;
    searchBar.hidden = true;
    searchResults.hidden = true;
  };
  document.getElementById("searchGo").onclick = () => runSearch();
  searchInput.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); runSearch(); }
    if (e.key === "Escape") { searchBar.hidden = true; searchResults.hidden = true; }
  });
  async function runSearch() {
    const q = searchInput.value.trim();
    if (!q) return;
    const token = ++searchToken;
    searchResults.hidden = false;
    outlinePanel.hidden = true;
    const headHTML = `<div class="panel-head"><b>搜索“${esc(q)}”</b><button class="btn ghost small panel-close" id="searchResClose" aria-label="关闭搜索结果">×</button></div>`;
    if (!pdf) {
      searchResults.innerHTML = headHTML + `<p class="panel-empty">文件还在加载中，请稍候再试。</p>`;
      searchResults.querySelector("#searchResClose").onclick = () => { searchResults.hidden = true; };
      return;
    }
    const qq = q.replace(/\s+/g, "").toLowerCase();
    searchResults.innerHTML = headHTML + `<p class="panel-empty" id="searchProgress">正在搜索 0 / ${pdf.numPages} 页…</p>`;
    searchResults.querySelector("#searchResClose").onclick = () => { searchToken++; searchResults.hidden = true; };
    const found = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      if (token !== searchToken) return;
      try {
        const pg = await pdf.getPage(p);
        const tc = await pg.getTextContent();
        const raw = tc.items.map(it => it.str || "").join("");
        const norm = raw.replace(/\s+/g, "").toLowerCase();
        const at = norm.indexOf(qq);
        if (at >= 0) {
          const from = Math.max(0, at - 16);
          const to = Math.min(norm.length, at + qq.length + 24);
          found.push({
            page: p,
            snippet: (from > 0 ? "…" : "") + norm.slice(from, to) + (to < norm.length ? "…" : "")
          });
        }
      } catch (e) { /* 个别页无文字层，跳过 */ }
      if (found.length >= 60) break;
      const prog = document.getElementById("searchProgress");
      if (prog && p % 3 === 0 && p < pdf.numPages) prog.textContent = `正在搜索 ${p} / ${pdf.numPages} 页…（已找到 ${found.length} 页）`;
    }
    if (token !== searchToken) return;
    const listHTML = found.length
      ? `<p class="panel-sub">共找到 ${found.length}${found.length >= 60 ? "+" : ""} 页匹配</p>
         <ul class="search-list">${found.map(f => `<li>
           <button type="button" data-p="${f.page}">
             <span class="page-tag">第 ${f.page} 页</span>
             <span class="snip">${highlightHTML(f.snippet, [q])}</span>
           </button></li>`).join("")}</ul>`
      : `<p class="panel-empty">没有找到“${esc(q)}”。扫描版 / 纯图片 PDF 可能没有可搜索的文字层。</p>`;
    searchResults.innerHTML = headHTML + listHTML;
    searchResults.querySelector("#searchResClose").onclick = () => { searchToken++; searchResults.hidden = true; };
    searchResults.querySelectorAll(".search-list button").forEach(b => {
      b.onclick = () => {
        searchResults.hidden = true;
        goTo(parseInt(b.dataset.p, 10));
      };
    });
  }

  /* 键盘 */
  window.addEventListener("keydown", e => {
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
    else if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(1); }
    else if (e.key === "Home") { e.preventDefault(); goTo(1); }
    else if (e.key === "End" && pdf) { e.preventDefault(); goTo(pdf.numPages); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); document.getElementById("zoomIn").click(); }
    else if (e.key === "-") { e.preventDefault(); document.getElementById("zoomOut").click(); }
  });

  /* 窗口变化（防抖） */
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (pdf) loadPage(); }, 160);
  });

  /* 移动端：左右滑动翻页、双指缩放 */
  function touchDist(t) {
    const dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  let touchStart = null, pinch = null;
  holder.addEventListener("touchstart", e => {
    if (e.touches.length === 1) {
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      pinch = null;
    } else if (e.touches.length === 2) {
      touchStart = null;
      pinch = { dist: touchDist(e.touches) || 1, base: scale > 0 ? scale : lastScale, next: null };
    }
  }, { passive: true });
  holder.addEventListener("touchmove", e => {
    if (pinch && e.touches.length === 2) {
      e.preventDefault();
      const ns = clamp(pinch.base * touchDist(e.touches) / pinch.dist, 0.25, 4);
      pinch.next = ns;
      zoomHint.textContent = `缩放 ${Math.round(ns * 100)}%`;
    }
  }, { passive: false });
  holder.addEventListener("touchend", e => {
    if (pinch) {
      const ns = pinch.next;
      pinch = null;
      if (ns && Math.abs(ns - (scale > 0 ? scale : lastScale)) > 0.03) {
        scale = ns;
        updateFitLabel();
        loadPage();
      }
      return;
    }
    if (!touchStart || e.changedTouches.length !== 1) { touchStart = null; return; }
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (holder.scrollWidth > holder.clientWidth + 4) return; // 放大后可横向滚动时不翻页
      go(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  window.addEventListener("beforeunload", savePage);

  const spinner = document.getElementById("pdfSpinner");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "js/pdf.worker.min.js";
  updateFitLabel();
  // 服务器支持 Range 时，关闭流式整包读取，让 pdf.js 按 64KB 分片加载，
  // 避免 471MB 的教科书被整份下载。
  const docOpts = { url: href };
  if (window.__rangeSupported) docOpts.disableStream = true;
  const loadingTask = pdfjsLib.getDocument(docOpts);
  loadingTask.onProgress = data => {
    if (!document.body.contains(spinner)) return;
    const mb = v => (v / 1048576).toFixed(1);
    spinner.textContent = data.total
      ? `⏳ 正在加载 PDF… ${mb(data.loaded)} / ${mb(data.total)} MB`
      : `⏳ 正在加载 PDF… ${mb(data.loaded)} MB`;
  };
  try {
    pdf = await loadingTask.promise;
    if (document.body.contains(spinner)) spinner.remove();
    page = clamp(page, 1, pdf.numPages);
    loadPage();
    loadOutline();
  } catch (err) {
    showReaderError(err);
  }

  function showReaderError(err) {
    const isFile = location.protocol === "file:";
    const msg = err && err.message ? err.message : String(err);
    holder.innerHTML = `
      <div class="reader-error">
        <h3>❌ 无法打开 PDF</h3>
        <p class="err-msg">${esc(msg)}</p>
        <p>${isFile
          ? "当前是直接双击打开的 file:// 页面，浏览器不允许脚本读取本地 PDF。请运行 <code>./site/serve.sh</code>，再打开 <code>http://localhost:8642/site/</code>。"
          : "请确认 resource 文件夹还在 geography 项目里，并用 <code>./site/serve.sh</code> 启动本地服务器。"}</p>
        <div class="reader-error-actions">
          <a class="btn" href="${href}" target="_blank" rel="noopener">在新标签页直接打开 PDF</a>
          <a class="btn ghost" href="index.html">回首页</a>
        </div>
        <p class="meta">也可以点上面按钮，用浏览器自带的 PDF 阅读器打开（file:// 模式下同样可用）。</p>
      </div>`;
  }
}

/* ===== 入口 ===== */
document.addEventListener("DOMContentLoaded", () => {
  const view = document.body.dataset.view;
  if (view === "reader") renderReader();
  else if (view === "unit") {
    renderUnit(parseInt(new URLSearchParams(location.search).get("u") || "1", 10));
  } else if (view === "exam") renderExam();
  else renderIndex();
});
document.addEventListener("geo-progress", () => {
  if (document.body.dataset.view === "index") refreshIndexProgress();
});
// 从单元页返回首页（含 bfcache 恢复）时刷新进度
window.addEventListener("pageshow", e => {
  if (document.body.dataset.view === "index" && e.persisted) renderIndex();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && document.body.dataset.view === "index") refreshIndexProgress();
});
