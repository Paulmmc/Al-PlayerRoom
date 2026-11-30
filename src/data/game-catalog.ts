import { CURRENT_PLAYER_ID } from '../types/catalog'
import type { Game, Platform } from '../types/catalog'

type Entry = {
  id: string
  title: string
  summary: string
  tags: string[]
  platform: Platform
  coverColor: string
}

function toGame(entry: Entry): Game {
  const file = entry.platform === 'steam' ? 'capsule.jpg' : 'cover.jpg'
  const coverImage = `/static/games/${entry.id}/${file}`
  return {
    ...entry,
    playerId: CURRENT_PLAYER_ID,
    coverImage,
    status: 'backlog',
    note: '',
    journal: [],
    onShelf: false,
    shelfAt: 0,
  }
}

const SWITCH_DB: Entry[] = [
  { id: 'db-sw-01', title: '哈迪斯', summary: '地狱王子一次次冲出冥界的动作 roguelike。', tags: ['动作', 'Roguelike'], platform: 'switch', coverColor: '#922B21' },
  { id: 'db-sw-02', title: '星露谷物语', summary: '继承农场、种植养殖，并与小镇居民建立关系。', tags: ['模拟', '生活'], platform: 'switch', coverColor: '#1E8449' },
  { id: 'db-sw-03', title: '空洞骑士', summary: '在地下王国中探索、战斗并揭开失落文明。', tags: ['动作', '类银河战士'], platform: 'switch', coverColor: '#1C2833' },
  { id: 'db-sw-04', title: '蔚蓝', summary: '在山中攀爬、冲刺，挑战精密平台关卡。', tags: ['平台', '独立'], platform: 'switch', coverColor: '#5DADE2' },
  { id: 'db-sw-05', title: '死亡细胞', summary: '在不断变化的城堡中战斗的动作 roguelike。', tags: ['动作', 'Roguelike'], platform: 'switch', coverColor: '#196F3D' },
  { id: 'db-sw-06', title: '茶杯头', summary: '手绘1930年代卡通风格的横版射击。', tags: ['射击', '动作'], platform: 'switch', coverColor: '#C0392B' },
  { id: 'db-sw-07', title: '奥日与黑暗森林', summary: '精灵奥日在森林中冒险的动作平台游戏。', tags: ['平台', '冒险'], platform: 'switch', coverColor: '#1A5276' },
  { id: 'db-sw-08', title: '传送门2', summary: '用传送门枪解开实验室谜题，含合作战役。', tags: ['解谜', '第一人称'], platform: 'switch', coverColor: '#D35400' },
  { id: 'db-sw-09', title: '只狼：影逝二度', summary: '以弹反为核心的忍者生存动作游戏。', tags: ['动作', '挑战'], platform: 'switch', coverColor: '#7B241C' },
  { id: 'db-sw-10', title: '泰拉瑞亚', summary: '挖掘、建造与战斗的 2D 沙盒冒险。', tags: ['沙盒', '冒险'], platform: 'switch', coverColor: '#1ABC9C' },
]

