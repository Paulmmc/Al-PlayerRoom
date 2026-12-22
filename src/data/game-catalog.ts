// 由 catalog:export 生成，仅用于旧缓存的封面匹配。
import { CURRENT_PLAYER_ID, type Game } from '../types/catalog'

const entries = [
  {
    "id": "db-ps-01",
    "title": "艾尔登法环",
    "platform": "ps5",
    "coverColor": "#6B4A1B",
    "coverImage": "/static/games/db-ps-01/cover.jpg"
  },
  {
    "id": "db-ps-02",
    "title": "战神",
    "platform": "ps5",
    "coverColor": "#1B4F72",
    "coverImage": ""
  },
  {
    "id": "db-ps-03",
    "title": "对马岛之魂",
    "platform": "ps5",
    "coverColor": "#7B241C",
    "coverImage": "/static/games/db-ps-03/cover.jpg"
  },
  {
    "id": "db-ps-04",
    "title": "地平线 零之曙光",
    "platform": "ps5",
    "coverColor": "#1A5276",
    "coverImage": ""
  },
  {
    "id": "db-ps-05",
    "title": "漫威蜘蛛侠",
    "platform": "ps5",
    "coverColor": "#922B21",
    "coverImage": "/static/games/db-ps-05/cover.jpg"
  },
  {
    "id": "db-ps-06",
    "title": "最终幻想7 重制版",
    "platform": "ps5",
    "coverColor": "#1A5276",
    "coverImage": "/static/games/db-ps-06/cover.jpg"
  },
  {
    "id": "db-ps-07",
    "title": "死亡搁浅",
    "platform": "ps5",
    "coverColor": "#2C3E50",
    "coverImage": ""
  },
  {
    "id": "db-ps-08",
    "title": "往日不再",
    "platform": "ps5",
    "coverColor": "#6E2C00",
    "coverImage": ""
  },
  {
    "id": "db-ps-09",
    "title": "黑神话：悟空",
    "platform": "ps5",
    "coverColor": "#6B4A1B",
    "coverImage": "/static/games/db-ps-09/cover.jpg"
  },
  {
    "id": "db-ps-10",
    "title": "博德之门3",
    "platform": "ps5",
    "coverColor": "#6C3483",
    "coverImage": "/static/games/db-ps-10/cover.jpg"
  },
  {
    "id": "db-st-01",
    "title": "博德之门3",
    "platform": "steam",
    "coverColor": "#6C3483",
    "coverImage": "/static/games/db-st-01/capsule.jpg"
  },
  {
    "id": "db-st-02",
    "title": "巫师3：狂猎",
    "platform": "steam",
    "coverColor": "#1C2833",
    "coverImage": "/static/games/db-st-02/capsule.jpg"
  },
  {
    "id": "db-st-03",
    "title": "赛博朋克 2077",
    "platform": "steam",
    "coverColor": "#F1C40F",
    "coverImage": "/static/games/db-st-03/capsule.jpg"
  },
  {
    "id": "db-st-04",
    "title": "双人成行",
    "platform": "steam",
    "coverColor": "#E67E22",
    "coverImage": "/static/games/db-st-04/capsule.jpg"
  },
  {
    "id": "db-st-05",
    "title": "传送门2",
    "platform": "steam",
    "coverColor": "#D35400",
    "coverImage": "/static/games/db-st-05/capsule.jpg"
  },
  {
    "id": "db-st-06",
    "title": "只狼：影逝二度",
    "platform": "steam",
    "coverColor": "#7B241C",
    "coverImage": "/static/games/db-st-06/capsule.jpg"
  },
  {
    "id": "db-st-07",
    "title": "泰拉瑞亚",
    "platform": "steam",
    "coverColor": "#1ABC9C",
    "coverImage": "/static/games/db-st-07/capsule.jpg"
  },
  {
    "id": "db-st-08",
    "title": "艾尔登法环",
    "platform": "steam",
    "coverColor": "#6B4A1B",
    "coverImage": "/static/games/db-st-08/capsule.jpg"
  },
  {
    "id": "db-st-09",
    "title": "哈迪斯",
    "platform": "steam",
    "coverColor": "#922B21",
    "coverImage": "/static/games/db-st-09/capsule.jpg"
  },
  {
    "id": "db-st-10",
    "title": "星露谷物语",
    "platform": "steam",
    "coverColor": "#1E8449",
    "coverImage": "/static/games/db-st-10/capsule.jpg"
  },
  {
    "id": "db-sw-01",
    "title": "哈迪斯",
    "platform": "switch",
    "coverColor": "#922B21",
    "coverImage": "/static/games/db-sw-01/cover.jpg"
  },
  {
    "id": "db-sw-02",
    "title": "星露谷物语",
    "platform": "switch",
    "coverColor": "#1E8449",
    "coverImage": "/static/games/db-sw-02/cover.jpg"
  },
  {
    "id": "db-sw-03",
    "title": "空洞骑士",
    "platform": "switch",
    "coverColor": "#1C2833",
    "coverImage": "/static/games/db-sw-03/cover.jpg"
  },
  {
    "id": "db-sw-04",
    "title": "蔚蓝",
    "platform": "switch",
    "coverColor": "#5DADE2",
    "coverImage": "/static/games/db-sw-04/cover.jpg"
  },
  {
    "id": "db-sw-05",
    "title": "死亡细胞",
    "platform": "switch",
    "coverColor": "#196F3D",
    "coverImage": "/static/games/db-sw-05/cover.jpg"
  },
  {
    "id": "db-sw-06",
    "title": "茶杯头",
    "platform": "switch",
    "coverColor": "#C0392B",
    "coverImage": "/static/games/db-sw-06/cover.jpg"
  },
  {
    "id": "db-sw-07",
    "title": "奥日与黑暗森林",
    "platform": "switch",
    "coverColor": "#1A5276",
    "coverImage": "/static/games/db-sw-07/cover.jpg"
  },
  {
    "id": "db-sw-08",
    "title": "传送门2",
    "platform": "switch",
    "coverColor": "#D35400",
    "coverImage": "/static/games/db-sw-08/cover.jpg"
  },
  {
    "id": "db-sw-10",
    "title": "泰拉瑞亚",
    "platform": "switch",
    "coverColor": "#1ABC9C",
    "coverImage": "/static/games/db-sw-10/cover.jpg"
  }
] as const

export const catalogGames: Game[] = entries.map(entry => ({
  ...entry, playerId: CURRENT_PLAYER_ID, status: 'backlog', note: '', journal: [],
  onShelf: false, shelfAt: 0, summary: '', tags: [],
}))
