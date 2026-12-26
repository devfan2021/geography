<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  questions, qMap, units, topicMap, misMap, shuffle,
  type Question, fmtDuration,
} from '@/content'
import { useProgress, type AnswerResult, type AttemptDetail } from '@/stores/progress'
import { toast } from '@/ui'
import QuestionCard from '@/components/QuestionCard.vue'
import ScoreRing from '@/components/ScoreRing.vue'

const route = useRoute()
const router = useRouter()
const store = useProgress()

const running = ref(false)
const done = ref(false)
const items = ref<Question[]>([])
const pos = ref(0)
const sessionTitle = ref('')
const sessionMode = ref<'normal' | 'wrong' | 'daily' | 'random'>('normal')
const startedAt = ref(0)
const endedAt = ref(0)
const answered = reactive<Record<string, boolean>>({})
const committed = reactive<Record<string, boolean>>({})
const selected = reactive<Record<string, string>>({})
const selfRes = reactive<Record<string, '' | 'right' | 'partial' | 'wrong'>>({})
const notes = reactive<Record<string, string>>({})
const details = ref<AttemptDetail[]>([])
const answeredCount = ref(0)
const correctCount = ref(0)

const cur = computed(() => items.value[pos.value] || null)
const isRevealed = computed(() => (cur.value ? !!answered[cur.value.id] : false))
const curSelected = computed(() => (cur.value ? selected[cur.value.id] || '' : ''))
const curSelf = computed(() => (cur.value ? selfRes[cur.value.id] || '' : ''))
const curNote = computed({
  get: () => (cur.value ? notes[cur.value.id] || '' : ''),
  set: (v: string) => { if (cur.value) notes[cur.value.id] = v },
})
const canNext = computed(() => {
  const q = cur.value
  if (!q || !answered[q.id]) return false
  if (q.type === 'choice') return true
  return !!selfRes[q.id]
})
const progressPct = computed(() => items.value.length ? Math.round(100 * (pos.value + (canNext.value ? 1 : 0)) / items.value.length) : 0)
const accuracy = computed(() => answeredCount.value ? Math.round(100 * correctCount.value / answeredCount.value) : 0)
const wrongDetails = computed(() => details.value.filter(d => d.result !== 'right'))

function titleForQuery(): { title: string; mode: 'normal' | 'wrong' | 'daily' | 'random' } {
  const q = route.query
  if (q.mode === 'daily') return { title: '每日一练', mode: 'daily' }
  if (q.mode === 'wrong') return { title: '错题复练', mode: 'wrong' }
  if (q.mode === 'random') return { title: '随机练习', mode: 'random' }
  if (q.topic) { const t = topicMap.get(String(q.topic)); if (t) return { title: `专项 · ${t.topic.title}`, mode: 'normal' } }
  if (q.unit) { const u = units.find(x => x.id === q.unit); if (u) return { title: `单元练习 · ${u.name}`, mode: 'normal' } }
  if (q.mis) { const m = misMap.get(String(q.mis)); if (m) return { title: `易错专题 · ${m.title}`, mode: 'normal' } }
  return { title: '自由练习', mode: 'normal' }
}

function pickQuestions(): Question[] {
  const q = route.query
  const count = Math.max(1, Math.min(80, Number(q.count) || (q.mode === 'daily' ? 12 : 10)))
  const meta = titleForQuery()
  let pool = questions.slice()
  if (q.topic) pool = pool.filter(x => x.topicIds.includes(String(q.topic)))
  else if (q.unit) pool = pool.filter(x => x.unit === String(q.unit))
  else if (q.mis) pool = pool.filter(x => x.misconceptionIds.includes(String(q.mis)))
  else if (q.mode === 'wrong') pool = store.openWrong.map(id => qMap.get(id)!).filter(Boolean)
  if (meta.mode === 'daily') {
    // 优先未做过 / 做错过的题，其次随机
    const first = shuffle(pool).sort((a, b) => {
      const sa = store.qstats[a.id]?.seen || 0, sb = store.qstats[b.id]?.seen || 0
      if (sa !== sb) return sa - sb
      const wa = store.wrong[a.id] && !store.wrong[a.id].mastered ? 0 : 1
      const wb = store.wrong[b.id] && !store.wrong[b.id].mastered ? 0 : 1
      return wa - wb
    })
    return first.slice(0, count)
  }
  return shuffle(pool).slice(0, count)
}

function resetRecords() {
  for (const k of Object.keys(answered)) delete answered[k]
  for (const k of Object.keys(committed)) delete committed[k]
  for (const k of Object.keys(selected)) delete selected[k]
  for (const k of Object.keys(selfRes)) delete selfRes[k]
  for (const k of Object.keys(notes)) delete notes[k]
  details.value = []
  answeredCount.value = 0
  correctCount.value = 0
}

