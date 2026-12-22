<script setup lang="ts">
import { onShow, onHide } from '@dcloudio/uni-app'
import { libraryOwner } from './services/game-store'
import { api } from './services/api'
import { toLogin } from './services/session'

let background = false
onHide(() => { background = true })
onShow(() => {
  if (background && libraryOwner()) void api('GET', '/me').catch(() => {})
  background = false
})
// #ifdef H5
window.addEventListener('storage', event => {
  if (event.key === 'playerroom.signedOut' && libraryOwner()) toLogin()
})
// #endif
</script>
<style>
page {
  background-color: #0f1219;
  color: #f2f4f8;
  overflow-x: hidden;
}

.screen { overflow-x: hidden; }
.pr-topbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 30;
}
.root-cover-host { position: relative; }
.root-cover-hold {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  transform: translateZ(0);
}
.root-cover-hold, .root-cover-hold * {
  animation: none !important;
  transition: none !important;
}
.root-enter-right {
  position: relative;
  z-index: 1;
  min-height: 100vh;
  animation: root-enter-right 360ms cubic-bezier(.32, .72, 0, 1) both;
}
@keyframes root-enter-right {
  from { transform: translateX(100%); }
  to { transform: none; }
}

@media (min-width: 560px) {
  uni-app,
  uni-page,
  uni-page-wrapper {
    background: #12141a;
  }

  page {
    max-width: 480px;
    margin-left: auto;
    margin-right: auto;
  }

  .fab {
    right: calc((100vw - 480px) / 2 + 18px) !important;
  }

  .back-top {
    left: calc((100vw - 480px) / 2 + 23px) !important;
  }

  .undo,
  .dock,
  .overlay,
  .mask {
    left: calc((100vw - 480px) / 2) !important;
    right: calc((100vw - 480px) / 2) !important;
    width: auto !important;
  }

  .menu {
    left: calc((100vw - 480px) / 2 + 12px) !important;
  }

  .pr-topbar {
    left: calc((100vw - 480px) / 2) !important;
    right: calc((100vw - 480px) / 2) !important;
  }
}
/* Only interactive surfaces opt in. Never transform the fixed overlay host. */
.pr-press { transition: transform 160ms cubic-bezier(.2,.85,.35,1.35); }
.pr-press:active { transform: scale(.97); transition-duration: 90ms; }
.pr-rise { animation: prRise 180ms cubic-bezier(.2,.8,.3,1.16) backwards; }
.pr-pop { animation: prPop 260ms ease-out; }
.pr-next { animation: prNext 170ms ease-out; }
.pr-prev { animation: prPrev 170ms ease-out; }
.pr-fade { animation: prFade 160ms ease-out; }
@keyframes prRise { from { opacity: 0; transform: translateY(10rpx); } to { opacity: 1; transform: none; } }
@keyframes prPop { 0% { transform: scale(.9); } 55% { transform: scale(1.03); } 100% { transform: none; } }
@keyframes prNext { from { opacity: .45; transform: translateX(12rpx); } to { opacity: 1; transform: none; } }
@keyframes prPrev { from { opacity: .45; transform: translateX(-12rpx); } to { opacity: 1; transform: none; } }
@keyframes prFade { from { opacity: .25; } to { opacity: 1; } }
.pr-quiet, .pr-quiet .pr-press, .pr-quiet .pr-press:active {
  animation: none !important; transition: none !important; transform: none !important;
}
.pr-quiet .pr-press:active { opacity: .78; }
</style>
