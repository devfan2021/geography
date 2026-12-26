<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  paperMap, qMap, paperQuestions, typeLabel, fmtDuration, type Question,
} from '@/content'
import { useProgress, type AnswerResult } from '@/stores/progress'
import { toast } from '@/ui'
import QuestionCard from '@/components/QuestionCard.vue'

const route = useRoute()
const router = useRouter()
const store = useProgress()

const phase = ref<'taking' | 'review'>('taking')
const paper = computed(() => paperMap.get(String(route.params.paperId)))
const flat = computed(() => (paper.value ? paperQuestions(paper.value).map((x, i) => ({ ...x, flatIndex: i })) : []))
const total = computed(() => flat.value.length)

const ans = reactive<Record<string, string>>({})
const selfGrade = reactive<Record<string, 'right' | 'partial' | 'wrong' | ''>>({})
const idx = ref(0)
const startedAt = ref(Date.now())
const now = ref(Date.now())
const durationSec = ref(0)
const showAllObjective = ref(false)
let timer: number | undefined

const curItem = computed(() => flat.value[idx.value] || null)
const cur = computed<Question | null>(() => curItem.value?.q || null)
const curAns = computed({
  get: () => (cur.value ? ans[cur.value.id] || '' : ''),
  set: (v: string) => { if (cur.value) ans[cur.value.id] = v },
})
const curSection = computed(() => {
  if (!paper.value || !cur.value) return ''
  for (const s of paper.value.sections) if (s.questions.some(x => x.id === cur.value!.id)) return s.title
  return ''
})
const remaining = computed(() => Math.max(0, (paper.value?.minutes || 60) * 60 - Math.floor((now.value - startedAt.value) / 1000)))
const answeredCount = computed(() => flat.value.filter(x => (ans[x.q.id] || '').trim() !== '').length)
const wrongKeyCount = computed(() => flat.value.filter(x => x.q.type === 'choice' && ans[x.q.id] && ans[x.q.id] !== x.q.answer.trim().toUpperCase().slice(0, 1)).length)
const objectiveItems = computed(() => flat.value.filter(x => x.q.type === 'choice'))
const subjectiveItems = computed(() => flat.value.filter(x => x.q.type !== 'choice'))
const gradedCount = computed(() => subjectiveItems.value.filter(x => selfGrade[x.q.id]).length)
const objectiveScore = computed(() => objectiveItems.value.reduce((s, x) => {
  return s + (ans[x.q.id] === x.q.answer.trim().toUpperCase().slice(0, 1) ? x.score : 0)
}, 0))
const subjectiveScore = computed(() => subjectiveItems.value.reduce((s, x) => {
  const g = selfGrade[x.q.id]
  return s + (g === 'right' ? x.score : g === 'partial' ? Math.round(x.score * 5) / 10 : 0)
}, 0))
const totalScore = computed(() => Math.round((objectiveScore.value + subjectiveScore.value) * 10) / 10)
const canSubmit = computed(() => gradedCount.value === subjectiveItems.value.length)
const objectiveWrongList = computed(() => objectiveItems.value.filter(x => ans[x.q.id] !== x.q.answer.trim().toUpperCase().slice(0, 1)))
const objectiveReviewList = computed(() => (showAllObjective.value ? objectiveItems.value : objectiveWrongList.value))

const storageKey = computed(() => `geo-exam-session-${route.params.paperId}`)

function saveSession() {
  try {
    sessionStorage.setItem(storageKey.value, JSON.stringify({ ans: { ...ans }, idx: idx.value, startedAt: startedAt.value }))
  } catch { /* ignore */ }
}
function loadSession() {
  try {
    const raw = sessionStorage.getItem(storageKey.value)
    if (!raw) return false
    const d = JSON.parse(raw)
    if (!d || typeof d !== 'object' || !d.ans) return false
    Object.assign(ans, d.ans)
    idx.value = Math.min(Number(d.idx) || 0, Math.max(0, total.value - 1))
    if (d.startedAt) startedAt.value = Number(d.startedAt)
    return true
  } catch { return false }
}
function clearSession() {
  try { sessionStorage.removeItem(storageKey.value) } catch { /* ignore */ }
}

