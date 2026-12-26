<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  units, questions, qMap, topicMap, papers, paperMap, fmtDuration, typeLabel,
} from '@/content'
import { useProgress, type Attempt } from '@/stores/progress'
import ScoreRing from '@/components/ScoreRing.vue'
import QuestionCard from '@/components/QuestionCard.vue'

const route = useRoute()
const router = useRouter()
const store = useProgress()

const attempts = computed(() => store.attempts)
const selectedId = computed(() => String(route.query.attempt || attempts.value[0]?.id || ''))
const selected = computed<Attempt | null>(() => attempts.value.find(a => a.id === selectedId.value) || null)
const isExam = computed(() => selected.value?.kind === 'exam')
const selectedPaper = computed(() => (selected.value?.paperId ? paperMap.get(selected.value.paperId) || null : null))

function fmtDate(ts: number) {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const kindLabel: Record<string, string> = { practice: '练习', exam: '模考', cards: '闪卡' }

const detail = computed(() => selected.value?.details || [])
const wrongList = computed(() => detail.value.filter(d => d.result !== 'right'))
const detailUnitRows = computed(() => units.map(u => {
  const ds = detail.value.filter(d => d.unit === u.id)
  const tot = ds.length
  const cor = ds.reduce((s, d) => s + (d.result === 'right' ? 1 : d.result === 'partial' ? 0.5 : 0), 0)
  return { unit: u, total: tot, acc: tot ? Math.round(100 * cor / tot) : 0 }
}).filter(x => x.total > 0))

// 累计学习报告
const abilityRows = computed(() => {
  const keys = ['识记', '理解', '应用', '综合']
  const map: Record<string, { seen: number; correct: number; total: number }> = {}
  for (const k of keys) map[k] = { seen: 0, correct: 0, total: 0 }
  for (const q of questions) {
    if (!map[q.ability]) map[q.ability] = { seen: 0, correct: 0, total: 0 }
    map[q.ability].total++
    const st = store.qstats[q.id]
    if (st) { map[q.ability].seen += st.seen; map[q.ability].correct += st.correct }
  }
  return keys.map(k => ({ ability: k, ...map[k], acc: map[k].seen ? Math.round(100 * map[k].correct / map[k].seen) : 0 }))
})
const typeRows = computed(() => {
  const map: Record<string, { seen: number; correct: number; total: number }> = {
    choice: { seen: 0, correct: 0, total: 0 }, fill: { seen: 0, correct: 0, total: 0 }, comprehensive: { seen: 0, correct: 0, total: 0 },
  }
  for (const q of questions) {
    map[q.type].total++
    const st = store.qstats[q.id]
    if (st) { map[q.type].seen += st.seen; map[q.type].correct += st.correct }
  }
  return Object.entries(map).map(([k, v]) => ({ type: k, ...v, acc: v.seen ? Math.round(100 * v.correct / v.seen) : 0 }))
})
const heatCells = computed(() => {
  const out: { topicId: string; title: string; unitId: string; acc: number; seen: number; total: number; lv: string }[] = []
  for (const u of units) {
    for (const t of u.topics) {
      const s = store.topicStats(t.id)
      const lv = !s.seen ? 'lv0' : s.accuracy >= 90 ? 'lv4' : s.accuracy >= 75 ? 'lv3' : s.accuracy >= 60 ? 'lv2' : 'lv1'
      out.push({ topicId: t.id, title: t.title, unitId: u.id, acc: s.accuracy, seen: s.seen, total: s.total, lv })
    }
  }
  return out
})
const examTrend = computed(() => store.attempts.filter(a => a.kind === 'exam' && typeof a.score === 'number' && a.fullScore).slice(0, 8).reverse()
  .map(a => ({ id: a.id, pct: Math.round(100 * (a.score || 0) / (a.fullScore || 100)), title: a.title, score: a.score, full: a.fullScore, ts: a.ts })))
const trendPoints = computed(() => {
  const arr = examTrend.value
  if (!arr.length) return ''
  const w = 320, h = 96, pad = 10
  return arr.map((p, i) => {
    const x = arr.length === 1 ? w / 2 : pad + i * (w - 2 * pad) / (arr.length - 1)
    const y = h - pad - (p.pct / 100) * (h - 2 * pad)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
})
const studyDays = computed(() => Object.keys(store.daily).filter(d => store.daily[d].questions > 0 || store.daily[d].cards > 0).length)
const totalMinutes = computed(() => Object.values(store.daily).reduce((s, d) => s + (d.minutes || 0), 0))
const overall = computed(() => store.overall)

function openAttempt(id: string) {
  router.replace({ path: '/report', query: { attempt: id } })
}
function resultText(r: string) {
  return r === 'right' ? '正确' : r === 'partial' ? '部分正确' : '错误'
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="eyebrow">学习报告</div>
        <h1>用数据看清：哪里稳、哪里虚、下一步补什么</h1>
        <div class="sub">累计报告来自每一次练习与模考；点击下方任意一次记录可查看当次逐题分析。</div>
      </div>
      <div class="flex gap-8">
        <router-link class="btn" to="/wrong">错题本（{{ store.openWrong.length }}）</router-link>
        <router-link class="btn btn-primary" to="/exams">去模考</router-link>
      </div>
    </div>

    <!-- 累计概览 -->
    <div class="grid grid-4">
      <div class="stat-tile"><span class="k">闪卡掌握率</span><span class="v">{{ overall.cardMastery }}<small>%</small></span><span class="d">{{ overall.cardKnown }}/{{ overall.cardTotal }} 张已掌握</span></div>
      <div class="stat-tile"><span class="k">刷题正确率</span><span class="v">{{ overall.accuracy }}<small>%</small></span><span class="d">覆盖 {{ overall.questionCovered }}/{{ overall.questionTotal }} 题</span></div>
      <div class="stat-tile"><span class="k">模考平均</span><span class="v">{{ overall.examAvg === null ? '—' : overall.examAvg }}<small v-if="overall.examAvg !== null">%</small></span><span class="d">{{ examTrend.length }} 次模考记录</span></div>
      <div class="stat-tile"><span class="k">累计学习</span><span class="v">{{ studyDays }}<small>天</small></span><span class="d">约 {{ totalMinutes }} 分钟 · 作答 {{ overall.questionSeen }} 次</span></div>
    </div>

    <div class="grid grid-2 mt-16" style="grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr)">
      <div class="card">
        <div class="card-title">🔥 19 个考点掌握热力图</div>
        <div class="heat-grid">
          <router-link v-for="c in heatCells" :key="c.topicId" :to="`/topic/${c.topicId}`" class="heat-cell" :class="c.lv">
            <div class="h-title">{{ c.title }}</div>
            <div class="h-val">{{ c.seen ? `正确率 ${c.acc}% · 练 ${c.seen} 次` : `未练习 · ${c.total} 题` }}</div>
          </router-link>
        </div>
        <div class="tiny muted mt-12">图例：灰=未练 · 红=&lt;60% · 黄=60–74% · 浅绿=75–89% · 深绿≥90%</div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card">
          <div class="card-title">📈 模考得分率趋势</div>
          <template v-if="examTrend.length">
            <svg viewBox="0 0 320 96" style="width:100%;height:96px">
              <line x1="10" y1="86" x2="310" y2="86" stroke="#e0d6c3" stroke-width="1" />
              <line x1="10" y1="49" x2="310" y2="49" stroke="#ece4d3" stroke-dasharray="3 3" />
              <line x1="10" y1="12" x2="310" y2="12" stroke="#ece4d3" stroke-dasharray="3 3" />
              <polyline :points="trendPoints" fill="none" stroke="#1f6f5c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
              <circle v-for="(p, i) in examTrend" :key="p.id" :cx="examTrend.length === 1 ? 160 : 10 + i * 300 / (examTrend.length - 1)" :cy="86 - (p.pct / 100) * 74" r="4" fill="#e9b44c" stroke="#1f6f5c" stroke-width="1.5" />
            </svg>
            <div class="flex justify-between tiny muted"><span>越早</span><span>最近：{{ examTrend[examTrend.length - 1].score }}/{{ examTrend[examTrend.length - 1].full }} 分</span></div>
          </template>
          <div v-else class="empty" style="padding:18px">还没有模考记录，去模考中心做一套整卷吧。</div>
        </div>

        <div class="card">
          <div class="card-title">🧩 能力层级与题型得分率</div>
          <div v-for="r in abilityRows" :key="r.ability" class="stat-row">
            <span class="lbl">{{ r.ability }}</span>
            <div class="bar"><i :style="{ width: r.acc + '%' }"></i></div>
            <span class="val">{{ r.seen ? r.acc + '%' : '未练' }} · {{ r.seen }}</span>
          </div>
          <div style="height:8px"></div>
          <div v-for="r in typeRows" :key="r.type" class="stat-row">
            <span class="lbl">{{ typeLabel(r.type) }}</span>
            <div class="bar gold"><i :style="{ width: r.acc + '%' }"></i></div>
            <span class="val">{{ r.seen ? r.acc + '%' : '未练' }} · {{ r.seen }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 单次记录详情 -->
    <div v-if="selected" class="card mt-16">
      <div class="card-title">
        🧾 {{ isExam ? '模考报告' : '练习记录' }} · {{ selected.title }}
        <span class="chip" :class="isExam ? 'terra' : 'green'" style="margin-left:6px">{{ kindLabel[selected.kind] }}</span>
        <span class="tiny muted" style="margin-left:auto">{{ fmtDate(selected.ts) }}</span>
      </div>
      <div class="score-hero">
        <ScoreRing v-if="isExam" :value="Math.round(100 * (selected.score || 0) / (selected.fullScore || 100))" label="得分率" :size="112" />
        <ScoreRing v-else :value="Math.round(100 * selected.correct / Math.max(1, selected.total))" label="正确率" :size="112" />
        <div class="grow">
          <div class="score-big">
            <template v-if="isExam">{{ selected.score }}<small> / {{ selected.fullScore }} 分</small></template>
            <template v-else>{{ selected.correct }}<small> / {{ selected.total }} 题正确</small></template>
          </div>
          <div class="small muted mt-4">用时 {{ fmtDuration(selected.durationSec) }} · 作答 {{ selected.total }} 题 · 错题 {{ wrongList.length }} 题</div>
          <div class="flex gap-8 wrap mt-12">
            <router-link v-if="selected.paperId" class="btn btn-sm btn-primary" :to="`/exam/${selected.paperId}`">再考一次</router-link>
            <router-link v-if="wrongList.length" class="btn btn-sm" to="/practice?mode=wrong">去错题复练</router-link>
            <router-link v-if="selectedPaper && selectedPaper.pdf" class="btn btn-sm" :to="`/reader?rel=${encodeURIComponent(selectedPaper.pdf)}`">对照原卷</router-link>
            <router-link class="btn btn-sm" to="/practice?mode=random&count=10">随机 10 题巩固</router-link>
          </div>
        </div>
      </div>

      <div v-if="detailUnitRows.length" class="grid grid-2 mt-16">
        <div>
          <div class="small" style="font-weight:700;margin-bottom:6px">本次 · 分单元表现</div>
          <div v-for="r in detailUnitRows" :key="r.unit.id" class="stat-row">
            <span class="lbl" style="width:86px;flex-basis:86px">{{ r.unit.shortName }}</span>
            <div class="bar"><i :style="{ width: r.acc + '%', background: r.unit.color }"></i></div>
            <span class="val">{{ r.acc }}% · {{ r.total }}题</span>
          </div>
        </div>
        <div>
          <div class="small" style="font-weight:700;margin-bottom:6px">本次 · 错题考点分布</div>
          <div class="flex gap-6 wrap">
            <router-link v-for="d in wrongList.slice(0, 8)" :key="d.qid" class="chip bad" :to="`/topic/${d.topicId}`">{{ topicMap.get(d.topicId)?.topic.title || d.topicId }}</router-link>
            <span v-if="!wrongList.length" class="small muted">无错题</span>
          </div>
        </div>
      </div>

      <div v-if="wrongList.length" class="mt-16">
        <div class="small" style="font-weight:700;margin-bottom:8px">本次错题回顾（{{ wrongList.length }} 题）</div>
        <div v-for="(d, i) in wrongList.slice(0, 12)" :key="d.qid" style="padding:8px 0;border-bottom:1px dashed var(--line)">
          <div class="flex items-center gap-8 wrap">
            <span class="chip bad">{{ i + 1 }}</span>
            <span class="chip">{{ typeLabel(qMap.get(d.qid)?.type || 'choice') }}</span>
            <span class="chip" :class="d.result === 'partial' ? 'gold' : 'bad'">{{ resultText(d.result) }}</span>
            <span class="small grow" style="color:var(--ink-2)">{{ qMap.get(d.qid)?.stem.slice(0, 70) }}</span>
            <router-link class="btn btn-sm" :to="`/topic/${d.topicId}`">回看考点</router-link>
          </div>
        </div>
        <details class="mt-12">
          <summary class="small" style="cursor:pointer;color:var(--brand);font-weight:600">展开前 3 道错题的解析</summary>
          <div class="mt-12" style="display:flex;flex-direction:column;gap:12px">
            <QuestionCard v-for="d in wrongList.slice(0, 3)" :key="d.qid" :q="qMap.get(d.qid)!" mode="review" :selected="d.picked || ''" />
          </div>
        </details>
      </div>
    </div>

    <!-- 历史记录 -->
    <div class="card mt-16">
      <div class="card-title">🕘 最近练习与模考记录</div>
      <div v-if="!attempts.length" class="empty"><div class="big">📊</div>还没有记录，先完成一组每日一练或一套模考吧。</div>
      <div v-for="a in attempts.slice(0, 15)" :key="a.id" class="flex items-center gap-10 wrap" style="padding:9px 0;border-bottom:1px dashed var(--line);cursor:pointer" @click="openAttempt(a.id)">
        <span class="chip" :class="a.kind === 'exam' ? 'terra' : a.kind === 'cards' ? 'purple' : 'green'">{{ kindLabel[a.kind] }}</span>
        <span class="small grow" :style="{ fontWeight: a.id === selectedId ? 700 : 500 }">{{ a.title }}</span>
        <span class="small muted">{{ fmtDate(a.ts) }}</span>
        <span class="small mono">{{ a.kind === 'exam' ? `${a.score}/${a.fullScore} 分` : `${a.correct}/${a.total}` }}</span>
        <span class="tiny muted">{{ fmtDuration(a.durationSec) }}</span>
        <span v-if="a.id === selectedId" class="chip green">查看中</span>
      </div>
    </div>
  </div>
</template>
