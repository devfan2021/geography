export function toast(msg: string, ms = 2200) {
  window.dispatchEvent(new CustomEvent('geo-toast', { detail: { msg, ms } }))
}

export function confirmBox(msg: string): boolean {
  return window.confirm(msg)
}

export function daysUntil(dateStr: string): number {
  const target = new Date(dateStr + 'T00:00:00')
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.ceil((target.getTime() - today.getTime()) / 86400000)
}