function init() {
  Object.keys(ans).forEach(k => delete ans[k])
  Object.keys(selfGrade).forEach(k => delete selfGrade[k])
  idx.value = 0
  phase.value = 'taking'
  showAllObjective.value = false
  startedAt.value = Date.now()
  now.value = Date.now()
  durationSec.value = 0
  if (paper.value) {
    const restored = loadSession()
    if (restored) toast('已恢复上次未交卷的答题进度')
  }
}

function tick() {
  now.value = Date.now()
  if (phase.value === 'taking' && remaining.value <= 0) {
    toast('考试时间到，已自动交卷')
    submit(true)
  }
}

function submit(auto = false) {
  if (phase.value !== 'taking') return
  if (!auto) {
    const un = total.value - answeredCount.value
    if (un > 0 && !window.confirm(`还有 ${un} 题未作答，确定交卷吗？`)) return
  }
  if (subjectiveItems.value.length) {
    phase.value = 'review'
    durationSec.value = Math.round((Date.now() - startedAt.value) / 1000)
    now.value = Date.now()
    window.scrollTo({ top: 0 })
    toast('已交卷，请对照参考答案为综合题自评')
  } else {
    finishExam()
  }
}

function gradeSub(qid: string, g: 'right' | 'partial' | 'wrong') {
  selfGrade[qid] = g
}

function markUngradedWrong() {
  for (const x of subjectiveItems.value) if (!selfGrade[x.q.id]) selfGrade[x.q.id] = 'wrong'
}

function finishExam() {
  if (!paper.value) return
  const duration = phase.value === 'review' || durationSec.value ? durationSec.value || Math.round((Date.now() - startedAt.value) / 1000) : Math.round((Date.now() - startedAt.value) / 1000)
  const details: { qid: string; result: AnswerResult; topicId: string; unit: string; ability: string; picked?: string }[] = []
  for (const x of flat.value) {
    const q = x.q
    let result: AnswerResult
    if (q.type === 'choice') result = ans[q.id] === q.answer.trim().toUpperCase().slice(0, 1) ? 'right' : 'wrong'
    else {
      const g = selfGrade[q.id]
      result = g === 'right' ? 'right' : g === 'partial' ? 'partial' : 'wrong'
    }
    details.push({ qid: q.id, result, topicId: q.topicId, unit: q.unit, ability: q.ability, picked: ans[q.id] })
    store.recordAnswer(q, result, { cause: undefined })
  }
  const score = totalScore.value
  store.recordExam(paper.value.id, score, paper.value.fullScore)
  const attempt = store.addAttempt({
    kind: 'exam', title: paper.value.title, paperId: paper.value.id,
    total: flat.value.length, correct: details.filter(d => d.result === 'right').length,
    score, fullScore: paper.value.fullScore, durationSec: duration, details,
  })
  clearSession()
  router.push({ path: '/report', query: { attempt: attempt.id } })
}

function exitExam() {
  if (phase.value === 'taking' && !window.confirm('退出后本次答题进度会保留在本次浏览器会话中，确定离开吗？')) return
  router.push('/exams')
}

watch(() => route.params.paperId, () => { init() })
watch([ans, idx, () => phase.value], () => { if (phase.value === 'taking') saveSession() }, { deep: true })

onMounted(() => {
  init()
  timer = window.setInterval(tick, 1000)
})
onBeforeUnmount(() => { if (timer) window.clearInterval(timer) })

function fmtScore(s: number) {
  return Math.round(s * 10) / 10
}
</script>

