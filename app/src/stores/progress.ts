import { defineStore } from 'pinia'
import {
  cards, cardMap, legacyKeyToCard, questions, qMap, topicMap, units,
  todayStr, type Question,
} from '@/content'

export type CardLevel = 1 | 2 // 1=模糊 2=会了；缺省=不会
export type AnswerResult = 'right' | 'wrong' | 'partial'
export type WrongCause = '知识性' | '审题' | '读图' | '表达'

export interface AttemptDetail {
  qid: string
  result: AnswerResult
  topicId: string
  unit: string
  ability: string
  picked?: string
}
export interface Attempt {
  id: string
  ts: number
  kind: 'practice' | 'exam' | 'cards'
  title: string
  paperId?: string
  total: number
  correct: number
  score?: number
  fullScore?: number
  durationSec: number
  details: AttemptDetail[]
}
export interface WrongItem {
  addedAt: number
  lastAt: number
  wrongCount: number
  cause: WrongCause
  mastered: boolean
  masteredAt?: number
}
export interface DailyLog { cards: number; questions: number; correct: number; minutes: number }

const STORE_KEY = 'geo-atlas-v1'
const LEGACY_V2 = 'geo-7a-final-v2'
const LEGACY_V1 = 'geo-7a-final-v1'

function emptyState() {
  return {
    version: 3,
    settings: { examDate: '2027-01-15', dailyCards: 12, dailyQuestions: 12 },
    cards: {} as Record<string, CardLevel>,
    qstats: {} as Record<string, { seen: number; correct: number; last: number }>,
    wrong: {} as Record<string, WrongItem>,
    attempts: [] as Attempt[],
    exams: {} as Record<string, { best: number; last: number; taken: number; lastAt: number; fullScore: number }>,
    daily: {} as Record<string, DailyLog>,
    reader: {} as Record<string, { page: number; scale?: number }>,
    last: null as null | { path: string; title: string; at: number },
    migrated: false,
  }
}
type State = ReturnType<typeof emptyState>

function load(): State {
  const base = emptyState()
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (raw) {
      const d = JSON.parse(raw)
      return {
        ...base,
        ...d,
        settings: { ...base.settings, ...(d.settings || {}) },
        cards: d.cards || {},
        qstats: d.qstats || {},
        wrong: d.wrong || {},
        attempts: Array.isArray(d.attempts) ? d.attempts : [],
        exams: d.exams || {},
        daily: d.daily || {},
        reader: d.reader || {},
        last: d.last || null,
      }
    }
    // 迁移旧版进度（geo-7a-final-v2 / v1）
    let migratedCards = 0
    for (const key of [LEGACY_V2, LEGACY_V1]) {
      const oldRaw = localStorage.getItem(key)
      if (!oldRaw) continue
      try {
        const old = JSON.parse(oldRaw)
        for (const [uk, uv] of Object.entries<any>(old.units || {})) {
          const cardStates = uv?.cards
          if (Array.isArray(cardStates)) {
            // v1：按下标存 0/1，对应旧版第 uk 单元卡片顺序
            const unitNo = Number(String(uk).replace('u', ''))
            const unitCards = cards.filter(c => c.unit === 'u' + unitNo)
            cardStates.forEach((v, i) => {
              if (v && unitCards[i]) { base.cards[unitCards[i].id] = 2; migratedCards++ }
            })
          } else if (cardStates && typeof cardStates === 'object') {
            for (const [lk, lv] of Object.entries<any>(cardStates)) {
              const cid = legacyKeyToCard.get(lk)
              if (cid && (lv === 1 || lv === 2)) { base.cards[cid] = lv; migratedCards++ }
            }
          }
        }
        if (old.pages && typeof old.pages === 'object') {
          for (const [k, v] of Object.entries<any>(old.pages)) {
            if (v && typeof v.page === 'number') base.reader[k] = { page: v.page, scale: v.scale }
          }
        }
        base.migrated = true
        break
      } catch { /* 忽略损坏的旧数据 */ }
    }
    if (migratedCards) localStorage.setItem(STORE_KEY, JSON.stringify(base))
    return base
  } catch {
    return base
  }
}

