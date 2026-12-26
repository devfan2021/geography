<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { topicMap, questionsByTopic, cardsByTopic, misconceptions } from '@/content'
import { useProgress } from '@/stores/progress'
import QuestionCard from '@/components/QuestionCard.vue'

const route = useRoute()
const store = useProgress()
const info = computed(() => topicMap.get(String(route.params.id)))
const topic = computed(() => info.value?.topic)
const unit = computed(() => info.value?.unit)
const stats = computed(() => (topic.value ? store.topicStats(topic.value.id) : null))
const relQuestions = computed(() => (topic.value ? questionsByTopic(topic.value.id) : []))
const relCards = computed(() => (topic.value ? cardsByTopic(topic.value.id) : []))
const showExamples = ref(false)
const openCard = ref<string | null>(null)
const exampleQs = computed(() => relQuestions.value.slice(0, 3))
const relMis = computed(() => {
  if (!topic.value) return []
  const own = misconceptions.filter(m => m.topicId === topic.value!.id)
  if (own.length >= 2) return own
  const linked = new Set(relQuestions.value.flatMap(q => q.misconceptionIds))
  const extra = misconceptions.filter(m => m.topicId !== topic.value!.id && linked.has(m.id))
  return [...own, ...extra].slice(0, 4)
})
</script>

<template>
  <div v-if="topic && unit">
    <div class="topic-hero" :style="{ background: `linear-gradient(115deg, ${unit.color}, ${unit.color}cc 60%, #1d3b34)` }">
      <router-link class="back-link" to="/map">← 返回学习地图</router-link>
      <div style="font-size:12px;letter-spacing:1.2px;color:rgba(255,255,255,.78)">第{{ '一二三四五'[unit.no - 1] }}单元 · {{ unit.name }}</div>
      <h1>{{ topic.title }}</h1>
      <div class="std">{{ topic.summary }}</div>
      <div class="std" style="margin-top:6px"><b>课标要求：</b>{{ topic.standard }}</div>
      <div class="mt-16" style="display:flex;gap:8px;flex-wrap:wrap">
        <router-link class="btn" style="border-color:rgba(255,255,255,.4);color:#fff;background:rgba(255,255,255,.12)" :to="`/practice?topic=${topic.id}&count=10`">✍️ 专项练题（{{ relQuestions.length }} 题）</router-link>
        <router-link class="btn" style="border-color:rgba(255,255,255,.4);color:#fff;background:rgba(255,255,255,.12)" :to="`/cards?topic=${topic.id}`">🃏 背本考点闪卡（{{ relCards.length }} 张）</router-link>
        <router-link class="btn" style="border-color:rgba(255,255,255,.4);color:#fff;background:rgba(255,255,255,.12)" :to="`/topic/${topic.id}#examples`" @click="showExamples = true">📖 看例题解析</router-link>
      </div>
    </div>

    <div class="grid" style="grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr)">
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card">
          <div class="card-title">📌 核心知识</div>
          <ul class="point-list">
            <li v-for="(c, i) in topic.core" :key="i" v-html="c"></li>
          </ul>
        </div>

        <div v-if="topic.templates.length" class="card">
          <div class="card-title">✍️ 常见设问与答题模板</div>
          <div v-for="(t, i) in topic.templates" :key="i" class="template-item">
            <div class="tq">问：{{ t.q }}</div>
            <div class="ta">{{ t.a }}</div>
          </div>
        </div>

        <div v-if="topic.pitfalls.length" class="card">
          <div class="card-title">⚠️ 易错陷阱</div>
          <ul class="pitfall-list">
            <li v-for="(p, i) in topic.pitfalls" :key="i">{{ p }}</li>
          </ul>
        </div>

        <div id="examples" class="card">
          <div class="card-title">
            📖 关联真题与解析
            <button class="more" type="button" style="border:0;background:transparent;cursor:pointer" @click="showExamples = !showExamples">
              {{ showExamples ? '收起' : `展开前 ${exampleQs.length} 题` }}
            </button>
          </div>
          <div v-if="!showExamples" class="small muted">建议先自己想一想再展开；也可以直接进入「专项练题」，题目会自动记录对错与错题。</div>
          <div v-else style="display:flex;flex-direction:column;gap:12px">
            <QuestionCard v-for="(q, i) in exampleQs" :key="q.id" :q="q" :index="i + 1" mode="review" />
            <router-link class="btn btn-primary" :to="`/practice?topic=${topic.id}&count=10`">练完这个考点的全部 {{ relQuestions.length }} 题 →</router-link>
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card tight">
          <div class="card-title" style="margin-bottom:8px">📈 本考点掌握情况</div>
          <div class="stat-row"><span class="lbl">刷题正确率</span><div class="bar"><i :style="{ width: (stats?.accuracy || 0) + '%' }"></i></div><span class="val">{{ stats?.seen ? stats.accuracy + '%' : '未练' }}</span></div>
          <div class="stat-row"><span class="lbl">题量覆盖</span><div class="bar gold"><i :style="{ width: (stats?.questionCoverage || 0) + '%' }"></i></div><span class="val">{{ stats?.questionCoverage || 0 }}%</span></div>
          <div class="stat-row"><span class="lbl">闪卡掌握</span><div class="bar terra"><i :style="{ width: (stats?.cardMastery || 0) + '%' }"></i></div><span class="val">{{ stats?.cardMastery || 0 }}%</span></div>
          <div class="tiny muted mt-8">已练 {{ stats?.seen || 0 }} 次 · 共 {{ stats?.total || 0 }} 题 · 待攻错题 {{ stats?.wrongNow || 0 }} 题</div>
        </div>

        <div class="card">
          <div class="card-title">🧠 记忆口诀</div>
          <div class="mnemonic-box">{{ topic.mnemonic }}</div>
        </div>

        <div class="card">
          <div class="card-title">🃏 关联闪卡 <router-link class="more" :to="`/cards?topic=${topic.id}`">去背卡 →</router-link></div>
          <div v-if="!relCards.length" class="small muted">本考点暂无闪卡，建议直接用练题巩固。</div>
          <div v-for="c in relCards" :key="c.id" style="border-bottom:1px dashed var(--line);padding:8px 0">
            <button type="button" style="border:0;background:transparent;text-align:left;cursor:pointer;width:100%;padding:0;font-size:13.5px;font-weight:600" @click="openCard = openCard === c.id ? null : c.id">
              {{ c.q }} <span class="muted tiny" style="font-weight:500">{{ openCard === c.id ? '▾' : '▸ 看答案' }}</span>
            </button>
            <div v-if="openCard === c.id" class="mt-4">
              <div class="chip ok" style="white-space:normal">{{ c.a }}</div>
              <div v-if="c.why" class="tiny muted mt-4">{{ c.why }}</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">🩺 关联易错点 <router-link class="more" to="/clinic">易错诊所 →</router-link></div>
          <div v-if="!relMis.length" class="small muted">本考点暂无归类的易错专题，可在易错诊所中浏览全部 13 个专题。</div>
          <div v-for="m in relMis" :key="m.id" style="padding:8px 0;border-bottom:1px dashed var(--line)">
            <router-link :to="`/clinic?focus=${m.id}`" style="font-weight:600;font-size:13.5px">{{ m.title }} <span class="muted tiny">→ 辨析</span></router-link>
            <div class="tiny muted mt-4">{{ m.remedy }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div v-else class="card empty">
    <div class="big">🧭</div>
    没有找到这个考点，<router-link to="/map" style="color:var(--brand);text-decoration:underline">返回学习地图</router-link>。
  </div>
</template>
