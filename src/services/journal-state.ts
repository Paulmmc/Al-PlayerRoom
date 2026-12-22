import { libraryOwner } from './game-store'
export const journalState = {
  dirty: false,
  focusId: '',
  createdId: '',
}

export function openJournalMenu(featured: boolean, actions: { edit: () => void; feature: () => void; remove: () => void }) {
  uni.showActionSheet({
    itemList: ['编辑', featured ? '取消喜爱' : '设为喜爱', '删除'],
    success: (res) => {
      if (res.tapIndex === 0) actions.edit()
      if (res.tapIndex === 1) actions.feature()
      if (res.tapIndex === 2) actions.remove()
    },
  })
}

export type JournalDraft = {
  userGameId: string
  entryDate: string
  kind: string
  text: string
  assetIds: string[]
  version?: number
  updatedAt: number
}

function keyOf(entryId: string) {
  return `playerroom.journalDraft.${libraryOwner()}.${entryId || 'new'}`
}

export function readJournalDraft(entryId: string): JournalDraft | null {
  if (!libraryOwner()) return null
  try {
    const raw = uni.getStorageSync(keyOf(entryId))
    if (!raw || typeof raw !== 'object') return null
    const draft = raw as JournalDraft
    if (typeof draft.text !== 'string' || !Array.isArray(draft.assetIds)) return null
    return draft
  } catch {
    return null
  }
}

export function writeJournalDraft(entryId: string, draft: JournalDraft) {
  if (!libraryOwner()) return false
  try {
    uni.setStorageSync(keyOf(entryId), draft)
    return true
  } catch {
    return false
  }
}

export function clearJournalDraft(entryId: string) {
  if (!libraryOwner()) return
  try {
    uni.removeStorageSync(keyOf(entryId))
  } catch {
    /* already gone */
  }
}
