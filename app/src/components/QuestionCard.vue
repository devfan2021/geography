<script setup lang="ts">
import { computed } from 'vue'
import type { Question } from '@/content'
import { choiceAnswer, topicMap, paperMap, typeLabel, assetUrl } from '@/content'
import ZoomImg from './ZoomImg.vue'

const props = withDefaults(defineProps<{
  q: Question
  index?: number
  mode?: 'practice' | 'exam' | 'review'
  selected?: string
  answered?: boolean
  selfResult?: 'right' | 'partial' | 'wrong' | ''
  showMeta?: boolean
  note?: string
  hideStem?: boolean
}>(), {
  index: 0, mode: 'practice', selected: '', answered: false, selfResult: '', showMeta: true, note: '', hideStem: false,
})

const emit = defineEmits<{
  (e: 'select', key: string): void
  (e: 'reveal'): void
  (e: 'self', grade: 'right' | 'partial' | 'wrong'): void
  (e: 'update:note', v: string): void
}>()

const topicInfo = computed(() => topicMap.get(props.q.topicId))
const paperInfo = computed(() => paperMap.get(props.q.paperId))
const correctKey = computed(() => choiceAnswer(props.q))
const reveal = computed(() => props.mode === 'review' || (props.mode === 'practice' && props.answered))

function isCorrectOption(key: string) {
  if (!reveal.value || props.q.type !== 'choice') return false
  return key === correctKey.value
}
function isWrongOption(key: string) {
  if (!reveal.value || props.q.type !== 'choice') return false
  return props.selected === key && key !== correctKey.value
}
function pick(key: string) {
  if (props.mode === 'exam') emit('select', key)
  else if (props.mode === 'practice' && !props.answered) emit('select', key)
}
const selfLabels: Record<string, string> = { right: '完全正确', partial: '部分正确', wrong: '答错了' }
const noteProxy = computed({
  get: () => props.note,
  set: (v: string) => emit('update:note', v),
})
const questionSourceTag = computed(() => (props.q.source?.pdf ? `原卷 P${props.q.source.page}` : ''))
</script>

