<script setup lang="ts">
import { computed, ref } from 'vue'
import { manifest, questions, cards, papers } from '@/content'
import { useProgress } from '@/stores/progress'
import { daysUntil, toast } from '@/ui'

const store = useProgress()
const left = computed(() => daysUntil(store.settings.examDate))
const importText = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
const hasLegacy = (() => { try { return !!(localStorage.getItem('geo-7a-final-v2') || localStorage.getItem('geo-7a-final-v1')) } catch { return false } })()

function setExamDate(e: Event) {
  store.setExamDate((e.target as HTMLInputElement).value)
  toast('考试日期已更新')
}
function setGoal(key: 'dailyCards' | 'dailyQuestions', e: Event) {
  store.settings[key] = Math.max(1, Number((e.target as HTMLSelectElement).value) || 10)
  store.save()
  toast('每日目标已更新')
}
function exportFile() {
  const blob = new Blob([store.exportData()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  a.href = url
  a.download = `geo-atlas-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`
  a.click()
  URL.revokeObjectURL(url)
  toast('备份文件已导出')
}
function importFromText() {
  try {
    store.importData(importText.value)
    importText.value = ''
    toast('进度已导入恢复')
  } catch (e: any) {
    toast('导入失败：' + (e?.message || '格式错误'))
  }
}
function pickFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  const reader = new FileReader()
  reader.onload = () => { importText.value = String(reader.result || '') }
  reader.readAsText(f)
}
function resetAll() {
  if (!window.confirm('确定清空所有复习进度吗？（闪卡掌握、刷题记录、错题本、模考成绩都会删除，且不可恢复）')) return
  if (!window.confirm('再确认一次：真的要重置全部进度吗？建议先导出备份。')) return
  store.resetAll()
  toast('所有进度已重置')
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="eyebrow">计划与设置</div>
        <h1>考试计划、每日目标与数据管理</h1>
        <div class="sub">所有进度保存在当前浏览器本地（localStorage），换设备前请先导出备份。</div>
      </div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <div class="card-title">📅 期末考试计划</div>
        <div class="field">
          <label>7 上期末考试日期（用于首页倒计时）</label>
          <input class="input" type="date" :value="store.settings.examDate" @change="setExamDate" />
        </div>
        <div class="small muted mt-8">
          <template v-if="left > 0">距离 <b>{{ store.settings.examDate }}</b> 还有 <b style="color:var(--terra)">{{ left }}</b> 天。</template>
          <template v-else-if="left === 0">今天就是考试日，放松心态，稳住基础题！</template>
          <template v-else>该日期已经过去 {{ -left }} 天，可以改成下一次考试日期。</template>
        </div>

        <div class="card-title mt-20">🎯 每日定量目标</div>
        <div class="grid grid-2" style="gap:10px">
          <div class="field">
            <label>每天背闪卡（张）</label>
            <select class="input" :value="store.settings.dailyCards" @change="setGoal('dailyCards', $event)">
              <option v-for="n in [8, 12, 16, 20, 30]" :key="n" :value="n">{{ n }} 张</option>
            </select>
          </div>
          <div class="field">
            <label>每天刷题（道）</label>
            <select class="input" :value="store.settings.dailyQuestions" @change="setGoal('dailyQuestions', $event)">
              <option v-for="n in [8, 12, 16, 20, 30]" :key="n" :value="n">{{ n }} 道</option>
            </select>
          </div>
        </div>
        <div class="small muted mt-8">今日进度：闪卡 {{ store.todayLog.cards }} 张 · 刷题 {{ store.todayLog.questions }} 道 · 学习 {{ store.todayLog.minutes }} 分钟。</div>
      </div>

      <div class="card">
        <div class="card-title">💾 进度备份与恢复</div>
        <div class="small muted">当前已记录：闪卡 {{ Object.keys(store.cards).length }} 张掌握度、{{ Object.keys(store.qstats).length }} 道题作答统计、{{ store.openWrong.length }} 道待攻克错题、{{ store.attempts.length }} 条练习/模考记录。</div>
        <div class="flex gap-8 wrap mt-12">
          <button class="btn btn-primary" type="button" @click="exportFile">⬇ 导出 JSON 备份</button>
          <button class="btn" type="button" @click="fileInput?.click()">⬆ 选择备份文件</button>
          <input ref="fileInput" type="file" accept="application/json,.json" style="display:none" @change="pickFile" />
        </div>
        <div v-if="importText" class="mt-12">
          <div class="tiny muted mb-4">已读取备份内容，点击下方按钮确认导入（会覆盖当前进度）：</div>
          <textarea v-model="importText" class="input" style="min-height:70px;font-size:12px" />
          <button class="btn btn-primary btn-sm mt-8" type="button" @click="importFromText">确认导入恢复</button>
        </div>
        <div class="mt-16" style="border-top:1px dashed var(--line);padding-top:12px">
          <div class="small" style="font-weight:600">旧版进度迁移</div>
          <div class="tiny muted mt-4">
            {{ hasLegacy ? '检测到旧版（site/ 静态版）进度数据：新版首次打开时已自动迁移其中的闪卡掌握度。' : '未检测到旧版静态站的进度数据。' }}
            <template v-if="store.migrated">当前数据已执行过迁移。</template>
          </div>
        </div>
        <div class="mt-16">
          <button class="btn btn-sm" style="border-color:#e0b3aa;color:#96291d" type="button" @click="resetAll">🗑 重置全部学习进度</button>
        </div>
      </div>
    </div>

    <div class="card mt-16">
      <div class="card-title">🧭 多年级发展路线（7 上 → 7 下 → 六年级 → 中考 / 会考）</div>
      <div class="grid grid-2">
        <div v-for="s in manifest.stages" :key="s.id" class="card tight" :style="s.status === 'active' ? 'border-color:#a7d3be;background:var(--brand-soft)' : ''">
          <div class="flex items-center gap-8">
            <span class="chip" :class="s.status === 'active' ? 'green' : ''">{{ s.status === 'active' ? '当前阶段' : '规划中' }}</span>
            <span class="small muted">{{ s.grade }}{{ s.term }}</span>
          </div>
          <div style="font-family:var(--font-serif);font-weight:700;font-size:16px;margin-top:6px">{{ s.title }}</div>
          <div class="small muted mt-4">{{ s.description }}</div>
        </div>
      </div>
      <div class="small muted mt-12">
        设计思路：以“学段（stage）→ 领域（domain）→ 单元（unit）→ 考点（topic）→ 题目（question）”五级数据组织内容；后续 7 下、六年级与中考跨学科案例只需新增对应内容包（考点精讲、闪卡、题库、试卷、易错专题），即可复用同一套学习闭环与报告体系。
      </div>
      <div class="grid grid-3 mt-12">
        <div class="stat-tile" style="box-shadow:none"><span class="k">当前题库</span><span class="v" style="font-size:20px">{{ questions.length }}<small>题</small></span><span class="d">选择 / 填空 / 综合，含配图与解析</span></div>
        <div class="stat-tile" style="box-shadow:none"><span class="k">考点与闪卡</span><span class="v" style="font-size:20px">19<small>考点</small> · {{ cards.length }}<small>卡</small></span><span class="d">5 个单元全覆盖</span></div>
        <div class="stat-tile" style="box-shadow:none"><span class="k">试卷</span><span class="v" style="font-size:20px">{{ papers.length }}<small>套</small></span><span class="d">单元达标 5 + 整卷 2 + 专项 3</span></div>
      </div>
    </div>
  </div>
</template>
