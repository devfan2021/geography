<script setup lang="ts">
import { computed, ref } from 'vue'
import { qMap, topicMap, units, typeLabel } from '@/content'
import { useProgress, type WrongCause } from '@/stores/progress'
import { toast } from '@/ui'
import QuestionCard from '@/components/QuestionCard.vue'

const store = useProgress()
const tab = ref<'open' | 'mastered'>('open')
const causeFilter = ref('')
const unitFilter = ref('')
const expanded = ref<string | null>(null)

const causes: WrongCause[] = ['知识性', '审题', '读图', '表达']
const causeCls: Record<string, string> = { 知识性: 'terra', 审题: 'gold', 读图: 'blue', 表达: 'purple' }

const baseList = computed(() => (tab.value === 'open' ? store.openWrong : store.masteredWrong))
const list = computed(() => baseList.value.filter(id => {
  const w = store.wrong[id]
  const q = qMap.get(id)
  if (!w || !q) return false
  if (causeFilter.value && w.cause !== causeFilter.value) return false
  if (unitFilter.value && q.unit !== unitFilter.value) return false
  return true
}).sort((a, b) => (store.wrong[b]?.lastAt || 0) - (store.wrong[a]?.lastAt || 0)))

const causeCounts = computed(() => {
  const c: Record<string, number> = { 知识性: 0, 审题: 0, 读图: 0, 表达: 0 }
  for (const id of store.openWrong) { const w = store.wrong[id]; if (w) c[w.cause]++ }
  return c
})
const openTotal = computed(() => store.openWrong.length)

