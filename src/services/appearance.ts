import { computed, ref } from 'vue'
import type { AppearanceId } from '../theme/store'
import { APPEARANCES } from '../theme/store'

const STORAGE_KEY = 'playerroom.appearance'
const PLATFORM_KEY = 'playerroom.libraryPlatform'

function isAppearance(value: unknown): value is AppearanceId {
  return value === 'dawn' || value === 'night' || value === 'dive'
}

function migrateFromPlatform(): AppearanceId | null {
  try {
    const platform = uni.getStorageSync(PLATFORM_KEY)
    if (platform === 'switch') return 'dawn'
    if (platform === 'ps5') return 'night'
    if (platform === 'steam') return 'dive'
  } catch {
    /* ignore */
  }
  return null
}

function readAppearance(): AppearanceId {
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (isAppearance(raw)) return raw
  } catch {
    /* ignore */
  }
  const migrated = migrateFromPlatform()
  const next = migrated || 'night'
  try {
    uni.setStorageSync(STORAGE_KEY, next)
  } catch {
    /* first paint still uses next */
  }
  return next
}

export const appearance = ref<AppearanceId>(readAppearance())
export const appearanceOpen = ref(false)
export const appearanceTheme = computed(() => APPEARANCES[appearance.value])

export function setAppearance(id: AppearanceId): boolean {
  if (!isAppearance(id)) return false
  appearance.value = id
  try {
    uni.setStorageSync(STORAGE_KEY, id)
    return true
  } catch {
    return false
  }
}

export function openAppearance() {
  appearanceOpen.value = true
}

export function closeAppearance() {
  appearanceOpen.value = false
}