function start(preset?: Question[]) {
  const meta = titleForQuery()
  sessionTitle.value = meta.title
  sessionMode.value = meta.mode
  items.value = preset || pickQuestions()
  resetRecords()
  pos.value = 0
  done.value = false
  startedAt.value = Date.now()
  endedAt.value = 0
  if (!items.value.length) {
    running.value = false
    toast(meta.mode === 'wrong' ? '错题本已经清空啦，去模考检验一下吧' : '这个范围暂时没有题目')
    return
  }
  running.value = true
}

function exitSession() {
  if (!done.value && answeredCount.value > 0 && !window.confirm('退出后本次练习记录不会保存到成绩，确定退出吗？')) return
  running.value = false
  done.value = false
}

function commit(q: Question, result: AnswerResult, picked?: string) {
  if (committed[q.id]) return
  answered[q.id] = true
  committed[q.id] = true
  details.value.push({ qid: q.id, result, topicId: q.topicId, unit: q.unit, ability: q.ability, picked })
  answeredCount.value++
  correctCount.value += result === 'right' ? 1 : result === 'partial' ? 0.5 : 0
  store.recordAnswer(q, result, { fromWrong: sessionMode.value === 'wrong' })
}

function onSelect(key: string) {
  const q = cur.value
  if (!q || q.type !== 'choice' || answered[q.id]) return
  selected[q.id] = key
  const ok = key === q.answer.trim().toUpperCase().slice(0, 1)
  commit(q, ok ? 'right' : 'wrong', key)
  if (!ok && store.wrong[q.id]) toast('已收入错题本，待会再练一次')
}

function onReveal() {
  const q = cur.value
  if (!q) return
  answered[q.id] = true // 仅展开答案，等待自评后写入记录
}

function onSelf(grade: 'right' | 'partial' | 'wrong') {
  const q = cur.value
  if (!q || selfRes[q.id]) return
  selfRes[q.id] = grade
  commit(q, grade, '')
}

function next() {
  const q = cur.value
  if (!q) return
  if (!answered[q.id]) { // 未作答直接跳过
    if (pos.value + 1 >= items.value.length) finish()
    else pos.value++
    return
  }
  if (q.type !== 'choice' && !selfRes[q.id]) {
    toast('请先对照参考答案自评：答对了 / 部分正确 / 答错了')
    return
  }
  if (pos.value + 1 >= items.value.length) finish()
  else pos.value++
}
function prev() {
  if (pos.value > 0) pos.value--
}

function finish() {
  running.value = false
  done.value = true
  endedAt.value = Date.now()
  const durationSec = Math.round((endedAt.value - startedAt.value) / 1000)
  if (answeredCount.value > 0) {
    const attempt = store.addAttempt({
      kind: 'practice',
      title: sessionTitle.value + (sessionMode.value === 'daily' ? `（${answeredCount.value} 题）` : ''),
      total: answeredCount.value,
      correct: correctCount.value,
      durationSec,
      details: details.value.slice(),
    })
    lastAttemptId.value = attempt.id
  }
}

function redoWrong() {
  const ids = wrongDetails.value.map(d => d.qid)
  const list = ids.map(id => qMap.get(id)!).filter(Boolean)
  if (!list.length) { toast('本次没有错题，换个练习吧'); return }
  const meta = titleForQuery()
  sessionMode.value = meta.mode === 'wrong' ? 'wrong' : 'normal'
  items.value = shuffle(list)
  resetRecords()
  pos.value = 0
  done.value = false
  startedAt.value = Date.now()
  running.value = true
}
function restartSame() {
  const meta = titleForQuery()
  sessionTitle.value = meta.title
  sessionMode.value = meta.mode
  items.value = pickQuestions()
  resetRecords()
  pos.value = 0
  done.value = false
  startedAt.value = Date.now()
  running.value = true
}
const lastAttemptId = ref('')

function backToConfig() {
  running.value = false
  done.value = false
  router.replace('/practice')
}

const configUnit = ref('')
const configTopic = ref('')
const configCount = ref(10)
const unitCount = (uid: string) => questions.filter(q => q.unit === uid).length

function startFromConfig(mode: 'daily' | 'random') {
  if (mode === 'daily') { router.push({ path: '/practice', query: { mode: 'daily' } }); return }
  if (configTopic.value) router.push({ path: '/practice', query: { topic: configTopic.value, count: String(configCount.value) } })
  else if (configUnit.value) router.push({ path: '/practice', query: { unit: configUnit.value, count: String(configCount.value) } })
  else router.push({ path: '/practice', query: { mode: 'random', count: String(configCount.value) } })
}