const PS5_DB: Entry[] = [
  { id: 'db-ps-01', title: '艾尔登法环', summary: '交界地开放世界魂系冒险，自由探索与高压战斗。', tags: ['动作', 'RPG'], platform: 'ps5', coverColor: '#6B4A1B' },
  { id: 'db-ps-02', title: '战神', summary: '奎托斯带着阿特柔斯穿越北欧神话世界。', tags: ['动作', '叙事'], platform: 'ps5', coverColor: '#1B4F72' },
  { id: 'db-ps-03', title: '对马岛之魂', summary: '武士境井仁在对马岛抵抗入侵。', tags: ['动作', '开放世界'], platform: 'ps5', coverColor: '#7B241C' },
  { id: 'db-ps-04', title: '地平线 零之曙光', summary: '埃洛伊在机器野兽横行的大地上寻找身世。', tags: ['动作', '开放世界'], platform: 'ps5', coverColor: '#1A5276' },
  { id: 'db-ps-05', title: '漫威蜘蛛侠', summary: '彼得在纽约摆荡、战斗并处理城市危机。', tags: ['动作', '开放世界'], platform: 'ps5', coverColor: '#922B21' },
  { id: 'db-ps-06', title: '最终幻想7 重制版', summary: '克劳德与雪崩组织在米德加展开的动作 RPG。', tags: ['RPG', '动作'], platform: 'ps5', coverColor: '#1A5276' },
  { id: 'db-ps-07', title: '死亡搁浅', summary: '山姆在破碎的美国运送货物，重建连接。', tags: ['动作', '冒险'], platform: 'ps5', coverColor: '#2C3E50' },
  { id: 'db-ps-08', title: '往日不再', summary: '迪肯骑摩托车穿越末日俄勒冈。', tags: ['动作', '开放世界'], platform: 'ps5', coverColor: '#6E2C00' },
  { id: 'db-ps-09', title: '黑神话：悟空', summary: '以孙悟空为原型的动作角色扮演游戏。', tags: ['动作', '神话'], platform: 'ps5', coverColor: '#6B4A1B' },
  { id: 'db-ps-10', title: '博德之门3', summary: '基于龙与地下城的回合制角色扮演。', tags: ['RPG', '回合制'], platform: 'ps5', coverColor: '#6C3483' },
]

const STEAM_DB: Entry[] = [
  { id: 'db-st-01', title: '博德之门3', summary: '基于龙与地下城的回合制角色扮演。', tags: ['RPG', '回合制'], platform: 'steam', coverColor: '#6C3483' },
  { id: 'db-st-02', title: '巫师3：狂猎', summary: '杰洛特在开放世界中追猎怪物与寻找养女。', tags: ['RPG', '开放世界'], platform: 'steam', coverColor: '#1C2833' },
  { id: 'db-st-03', title: '赛博朋克 2077', summary: '夜之城的开放世界角色扮演与义体改造。', tags: ['RPG', '开放世界'], platform: 'steam', coverColor: '#F1C40F' },
  { id: 'db-st-04', title: '双人成行', summary: '两名性格迥异的角色必须合作通关。', tags: ['合作', '平台'], platform: 'steam', coverColor: '#E67E22' },
  { id: 'db-st-05', title: '传送门2', summary: '用传送门枪解开实验室谜题，含合作战役。', tags: ['解谜', '第一人称'], platform: 'steam', coverColor: '#D35400' },
  { id: 'db-st-06', title: '只狼：影逝二度', summary: '以弹反为核心的忍者生存动作游戏。', tags: ['动作', '挑战'], platform: 'steam', coverColor: '#7B241C' },
  { id: 'db-st-07', title: '泰拉瑞亚', summary: '挖掘、建造与战斗的 2D 沙盒冒险。', tags: ['沙盒', '冒险'], platform: 'steam', coverColor: '#1ABC9C' },
  { id: 'db-st-08', title: '艾尔登法环', summary: '交界地开放世界魂系冒险。', tags: ['动作', 'RPG'], platform: 'steam', coverColor: '#6B4A1B' },
  { id: 'db-st-09', title: '哈迪斯', summary: '地狱王子一次次冲出冥界的动作 roguelike。', tags: ['动作', 'Roguelike'], platform: 'steam', coverColor: '#922B21' },
  { id: 'db-st-10', title: '星露谷物语', summary: '继承农场、种植养殖，并与小镇居民建立关系。', tags: ['模拟', '生活'], platform: 'steam', coverColor: '#1E8449' },
]

export const catalogGames: Game[] = [
  ...SWITCH_DB.map((entry) => toGame(entry)),
  ...PS5_DB.map((entry) => toGame(entry)),
  ...STEAM_DB.map((entry) => toGame(entry)),
]
