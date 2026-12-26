<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { cards, units, topicMap, shuffle, type Card } from '@/content'
import { useProgress } from '@/stores/progress'
import { toast } from '@/ui'

const route = useRoute()
const store = useProgress()

const scopeUnit = ref<string>(String(route.query.unit || ''))
const scopeTopic = ref<string>(String(route.query.topic || ''))
const onlyUnmastered = ref(false)
const deck = ref<Card[]>([])
const idx = ref(0)
const flipped = ref(false)
const finished = ref(false)
const sessionDone = ref(0)

function buildDeck(shuffleIt = true) {
  let list = cards.slice()
  if (scopeTopic.value) list = list.filter(c => c.topicId === scopeTopic.value)
  else if (scopeUnit.value) list = list.filter(c => c.unit === scopeUnit.value)
  if (onlyUnmastered.value) list = list.filter(c => store.cards[c.id] !== 2)
  deck.value = shuffleIt ? shuffle(list) : list
  idx.value = 0
  flipped.value = false
  finished.value = deck.value.length === 0
  sessionDone.value = 0
}
buildDeck(true)

watch([scopeUnit, scopeTopic], ([u, t]) => {
  if (t) scopeUnit.value = ''
  if (u && scopeTopic.value) scopeTopic.value = ''
  buildDeck(true)
})
watch(onlyUnmastered, () => buildDeck(true))

const cur = computed(() => deck.value[idx.value] || null)
const curTopic = computed(() => (cur.value ? topicMap.get(cur.value.topicId) : null))
const curLevel = computed(() => (cur.value ? store.cards[cur.value.id] || 0 : 0))
const deckMastered = computed(() => deck.value.filter(c => store.cards[c.id] === 2).length)
const progressPct = computed(() => deck.value.length ? Math.round(100 * idx.value / deck.value.length) : 0)

function grade(level: 1 | 2 | 0) {
  if (!cur.value || finished.value) return
  const prev = store.cards[cur.value.id] || 0
  store.setCard(cur.value.id, level)
  sessionDone.value++
  if (prev !== level && level === 2) toast('太棒了，这张卡已掌握 ✓')
  next()
}
function next() {
  flipped.value = false
  if (idx.value + 1 >= deck.value.length) {
    finished.value = true
  } else {
    idx.value++
  }
}
function prevCard() {
  if (idx.value > 0) { idx.value--; flipped.value = false }
}
function restart() { buildDeck(true) }
function reviewUnmastered() {
  onlyUnmastered.value = true
  buildDeck(true)
}

function onKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return
  if (finished.value) return
  if (e.code === 'Space') { e.preventDefault(); if (cur.value) flipped.value = !flipped.value }
  else if (e.key === '1') grade(1)
  else if (e.key === '2') grade(0)
  else if (e.key === '3') grade(2)
  else if (e.key === 'ArrowRight') next()
  else if (e.key === 'ArrowLeft') prevCard()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="eyebrow">记忆闪卡</div>
        <h1>三档标记，把不会的卡刷到会</h1>
        <div class="sub">点击卡片或按空格翻面；按 1=不会、2=模糊、3=会了快速标记。支持按单元/考点筛选、只练未掌握、重新打乱。</div>
      </div>
      <div class="flex gap-8 wrap items-center">
        <select v-model="scopeUnit" class="input" style="width:auto;min-width:150px">
          <option value="">全部单元</option>
          <option v-for="u in units" :key="u.id" :value="u.id">{{ u.no }}. {{ u.shortName }}</option>
        </select>
        <select v-model="scopeTopic" class="input" style="width:auto;min-width:170px">
          <option value="">全部考点</option>
          <option v-for="u in units" :key="u.id" :label="u.shortName">
            <optgroup :label="`${u.no}. ${u.name}`">
              <option v-for="t in u.topics" :key="t.id" :value="t.id">{{ t.title }}</option>
            </optgroup>
          </option>
        </select>
        <label class="flex items-center gap-6 small" style="cursor:pointer;user-select:none">
          <input v-model="onlyUnmastered" type="checkbox" /> 只练未掌握
        </label>
      </div>
    </div>

    <div v-if="!deck.length" class="card empty">
      <div class="big">🎉</div>
      这个范围里已经没有未掌握的闪卡了，太厉害了！
      <div class="mt-12"><button class="btn" type="button" @click="onlyUnmastered = false">查看全部闪卡</button></div>
    </div>

    <template v-else-if="!finished && cur">
      <div class="flash-stage">
        <div class="flash-progress">
          <span>第 <b>{{ idx + 1 }}</b> / {{ deck.length }} 张</span>
          <div class="bar grow"><i :style="{ width: progressPct + '%' }"></i></div>
          <span>本组已掌握 {{ deckMastered }} 张</span>
        </div>

        <div class="flashcard-wrap">
          <div class="flashcard" :class="{ flipped }" tabindex="0" role="button" aria-label="翻面" @click="flipped = !flipped" @keydown.enter.prevent="flipped = !flipped">
            <div class="flash-face front">
              <span class="fc-label">QUESTION · 提问</span>
              <span v-if="curTopic" class="fc-topic chip" :style="{ background: curTopic.unit.color + '1a', color: curTopic.unit.color }">{{ curTopic.topic.title }}</span>
              <div class="fc-q">{{ cur.q }}</div>
              <div class="mt-16 small muted">点击 / 空格 查看答案 <span v-if="curLevel" class="chip" :class="curLevel === 2 ? 'ok' : 'gold'" style="margin-left:6px">上次：{{ curLevel === 2 ? '会了' : '模糊' }}</span></div>
            </div>
            <div class="flash-face back">
              <span class="fc-label">ANSWER · 答案</span>
              <div class="fc-a">{{ cur.a }}</div>
              <div v-if="cur.wrong && cur.wrong.length" class="mt-12">
                <span class="tiny" style="color:#9fd0c0;letter-spacing:.5px">易混干扰项：</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px">
                  <span v-for="w in cur.wrong" :key="w" style="font-size:12.5px;padding:2px 9px;border-radius:99px;background:rgba(255,255,255,.1);color:#d5e9e2">{{ w }}</span>
                </div>
              </div>
              <div v-if="cur.why" class="fc-why">{{ cur.why }}</div>
            </div>
          </div>
        </div>

        <div class="flash-levels">
          <button class="btn btn-level-0" type="button" @click="grade(1)">不会 <span class="tiny muted">1</span></button>
          <button class="btn btn-level-1" type="button" @click="grade(0)">模糊 <span class="tiny muted">2</span></button>
          <button class="btn btn-level-2" type="button" @click="grade(2)">会了 <span class="tiny muted">3</span></button>
        </div>

        <div class="flex gap-8 wrap items-center">
          <button class="btn btn-sm" type="button" :disabled="idx === 0" @click="prevCard">← 上一张</button>
          <button class="btn btn-sm" type="button" @click="restart">🔀 重新打乱</button>
          <button class="btn btn-sm" type="button" @click="next">跳过 →</button>
          <router-link class="btn btn-sm btn-ghost" to="/map">学习地图</router-link>
        </div>
      </div>
    </template>

    <div v-else class="card" style="text-align:center;padding:38px 20px">
      <div style="font-size:42px">🏆</div>
      <h2 class="mt-8">这一组闪卡刷完了！</h2>
      <p class="small muted mt-8">本组 {{ deck.length }} 张，其中已掌握 {{ deckMastered }} 张；本轮标记 {{ sessionDone }} 次。</p>
      <div class="mt-16" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <button class="btn btn-primary" type="button" @click="reviewUnmastered">只练未掌握（{{ deck.length - deckMastered }} 张）</button>
        <button class="btn" type="button" @click="restart">重新打乱再来一轮</button>
        <router-link class="btn" to="/practice?mode=random&count=10">去刷 10 道题</router-link>
        <router-link class="btn" to="/map">返回学习地图</router-link>
      </div>
    </div>
  </div>
</template>
