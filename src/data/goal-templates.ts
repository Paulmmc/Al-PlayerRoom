/** 人工维护的游玩目标。空 editions 是通用目标，有 editions 时只匹配这些资料版本。 */
export type GoalTemplate = {
  id: string
  text: string
  editions: string[]
  spoiler: boolean
  repeatable: boolean
}

export const GOAL_TEMPLATES: GoalTemplate[] = [
  { id: 'general-controls', text: '熟悉基础操作', editions: [], spoiler: false, repeatable: true },
  { id: 'general-flow', text: '体验一段流程', editions: [], spoiler: false, repeatable: true },
  { id: 'general-explore', text: '自由探索一会儿', editions: [], spoiler: false, repeatable: true },
  { id: 'general-stage', text: '打完一个小关卡', editions: [], spoiler: false, repeatable: true },
  { id: 'general-move', text: '试试一种新操作', editions: [], spoiler: false, repeatable: true },
  { id: 'general-note', text: '记下还想再玩的地方', editions: [], spoiler: false, repeatable: true },

  { id: 'hades-room', text: '再清一间房间', editions: ['db-st-09'], spoiler: false, repeatable: true },
  { id: 'hades-boon', text: '选一个祝福用一整段', editions: ['db-st-09'], spoiler: false, repeatable: true },
  { id: 'hades-weapon', text: '换一把武器试开局', editions: ['db-st-09'], spoiler: false, repeatable: true },
  { id: 'hades-guard', text: '打败第一关的看守', editions: ['db-st-09'], spoiler: false, repeatable: false },
  { id: 'hades-ending', text: '看完结局后再跑一趟', editions: ['db-st-09'], spoiler: true, repeatable: false },

  { id: 'zelda-shrine', text: '清一座神庙', editions: ['g-zelda-totk'], spoiler: false, repeatable: true },
  { id: 'zelda-tower', text: '点亮一座塔', editions: ['g-zelda-totk'], spoiler: false, repeatable: true },
  { id: 'zelda-walk', text: '往一个新方向走一段', editions: ['g-zelda-totk'], spoiler: false, repeatable: true },
  { id: 'zelda-dragon', text: '追上天空中的龙', editions: ['g-zelda-totk'], spoiler: true, repeatable: false },

  { id: 'celeste-screen', text: '过掉眼前这一屏', editions: ['db-sw-04'], spoiler: false, repeatable: true },
  { id: 'celeste-berry', text: '找一颗草莓', editions: ['db-sw-04'], spoiler: false, repeatable: true },
  { id: 'celeste-chapter', text: '打完这一章', editions: ['db-sw-04'], spoiler: false, repeatable: false },

  { id: 'cells-door', text: '用一把新武器打过一扇门', editions: ['db-sw-05'], spoiler: false, repeatable: true },
  { id: 'cells-scroll', text: '拿齐这一层的能力卷轴', editions: ['db-sw-05'], spoiler: false, repeatable: true },
  { id: 'cells-biome', text: '打完当前这一层', editions: ['db-sw-05'], spoiler: false, repeatable: false },

  { id: 'witcher-contract', text: '做一份告示板委托', editions: ['db-st-02'], spoiler: false, repeatable: true },
  { id: 'witcher-sign', text: '练熟一个法印', editions: ['db-st-02'], spoiler: false, repeatable: true },
  { id: 'witcher-baron', text: '推进男爵的事', editions: ['db-st-02'], spoiler: true, repeatable: false },

  { id: 'bg3-camp', text: '在营地和同伴说一句话', editions: ['db-ps-10'], spoiler: false, repeatable: true },
  { id: 'bg3-fight', text: '打完眼前这一场战斗', editions: ['db-ps-10'], spoiler: false, repeatable: false },
  { id: 'bg3-grove', text: '走进德鲁伊树林', editions: ['db-ps-10'], spoiler: true, repeatable: false },

  { id: 'sekiro-deflect', text: '把一次弹反练顺', editions: ['db-sw-09', 'db-st-06'], spoiler: false, repeatable: true },
  { id: 'sekiro-idol', text: '找到下一个佛雕', editions: ['db-sw-09', 'db-st-06'], spoiler: false, repeatable: true },
]
