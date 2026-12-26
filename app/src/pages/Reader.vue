<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { resourceGroups, resourceByRel, assetUrl } from '@/content'
import { useProgress } from '@/stores/progress'
import { toast } from '@/ui'

const route = useRoute()
const router = useRouter()
const store = useProgress()

const wrapRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const doc = shallowRef<any>(null)
const numPages = ref(0)
const pageNum = ref(1)
const pageInput = ref('1')
const loading = ref(false)
const loadError = ref('')
const progressText = ref('')
const effScale = ref(1)
const scaleMode = ref<'fit' | 'manual'>('fit')
const manualScale = ref(1)
const sidebarOpen = ref(false)
const sidebarTab = ref<'toc' | 'search'>('toc')
const outline = ref<{ title: string; page: number | null; level: number }[]>([])
const searchQuery = ref('')
const searchResults = ref<{ page: number; snippet: string }[]>([])
const searching = ref(false)
const searchProgress = ref('')
let searchToken = 0
let busy = false
let pendingTarget: { page: number; scaleMode: 'fit' | 'manual'; manual: number } | null = null
let lastRendered: { page: number; scaleMode: string; manual: number; width: number } | null = null
let pdfjs: any = null
let scriptLoading: Promise<any> | null = null

const rel = computed(() => String(route.query.rel || ''))
const title = computed(() => resourceByRel.get(rel.value)?.name || rel.value.split('/').pop()?.replace('.pdf', '') || 'PDF 阅读器')
const pdfUrl = computed(() => assetUrl('resource/' + encodeURIComponent('7上') + '/' + rel.value.split('/').map(encodeURIComponent).join('/')))
const zoomPct = computed(() => Math.round(effScale.value * 100))
const allItems = computed(() => resourceGroups.flatMap(g => g.items))

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('加载 pdf.js 失败'))
    document.head.appendChild(s)
  })
}
async function ensurePdfJs() {
  if ((window as any).pdfjsLib) return (window as any).pdfjsLib
  if (!scriptLoading) {
    scriptLoading = (async () => {
      if (!(window as any).pdfjsLib) await loadScript(assetUrl('pdf/pdf.min.js'))
      const lib = (window as any).pdfjsLib
      lib.GlobalWorkerOptions.workerSrc = assetUrl('pdf/pdf.worker.min.js')
      return lib
    })()
  }
  return scriptLoading
}

async function openDoc() {
  loadError.value = ''
  outline.value = []
  searchResults.value = []
  searchQuery.value = ''
  if (!rel.value) { loading.value = false; return }
  loading.value = true
  progressText.value = '正在加载文档…'
  try {
    if (doc.value) { try { doc.value.destroy() } catch { /* ignore */ } doc.value = null }
    numPages.value = 0
    pdfjs = await ensurePdfJs()
    const task = pdfjs.getDocument({
      url: pdfUrl.value,
      rangeChunkSize: 262144,
      disableAutoFetch: true,
      disableStream: false,
      withCredentials: false,
    })
    task.onProgress = (p: any) => {
      if (p && p.total) progressText.value = `正在加载文档… ${Math.min(100, Math.round(100 * p.loaded / p.total))}%`
      else if (p && p.loaded) progressText.value = `正在加载文档… ${(p.loaded / 1048576).toFixed(1)} MB`
    }
    const d = await task.promise
    doc.value = d
    numPages.value = d.numPages
    pageNum.value = clampPage(Number(route.query.page) || store.reader[rel.value]?.page || 1)
    pageInput.value = String(pageNum.value)
    loading.value = false
    await nextTick()
    loadOutline(d)
    await renderCurrent()
    preloadAdjacent()
  } catch (e: any) {
    loading.value = false
    loadError.value = e?.message || '文档加载失败'
    if (location.protocol === 'file:') {
      loadError.value += '（当前以 file:// 打开，请运行 ./serve.sh 后通过 http://localhost:8642 访问）'
    }
  }
}

function clampPage(n: number) {
  return Math.max(1, Math.min(numPages.value || 1, Math.round(n) || 1))
}