<template>
  <div class="qcard">
    <div v-if="showMeta" class="qmeta">
      <span class="qno">{{ index ? `第 ${index} 题` : `第 ${q.number} 题` }}</span>
      <span class="chip" :class="q.type === 'choice' ? 'green' : q.type === 'fill' ? 'gold' : 'purple'">{{ typeLabel(q.type) }}</span>
      <span v-if="topicInfo" class="chip" :style="{ background: topicInfo.unit.color + '1a', color: topicInfo.unit.color }">{{ topicInfo.topic.title }}</span>
      <span class="chip blue">{{ q.ability }}</span>
      <span class="chip">难度 {{ '★'.repeat(q.difficulty) }}</span>
      <span v-if="paperInfo" class="muted tiny" style="margin-left: auto">{{ paperInfo.title }} · P{{ q.source.page }}</span>
    </div>

    <div v-if="!hideStem" class="qstem">
      <div v-if="q.material && q.type === 'comprehensive'" class="material">{{ q.material }}</div>
      <div v-else-if="q.type !== 'comprehensive'">{{ q.stem }}</div>
      <div v-else>{{ q.stem }}</div>
    </div>

    <div v-if="q.images.length" class="qimages">
      <ZoomImg v-for="(img, i) in q.images" :key="img" :src="assetUrl(img)" :alt="`第 ${q.number} 题配图 ${i + 1}`" />
    </div>

    <!-- 选择题 -->
    <div v-if="q.type === 'choice'" class="opt-list">
      <button
        v-for="opt in q.options" :key="opt.key" type="button" class="opt"
        :class="{
          selected: mode === 'exam' ? selected === opt.key : selected === opt.key && !reveal,
          correct: isCorrectOption(opt.key),
          wrong: isWrongOption(opt.key),
        }"
        :disabled="mode === 'review' || (mode === 'practice' && answered)"
        @click="pick(opt.key)"
      >
        <span class="key">{{ opt.key }}</span>
        <span class="opt-text">
          <template v-if="opt.text">{{ opt.text }}</template>
          <template v-else-if="q.optionImages && q.optionImages[opt.key]">
            <ZoomImg :src="assetUrl(q.optionImages[opt.key])" :alt="`选项 ${opt.key}`" />
          </template>
          <template v-else>（见图）</template>
        </span>
      </button>
    </div>

    <!-- 填空 / 综合题 -->
    <template v-else>
      <div v-if="q.type === 'fill' && mode !== 'review'" class="mt-12">
        <input class="input" :value="note" placeholder="写下你的答案（可只写关键词），再核对参考答案" @input="emit('update:note', ($event.target as HTMLInputElement).value)" />
      </div>
      <div v-if="q.type === 'comprehensive'" class="subq-list">
        <div v-for="s in q.subQuestions" :key="s.no" class="subq">
          <div class="subq-prompt"><b>（{{ s.no }}）</b>{{ s.prompt }}</div>
          <div v-if="reveal" class="subq-answer">
            <span class="ans-label">参考答案（{{ s.no }}）</span>{{ s.answer || '见解析' }}
            <div v-if="s.explanation" class="exp">解析：{{ s.explanation }}</div>
          </div>
        </div>
        <div v-if="mode === 'exam'" class="mt-4">
          <textarea v-model="noteProxy" class="input" placeholder="在答题区写下你的作答要点（交卷后对照参考答案自评）"></textarea>
        </div>
      </div>
      <div v-if="reveal && q.type === 'fill'" class="explain-box">
        <div class="exp-title">参考答案</div>
        <div class="answer-line"><b>{{ q.answer || '见解析' }}</b></div>
      </div>
    </template>

    <!-- 解析 -->
    <div v-if="reveal && q.type !== 'fill'" class="mt-12">
      <div v-if="q.type === 'comprehensive' && q.explanation" class="explain-box">
        <div class="exp-title">整体解析</div>
        {{ q.explanation }}
      </div>
      <div v-else-if="q.type === 'choice'" class="explain-box" :class="{ wrong: selected && selected !== correctKey }">
        <div class="exp-title">
          <span>{{ selected === correctKey ? '✓ 回答正确' : '✗ 正确答案：' + correctKey }}</span>
          <span v-if="questionSourceTag" class="muted tiny" style="font-weight: 500">{{ questionSourceTag }}</span>
        </div>
        <div>{{ q.explanation || '本题解析请参考考点精讲相关知识点。' }}</div>
      </div>
    </div>
    <div v-if="reveal && q.type === 'fill' && q.explanation" class="explain-box">
      <div class="exp-title">解析</div>
      {{ q.explanation }}
    </div>

    <!-- 自评（非选择题） -->
    <div v-if="mode === 'practice' && reveal && q.type !== 'choice'" class="selfcheck">
      <span class="small muted">对照参考答案自评：</span>
      <button type="button" class="btn btn-sm" :class="{ 'btn-primary': selfResult === 'right' }" @click="emit('self', 'right')">✓ 答对了</button>
      <button type="button" class="btn btn-sm" :class="{ 'btn-primary': selfResult === 'partial' }" @click="emit('self', 'partial')">◐ 部分正确</button>
      <button type="button" class="btn btn-sm" :class="{ 'btn-terra': selfResult === 'wrong' }" @click="emit('self', 'wrong')">✗ 答错了</button>
      <span v-if="selfResult" class="small" :class="selfResult === 'right' ? 'chip ok' : selfResult === 'partial' ? 'chip gold' : 'chip bad'">已记录：{{ selfLabels[selfResult] }}</span>
    </div>

    <!-- 考前自评（综合题整体作答提示） -->
    <div v-if="mode === 'exam' && q.type !== 'choice'" class="small muted mt-8">
      本题为{{ typeLabel(q.type) }}，请先在答题区写下要点；交卷后对照参考答案逐问自评得分。
    </div>
  </div>
</template>
