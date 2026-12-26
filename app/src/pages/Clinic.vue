<script setup lang="ts">
import { computed, nextTick, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { misconceptions, questionsByMis, topicMap, questions } from '@/content'
import { useProgress } from '@/stores/progress'

const route = useRoute()
const store = useProgress()

const items = computed(() => misconceptions.map(m => {
  const qs = questionsByMis(m.id)
  const wrongCount = qs.filter(q => store.openWrong.includes(q.id)).length
  return { m, total: qs.length, wrongCount, info: topicMap.get(m.topicId) }
}))
const covered = computed(() => items.value.filter(x => x.total > 0).length)

onMounted(async () => {
  await nextTick()
  const focus = String(route.query.focus || '')
  if (focus) {
    const el = document.getElementById('mis-' + focus)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
})
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="eyebrow">易错诊所</div>
        <h1>13 个高频易错点：先辨析，再针对练</h1>
        <div class="sub">来自《考题猜想 03 · 易错点梳理》。每个专题给出“典型错法 + 纠错口诀”，并挂了对应考点与专项题组。</div>
      </div>
      <div class="flex gap-8 wrap">
        <span class="chip green">已覆盖 {{ covered }} / {{ misconceptions.length }} 个专题</span>
        <router-link class="btn btn-sm" to="/practice?mode=daily">每日一练</router-link>
      </div>
    </div>

    <div class="grid grid-3">
      <div v-for="x in items" :id="'mis-' + x.m.id" :key="x.m.id" class="card mis-card" :style="route.query.focus === x.m.id ? 'border-color: var(--terra); box-shadow: 0 0 0 3px rgba(192,73,44,.12)' : ''">
        <div class="flex items-center justify-between">
          <span class="mis-no">易错点 {{ String(x.m.no).padStart(2, '0') }}</span>
          <span class="chip" :class="x.wrongCount ? 'bad' : 'green'">{{ x.wrongCount ? `待攻克 ${x.wrongCount} 题` : '暂无错题' }}</span>
        </div>
        <h3>{{ x.m.title }}</h3>
        <div class="mis-symptom"><b>典型错法：</b>{{ x.m.symptom }}</div>
        <div class="mis-remedy"><b style="color:var(--brand-dark)">纠错辨析：</b>{{ x.m.remedy }}</div>
        <div class="flex gap-6 wrap items-center" style="margin-top:auto;padding-top:6px">
          <router-link v-if="x.info" class="btn btn-sm" :to="`/topic/${x.m.topicId}`">精讲 · {{ x.info.topic.title }}</router-link>
          <router-link v-if="x.total" class="btn btn-sm btn-primary" :to="`/practice?mis=${x.m.id}&count=${Math.min(10, x.total)}`">专项练 {{ x.total }} 题 →</router-link>
          <span v-else class="tiny muted">该专题题目待补充</span>
        </div>
      </div>
    </div>

    <div class="card mt-16">
      <div class="card-title">🧠 易错点快速自检清单</div>
      <div class="grid grid-2">
        <div>
          <div class="small" style="font-weight:700;margin-bottom:6px">审题时先圈画</div>
          <ul class="point-list" style="font-size:13px">
            <li>是“正确的是”还是“错误的是/不正确的是”？</li>
            <li>问的是“自然原因”还是“人为原因”？</li>
            <li>“主要分布”“最大”“最多”等限定词看清没有？</li>
          </ul>
        </div>
        <div>
          <div class="small" style="font-weight:700;margin-bottom:6px">表达题写全三点</div>
          <ul class="point-list" style="font-size:13px">
            <li>看分值定要点：2 分至少 2 个要点，4 分写 3–4 点；</li>
            <li>先写结论/术语，再结合材料写具体表现；</li>
            <li>地理原因题按“自然 + 人文 / 有利 + 不利”分组作答。</li>
          </ul>
        </div>
      </div>
      <div class="tiny muted mt-12">当前题库共 {{ questions.length }} 题，其中 {{ questions.filter(q => q.misconceptionIds.length).length }} 题已标注易错点归属。</div>
    </div>
  </div>
</template>
