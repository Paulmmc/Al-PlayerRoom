import type { Platform } from '../types/catalog'

export type AppearanceId = 'dawn' | 'night' | 'dive'

export interface Appearance {
  id: AppearanceId
  name: string
  pageBg: string
  cardBg: string
  text: string
  muted: string
  accent: string
  tabBg: string
  tabActiveBg: string
  tabActiveText: string
  navBg: string
  navText: 'black' | 'white'
  nestBg: string
  doneText: string
}

export const APPEARANCES: Record<AppearanceId, Appearance> = {
  dawn: {
    id: 'dawn',
    name: '晨光',
    pageBg: '#F2F2F2',
    cardBg: '#FFFFFF',
    text: '#202020',
    muted: '#707070',
    accent: '#E60012',
    tabBg: '#E3E3E3',
    tabActiveBg: '#E60012',
    tabActiveText: '#FFFFFF',
    navBg: '#E60012',
    navText: 'white',
    nestBg: '#E0E0E0',
    doneText: '#8A8A8A',
  },
  night: {
    id: 'night',
    name: '夜行',
    pageBg: '#0B101B',
    cardBg: '#151E2E',
    text: '#F5F7FA',
    muted: '#9AA8BD',
    accent: '#0070E0',
    tabBg: '#253047',
    tabActiveBg: '#0070E0',
    tabActiveText: '#FFFFFF',
    navBg: '#0B101B',
    navText: 'white',
    nestBg: '#2A3A52',
    doneText: '#7E8CA3',
  },
  dive: {
    id: 'dive',
    name: '潜航',
    pageBg: '#1B2838',
    cardBg: '#16202D',
    text: '#C7D5E0',
    muted: '#8F98A0',
    accent: '#66C0F4',
    tabBg: '#2A475E',
    tabActiveBg: '#66C0F4',
    tabActiveText: '#1B2838',
    navBg: '#171A21',
    navText: 'white',
    nestBg: '#2A4156',
    doneText: '#7D8B99',
  },
}

export const APPEARANCE_ORDER: AppearanceId[] = ['dawn', 'night', 'dive']

export interface PlatformProfile {
  id: Platform
  name: string
  tagline: string
}

export const PLATFORM_PROFILES: Record<Platform, PlatformProfile> = {
  switch: { id: 'switch', name: 'eShop', tagline: '书本式卡带盒货架 · 左右滑动选择' },
  ps5: { id: 'ps5', name: 'PlayStation Store', tagline: '书本式光盘盒货架 · 左右滑动选择' },
  steam: { id: 'steam', name: 'Steam', tagline: '书本式游戏盒货架 · 左右滑动选择' },
}

export function getPlatformProfile(platform: Platform): PlatformProfile {
  return PLATFORM_PROFILES[platform]
}

export function getStoreTheme(platform: Platform): Appearance & { name: string; tagline: string } {
  const look = platform === 'switch' ? APPEARANCES.dawn : platform === 'steam' ? APPEARANCES.dive : APPEARANCES.night
  const profile = PLATFORM_PROFILES[platform]
  return { ...look, name: profile.name, tagline: profile.tagline }
}
