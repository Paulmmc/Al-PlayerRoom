import { quietMotion } from '../composables/useMotion'

export type RootPage = 'dashboard' | 'home' | 'schedule' | 'journal'
export type CoverPage = RootPage | 'profile'

const ROOTS: Record<RootPage, string> = {
  dashboard: '/pages/dashboard/index',
  home: '/pages/home/index',
  schedule: '/pages/schedule/index',
  journal: '/pages/journal/index',
}

let navigating = false
let pendingEnter: CoverPage | null = null
let life = 0
let held: { node: HTMLElement; scrolls: number[] } | null = null

function scrollHolders(root: ParentNode) {
  return Array.from(root.querySelectorAll('.uni-scroll-view')).filter((el) => {
    const node = el as HTMLElement
    if (node.scrollTop) return true
    const overflow = getComputedStyle(node).overflowY
    return overflow === 'auto' || overflow === 'scroll'
  }) as HTMLElement[]
}
let settingsFrom: RootPage | null = null

export function goRootPage(from: RootPage, to: RootPage, url: string) {
  if (from === to) return
  goCover(to, url)
}

/** 设置页用和主页面相同的覆盖切换，并记住从哪一页进来。 */
export function openSettingsPage(from: RootPage) {
  const previous = settingsFrom
  if (!goCover('profile', '/pages/player/profile', { fail: () => { settingsFrom = previous } })) return
  settingsFrom = from
}

/** 关闭设置时，来源页从右侧盖住设置页。 */
export function closeSettingsPage() {
  const from = settingsFrom ?? 'home'
  goCover(from, ROOTS[from], { success: () => { settingsFrom = null } })
}

function goCover(to: CoverPage, url: string, hooks?: { success?: () => void; fail?: () => void }) {
  if (navigating) return false
  navigating = true
  pendingEnter = to
  const ticket = ++life
  const cover = holdPrevious()
  uni.reLaunch({
    url,
    fail: () => {
      pendingEnter = null
      finishCover()
      hooks?.fail?.()
    },
    success: () => hooks?.success?.(),
    complete: () => {
      if (!cover) navigating = false
    },
  })
  setTimeout(() => {
    if (ticket === life) finishCover()
  }, 1200)
  return true
}

/** 只有这次跳转的目标页能取到入场标记，取一次就清掉。 */
export function consumeRootEnter(page: CoverPage) {
  if (pendingEnter !== page) return false
  pendingEnter = null
  return true
}

/** 把上一屏留在新界面下面，供新界面从右侧盖住。 */
export function attachCover(screen: Element) {
  if (!held) return
  const host = screen.parentElement
  if (!host) return
  host.classList.add('root-cover-host')
  host.insertBefore(held.node, screen)
  const previous = held.node.querySelector('.screen')
  if (previous) {
    scrollHolders(previous).forEach((el, index) => {
      const top = held?.scrolls[index] || 0
      if (top) el.scrollTop = top
    })
  }
}

/** 盖完后去掉上一屏，并放开下一次切换。 */
export function finishCover() {
  life += 1
  const host = held?.node.parentElement
  held?.node.remove()
  held = null
  host?.classList.remove('root-cover-host')
  navigating = false
}

function holdPrevious() {
  if (quietMotion.value || typeof document === 'undefined') return false
  const screen = document.querySelector('.screen') as HTMLElement | null
  if (!screen) return false
  const scroller = screen.closest('uni-page-body') as HTMLElement | null
  const clone = screen.cloneNode(true) as HTMLElement
  clone.classList.remove('root-enter-right')
  const scrolls = scrollHolders(screen).map((el) => el.scrollTop || 0)
  clone.querySelectorAll('.menu, .mask').forEach((el) => el.remove())
  const hold = document.createElement('div')
  hold.className = 'root-cover-hold'
  const inner = document.createElement('div')
  inner.style.transform = `translateY(${-(scroller?.scrollTop || 0)}px)`
  inner.appendChild(clone)
  hold.appendChild(inner)
  held = { node: hold, scrolls }
  return true
}
