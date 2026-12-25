// 期末复习网站 · 交互逻辑
const pdfjsLib = window.pdfjsLib;
/* ===== 进度存储 ===== */
const STORE_KEY = "geo-7a-final-v1";
const store = {
  data: JSON.parse(localStorage.getItem(STORE_KEY) || '{"units":{},"pages":{}}'),
  save() { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); },
  unit(n) {
    const key = "u" + n;
    if (!this.data.units[key]) this.data.units[key] = { cards: [], quiz: 0 };
    return this.data.units[key];
  },
  cardMastery(unitId, total) {
    const u = this.data.units["u" + unitId];
    if (!u || !u.cards.length) return 0;
    const known = u.cards.filter(Boolean).length;
    return Math.round(100 * Math.min(1, known / Math.max(1, total)));
  },
  totalMastery() {
    let known = 0, total = 0;
    UNITS.forEach(u => {
      const st = this.data.units["u" + u.id];
      total += u.cards.length;
      if (st) known += st.cards.filter(Boolean).length;
    });
    return Math.round(100 * known / Math.max(1, total));
  }
};

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}
function esc(s) {
  return s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

/* ===== 通用：返回按钮 ===== */
function wireBack() {
  const b = document.getElementById("backBtn");
  if (b) b.onclick = () => {
    if (history.length > 1 && !location.protocol.startsWith("file:")) history.back();
    else location.href = "index.html";
  };
}

/* ===== 首页 ===== */
function renderIndex() {
  document.querySelector(".topbar .sub").textContent = "上海七年级地理 · 上册期末复习";
  wireBack();
  const wrap = document.querySelector(".wrap");
  wrap.innerHTML = `
    <div class="hero">
      <h1>📚 地理期末冲刺站</h1>
      <p>根据《期末核心考点》和电子版课本整理：先看<b>考点速览</b>，再玩<b>记忆闪卡</b>，最后做<b>模拟小测</b>，拿高分！</p>
    </div>
    <div class="card" style="margin-top:18px">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <b>🏆 总体复习进度</b>
        <div class="progress-outer" style="flex:1;min-width:160px"><div class="progress-inner" id="globalBar" style="width:0%"></div></div>
        <b id="globalPct" style="min-width:52px;text-align:right">0%</b>
      </div>
      <div style="color:var(--muted);font-size:13px;margin-top:8px">进度按你标记"我记住了"的闪卡计算，会自动保存在这台设备上。</div>
    </div>
    <section class="block"><h2>🧭 五个单元</h2><div class="grid cols2" id="unitGrid"></div></section>
    <section class="block"><h2>📖 电子课本</h2><div class="grid cols2" id="bookGrid"></div></section>
  `;

  const grid = document.getElementById("unitGrid");
  UNITS.forEach(u => {
    const pct = store.cardMastery(u.id, u.cards.length);
    const c = el("div", "card unit-card");
    c.innerHTML = `
      <div class="head"><div class="emoji">${u.emoji}</div>
        <div><h3>${esc(u.name)}</h3>
        <div class="meta">${u.cards.length} 张记忆卡 · ${u.points.length} 组考点</div></div>
      </div>
      <div class="progress-outer"><div class="progress-inner" style="width:${pct}%;background:${u.color}"></div></div>
      <div class="actions">
        <a class="btn" href="unit.html?u=${u.id}">开始复习</a>
        <a class="btn secondary" href="unit.html?u=${u.id}&tab=quiz">直接测验</a>
        <a class="btn ghost" href="reader.html?file=u${u.id}">读考点 PDF</a>
      </div>`;
    grid.appendChild(c);
  });

  const books = [
    { f: "textbook", emoji: "📘", name: "地理教科书 · 七年级上册", desc: "电子版课本（140 页，文件较大，打开需稍等）" },
    { f: "atlas", emoji: "🗺️", name: "地理图册 · 七年级上册", desc: "电子版图册（60 页，地图、景观图齐全）" }
  ];
  const bg = document.getElementById("bookGrid");
  books.forEach(b => {
    const c = el("div", "card unit-card");
    c.innerHTML = `
      <div class="head"><div class="emoji">${b.emoji}</div>
        <div><h3>${b.name}</h3><div class="meta">${b.desc}</div></div></div>
      <div class="actions"><a class="btn" href="reader.html?file=${b.f}">打开阅读</a></div>`;
    bg.appendChild(c);
  });

  const g = store.totalMastery();
  document.getElementById("globalBar").style.width = g + "%";
  document.getElementById("globalPct").textContent = g + "%";
}

/* ===== 单元页：闪卡 / 测验 / 考点 ===== */
function renderUnit(unitId) {
  const u = UNITS.find(x => x.id === unitId);
  if (!u) { location.href = "index.html"; return; }
  const tab = new URLSearchParams(location.search).get("tab") || "cards";
  document.querySelector(".topbar .sub").textContent = u.name;
  document.title = u.name + " · 期末冲刺";

  wireBack();
  const wrap = document.querySelector(".wrap");
  wrap.innerHTML = `
    <div class="hero" style="background:linear-gradient(120deg, ${u.color}, #7f5af0)">
      <h1>${u.emoji} ${esc(u.name)}</h1>
      <p>先速览考点，再翻闪卡，最后测验。全部记住就赢啦！</p>
    </div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
      <a class="btn ${tab === "cards" ? "" : "ghost"}" href="unit.html?u=${u.id}">🃏 记忆闪卡</a>
      <a class="btn ${tab === "quiz" ? "" : "ghost"}" href="unit.html?u=${u.id}&tab=quiz">✏️ 模拟小测</a>
      <a class="btn ${tab === "points" ? "" : "ghost"}" href="unit.html?u=${u.id}&tab=points">📝 考点速览</a>
      <a class="btn secondary" href="reader.html?file=u${u.id}">📄 读原书 PDF</a>
    </div>
    <div class="unit-nav" id="unitNav"></div>
    <div id="main"></div>`;
  const nav = document.getElementById("unitNav");
  const idx = u.id - 1;
  const prev = UNITS[idx - 1], next = UNITS[idx + 1];
  if (prev) nav.appendChild(linkBtn("btn ghost", `← 上一单元（${prev.name.split("·")[1].trim()}）`, `unit.html?u=${prev.id}`, true));
  nav.appendChild(linkBtn("btn ghost", "🏠 全部单元", "index.html", true));
  if (next) nav.appendChild(linkBtn("btn ghost", `下一单元（${next.name.split("·")[1].trim()}）→`, `unit.html?u=${next.id}`, true));
  document.getElementById("main").appendChild(
    tab === "points" ? renderPoints(u) : tab === "quiz" ? renderQuiz(u) : renderFlash(u));
}

function linkBtn(cls, label, href, isLink) {
  const a = document.createElement("a");
  a.className = cls; a.textContent = label; a.href = href;
  return a;
}

function renderPoints(u) {
  const box = el("div");
  const note = el("div", "source-note",
    "📖 本页整理自《2026-2027学年上海七年级地理上学期期末核心考点》本单元 PDF 的文字部分（课标要求 / 知识点梳理 / 难点突破）。PDF 里的结构图、地图等纯图片页无法显示在这里，建议点上方「读原书 PDF」对照看图。");
  box.appendChild(note);
  u.points.forEach(p => {
    const c = el("div", "card point-card");
    c.style.marginTop = "14px";
    c.innerHTML = `<h4>${esc(p.t)}</h4><ul>${p.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
    box.appendChild(c);
  });
  return box;
}

function renderFlash(u) {
  const st = store.unit(u.id);
  const total = u.cards.length;
  const order = shuffle(u.cards.map((_, i) => i));
  let pos = 0, flipped = false;
  const knownCount = () => st.cards.filter(Boolean).length;

  const zone = el("div", "flash-zone");
  const card = el("div", "flash-card");
  const progress = el("div", "flash-progress");
  const controls = el("div", "flash-controls");
  const again = el("button", "btn bad", "😅 再记一遍");
  const gotIt = el("button", "btn good", "✅ 我记住了");
  const shuffleBtn = el("button", "btn ghost", "🔀 重新打乱");
  const doneBox = el("div", "card");
  doneBox.style.maxWidth = "560px";
  doneBox.hidden = true;

  function mark(v) {
    st.cards[order[pos]] = v;
    store.save();
    next();
    document.dispatchEvent(new CustomEvent("geo-progress"));
  }
  function next() {
    pos++;
    flipped = false;
    if (pos >= total) {
      card.style.display = "none";
      controls.style.display = "none";
      progress.textContent = "🎉 本单元闪卡全部过完！";
      const k = knownCount();
      doneBox.hidden = false;
      doneBox.innerHTML = `
        <h3 style="margin:0 0 8px">${k === total ? "🏆 太棒了！全部记住！" : "👍 本单元过完一轮（记住 " + k + "/" + total + "）"}</h3>
        <div class="grid" style="margin-top:10px">
          <button class="btn" id="againAll">再来一轮</button>
          <button class="btn secondary" id="goQuiz">去做模拟小测 →</button>
          <a class="btn ghost" href="index.html">回首页</a>
        </div>`;
      doneBox.querySelector("#againAll").onclick = () => { pos = 0; order.forEach((_, i) => st.cards[i] = st.cards[i]); resetRound(); };
      doneBox.querySelector("#goQuiz").onclick = () => { location.href = "unit.html?u=" + u.id + "&tab=quiz"; };
      return;
    }
    draw();
  }
  function resetRound() {
    card.style.display = ""; controls.style.display = "";
    flipped = false; doneBox.hidden = true;
    pos = 0; draw();
  }
  function draw() {
    const c = u.cards[order[pos]];
    card.innerHTML = flipped
      ? `<div class="a">${esc(c.a)}</div><div class="hint">记得选下面按钮告诉网站 😊</div>`
      : `<div class="q">${esc(c.q)}</div><div class="hint">👆 点卡片翻面看答案</div>`;
    progress.textContent = `第 ${pos + 1} / ${total} 张 · 已记住 ${knownCount()}`;
  }
  card.onclick = () => { flipped = !flipped; draw(); };
  again.onclick = () => mark(false);
  gotIt.onclick = () => mark(true);
  shuffleBtn.onclick = () => { order.forEach((_, i) => {}); pos = 0; resetRound(); };
  zone.append(card, progress, controls);
  controls.append(again, gotIt, shuffleBtn);
  zone.append(doneBox);
  draw();
  return zone;
}

function renderQuiz(u) {
  const st = store.unit(u.id);
  const qs = shuffle(u.cards);
  let i = 0, score = 0, answered = false;

  const box = el("div", "card quiz-card");
  function draw() {
    answered = false;
    if (i >= qs.length) {
      const best = Math.max(st.quiz || 0, score);
      st.quiz = best; store.save();
      const pct = Math.round(100 * score / qs.length);
      box.innerHTML = `
        <h3 style="text-align:center;font-size:24px;margin:0 0 6px">${pct >= 80 ? "🏆" : pct >= 60 ? "🎯" : "💪"} ${score} / ${qs.length} 题答对</h3>
        <p style="text-align:center;color:var(--muted);margin:0 0 16px">${pct >= 80 ? "快可以去考试啦！" : pct >= 60 ? "不错！把错的再翻一遍闪卡" : "没关系，回到闪卡多翻几遍再来"}</p>
        <div class="flash-controls">
          <button class="btn" id="re">再测一次</button>
          <a class="btn secondary" href="unit.html?u=${u.id}">回闪卡</a>
          <a class="btn ghost" href="index.html">回首页</a>
        </div>`;
      box.querySelector("#re").onclick = () => { i = 0; score = 0; draw(); };
      return;
    }
    const c = qs[i];
    const opts = shuffle([c.a, ...c.wrong]);
    box.innerHTML = `
      <div class="quiz-meta"><span>第 ${i + 1} / ${qs.length} 题</span><span>得分 ${score}</span></div>
      <div class="q">${esc(c.q)}</div>
      <div id="opts"></div>
      <div id="fb" style="min-height:26px;margin-top:12px"></div>`;
    const optBox = box.querySelector("#opts");
    opts.forEach(o => {
      const b = el("button", "opt", esc(o));
      b.onclick = () => {
        if (answered) return;
        answered = true;
        [...optBox.children].forEach(x => {
          x.disabled = true;
          if (x.textContent === c.a) x.classList.add("right");
        });
        if (o === c.a) { score++; box.querySelector(".quiz-meta span:last-child").textContent = "得分 " + score; }
        const fb = box.querySelector("#fb");
        fb.innerHTML = o === c.a
          ? `<span style="color:var(--good);font-weight:800">✔ 答对啦！</span>`
          : `<span style="color:var(--bad);font-weight:800">✘ 不对哦，答案是：${esc(c.a)}</span>`;
        const go = el("button", "btn", "下一题 →");
        go.onclick = () => { i++; draw(); };
        fb.appendChild(go);
      };
      optBox.appendChild(b);
    });
  }
  draw();
  return box;
}

/* ===== PDF 阅读器 ===== */
async function renderReader(fileKey) {
  const params = new URLSearchParams(location.search);
  const file = params.get("file") || "u1";
  const base = await detectResourceBase();
  let href, title, total = 0;
  if (file === "textbook") { href = base + encPath("7上/" + G.textbook); title = "地理教科书 · 七上"; }
  else if (file === "atlas") { href = base + encPath("7上/" + G.atlas); title = "地理图册 · 七上"; }
  else {
    const u = UNITS.find(x => "u" + x.id === file);
    if (!u) { location.href = "index.html"; return; }
    href = base + encPath("7上/" + G.coreDir + G.units[u.id - 1]);
    title = u.name + " · 核心考点";
  }

  document.querySelector(".topbar .sub").textContent = title;
  document.title = title + " · 阅读";
  wireBack();

  const shell = document.querySelector(".reader-shell");
  shell.innerHTML = `
    <div class="reader-bar">
      <span class="title" title="${esc(title)}">${esc(title)}</span>
      <button class="btn ghost" id="prev" style="padding:6px 10px">‹</button>
      <input class="page-input" id="pageIn" type="number" min="1" value="1">
      <span style="color:var(--muted);font-size:13px">/ <span id="pageTotal">…</span> 页</span>
      <button class="btn ghost" id="next" style="padding:6px 10px">›</button>
      <button class="btn ghost" id="zoomOut" style="padding:6px 10px">−</button>
      <button class="btn ghost" id="zoomIn" style="padding:6px 10px">＋</button>
      <div class="spacer" style="flex:1"></div>
      <span style="color:var(--muted);font-size:12px" id="zoomHint"></span>
    </div>
    <div id="pdfCanvasHolder"><div id="pdfSpinner">⏳ 正在打开文件，大文件可能需要 10–30 秒…</div></div>`;

  const holder = document.getElementById("pdfCanvasHolder");
  const pageIn = document.getElementById("pageIn");
  const pageTotal = document.getElementById("pageTotal");
  let pdf = null, scale = 0, page = 1, busy = false, lastRenderScale = 1;  // scale=0 表示自适应窗口宽度

  function savePage() {
    if (!pdf) return;
    store.data.pages[file] = { page, scale };
    store.save();
  }
  const saved = store.data.pages[file];
  if (saved) { page = saved.page || 1; if (saved.scale) scale = saved.scale; }
  const startPage = parseInt(params.get("p") || "0") || page;
  if (startPage) page = startPage;

  async function loadPage() {
    if (!pdf || busy) return;
    busy = true;
    try {
      page = Math.max(1, Math.min(page, pdf.numPages));
      const p = await pdf.getPage(page);
      pageIn.value = page;
      pageTotal.textContent = pdf.numPages;
      holder.querySelectorAll("canvas").forEach(c => c.remove());
      const vpFit = p.getViewport({ scale: 1 });
      const availW = Math.max(320, holder.clientWidth - 24);
      // 未手动缩放时按窗口宽度自适应，否则按用户缩放
      const s = scale === 0 ? Math.max(0.4, Math.min(1.6, availW / vpFit.width)) : scale;
      lastRenderScale = s;
      const vp = p.getViewport({ scale: s });
      const canvas = document.createElement("canvas");
      if (devicePixelRatio > 1.5) {
        canvas.width = vp.width * 1.5; canvas.height = vp.height * 1.5;
        canvas.style.width = vp.width + "px"; canvas.style.height = vp.height + "px";
      } else { canvas.width = vp.width; canvas.height = vp.height; }
      const ctx = canvas.getContext("2d");
      await p.render({ canvasContext: ctx, viewport: vp, transform: devicePixelRatio > 1.5 ? [1.5, 0, 0, 1.5, 0, 0] : null }).promise;
      holder.prepend(canvas);
      // 手动居中：页面比窗口宽/高时也要能滚到四边
      const cw = canvas.offsetWidth, ch = canvas.offsetHeight;
      canvas.style.marginLeft = Math.max(0, (holder.clientWidth - cw) / 2) + "px";
      canvas.style.marginTop = Math.max(0, (holder.clientHeight - ch) / 2) + "px";
      document.getElementById("zoomHint").textContent = "已记住进度";
      savePage();
    } finally { busy = false; }
  }

  document.getElementById("prev").onclick = () => { page--; loadPage(); };
  document.getElementById("next").onclick = () => { page++; loadPage(); };
  document.getElementById("zoomIn").onclick = () => {
    const base = scale === 0 ? lastRenderScale : scale;
    scale = Math.min(4, base * 1.2); loadPage();
  };
  document.getElementById("zoomOut").onclick = () => {
    const base = scale === 0 ? lastRenderScale : scale;
    const ns = base / 1.2;
    scale = ns <= 0.35 ? 0 : ns;  // 缩得足够小回到自适应
    loadPage();
  };
  pageIn.onchange = () => { page = parseInt(pageIn.value) || 1; loadPage(); };
  window.addEventListener("keydown", e => {
    if (e.target === pageIn) return;
    if (e.key === "ArrowLeft") { page--; loadPage(); }
    if (e.key === "ArrowRight") { page++; loadPage(); }
  });
  window.addEventListener("resize", () => { if (scale === 0) loadPage(); });
  window.addEventListener("beforeunload", savePage);

  const spinner = document.getElementById("pdfSpinner");
  spinner.style.display = "flex"; spinner.style.justifyContent = "center";
  pdfjsLib.GlobalWorkerOptions.workerSrc = "js/pdf.worker.min.js";
  try {
    pdf = await pdfjsLib.getDocument({ url: href }).promise;
    spinner.remove();
    page = Math.min(page, pdf.numPages);
    loadPage();
  } catch (err) {
    spinner.textContent = "❌ 打开 PDF 失败（" + (err && err.message ? err.message : err) +
      "）。请确认 resource 文件夹还在 geograpy 项目里；若通过 serve.sh 访问仍失败，试试在 geography 目录下运行：python3 -m http.server 8642，再打开 http://localhost:8642/site/";
  }
}

/* ===== 入口 ===== */
document.addEventListener("DOMContentLoaded", () => {
  const view = document.body.dataset.view;
  if (view === "reader") renderReader();
  else if (view === "unit") {
    renderUnit(parseInt(new URLSearchParams(location.search).get("u") || "1"));
  } else renderIndex();
});
document.addEventListener("geo-progress", () => {
  const g = document.getElementById("globalBar");
  if (g) {
    const p = store.totalMastery();
    g.style.width = p + "%";
    const t = document.getElementById("globalPct");
    if (t) t.textContent = p + "%";
  }
});