async function loadOutline(d: any) {
  try {
    const raw = await d.getOutline()
    if (!raw || !raw.length) return
    const flat: { title: string; page: number | null; level: number }[] = []
    async function walk(items: any[], level: number) {
      for (const it of items) {
        let page: number | null = null
        try {
          let dest = it.dest
          if (typeof dest === 'string') dest = await d.getDestination(dest)
          if (Array.isArray(dest) && dest.length) {
            if (typeof dest[0] === 'number') page = dest[0] + 1
            else page = (await d.getPageIndex(dest[0])) + 1
          }
        } catch { /* ignore bad dest */ }
        flat.push({ title: it.title.trim(), page, level })
        if (it.items && it.items.length) await walk(it.items, level + 1)
      }
    }
    await walk(raw, 0)
    outline.value = flat
  } catch { /* 无目录 */ }
}

function preloadAdjacent() {
  const d = doc.value
  if (!d) return
  for (const p of [pageNum.value + 1, pageNum.value - 1]) {
    if (p >= 1 && p <= numPages.value) d.getPage(p).catch(() => {})
  }
}

async function renderCurrent() {
  if (!doc.value || !numPages.value) return
  if (busy) {
    pendingTarget = { page: pageNum.value, scaleMode: scaleMode.value, manual: manualScale.value }
    return
  }
  busy = true
  try {
    const cv = canvasRef.value
    const wrap = wrapRef.value
    if (!cv || !wrap) return
    const d = doc.value
    const n = pageNum.value
    const page = await d.getPage(n)
    if (n !== pageNum.value) { /* 翻页过程中页码已变化，结束后会按 pending 重绘 */ }
    const base = page.getViewport({ scale: 1 })
    const containerW = Math.max(240, wrap.clientWidth - 36)
    let scale = scaleMode.value === 'fit' ? containerW / base.width : manualScale.value
    scale = Math.max(0.2, Math.min(5, scale))
    effScale.value = scale
    const viewport = page.getViewport({ scale })
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    cv.width = Math.floor(viewport.width * dpr)
    cv.height = Math.floor(viewport.height * dpr)
    cv.style.width = `${Math.floor(viewport.width)}px`
    cv.style.height = `${Math.floor(viewport.height)}px`
    const ctx = cv.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, cv.width, cv.height)
    const task = page.render({
      canvasContext: ctx,
      viewport,
      transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
    })
    await task.promise
    lastRendered = { page: n, scaleMode: scaleMode.value, manual: manualScale.value, width: wrap.clientWidth }
    store.setReader(rel.value, { page: n, scale: scaleMode.value === 'manual' ? manualScale.value : undefined })
  } catch (e: any) {
    if (e?.name !== 'RenderingCancelledException') console.warn('render error', e)
  } finally {
    busy = false
    if (pendingTarget) {
      const t = pendingTarget
      pendingTarget = null
      pageNum.value = t.page
      scaleMode.value = t.scaleMode
      manualScale.value = t.manual
      if (!lastRendered || lastRendered.page !== t.page || lastRendered.scaleMode !== t.scaleMode || lastRendered.manual !== t.manual) {
        renderCurrent()
      }
    }
  }
}

function goToPage(n: number, fromInput = false) {
  if (!numPages.value) return
  const target = clampPage(n)
  if (fromInput) pageInput.value = String(target)
  if (target === pageNum.value && lastRendered) return
  pageNum.value = target
  pageInput.value = String(target)
  if (wrapRef.value) wrapRef.value.scrollTop = 0
  renderCurrent()
  preloadAdjacent()
}
function next() { goToPage(pageNum.value + 1) }
function prev() { goToPage(pageNum.value - 1) }
function jumpInput() {
  const n = parseInt(pageInput.value, 10)
  if (!Number.isFinite(n)) { pageInput.value = String(pageNum.value); return }
  goToPage(n, true)
}
function zoomBy(factor: number) {
  if (scaleMode.value === 'fit') { manualScale.value = effScale.value * factor; scaleMode.value = 'manual' } else { manualScale.value = Math.max(0.2, Math.min(5, manualScale.value * factor)) }
  renderCurrent()
}
function fitWidth() {
  scaleMode.value = 'fit'
  renderCurrent()
}
function goOutline(page: number | null) {
  if (page) { goToPage(page); sidebarOpen.value = false }
}

