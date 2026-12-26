<script setup lang="ts">
import { computed } from 'vue'
import { units } from '@/content'
import { useProgress } from '@/stores/progress'

const store = useProgress()

function topicStatus(tid: string) {
  const s = store.topicStats(tid)
  if (!s.total) return { label: '暂无题目', cls: '' }
  if (!s.seen) return { label: '未练习', cls: '' }
  if (s.seen < 3 || s.accuracy < 80) return { label: `薄弱 ${s.accuracy}%`, cls: 'bad' }
  return { label: `掌握 ${s.accuracy}%`, cls: 'ok' }
}
const unitSummary = computed(() => units.map(u => {
  let acc = 0, seen = 0
  for (const t of u.topics) { const s = store.topicStats(t.id); acc += s.correct; seen += s.seen }
  return { unit: u, cards: store.cardStats(u.id), accuracy: seen ? Math.round(100 * acc / seen) : 0, seen }
}))
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="eyebrow">学习地图</div>
        <h1>七个年级一张图：7 上 5 单元 19 个考点</h1>
        <div class="sub">每个考点 = 核心知识 + 口诀 + 易错陷阱 + 答题模板 + 关联闪卡 + 关联真题。建议按“精讲 → 闪卡 → 练题”的顺序推进。</div>
      </div>
      <div class="tabs">
        <router-link class="tab" to="/cards">🃏 闪卡总览</router-link>
        <router-link class="tab" to="/clinic">🩺 易错诊所</router-link>
      </div>
    </div>

    <div v-for="row in unitSummary" :key="row.unit.id" class="unit-block">
      <div class="unit-head">
        <span class="unit-badge" :style="{ background: row.unit.color }">{{ row.unit.icon }}</span>
        <div class="grow">
          <h2>{{ row.unit.no }}. {{ row.unit.name }}</h2>
          <div class="desc">{{ row.unit.description }}</div>
        </div>
        <div class="hide-mobile" style="text-align:right;min-width:170px">
          <div class="small"><b>{{ row.cards.mastery }}%</b> 闪卡掌握 <span class="muted">·</span> <b>{{ row.accuracy }}%</b> 答题正确率</div>
          <div class="bar mt-4"><i :style="{ width: row.cards.mastery + '%', background: row.unit.color }"></i></div>
        </div>
      </div>
      <div class="topic-grid">
        <div v-for="t in row.unit.topics" :key="t.id" class="topic-card" :style="{ '--unit-color': row.unit.color }">
          <div class="t-title">{{ t.title }}</div>
          <div class="t-meta">
            <span class="chip" :class="topicStatus(t.id).cls">{{ topicStatus(t.id).label }}</span>
            <span>{{ store.topicStats(t.id).total }} 题</span>
            <span>·</span>
            <span>{{ store.topicStats(t.id).cardTotal }} 张闪卡</span>
          </div>
          <div class="t-actions">
            <router-link class="btn btn-sm btn-primary" :to="`/topic/${t.id}`">精讲</router-link>
            <router-link class="btn btn-sm" :to="`/practice?topic=${t.id}&count=8`">练题</router-link>
            <router-link class="btn btn-sm btn-ghost" :to="`/cards?topic=${t.id}`">闪卡</router-link>
          </div>
        </div>
      </div>
    </div>

    <div class="road-banner">
      <b style="font-family:var(--font-serif)">后续年级内容规划</b>
      <div class="road-steps">
        <div class="road-step active"><b>7 上 · 当前</b>屹立东方的伟大中国 / 自然环境 / 自然资源 / 国民经济 / 环境与灾害</div>
        <div class="road-step"><b>7 下 · 下一步</b>中国区域地理：概览中国分区、北方地区、南方地区、西北和青藏、区域发展</div>
        <div class="road-step"><b>六年级 · 补齐</b>地球与地图、世界海陆分布与气候、居民与国家——为区域地理打底</div>
        <div class="road-step"><b>中考 / 会考 · 进阶</b>专题复习 + 地理与生命科学跨学科案例分析（情境—图表—任务链）</div>
      </div>
    </div>
  </div>
</template>
