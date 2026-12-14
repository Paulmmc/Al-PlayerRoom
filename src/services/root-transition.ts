import { quietMotion } from '../composables/useMotion'

export type RootPage = 'dashboard' | 'home' | 'schedule' | 'journal'

let navigating = false
let pendingEnter: RootPage | null = null
let life = 0
let held: { node: HTMLElement; scrolls: number[] } | null = null

export function goRootPage(from: RootPage, to: RootPage, url: string) {
  if (from === to || navigating) return
  navigating = true
  pendingEnter = to
  const ticket = ++life
  const cover = holdPrevious()
  uni.reLaunch({
    url,
    fail: () => {
      pendingEnter = null
      finishCover()
    },
    complete: () => {
      if (!cover) navigating = false
    },
  })
  setTimeout(() => {
    if (ticket === life) finishCover()
  }, 1200)
}

/** 只有这次跳转的目标页能取到入场标记，取一次就清掉。 */
export function consumeRootEnter(page: RootPage) {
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
  previous?.querySelectorAll('*').forEach((el, index) => {
    const top = held?.scrolls[index] || 0
    if (top) (el as HTMLElement).scrollTop = top
  })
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
  const scrolls: number[] = []
  screen.querySelectorAll('*').forEach((el) => {
    if ((el as HTMLElement).closest('.menu, .mask')) return
    scrolls.push((el as HTMLElement).scrollTop || 0)
  })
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
