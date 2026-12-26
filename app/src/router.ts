import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: '/', name: 'dashboard', component: () => import('@/pages/Dashboard.vue'), meta: { title: '学习驾驶舱' } },
  { path: '/map', name: 'map', component: () => import('@/pages/StudyMap.vue'), meta: { title: '学习地图' } },
  { path: '/topic/:id', name: 'topic', component: () => import('@/pages/TopicDetail.vue'), meta: { title: '考点精讲' } },
  { path: '/cards', name: 'cards', component: () => import('@/pages/Flashcards.vue'), meta: { title: '记忆闪卡' } },
  { path: '/practice', name: 'practice', component: () => import('@/pages/Practice.vue'), meta: { title: '刷题训练' } },
  { path: '/wrong', name: 'wrong', component: () => import('@/pages/WrongBook.vue'), meta: { title: '错题本' } },
  { path: '/exams', name: 'exams', component: () => import('@/pages/Exams.vue'), meta: { title: '模考中心' } },
  { path: '/exam/:paperId', name: 'exam', component: () => import('@/pages/ExamRunner.vue'), meta: { title: '在线模考', wide: true } },
  { path: '/report', name: 'report', component: () => import('@/pages/Report.vue'), meta: { title: '学习报告' } },
  { path: '/clinic', name: 'clinic', component: () => import('@/pages/Clinic.vue'), meta: { title: '易错诊所' } },
  { path: '/resources', name: 'resources', component: () => import('@/pages/Resources.vue'), meta: { title: '资料中心' } },
  { path: '/reader', name: 'reader', component: () => import('@/pages/Reader.vue'), meta: { title: 'PDF 阅读器', wide: true } },
  { path: '/settings', name: 'settings', component: () => import('@/pages/Settings.vue'), meta: { title: '计划与设置' } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to) {
    if (to.hash) return { el: to.hash }
    return { top: 0 }
  },
})

export default router