function remove(id: string) {
  if (window.confirm('把这道题移出错题本？（之后答错还会重新收录）')) {
    store.removeWrong(id)
    expanded.value = null
    toast('已移出错题本')
  }
}
function solve(id: string) {
  store.restoreWrong(id) // ensures mastered flag set? restoreWrong sets mastered=false; we need set true
  if (store.wrong[id]) {
    store.wrong[id].mastered = true
    store.wrong[id].masteredAt = Date.now()
    store.save()
  }
  expanded.value = null
  toast('已标记为攻克 ✓')
}
function restore(id: string) {
  store.restoreWrong(id)
  toast('已放回待攻克')
}
function practiceWrong() {
  if (!store.openWrong.length) { toast('没有待攻克的错题'); return }
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="eyebrow">错题本</div>
        <h1>错题不是收藏，是拿来反复攻克的</h1>
        <div class="sub">答错的题自动收录，并按“知识性 / 审题 / 读图 / 表达”归类错因；在错题复练中答对会自动移入“已攻克”。</div>
      </div>
      <div class="flex gap-8 wrap">
        <router-link v-if="store.openWrong.length" class="btn btn-primary" to="/practice?mode=wrong">🩹 错题复练（{{ store.openWrong.length }} 题）</router-link>
        <router-link class="btn" to="/exams">去模考</router-link>
      </div>
    </div>

    <div class="grid grid-4">
      <div class="stat-tile">
        <span class="k">待攻克</span>
        <span class="v" :style="{ color: openTotal ? 'var(--bad)' : 'var(--ok)' }">{{ openTotal }}<small>题</small></span>
        <span class="d">来自练习、模考与错题复练</span>
      </div>
      <div class="stat-tile">
        <span class="k">已攻克</span>
        <span class="v">{{ store.masteredWrong.length }}<small>题</small></span>
        <span class="d">错题复练中答对后自动移入</span>
      </div>
      <div class="stat-tile span-2">
        <span class="k">待攻克错题 · 错因分布</span>
        <div class="flex gap-12 wrap mt-4">
          <div v-for="c in causes" :key="c" style="min-width:70px">
            <div class="tiny muted">{{ c }} <b style="color:var(--ink)">{{ causeCounts[c] }}</b></div>
            <div class="bar thin mt-4"><i :style="{ width: (openTotal ? causeCounts[c] / openTotal * 100 : 0) + '%', background: c === '知识性' ? 'var(--terra)' : c === '审题' ? 'var(--gold)' : c === '读图' ? 'var(--blue)' : 'var(--purple)' }"></i></div>
          </div>
        </div>
      </div>
    </div>

    <div class="card mt-16">
      <div class="flex items-center gap-12 wrap">
        <div class="tabs">
          <button class="tab" :class="{ active: tab === 'open' }" type="button" @click="tab = 'open'; expanded = null">待攻克（{{ store.openWrong.length }}）</button>
          <button class="tab" :class="{ active: tab === 'mastered' }" type="button" @click="tab = 'mastered'; expanded = null">已攻克（{{ store.masteredWrong.length }}）</button>
        </div>
        <select v-model="causeFilter" class="input" style="width:auto">
          <option value="">全部错因</option>
          <option v-for="c in causes" :key="c" :value="c">{{ c }}</option>
        </select>
        <select v-model="unitFilter" class="input" style="width:auto">
          <option value="">全部单元</option>
          <option v-for="u in units" :key="u.id" :value="u.id">{{ u.no }}. {{ u.shortName }}</option>
        </select>
        <span class="small muted" style="margin-left:auto">共 {{ list.length }} 题</span>
      </div>

      <div v-if="!list.length" class="empty">
        <div class="big">{{ tab === 'open' ? '🎉' : '📭' }}</div>
        <template v-if="tab === 'open'">当前筛选下没有待攻克错题。{{ openTotal === 0 ? '太棒了，错题本已清空！' : '' }}</template>
        <template v-else>还没有已攻克的错题，去错题复练中答对即可自动移入。</template>
        <div class="mt-12"><router-link class="btn btn-primary" to="/practice?mode=daily">去做今日一练</router-link></div>
      </div>

      <div v-for="id in list" :key="id" style="border-bottom: 1px solid var(--line); padding: 14px 0">
        <div class="flex items-start gap-10 wrap">
          <div class="grow" style="min-width: 220px">
            <div class="flex items-center gap-6 wrap mb-8">
              <span class="chip" :class="causeCls[store.wrong[id].cause]">{{ store.wrong[id].cause }}错因</span>
              <span v-if="store.wrong[id].wrongCount > 1" class="chip bad">错 {{ store.wrong[id].wrongCount }} 次</span>
              <span v-if="qMap.get(id)" class="chip">{{ typeLabel(qMap.get(id)!.type) }}</span>
              <span v-if="qMap.get(id) && topicMap.get(qMap.get(id)!.topicId)" class="chip" :style="{ background: topicMap.get(qMap.get(id)!.topicId)!.unit.color + '1a', color: topicMap.get(qMap.get(id)!.topicId)!.unit.color }">{{ topicMap.get(qMap.get(id)!.topicId)!.topic.title }}</span>
            </div>
            <div style="font-size: 14px; line-height: 1.7; color: var(--ink-2)">{{ qMap.get(id)?.stem.slice(0, 120) }}{{ (qMap.get(id)?.stem.length || 0) > 120 ? '…' : '' }}</div>
          </div>
          <div class="flex gap-6 wrap items-center">
            <select class="input" style="width:auto;padding:5px 8px;font-size:12.5px" :value="store.wrong[id].cause" @change="store.setWrongCause(id, ($event.target as HTMLSelectElement).value as WrongCause)">
              <option v-for="c in causes" :key="c" :value="c">{{ c }}</option>
            </select>
            <button class="btn btn-sm" type="button" @click="expanded = expanded === id ? null : id">{{ expanded === id ? '收起解析' : '查看解析' }}</button>
            <router-link v-if="qMap.get(id)" class="btn btn-sm" :to="`/topic/${qMap.get(id)!.topicId}`">回看考点</router-link>
            <button v-if="tab === 'open'" class="btn btn-sm btn-primary" type="button" @click="solve(id)">标记已攻克</button>
            <button v-else class="btn btn-sm" type="button" @click="restore(id)">重新攻克</button>
            <button class="btn btn-sm btn-ghost" type="button" @click="remove(id)">移出</button>
          </div>
        </div>
        <div v-if="expanded === id && qMap.get(id)" class="mt-12">
          <QuestionCard :q="qMap.get(id)!" mode="review" :show-meta="false" />
        </div>
      </div>
    </div>
  </div>
</template>
