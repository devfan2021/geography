<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { manifest, type Stage } from '@/content'
import { useProgress } from '@/stores/progress'
import { daysUntil } from '@/ui'

const route = useRoute()
const router = useRouter()
const store = useProgress()
const sidebarOpen = ref(false)
const toastMsg = ref('')
const toastShow = ref(false)
let toastTimer: number | undefined
const stageModal = ref<Stage | null>(null)

const activeStage = computed(() => manifest.stages.find(s => s.id === '7a')!)
const left = computed(() => daysUntil(store.settings.examDate))

const nav = [
  { to: '/', label: '学习驾驶舱', icon: '🧭' },
  { to: '/map', label: '学习地图', icon: '🗺️' },
  { to: '/cards', label: '记忆闪卡', icon: '🃏' },
  { to: '/practice', label: '刷题训练', icon: '✍️' },
  { to: '/wrong', label: '错题本', icon: '🩹', badge: 'wrong' },
  { to: '/exams', label: '模考中心', icon: '⏱️' },
  { to: '/report', label: '学习报告', icon: '📊' },
  { to: '/clinic', label: '易错诊所', icon: '🩺' },
  { to: '/resources', label: '资料中心', icon: '📚' },
]

const pageTitle = computed(() => (route.meta.title as string) || '地理学习舱')
const wide = computed(() => !!route.meta.wide)

function onToast(e: Event) {
  const { msg, ms } = (e as CustomEvent).detail
  toastMsg.value = msg
  toastShow.value = true
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toastShow.value = false), ms || 2200)
}

function pickStage(s: Stage) {
  if (s.status === 'active') { router.push('/') } else { stageModal.value = s }
}

watch(() => route.fullPath, () => {
  sidebarOpen.value = false
})

const resumeRoutes = new Set(['topic', 'cards', 'practice', 'wrong', 'clinic', 'exams', 'report', 'resources', 'map'])
router.afterEach((to) => {
  if (to.name && resumeRoutes.has(String(to.name))) {
    store.setLast(to.fullPath, (to.meta.title as string) || '')
  }
})

onMounted(() => window.addEventListener('geo-toast', onToast))
onBeforeUnmount(() => window.removeEventListener('geo-toast', onToast))
</script>

<template>
  <div class="shell">
    <aside class="sidebar" :class="{ open: sidebarOpen }">
      <a class="brand" href="/" @click.prevent="router.push('/')">
        <span class="brand-mark">🌏</span>
        <span>
          <span class="brand-name">地理学习舱</span>
          <span class="brand-sub" style="display:block">GEO ATLAS · 7A</span>
        </span>
      </a>

      <div class="stage-switch">
        <button
          v-for="s in manifest.stages" :key="s.id" class="stage-opt"
          :class="{ active: s.status === 'active' }" type="button" @click="pickStage(s)"
        >
          <span class="stage-text">
            <span class="stage-line1">{{ s.grade }}{{ s.term }}<span class="tag">{{ s.status === 'active' ? '当前' : '规划中' }}</span></span>
            <span class="stage-line2">{{ s.title }}</span>
          </span>
        </button>
      </div>

      <div class="nav-group-label">7 上期末冲刺</div>
      <nav>
        <router-link v-for="n in nav" :key="n.to" :to="n.to" class="nav-item" :class="{ 'router-link-active': n.to === '/' ? route.path === '/' : route.path.startsWith(n.to) }">
          <span class="nav-ico">{{ n.icon }}</span>
          <span>{{ n.label }}</span>
          <span v-if="n.badge === 'wrong' && store.openWrong.length" class="nav-badge">{{ store.openWrong.length }}</span>
        </router-link>
        <router-link to="/settings" class="nav-item">
          <span class="nav-ico">⚙️</span>
          <span>计划与设置</span>
        </router-link>
      </nav>

      <div class="sidebar-foot">
        <b>第一阶段</b>：7 上期末复习<br />
        后续：7 下 → 六年级 → 中考会考与跨学科案例
      </div>
    </aside>
    <div v-if="sidebarOpen" class="sidebar-backdrop" @click="sidebarOpen = false"></div>

    <div class="main">
      <header class="topbar">
        <button class="menu-btn" type="button" aria-label="打开导航" @click="sidebarOpen = !sidebarOpen">☰</button>
        <div>
          <div class="topbar-title">{{ pageTitle }}</div>
          <div class="topbar-crumb">{{ activeStage.grade }}{{ activeStage.term }} · {{ activeStage.title }}</div>
        </div>
        <div class="topbar-right">
          <span class="countdown-chip" :title="'考试日期：' + store.settings.examDate + '（可在「计划与设置」修改）'">
            <template v-if="left > 0">距 {{ activeStage.examName }} <b>{{ left }}</b> 天</template>
            <template v-else-if="left === 0">今天就是 {{ activeStage.examName }}！</template>
            <template v-else>期末已过 {{ -left }} 天 · 继续巩固</template>
          </span>
        </div>
      </header>

      <main class="content" :style="wide ? 'max-width: 1360px' : ''">
        <router-view />
      </main>
    </div>

    <Teleport to="body">
      <div class="toast" :class="{ show: toastShow }">{{ toastMsg }}</div>
      <div v-if="stageModal" class="modal-mask" @click.self="stageModal = null">
        <div class="modal">
          <div class="eyebrow">{{ stageModal.grade }}{{ stageModal.term }} · 规划中</div>
          <h3>{{ stageModal.title }}</h3>
          <p class="small muted mt-8">{{ stageModal.description }}</p>
          <div class="mt-16" style="display:flex;gap:8px;justify-content:flex-end">
            <button class="btn" type="button" @click="stageModal = null">知道了</button>
            <button class="btn btn-primary" type="button" @click="stageModal = null; router.push('/settings')">看看完整规划</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