<template>
  <div v-if="!paper" class="card empty">
    <div class="big">📄</div>
    没有找到这套试卷。<router-link to="/exams" style="color:var(--brand);text-decoration:underline">返回模考中心</router-link>
  </div>

  <!-- 作答阶段 -->
  <template v-else-if="phase === 'taking'">
    <div class="practice-toolbar">
      <button class="btn btn-sm btn-ghost" type="button" @click="exitExam">← 退出</button>
      <div>
        <div style="font-family:var(--font-serif);font-weight:700;font-size:17px">{{ paper.title }}</div>
        <div class="tiny muted">{{ curSection }} · 共 {{ total }} 题 / 满分 {{ paper.fullScore }} 分</div>
      </div>
      <div class="grow"></div>
      <span class="chip" :class="remaining < 300 ? 'bad' : 'green'">⏱ <span class="exam-timer" :class="{ danger: remaining < 300 }">{{ fmtDuration(remaining) }}</span></span>
      <button class="btn btn-primary btn-sm" type="button" @click="submit(false)">交卷</button>
    </div>

    <div class="exam-layout">
      <div>
        <QuestionCard
          v-if="cur"
          :key="cur.id"
          :q="cur" :index="idx + 1" mode="exam"
          :selected="curAns" :note="curAns"
          @select="curAns = $event" @update:note="curAns = $event"
        />
        <div class="flex items-center gap-10 mt-16">
          <button class="btn" type="button" :disabled="idx === 0" @click="idx--">← 上一题</button>
          <div class="grow"></div>
          <span class="small muted">{{ idx + 1 }} / {{ total }}</span>
          <button class="btn btn-primary" type="button" :disabled="idx + 1 >= total" @click="idx++">下一题 →</button>
        </div>
      </div>

      <aside class="card tight">
        <div class="card-title" style="margin-bottom:8px">🪑 答题卡</div>
        <div class="small muted mb-8">已答 <b style="color:var(--brand-dark)">{{ answeredCount }}</b> / {{ total }} 题</div>
        <div class="palette">
          <button
            v-for="(x, i) in flat" :key="x.q.id" type="button" class="pal-btn"
            :class="{ done: (ans[x.q.id] || '').trim() !== '', cur: i === idx }"
            :title="`${typeLabel(x.q.type)} · ${x.score} 分`" @click="idx = i"
          >{{ i + 1 }}</button>
        </div>
        <div class="tiny muted mt-12">选择题自动判分；填空/综合题交卷后对照参考答案自评。</div>
        <button class="btn btn-primary btn-block mt-12" type="button" @click="submit(false)">交卷并查看结果</button>
      </aside>
    </div>
  </template>

  <!-- 交卷后自评 -->
  <template v-else>
    <div class="card">
      <div class="flex items-center gap-12 wrap">
        <div class="grow">
          <div class="eyebrow">已交卷 · 自评阶段</div>
          <h1 style="font-size:22px">{{ paper.title }}</h1>
          <div class="small muted mt-4">用时 {{ fmtDuration(durationSec || Math.floor((Date.now() - startedAt) / 1000)) }} · 选择题已自动判分，为非选择题对照参考答案与解析自评。</div>
        </div>
        <div style="text-align:right">
          <div class="tiny muted">当前得分</div>
          <div class="score-big" style="font-size:36px">{{ fmtScore(totalScore) }}<small> / {{ paper.fullScore }}</small></div>
        </div>
      </div>
      <div class="grid grid-3 mt-16" style="gap:10px">
        <div class="stat-tile" style="box-shadow:none">
          <span class="k">选择题</span>
          <span class="v" style="font-size:21px">{{ objectiveScore }}<small>分</small></span>
          <span class="d">共 {{ objectiveItems.length }} 题 · 错 {{ wrongKeyCount }} 题</span>
        </div>
        <div class="stat-tile" style="box-shadow:none">
          <span class="k">非选择题自评</span>
          <span class="v" style="font-size:21px">{{ fmtScore(subjectiveScore) }}<small>分</small></span>
          <span class="d">已评 {{ gradedCount }} / {{ subjectiveItems.length }} 题</span>
        </div>
        <div class="stat-tile" style="box-shadow:none">
          <span class="k">还需自评</span>
          <span class="v" style="font-size:21px">{{ subjectiveItems.length - gradedCount }}<small>题</small></span>
          <span class="d">逐题对照参考答案给分</span>
        </div>
      </div>
      <div class="mt-16 flex gap-8 wrap">
        <button class="btn btn-primary btn-lg" type="button" :disabled="!canSubmit" @click="finishExam">
          {{ canSubmit ? '完成自评并生成报告 →' : `还有 ${subjectiveItems.length - gradedCount} 题未自评` }}
        </button>
        <button v-if="!canSubmit" class="btn" type="button" @click="markUngradedWrong">未自评的题按 0 分计</button>
        <button class="btn" type="button" @click="exitExam">放弃本次成绩，返回模考中心</button>
      </div>
    </div>

    <!-- 非选择题自评 -->
    <div v-if="subjectiveItems.length" class="mt-16">
      <div class="card-title mt-8">📝 非选择题自评（{{ subjectiveItems.length }} 题）</div>
      <div class="small muted mb-12">先看自己写的答案，再对照参考答案与解析，按“完全正确 / 部分正确（半分）/ 未答对”给分。</div>
      <div v-for="(x, i) in subjectiveItems" :key="x.q.id" class="mb-16">
        <div class="flex items-center gap-8 mb-8" style="flex-wrap:wrap">
          <span class="chip">{{ typeLabel(x.q.type) }} · {{ x.score }} 分</span>
          <span class="chip" :class="selfGrade[x.q.id] === 'right' ? 'ok' : selfGrade[x.q.id] === 'partial' ? 'gold' : selfGrade[x.q.id] === 'wrong' ? 'bad' : ''">
            {{ selfGrade[x.q.id] === 'right' ? '自评：完全正确' : selfGrade[x.q.id] === 'partial' ? '自评：部分正确' : selfGrade[x.q.id] === 'wrong' ? '自评：未答对' : '尚未自评' }}
          </span>
        </div>
        <QuestionCard :q="x.q" :index="x.flatIndex + 1" mode="review" :show-meta="false" />
        <div v-if="(ans[x.q.id] || '').trim()" class="card tight mt-8" style="background:#fbf8f0">
          <div class="tiny muted mb-4">我的作答</div>
          <div class="small" style="white-space:pre-wrap">{{ ans[x.q.id] }}</div>
        </div>
        <div class="selfcheck">
          <span class="small muted">自评给分：</span>
          <button class="btn btn-sm" :class="{ 'btn-primary': selfGrade[x.q.id] === 'right' }" type="button" @click="gradeSub(x.q.id, 'right')">✓ 完全正确（+{{ x.score }} 分）</button>
          <button class="btn btn-sm" :class="{ 'btn-primary': selfGrade[x.q.id] === 'partial' }" type="button" @click="gradeSub(x.q.id, 'partial')">◐ 部分正确（+{{ fmtScore(x.score * 0.5) }} 分）</button>
          <button class="btn btn-sm" :class="{ 'btn-terra': selfGrade[x.q.id] === 'wrong' }" type="button" @click="gradeSub(x.q.id, 'wrong')">✗ 未答对（0 分）</button>
        </div>
      </div>
    </div>

    <!-- 选择题回顾 -->
    <div class="mt-16">
      <div class="card-title">🔍 选择题解析（错 {{ wrongKeyCount }} 题）
        <button class="more" type="button" style="border:0;background:transparent;cursor:pointer" @click="showAllObjective = !showAllObjective">
          {{ showAllObjective ? '只看错题' : `查看全部 ${objectiveItems.length} 题` }}
        </button>
      </div>
      <div v-if="!objectiveReviewList.length" class="card empty">选择题全对，太厉害了！</div>
      <div v-for="x in objectiveReviewList" :key="x.q.id" class="mb-12">
        <QuestionCard :q="x.q" :index="x.flatIndex + 1" mode="review" :selected="ans[x.q.id] || ''" :show-meta="false" />
      </div>
    </div>

    <div class="card mt-16 flex items-center gap-12 wrap" style="position:sticky;bottom:12px;z-index:5">
      <div class="grow">
        <b style="font-family:var(--font-serif)">当前总分：{{ fmtScore(totalScore) }} / {{ paper.fullScore }}</b>
        <span class="small muted" style="margin-left:8px">还剩 {{ subjectiveItems.length - gradedCount }} 题未自评</span>
      </div>
      <button class="btn btn-primary btn-lg" type="button" :disabled="!canSubmit" @click="finishExam">完成自评并生成报告 →</button>
    </div>
  </template>
</template>