async function runSearch() {
  const q = searchQuery.value.trim()
  const token = ++searchToken
  searchResults.value = []
  if (!q || !doc.value) return
  searching.value = true
  const d = doc.value
  const total = numPages.value
  const results: { page: number; snippet: string }[] = []
  for (let i = 1; i <= total; i++) {
    if (token !== searchToken) return
    searchProgress.value = `搜索中 ${i} / ${total} 页…`
    try {
      const page = await d.getPage(i)
      const tc = await page.getTextContent()
      const text = tc.items.map((it: any) => it.str).join('').replace(/\s+/g, ' ')
      const lower = text.toLowerCase()
      const key = q.toLowerCase()
      let from = 0, hits = 0
      while (hits < 3) {
        const idx = lower.indexOf(key, from)
        if (idx < 0) break
        const s = Math.max(0, idx - 26)
        const e = Math.min(text.length, idx + key.length + 40)
        results.push({ page: i, snippet: (s > 0 ? '…' : '') + text.slice(s, e) + (e < text.length ? '…' : '') })
        from = idx + key.length
        hits++
      }
    } catch { /* skip page */ }
    if (i % 4 === 0) await new Promise(r => setTimeout(r, 0))
  }
  if (token !== searchToken) return
  searching.value = false
  searchProgress.value = ''
  searchResults.value = results
  if (!results.length) toast(`未找到“${q}”`)
}

let resizeTimer: number | undefined
function onResize() {
  window.clearTimeout(resizeTimer)
  resizeTimer = window.setTimeout(() => {
    if (scaleMode.value === 'fit' && doc.value) renderCurrent()
  }, 180)
}
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next() }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev() }
  else if (e.key === 'Home') { e.preventDefault(); goToPage(1) }
  else if (e.key === 'End') { e.preventDefault(); goToPage(numPages.value) }
}

// 移动端：滑动翻页 + 双指缩放
let touchStartX = 0, touchStartY = 0, touchStartTime = 0, pinchStartDist = 0, pinchStartScale = 1, pinching = false, swipeMoved = false
function dist(t: TouchList) {
  const dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY
  return Math.sqrt(dx * dx + dy * dy)
}
function onTouchStart(e: TouchEvent) {
  if (e.touches.length === 2) {
    pinching = true
    pinchStartDist = dist(e.touches)
    pinchStartScale = effScale.value
    swipeMoved = true
  } else if (e.touches.length === 1) {
    pinching = false
    swipeMoved = false
    touchStartX = e.touches[0].clientX
    touchStartY = e.touches[0].clientY
    touchStartTime = Date.now()
  }
}
function onTouchMove(e: TouchEvent) {
  if (e.touches.length === 2 && pinching && pinchStartDist > 0) {
    e.preventDefault()
    const ratio = dist(e.touches) / pinchStartDist
    manualScale.value = Math.max(0.3, Math.min(4, pinchStartScale * ratio))
    scaleMode.value = 'manual'
  }
}
function onTouchEnd(e: TouchEvent) {
  if (pinching) {
    pinching = false
    renderCurrent()
    return
  }
  const t = e.changedTouches[0]
  if (!t) return
  const dx = t.clientX - touchStartX, dy = t.clientY - touchStartY
  const dt = Date.now() - touchStartTime
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6 && dt < 600) {
    if (dx < 0) next()
    else prev()
  }
}

function pickFile(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  if (v) router.push({ path: '/reader', query: { rel: v } })
}

watch(rel, () => {
  openDoc()
})

onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
  const w = wrapRef.value
  if (w) {
    w.addEventListener('touchstart', onTouchStart, { passive: true })
    w.addEventListener('touchmove', onTouchMove, { passive: false })
    w.addEventListener('touchend', onTouchEnd, { passive: true })
  }
  if (rel.value) openDoc()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', onResize)
  const w = wrapRef.value
  if (w) {
    w.removeEventListener('touchstart', onTouchStart)
    w.removeEventListener('touchmove', onTouchMove)
    w.removeEventListener('touchend', onTouchEnd)
  }
  if (doc.value) { try { doc.value.destroy() } catch { /* ignore */ } }
  searchToken++
})
</script>

