import manifestData from '@content/manifest.json'
import unitsData from '@content/7a/units.json'
import cardsData from '@content/7a/cards.json'
import questionsData from '@content/7a/questions.json'
import papersData from '@content/7a/papers.json'
import misData from '@content/7a/misconceptions.json'
import resourcesData from '@content/7a/resources.json'

export interface Template { q: string; a: string }
export interface Topic {
  id: string; title: string; summary: string; standard: string
  core: string[]; mnemonic: string; pitfalls: string[]; templates: Template[]
}
export interface Unit {
  id: string; no: number; name: string; shortName: string; icon: string; color: string
  description: string; topics: Topic[]
}
export interface Card {
  id: string; unit: string; topicId: string; legacyKey: string
  q: string; a: string; wrong: string[]; why: string
}
export interface Option { key: string; text: string }
export interface SubQ { no: number; prompt: string; answer: string; explanation: string }
export interface Question {
  id: string; paperId: string; number: number; unit: string; topicId: string; topicIds: string[]
  misconceptionIds: string[]; scope?: '7a' | 'other'; type: 'choice' | 'fill' | 'comprehensive'
  stem: string; material?: string; images: string[]; optionImages?: Record<string, string>
  options: Option[]; answer: string; explanation: string; subQuestions?: SubQ[]
  difficulty: number; ability: string
  source: { paperId: string; number: number; page: number; pdf: string }
}
export interface PaperSection { title: string; kind: string; questions: { id: string; score: number }[] }
export interface Paper {
  id: string; kind: 'unit' | 'final' | 'mock' | 'drill'; unit: number | null
  title: string; subtitle: string; minutes: number; fullScore: number
  sections: PaperSection[]; sourceName: string; pdf: string
}
export interface Misconception {
  id: string; no: number; title: string; topicId: string
  symptom: string; remedy: string; keywords: string[]
}
export interface Stage {
  id: string; grade: string; term: string; title: string; tagline: string
  status: string; examName?: string; defaultExamDate?: string; description: string
}
export interface ResourceItem { rel: string; name: string; tag: string; size: number; desc: string }
export interface ResourceGroup { id: string; title: string; desc: string; items: ResourceItem[] }

export const manifest = manifestData as { app: string; title: string; stages: Stage[] }
export const units = (unitsData as { units: Unit[] }).units
export const cards = (cardsData as { cards: Card[] }).cards
/** 全部已结构化题目（含少量跨册拓展题，仍保留在对应试卷中） */
export const allQuestions = (questionsData as { questions: Question[] }).questions
/** 7 上（中国地理总论）范围内的题目：用于单元/考点练习与学情统计 */
export const questions = allQuestions.filter(q => q.scope !== 'other')
export const papers = (papersData as { papers: Paper[] }).papers
export const misconceptions = (misData as { misconceptions: Misconception[] }).misconceptions
export const resourceGroups = (resourcesData as { groups: ResourceGroup[] }).groups
export const resourceByRel = new Map(resourceGroups.flatMap(g => g.items).map(i => [i.rel, i]))

export const unitMap = new Map(units.map(u => [u.id, u]))
export const topicMap = new Map<string, { topic: Topic; unit: Unit }>()
for (const u of units) for (const t of u.topics) topicMap.set(t.id, { topic: t, unit: u })

export const qMap = new Map(allQuestions.map(q => [q.id, q]))
export const cardMap = new Map(cards.map(c => [c.id, c]))
export const paperMap = new Map(papers.map(p => [p.id, p]))
export const misMap = new Map(misconceptions.map(m => [m.id, m]))
export const legacyKeyToCard = new Map(cards.map(c => [c.legacyKey, c.id]))

export const paperQuestions = (p: Paper): { q: Question; score: number }[] =>
  p.sections.flatMap(s => s.questions.map(x => ({ q: qMap.get(x.id)!, score: x.score }))).filter(x => x.q)

export const questionsByUnit = (unitId: string) => questions.filter(q => q.unit === unitId)
export const questionsByTopic = (topicId: string) => questions.filter(q => q.topicIds.includes(topicId))
export const cardsByTopic = (topicId: string) => cards.filter(c => c.topicId === topicId)
export function questionsByMis(misId: string) {
  const direct = questions.filter(q => q.misconceptionIds.includes(misId))
  const m = misMap.get(misId)
  if (m && direct.length < 4) {
    const extra = questions.filter(q => q.topicId === m.topicId && !q.misconceptionIds.includes(misId))
    return [...direct, ...extra.slice(0, 6 - direct.length)]
  }
  return direct
}

export const paperKindLabel: Record<string, string> = {
  unit: '单元达标卷', final: '期末整卷', mock: '期末模拟卷', drill: '专项训练',
}

export function typeLabel(t: string) {
  return t === 'choice' ? '选择题' : t === 'fill' ? '填空题' : '综合题'
}

/** 选项字母序列，用于“选择题答案快速核对” */
export const choiceAnswer = (q: Question) => q.answer.trim().toUpperCase().slice(0, 1)

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const todayStr = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const fmtDuration = (sec: number) => {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

/** 拼接带部署子路径的静态资源地址（本地根路径 / 与服务器子路径 /geography/ 通用） */
export const assetUrl = (p: string) => {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '/')
  return base + p.replace(/^\/+/, '')
}
