<script setup lang="ts">
import { computed } from 'vue'
import { papers, paperMap, paperQuestions, paperKindLabel, units } from '@/content'
import { useProgress } from '@/stores/progress'

const store = useProgress()

const groups = computed(() => {
  const g = [
    { key: 'unit', title: '📘 单元达标卷（学完一单元就测）', desc: '按单元检测，覆盖单选、填空与综合题，建议 45–90 分钟完成。', list: papers.filter(p => p.kind === 'unit') },
    { key: 'whole', title: '📝 期末整卷与模拟卷（60 分钟 / 100 分）', desc: '与期末试卷结构一致：选择题 50 分左右 + 综合题 50 分左右，计时交卷后逐题自评综合题。', list: papers.filter(p => p.kind === 'final' || p.kind === 'mock') },
    { key: 'drill', title: '🎯 专项训练（按考点 / 易错点突破）', desc: '来自《考题猜想》三套专项：常考点巩固、重难点攻关、易错点梳理，适合查漏补缺。', list: papers.filter(p => p.kind === 'drill') },
  ]
  return g.filter(x => x.list.length)
})

function qCount(id: string) {
  const p = paperMap.get(id)!
  return paperQuestions(p).length
}
function bestPct(id: string) {
  const r = store.paperRecord(id)
  if (!r) return null
  return Math.round(100 * r.best / Math.max(1, r.fullScore))
}
function unitName(no: number | null) {
  return units.find(u => u.no === no)?.name || ''
}
function lastAttemptFor(paperId: string) {
  return store.attempts.find(a => a.kind === 'exam' && a.paperId === paperId)
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="eyebrow">模考中心</div>
        <h1>10 套试卷：单元达标 → 整卷模考 → 专项突破</h1>
        <div class="sub">选择一套试卷开始计时作答；交卷后选择题自动判分，填空/综合题对照参考答案与解析自评，自动生成得分报告并把错题收入错题本。</div>
      </div>
      <div class="flex gap-8">
        <router-link class="btn" to="/practice?mode=wrong">先攻克错题（{{ store.openWrong.length }}）</router-link>
      </div>
    </div>

    <div v-for="g in groups" :key="g.key" class="mt-8">
      <div class="card-title" style="margin-top:18px;margin-bottom:4px">{{ g.title }}</div>
      <div class="small muted mb-12">{{ g.desc }}</div>
      <div class="grid grid-3">
        <div v-for="p in g.list" :key="p.id" class="card paper-card">
          <div class="flex items-center gap-6 wrap">
            <span class="chip" :class="p.kind === 'final' ? 'terra' : p.kind === 'mock' ? 'gold' : p.kind === 'drill' ? 'purple' : 'green'">{{ paperKindLabel[p.kind] }}</span>
            <span v-if="p.unit" class="chip">{{ unitName(p.unit) }}</span>
          </div>
          <h3>{{ p.title }}</h3>
          <div class="paper-meta">
            <span class="chip">{{ qCount(p.id) }} 题</span>
            <span class="chip">{{ p.minutes }} 分钟</span>
            <span class="chip">满分 {{ p.fullScore }}</span>
          </div>
          <div class="paper-desc">{{ p.subtitle }} · {{ p.sourceName }}</div>

          <div v-if="store.paperRecord(p.id)" style="background: var(--brand-soft); border-radius: 10px; padding: 8px 10px" class="small">
            <div class="flex items-center justify-between">
              <span>最好成绩 <b>{{ store.paperRecord(p.id)!.best }}</b> / {{ store.paperRecord(p.id)!.fullScore }}</span>
              <span class="chip green">{{ bestPct(p.id) }}%</span>
            </div>
            <div class="tiny muted mt-4">已考 {{ store.paperRecord(p.id)!.taken }} 次 · 最近 {{ store.paperRecord(p.id)!.last }} 分</div>
          </div>

          <div class="flex gap-6 wrap" style="margin-top:auto;padding-top:6px">
            <router-link class="btn btn-primary btn-sm" :to="`/exam/${p.id}`">{{ store.paperRecord(p.id) ? '再考一次' : '开始模考' }} →</router-link>
            <router-link v-if="lastAttemptFor(p.id)" class="btn btn-sm" :to="`/report?attempt=${lastAttemptFor(p.id)!.id}`">上次报告</router-link>
            <router-link v-if="p.pdf" class="btn btn-sm btn-ghost" :to="`/reader?rel=${encodeURIComponent(p.pdf)}`">原卷 PDF</router-link>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