export const useProgress = defineStore('progress', {
  state: (): State => load(),
  getters: {
    todayLog(state): DailyLog {
      return state.daily[todayStr()] || { cards: 0, questions: 0, correct: 0, minutes: 0 }
    },
    cardStats(state) {
      return (unitId?: string) => {
        const list = unitId ? cards.filter(c => c.unit === unitId) : cards
        let known = 0, fuzzy = 0
        for (const c of list) {
          const lv = state.cards[c.id]
          if (lv === 2) known++
          else if (lv === 1) fuzzy++
        }
        const total = list.length
        return { total, known, fuzzy, unknown: total - known - fuzzy, mastery: Math.round(100 * known / Math.max(1, total)) }
      }
    },
    topicStats(state) {
      return (topicId: string) => {
        const tCards = cards.filter(c => c.topicId === topicId)
        const tQs = questions.filter(q => q.topicIds.includes(topicId))
        let known = 0, fuzzy = 0
        for (const c of tCards) {
          if (state.cards[c.id] === 2) known++
          else if (state.cards[c.id] === 1) fuzzy++
        }
        let seen = 0, correct = 0, wrongNow = 0
        for (const q of tQs) {
          const st = state.qstats[q.id]
          if (st) { seen += st.seen; correct += st.correct }
          if (state.wrong[q.id] && !state.wrong[q.id].mastered) wrongNow++
        }
        const accuracy = seen ? Math.round(100 * correct / seen) : 0
        const cardMastery = tCards.length ? Math.round(100 * (known + 0.5 * fuzzy) / tCards.length) : 0
        const questionCoverage = tQs.length ? Math.round(100 * Object.keys(state.qstats).filter(id => qMap.get(id)?.topicIds.includes(topicId)).length / tQs.length) : 0
        return { total: tQs.length, cardTotal: tCards.length, known, fuzzy, seen, correct, accuracy, wrongNow, cardMastery, questionCoverage }
      }
    },
    openWrong(state) {
      return Object.entries(state.wrong).filter(([, w]) => !w.mastered).map(([qid]) => qid).filter(id => qMap.has(id))
    },
    masteredWrong(state) {
      return Object.entries(state.wrong).filter(([, w]) => w.mastered).map(([qid]) => qid).filter(id => qMap.has(id))
    },
    overall(state) {
      const cs = this.cardStats()
      const answered = Object.keys(state.qstats).filter(id => qMap.has(id))
      const totalQ = questions.length
      let seen = 0, correct = 0
      for (const id of answered) { seen += state.qstats[id].seen; correct += state.qstats[id].correct }
      const coveredTopics = new Set<string>()
      for (const id of answered) { const q = qMap.get(id); if (q) coveredTopics.add(q.topicId) }
      const examList = state.attempts.filter(a => a.kind === 'exam' && typeof a.score === 'number' && a.fullScore)
      const examAvg = examList.length ? Math.round(100 * examList.reduce((s, a) => s + (a.score! / a.fullScore!), 0) / examList.length) : null
      return {
        cardTotal: cs.total, cardKnown: cs.known, cardFuzzy: cs.fuzzy,
        cardMastery: cs.mastery,
        questionTotal: totalQ, questionCovered: answered.length,
        questionSeen: seen, questionCorrect: correct,
        accuracy: seen ? Math.round(100 * correct / seen) : 0,
        topicCovered: coveredTopics.size, topicTotal: topicMap.size,
        examAvg, wrongOpen: this.openWrong.length,
      }
    },
    weakTopics(state) {
      return (limit = 4) => {
        const list: { topicId: string; title: string; unitId: string; accuracy: number; seen: number; total: number; status: 'weak' | 'unpracticed' | 'ok' }[] = []
        for (const u of units) {
          for (const t of u.topics) {
            const tQs = questions.filter(q => q.topicIds.includes(t.id))
            let seen = 0, correct = 0
            for (const q of tQs) {
              const st = state.qstats[q.id]
              if (st) { seen += st.seen; correct += st.correct }
            }
            const acc = seen ? Math.round(100 * correct / seen) : 0
            let status: 'weak' | 'unpracticed' | 'ok'
            if (!seen) status = 'unpracticed'
            else if (acc < 80 || seen < 3) status = 'weak'
            else status = 'ok'
            if (status !== 'ok') list.push({ topicId: t.id, title: t.title, unitId: u.id, accuracy: acc, seen, total: tQs.length, status })
          }
        }
        list.sort((a, b) => {
          if (a.status !== b.status) return a.status === 'weak' ? -1 : 1
          if (a.status === 'weak') return a.accuracy - b.accuracy || a.seen - b.seen
          return 0
        })
        return list.slice(0, limit)
      }
    },
    paperRecord(state) {
      return (paperId: string) => state.exams[paperId] || null
    },
  },
  actions: {
    save() {
      try {
        const data = { ...this.$state }
        localStorage.setItem(STORE_KEY, JSON.stringify(data))
      } catch { /* 存储满或不可用 */ }
    },
    ensureToday() {
      const d = todayStr()
      if (!this.daily[d]) {
        this.daily[d] = { cards: 0, questions: 0, correct: 0, minutes: 0 }
        // 只保留最近 120 天
        const keys = Object.keys(this.daily).sort()
        while (keys.length > 120) delete this.daily[keys.shift()!]
      }
      return this.daily[d]
    },
    setCard(cardId: string, level: 0 | 1 | 2) {
      if (level === 0) delete this.cards[cardId]
      else this.cards[cardId] = level as CardLevel
      this.ensureToday().cards++
      this.save()
    },
    guessCause(q: Question): WrongCause {
      if (q.images.length || q.optionImages) return '读图'
      if (q.type === 'comprehensive' || q.type === 'fill') return '表达'
      return '知识性'
    },
    recordAnswer(q: Question, result: AnswerResult, opts: { fromWrong?: boolean; cause?: WrongCause } = {}) {
      const now = Date.now()
      const st = this.qstats[q.id] || { seen: 0, correct: 0, last: 0 }
      st.seen += 1
      st.correct += result === 'right' ? 1 : result === 'partial' ? 0.5 : 0
      st.last = now
      this.qstats[q.id] = st
      const log = this.ensureToday()
      log.questions += 1
      if (result === 'right') log.correct += 1
      const ex = this.wrong[q.id]
      if (result === 'wrong') {
        if (ex) {
          ex.lastAt = now
          ex.wrongCount += 1
          ex.mastered = false
          delete ex.masteredAt
          if (opts.cause) ex.cause = opts.cause
        } else {
          this.wrong[q.id] = { addedAt: now, lastAt: now, wrongCount: 1, cause: opts.cause || this.guessCause(q), mastered: false }
        }
      } else if (ex && opts.fromWrong && result === 'right') {
        ex.mastered = true
        ex.masteredAt = now
        ex.lastAt = now
      }
      this.save()
    },
    setCardLevelForWrong(q: Question, ok: boolean) {
      void q; void ok
    },
    setWrongCause(qid: string, cause: WrongCause) {
      if (this.wrong[qid]) { this.wrong[qid].cause = cause; this.save() }
    },
    removeWrong(qid: string) {
      delete this.wrong[qid]
      this.save()
    },
    restoreWrong(qid: string) {
      if (this.wrong[qid]) { this.wrong[qid].mastered = false; delete this.wrong[qid].masteredAt; this.save() }
    },
    addWrongManual(q: Question, cause?: WrongCause) {
      const ex = this.wrong[q.id]
      if (ex) { ex.lastAt = Date.now(); ex.mastered = false; if (cause) ex.cause = cause }
      else this.wrong[q.id] = { addedAt: Date.now(), lastAt: Date.now(), wrongCount: 1, cause: cause || this.guessCause(q), mastered: false }
      this.save()
    },
    addAttempt(a: Omit<Attempt, 'id' | 'ts'>) {
      const attempt: Attempt = { ...a, id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now() }
      this.attempts.unshift(attempt)
      if (this.attempts.length > 120) this.attempts.length = 120
      const log = this.ensureToday()
      log.minutes += Math.round(a.durationSec / 60)
      this.save()
      return attempt
    },
    recordExam(paperId: string, score: number, fullScore: number) {
      const cur = this.exams[paperId]
      if (!cur) {
        this.exams[paperId] = { best: score, last: score, taken: 1, lastAt: Date.now(), fullScore }
      } else {
        cur.taken += 1
        cur.last = score
        cur.best = Math.max(cur.best, score)
        cur.lastAt = Date.now()
        cur.fullScore = fullScore
      }
      this.save()
    },
    setReader(key: string, state: { page: number; scale?: number }) {
      this.reader[key] = state
      this.save()
    },
    setLast(path: string, title: string) {
      this.last = { path, title, at: Date.now() }
      this.save()
    },
    setExamDate(date: string) {
      this.settings.examDate = date
      this.save()
    },
    exportData() {
      return JSON.stringify({ app: 'geo-atlas', version: 3, exportedAt: new Date().toISOString(), data: this.$state }, null, 2)
    },
    importData(raw: string) {
      const obj = JSON.parse(raw)
      const d = obj.data || obj
      if (!d || typeof d !== 'object' || typeof d.cards !== 'object' || typeof d.qstats !== 'object') throw new Error('备份文件格式不正确')
      const base = emptyState()
      this.$patch({
        ...base,
        ...d,
        settings: { ...base.settings, ...(d.settings || {}) },
      })
      this.save()
    },
    resetAll() {
      this.$patch(emptyState())
      this.save()
    },
  },
})