const isPracticeQuery = computed(() => {
  const q = route.query
  return !!(q.mode || q.unit || q.topic || q.mis)
})

watch(() => route.fullPath, () => {
  if (isPracticeQuery.value) start()
  else { running.value = false; done.value = false }
}, { immediate: true })
</script>

<template>
  <div>
    <!-- 配置面板 -->
    <template v-if="!running && !done">
      <div class="page-head">
        <div>
          <div class="eyebrow">刷题训练</div>
          <h1>分层刷题：从每日一练到专项突破</h1>
          <div class="sub">覆盖 {{ questions.length }} 道选择题、填空题与综合题（另在整卷中保留少量跨册拓展题）；答错自动进入错题本，每道题都有答案解析。非选择题按“参考答案 + 自评”计分。</div>
        </div>
      </div>

      <div class="grid grid-2" style="grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr)">
        <div class="card">
          <div class="card-title">🎯 快速开始</div>
          <div class="todo-list">
            <div class="todo-item">
              <span class="todo-check">📅</span>
              <div class="grow"><div style="font-weight:600;font-size:14px">每日一练</div><div class="tiny muted">12 题混合，优先未做过的题和错题</div></div>
              <button class="btn btn-primary btn-sm" type="button" @click="startFromConfig('daily')">开始</button>
            </div>
            <div class="todo-item">
              <span class="todo-check">🎲</span>
              <div class="grow"><div style="font-weight:600;font-size:14px">随机练习</div><div class="tiny muted">从全部题库随机抽题，适合摸底诊断</div></div>
              <button class="btn btn-sm" type="button" @click="startFromConfig('random')">开始</button>
            </div>
            <div class="todo-item">
              <span class="todo-check">🩹</span>
              <div class="grow"><div style="font-weight:600;font-size:14px">错题复练</div><div class="tiny muted">当前待攻克 {{ store.openWrong.length }} 题，答对即标记为已攻克</div></div>
              <button class="btn btn-sm" type="button" :disabled="!store.openWrong.length" @click="router.push('/practice?mode=wrong')">开始</button>
            </div>
          </div>

          <div class="card-title mt-20">🗂️ 按范围自选</div>
          <div class="grid grid-2" style="gap:10px">
            <div class="field">
              <label>单元</label>
              <select v-model="configUnit" class="input" @change="configTopic = ''">
                <option value="">全部单元</option>
                <option v-for="u in units" :key="u.id" :value="u.id">{{ u.no }}. {{ u.name }}</option>
              </select>
            </div>
            <div class="field">
              <label>考点</label>
              <select v-model="configTopic" class="input">
                <option value="">不限考点</option>
                <optgroup v-for="u in units" :key="u.id" :label="`${u.no}. ${u.name}`">
                  <option v-for="t in u.topics" :key="t.id" :value="t.id">{{ t.title }}</option>
                </optgroup>
              </select>
            </div>
            <div class="field">
              <label>题量</label>
              <select v-model.number="configCount" class="input">
                <option :value="5">5 题（热身）</option>
                <option :value="10">10 题</option>
                <option :value="15">15 题</option>
                <option :value="20">20 题</option>
                <option :value="30">30 题</option>
              </select>
            </div>
            <div class="field" style="justify-content:flex-end">
              <button class="btn btn-primary" type="button" @click="startFromConfig('random')">开始练习 →</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">📈 你的刷题数据</div>
          <div class="flex items-center gap-16">
            <ScoreRing :value="store.overall.accuracy" label="正确率" :size="96" />
            <div class="grow small">
              <div>已覆盖 <b>{{ store.overall.questionCovered }}</b> / {{ store.overall.questionTotal }} 题</div>
              <div class="mt-4">累计作答 <b>{{ store.overall.questionSeen }}</b> 次</div>
              <div class="mt-4">待攻克错题 <b style="color:var(--bad)">{{ store.openWrong.length }}</b> 题</div>
              <div class="mt-4">已攻克错题 <b style="color:var(--ok)">{{ store.masteredWrong.length }}</b> 题</div>
            </div>
          </div>
          <div class="mt-16">
            <div class="small" style="font-weight:600;margin-bottom:6px">分单元题量</div>
            <div v-for="u in units" :key="u.id" class="stat-row">
              <span class="lbl">{{ u.shortName }}</span>
              <div class="bar"><i :style="{ width: Math.min(100, unitCount(u.id) / 1.3) + '%', background: u.color }"></i></div>
              <span class="val">{{ unitCount(u.id) }} 题</span>
            </div>
          </div>
          <div class="mt-16 small muted">想按易错专题练？<router-link to="/clinic" style="color:var(--brand);text-decoration:underline">去易错诊所</router-link></div>
        </div>
      </div>
    </template>

    <!-- 答题中 -->
    <template v-else-if="running && cur">
      <div class="practice-toolbar">
        <button class="btn btn-sm btn-ghost" type="button" @click="exitSession">← 退出</button>
        <div style="font-family:var(--font-serif);font-weight:700;font-size:17px">{{ sessionTitle }}</div>
        <span class="chip">{{ pos + 1 }} / {{ items.length }}</span>
        <span v-if="sessionMode === 'wrong'" class="chip terra">错题复练 · 答对自动攻克</span>
        <span class="chip ok" style="margin-left:auto">✓ {{ correctCount }}</span>
        <span class="chip bad">✗ {{ answeredCount - correctCount }}</span>
      </div>
      <div class="practice-bar">
        <div class="bar grow"><i :style="{ width: progressPct + '%' }"></i></div>
        <span>{{ progressPct }}%</span>
      </div>

      <QuestionCard
        :q="cur" :index="pos + 1" mode="practice"
        :selected="curSelected" :answered="isRevealed" :self-result="curSelf"
        :note="curNote" @update:note="curNote = $event"
        @select="onSelect" @reveal="onReveal" @self="onSelf"
      />

      <div class="flex items-center gap-10 mt-16 wrap">
        <button class="btn btn-sm" type="button" :disabled="pos === 0" @click="prev">← 上一题</button>
        <button v-if="!isRevealed && cur.type !== 'choice'" class="btn btn-primary" type="button" @click="onReveal">查看参考答案与解析</button>
        <div class="grow"></div>
        <button v-if="canNext" class="btn btn-primary" type="button" @click="next">
          {{ pos + 1 >= items.length ? '查看本组结果 →' : '下一题 →' }}
        </button>
        <button v-else-if="isRevealed && cur.type !== 'choice'" class="btn" type="button" disabled>请先在上方自评</button>
        <button v-else class="btn" type="button" @click="next">{{ pos + 1 >= items.length ? '结束本组' : '跳过 →' }}</button>
      </div>
    </template>

    <!-- 结果页 -->
    <template v-else-if="done">
      <div class="card">
        <div class="score-hero">
          <ScoreRing :value="accuracy" label="正确率" :size="112" />
          <div class="grow">
            <div class="eyebrow">本组完成</div>
            <h1 style="font-size:23px">{{ sessionTitle }}</h1>
            <div class="small muted mt-4">
              作答 {{ answeredCount }} / {{ items.length }} 题 · 正确 {{ correctCount }} 题 · 用时 {{ fmtDuration(Math.max(0, Math.round((endedAt - startedAt) / 1000))) }}
              <template v-if="store.last && lastAttemptId"> · 记录已保存到学习报告</template>
            </div>
            <div class="mt-12" style="display:flex;gap:8px;flex-wrap:wrap">
              <button v-if="wrongDetails.length" class="btn btn-primary" type="button" @click="redoWrong">只练本次错题（{{ wrongDetails.length }} 题）</button>
              <button class="btn" type="button" @click="restartSame">同范围再来一组</button>
              <router-link class="btn" to="/report">查看学习报告</router-link>
              <button class="btn btn-ghost" type="button" @click="backToConfig">返回刷题首页</button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="wrongDetails.length" class="card mt-16">
        <div class="card-title">❌ 本组错题（{{ wrongDetails.length }} 题）已自动收入错题本</div>
        <div v-for="(d, i) in wrongDetails" :key="d.qid" style="padding:10px 0;border-bottom:1px dashed var(--line)">
          <div class="flex items-center gap-8">
            <span class="chip bad">错 {{ i + 1 }}</span>
            <span class="chip">{{ topicMap.get(d.topicId)?.topic.title }}</span>
            <span class="small" style="color:var(--ink-2)">{{ qMap.get(d.qid)?.stem.slice(0, 64) }}{{ (qMap.get(d.qid)?.stem.length || 0) > 64 ? '…' : '' }}</span>
            <router-link class="btn btn-sm" style="margin-left:auto" :to="`/topic/${d.topicId}`">回看考点</router-link>
          </div>
        </div>
      </div>
      <div v-else class="card mt-16 empty">
        <div class="big">🎉</div>
        全对！这一组没有错题。
      </div>
    </template>
  </div>
</template>