<template>
  <div>
    <div v-if="!rel" class="card">
      <div class="eyebrow">PDF 阅读器</div>
      <h1 style="font-size:23px">选择一份资料开始阅读</h1>
      <div class="small muted mt-8">支持目录大纲、全文搜索、缩放、键盘翻页（←/→/PageUp/PageDown/Home/End）与移动端滑动、双指缩放，并自动记住页码。</div>
      <div class="field mt-16" style="max-width:560px">
        <label>从资料库中选择 PDF</label>
        <select class="input" @change="pickFile">
          <option value="">— 请选择 —</option>
          <optgroup v-for="g in resourceGroups" :key="g.id" :label="g.title">
            <option v-for="it in g.items" :key="it.rel" :value="it.rel">{{ it.name }}（{{ it.size }} MB）</option>
          </optgroup>
        </select>
      </div>
      <div class="mt-16"><router-link class="btn btn-primary" to="/resources">去资料中心按分类选择 →</router-link></div>
    </div>

    <div v-else class="reader-page">
      <div class="reader-toolbar">
        <router-link class="btn btn-sm btn-ghost" to="/resources">← 资料中心</router-link>
        <div class="grow" style="min-width:120px">
          <div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{{ title }}</div>
          <div class="tiny muted">PDF 分片加载 · Range 请求</div>
        </div>
        <button class="btn btn-sm" type="button" @click="sidebarOpen = !sidebarOpen">☰ 目录/搜索</button>
        <button class="btn btn-sm" type="button" :disabled="!numPages || pageNum <= 1" @click="prev">‹ 上一页</button>
        <span class="flex items-center gap-6 small">
          <input v-model="pageInput" class="input" style="width:58px;padding:5px 6px;text-align:center" @keydown.enter="jumpInput" @blur="jumpInput" />
          <span class="muted">/ {{ numPages || '—' }}</span>
        </span>
        <button class="btn btn-sm" type="button" :disabled="!numPages || pageNum >= numPages" @click="next">下一页 ›</button>
        <button class="btn btn-sm" type="button" :disabled="!numPages" @click="zoomBy(1 / 1.15)">−</button>
        <span class="small mono" style="min-width:44px;text-align:center">{{ zoomPct }}%</span>
        <button class="btn btn-sm" type="button" :disabled="!numPages" @click="zoomBy(1.15)">＋</button>
        <button class="btn btn-sm" type="button" :disabled="!numPages" @click="fitWidth">适应宽度</button>
      </div>

      <div class="reader-body">
        <aside class="reader-side" :class="{ open: sidebarOpen }">
          <div class="tabs mb-12" style="width:100%">
            <button class="tab" :class="{ active: sidebarTab === 'toc' }" type="button" @click="sidebarTab = 'toc'">目录</button>
            <button class="tab" :class="{ active: sidebarTab === 'search' }" type="button" @click="sidebarTab = 'search'">全文搜索</button>
          </div>
          <template v-if="sidebarTab === 'toc'">
            <div v-if="!outline.length" class="small muted">该 PDF 没有可解析的目录大纲，可使用全文搜索或直接输入页码跳转。</div>
            <button v-for="(it, i) in outline" :key="i" type="button" class="toc-item" :class="'lv' + Math.min(3, it.level + 1)" @click="goOutline(it.page)">
              {{ it.title }}<span v-if="it.page" class="pg">P{{ it.page }}</span>
            </button>
          </template>
          <template v-else>
            <div class="field">
              <input v-model="searchQuery" class="input" placeholder="输入关键词，如：秦岭—淮河" @keydown.enter="runSearch" />
              <button class="btn btn-sm btn-primary mt-8" type="button" :disabled="searching || !searchQuery.trim()" @click="runSearch">{{ searching ? '搜索中…' : '搜索全文' }}</button>
            </div>
            <div v-if="searching" class="tiny muted mt-8">{{ searchProgress }}</div>
            <div v-else-if="searchQuery && !searchResults.length" class="tiny muted mt-8">未找到相关内容，换个关键词试试（扫描版 PDF 无文字层，无法搜索）。</div>
            <div v-for="(r, i) in searchResults" :key="i">
              <button type="button" class="search-hit" @click="goToPage(r.page); sidebarOpen = false"><span class="pg">P{{ r.page }}</span>{{ r.snippet }}</button>
            </div>
          </template>
        </aside>

        <div ref="wrapRef" class="reader-canvas-wrap">
          <canvas v-show="!loading && !loadError" ref="canvasRef"></canvas>
          <div v-if="loading" class="reader-status">{{ progressText }}</div>
          <div v-if="loadError && !loading" class="card" style="max-width:520px;margin:40px auto">
            <div class="card-title">⚠️ 无法打开这份 PDF</div>
            <div class="small muted">{{ loadError }}</div>
            <div class="small muted mt-8">常见原因：未通过本地服务访问、文件体积过大网络中断、或路径不存在。请确认已运行 <span class="mono">./serve.sh</span> 并刷新页面。</div>
            <div class="mt-12"><button class="btn btn-sm btn-primary" type="button" @click="openDoc">重试</button></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
