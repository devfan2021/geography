<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { units, manifest, todayStr, questions } from '@/content'
import { useProgress } from '@/stores/progress'
import { daysUntil } from '@/ui'
import ScoreRing from '@/components/ScoreRing.vue'

const router = useRouter()
const store = useProgress()

const hour = new Date().getHours()
const greeting = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
const left = computed(() => daysUntil(store.settings.examDate))
const ov = computed(() => store.overall)
const log = computed(() => store.todayLog)
const tasks = computed(() => {
  const examToday = store.attempts.some(a => a.kind === 'exam' && todayStr() === dateOf(a.ts))
  const wrongReview = store.attempts.some(a => a.kind === 'practice' && a.title.includes('错题') && todayStr() === dateOf(a.ts))
  return [
    { key: 'cards', label: `背 ${store.settings.dailyCards} 张记忆闪卡`, done: log.value.cards >= store.settings.dailyCards, now: `${log.value.cards}/${store.settings.dailyCards}`, to: '/cards', btn: '去背卡' },
    { key: 'q', label: `完成 ${store.settings.dailyQuestions} 道刷题训练`, done: log.value.questions >= store.settings.dailyQuestions, now: `${log.value.questions}/${store.settings.dailyQuestions}`, to: '/practice?mode=daily', btn: '去刷题' },
    { key: 'wrong', label: '复习错题本 / 完成一次模考', done: wrongReview || examToday, now: store.openWrong.length ? `待攻克 ${store.openWrong.length} 题` : '全部攻克', to: store.openWrong.length ? '/wrong' : '/exams', btn: store.openWrong.length ? '去攻克' : '去模考' },
  ]
})
function dateOf(ts: number) {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const resume = computed(() => store.last && !store.last.path.startsWith('/reader') ? store.last : null)
const weak = computed(() => store.weakTopics(4))
const unitQuestionTotals = computed(() => {
  const map: Record<string, number> = {}
  for (const u of units) map[u.id] = questions.filter(q => q.unit === u.id).length
  return map
})
const lastExam = computed(() => store.attempts.find(a => a.kind === 'exam' && typeof a.score === 'number') || null)
const plannedStages = manifest.stages.filter(s => s.status !== 'active')
</script>

<template>
  <div>
    <section class="hero">
      <div class="hero-inner">
        <div>
          <div class="eyebrow" style="color:#a8d6c8">七年级上册 · 中国地理总论</div>
          <h1>{{ greeting }}，今天也来把中国地理拿下！</h1>
          <p>先学考点、再背闪卡、接着分层刷题、错题反复攻，最后用达标卷与整卷模考检验——一条完整的期末提分闭环。</p>
          <div class="hero-actions">
            <router-link v-if="resume" class="btn btn-light" :to="resume.path">▶ 继续上次：{{ resume.title }}</router-link>
            <router-link class="btn" :class="{ 'btn-light': !resume }" to="/practice?mode=daily">✍️ 今日一练（{{ store.settings.dailyQuestions }} 题）</router-link>
            <router-link class="btn" to="/cards">🃏 背闪卡</router-link>
            <router-link class="btn" to="/exams">⏱️ 整套模考</router-link>
          </div>
        </div>
        <div class="hero-count">
          <template v-if="left > 0">
            <div class="num">{{ left }}</div>
            <div class="lbl">天后 {{ manifest.stages[0].examName }}</div>
          </template>
          <template v-else-if="left === 0">
            <div class="num">今天</div>
            <div class="lbl">{{ manifest.stages[0].examName }}加油！</div>
          </template>
          <template v-else>
            <div class="num">{{ -left }}</div>
            <div class="lbl">天前已期末 · 继续巩固</div>
          </template>
          <div class="lbl" style="margin-top:8px;opacity:.8">{{ store.settings.examDate }}</div>
        </div>
      </div>
    </section>

    <div class="grid grid-4 mt-16">
      <div class="stat-tile">
        <span class="k">闪卡掌握率</span>
        <span class="v">{{ ov.cardMastery }}<small>%</small></span>
        <span class="d">已掌握 {{ ov.cardKnown }} / {{ ov.cardTotal }} 张 · 模糊 {{ ov.cardFuzzy }} 张</span>
      </div>
      <div class="stat-tile">
        <span class="k">刷题正确率</span>
        <span class="v">{{ ov.accuracy }}<small>%</small></span>
        <span class="d">已做 {{ ov.questionCovered }} / {{ ov.questionTotal }} 题 · 累计作答 {{ ov.questionSeen }} 次</span>
      </div>
      <div class="stat-tile">
        <span class="k">考点覆盖</span>
        <span class="v">{{ ov.topicCovered }}<small>/ {{ ov.topicTotal }}</small></span>
        <span class="d">已练过题的考点数，薄弱项在下方列出</span>
      </div>
      <div class="stat-tile">
        <span class="k">待攻克错题</span>
        <span class="v" :style="{ color: ov.wrongOpen ? 'var(--bad)' : 'var(--ok)' }">{{ ov.wrongOpen }}<small>题</small></span>
        <span class="d">{{ ov.wrongOpen ? '去错题本按错因逐个击破' : '错题本已清空，保持住！' }}</span>
      </div>
    </div>

    <div class="grid grid-2 mt-16" style="grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr)">
      <div class="card">
        <div class="card-title">📋 今日任务 <span class="muted small" style="font-weight:500;margin-left:4px">{{ todayStr() }}</span></div>
        <div class="todo-list">
          <div v-for="t in tasks" :key="t.key" class="todo-item" :class="{ done: t.done }">
            <span class="todo-check">{{ t.done ? '✓' : '' }}</span>
            <div class="grow">
              <div style="font-weight:600;font-size:14px">{{ t.label }}</div>
              <div class="tiny muted">{{ t.now }}</div>
            </div>
            <router-link class="btn btn-sm" :to="t.to">{{ t.done ? '再来一次' : t.btn }}</router-link>
          </div>
        </div>
        <div class="mt-16" style="display:flex;gap:8px;flex-wrap:wrap">
          <router-link class="btn btn-primary" to="/practice?mode=random&count=10">🎲 随机 10 题</router-link>
          <router-link class="btn" to="/map">🗺️ 打开学习地图</router-link>
          <router-link class="btn" to="/clinic">🩺 易错诊所</router-link>
        </div>
      </div>

      <div class="card">
        <div class="card-title">🎯 优先突破的考点 <router-link class="more" to="/map">全部考点 →</router-link></div>
        <div v-if="!weak.length" class="empty">
          <div class="big">🏅</div>
          所有考点都已练习且正确率不错，去模考检验一下！
        </div>
        <div v-else>
          <div v-for="w in weak" :key="w.topicId" class="weak-item" :class="w.status">
            <span class="dot"></span>
            <div class="grow">
              <div style="font-weight:600;font-size:13.5px">{{ w.title }}</div>
              <div class="tiny muted">
                <template v-if="w.status === 'unpracticed'">尚未练习 · 共 {{ w.total }} 题</template>
                <template v-else>正确率 {{ w.accuracy }}% · 已练 {{ w.seen }} 次 · 共 {{ w.total }} 题</template>
              </div>
            </div>
            <router-link class="btn btn-sm" :to="`/topic/${w.topicId}`">去学</router-link>
            <router-link class="btn btn-sm btn-primary" :to="`/practice?topic=${w.topicId}&count=8`">去练</router-link>
          </div>
        </div>
      </div>
    </div>

    <div class="grid mt-16" style="grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr)">
      <div class="card">
        <div class="card-title">📚 五个单元 · 复习进度 <router-link class="more" to="/map">学习地图 →</router-link></div>
        <div v-for="u in units" :key="u.id" class="unit-row">
          <span class="unit-badge" :style="{ background: u.color }">{{ u.icon }}</span>
          <div class="grow">
            <div class="name">{{ u.no }}. {{ u.name }}</div>
            <div class="meta">{{ u.topics.length }} 个考点 · {{ unitQuestionTotals[u.id] }} 题 · 闪卡 {{ store.cardStats(u.id).known }}/{{ store.cardStats(u.id).total }} 张已掌握</div>
          </div>
          <div class="bar hide-mobile" :title="'闪卡掌握率 ' + store.cardStats(u.id).mastery + '%'"><i :style="{ width: store.cardStats(u.id).mastery + '%', background: u.color }"></i></div>
          <span class="small muted" style="width:38px;text-align:right">{{ store.cardStats(u.id).mastery }}%</span>
          <router-link class="btn btn-sm" :to="`/topic/${u.topics[0].id}`">进入</router-link>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card">
          <div class="card-title">🏁 最近模考 / 成绩</div>
          <template v-if="lastExam">
            <div class="flex items-center gap-16">
              <ScoreRing :value="Math.round(100 * (lastExam.score || 0) / (lastExam.fullScore || 100))" label="得分率" :size="92" />
              <div class="grow">
                <div style="font-weight:700;font-size:14px">{{ lastExam.title }}</div>
                <div class="small muted mt-4">{{ lastExam.score }} / {{ lastExam.fullScore }} 分 · 用时 {{ Math.round(lastExam.durationSec / 60) }} 分钟</div>
                <div class="mt-8" style="display:flex;gap:6px;flex-wrap:wrap">
                  <router-link class="btn btn-sm btn-primary" to="/report">查看报告</router-link>
                  <router-link class="btn btn-sm" to="/exams">再战一套</router-link>
                </div>
              </div>
            </div>
          </template>
          <div v-else class="empty" style="padding:18px 8px">
            <div class="big">⏱️</div>
            还没有模考记录，先做一套期末模拟卷试试水。
            <div class="mt-12"><router-link class="btn btn-primary btn-sm" to="/exams">进入模考中心</router-link></div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">🧭 7 上期末提分路线</div>
          <ol class="point-list" style="font-size:13px">
            <li><b>诊断</b>：随机 10 题摸清底子</li>
            <li><b>学考点</b>：按薄弱考点回到精讲 + 口诀</li>
            <li><b>背闪卡</b>：三档标记，只刷“不会/模糊”</li>
            <li><b>分层练</b>：单元 → 专项 → 易错诊所</li>
            <li><b>模考复盘</b>：整卷计时 + 报告找薄弱</li>
          </ol>
        </div>
      </div>
    </div>

    <div class="road-banner mt-16">
      <div class="flex items-center justify-between wrap gap-8">
        <div><b style="font-family:var(--font-serif);font-size:15px">🧭 多年级学习规划</b><span class="small muted" style="margin-left:8px">当前阶段：7 上期末复习；后续按同一套“考点—闪卡—题库—模考”体系扩展</span></div>
        <router-link class="btn btn-sm" to="/settings">完整规划 →</router-link>
      </div>
      <div class="road-steps">
        <div class="road-step active"><b>7 上 · 当前</b>中国地理总论 · 5 单元 19 考点 · {{ ov.questionTotal }} 题</div>
        <div v-for="s in plannedStages" :key="s.id" class="road-step"><b>{{ s.grade }}{{ s.term }} · 规划中</b>{{ s.title }}</div>
      </div>
    </div>
  </div>
</template>
