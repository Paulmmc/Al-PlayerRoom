import { computed, ref, shallowRef } from 'vue'
import { getGame, reloadFromStorage, updateGame } from '../services/catalog'
import { normalizeNote } from '../services/normalize'
import type { Game, GamePatch } from '../types/catalog'
import type { ApiFailure } from '../services/api'

export function useGameDraft() {
  const gameId = ref('')
  const game = shallowRef<Game>()
  const note = ref('')
  const onShelf = ref(false)
  const saving = ref(false)
  const phase = ref<'loading' | 'ready' | 'failed' | 'missing'>('loading')
  const issue = ref<'conflict' | 'unknown' | ''>('')
  const baseline = shallowRef<Game>()
  const dirty = computed(() => Object.keys(changes()).length > 0)
  let readId = 0

  function changes(): GamePatch {
    const patch: GamePatch = {}
    if (!baseline.value) return patch
    const text = normalizeNote(note.value)
    if (text !== baseline.value.note) patch.note = text
    if (onShelf.value !== baseline.value.onShelf) patch.onShelf = onShelf.value
    return patch
  }

  function accept(next: Game, draft: GamePatch = {}) {
    baseline.value = next
    game.value = next
    note.value = draft.note ?? next.note
    onShelf.value = draft.onShelf ?? next.onShelf
    issue.value = ''
    phase.value = 'ready'
  }

  function missing() {
    game.value = undefined
    phase.value = 'missing'
    issue.value = ''
  }

  function display(next: Game) {
    if (!baseline.value || (!issue.value && !saving.value && !dirty.value)) accept(next)
    else game.value = next
  }

  async function refresh() {
    if (!gameId.value) {
      missing()
      return false
    }
    const token = ++readId
    const cached = getGame(gameId.value)
    if (cached) display(cached)
    if (!game.value) phase.value = 'loading'
    const ok = await reloadFromStorage()
    if (token !== readId) return false
    if (!ok) {
      phase.value = 'failed'
      return false
    }
    const next = getGame(gameId.value)
    if (!next) {
      missing()
      return false
    }
    phase.value = 'ready'
    display(next)
    return true
  }

  async function saveDraft() {
    if (!baseline.value || !game.value || saving.value || issue.value) return
    const patch = changes()
    if (!Object.keys(patch).length) return game.value
    saving.value = true
    try {
      const result = await updateGame(baseline.value.id, patch, baseline.value.version)
      readId++
      accept(result)
      return result
    } catch (error) {
      readId++
      const code = (error as ApiFailure).code
      if (code === 'not_found') missing()
      else issue.value = code === 'conflict' ? 'conflict' : 'unknown'
    } finally {
      saving.value = false
    }
  }

  async function review() {
    if (saving.value) return
    saving.value = true
    try {
      if (!await refresh() || !game.value || !baseline.value) return
      const latest = game.value
      const patch = changes()
      if ((patch.note === undefined || patch.note === latest.note) &&
          (patch.onShelf === undefined || patch.onShelf === latest.onShelf)) {
        accept(latest)
        uni.showToast({ title: '已同步最新内容', icon: 'none' })
        return
      }
      if (latest.version === baseline.value.version) {
        issue.value = ''
        uni.showToast({ title: '未保存，可重新提交', icon: 'none' })
        return
      }
      issue.value = 'conflict'
      const describe = (text: string, sealed: boolean) =>
        (sealed ? '已封盘' : '未封盘') + ' · ' + (text || '无备注')
      const confirm = await new Promise<boolean>(resolve => uni.showModal({
        title: '内容已更新',
        content: '最新：' + describe(latest.note, latest.onShelf) +
          '\n保留本次修改后：' + describe(patch.note ?? latest.note, patch.onShelf ?? latest.onShelf) +
          '\n确认后仍需再次保存。',
        confirmText: '保留修改',
        cancelText: '继续编辑',
        success: result => resolve(result.confirm),
        fail: () => resolve(false),
      }))
      if (confirm) accept(latest, patch)
    } finally {
      saving.value = false
    }
  }

  const message = computed(() => {
    if (phase.value === 'missing') return '游戏不存在'
    if (phase.value === 'failed') return game.value ? '刷新失败，显示上次内容' : '游戏暂时没有读到'
    if (issue.value === 'conflict') return '内容已更新，请查看最新内容'
    if (issue.value === 'unknown') return '未确认保存结果，请重新读取'
    return phase.value === 'loading' ? '正在读取游戏' : ''
  })
  const action = computed(() => {
    if (phase.value === 'missing') return '返回'
    if (phase.value === 'failed') return '重试'
    if (issue.value) return issue.value === 'conflict' ? '查看最新' : '重新读取'
    return ''
  })
  function retry() {
    if (phase.value === 'missing') {
      if (getCurrentPages().length > 1) uni.navigateBack()
      else uni.reLaunch({ url: '/pages/home/index' })
      return
    }
    return issue.value ? review() : refresh()
  }
  return { gameId, game, note, onShelf, saving, dirty, issue, message, action, refresh, saveDraft, retry }
}
