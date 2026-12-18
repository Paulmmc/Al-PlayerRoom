/** 封盘回忆搁板：正面盒子按封面比例摆放，矮盒可以叠在同一列。尺寸单位都是 rpx。 */

export const ROOM_ROW = 260
export const ROOM_GAP_X = 10
export const ROOM_GAP_Y = 8
export const ROOM_THICK = 12
export const ROOM_PAD = 28
export const ROOM_WALL_PAD = 16

export type CoverKind = 'wide' | 'tall' | 'mid'

const BAND: Record<CoverKind, [number, number]> = {
  wide: [96, 140],
  tall: [200, 248],
  mid: [116, 168],
}

export function coverKind(ratio: number): CoverKind {
  if (ratio >= 1.25) return 'wide'
  if (ratio <= 0.8) return 'tall'
  return 'mid'
}

export function unitFromId(id: string): number {
  let n = 0
  for (const ch of id) n = (n * 33 + ch.charCodeAt(0)) >>> 0
  return (n % 1000) / 999
}

export interface RoomBox {
  id: string
  height: number
  width: number
  lines: 1 | 2
}

export interface RoomColumn {
  width: number
  boxes: RoomBox[]
}

export function measureBox(id: string, ratio: number): RoomBox {
  const safe = ratio > 0.2 && ratio < 8 ? ratio : 2 / 3
  const kind = coverKind(safe)
  const [min, max] = BAND[kind]
  const height = Math.round(min + unitFromId(id) * (max - min))
  const width = Math.round(height * safe) + ROOM_THICK
  return { id, height, width, lines: height <= 140 ? 1 : 2 }
}

export function packRoom(boxes: RoomBox[], inner: number): RoomColumn[][] {
  const rows: RoomColumn[][] = []
  let row: RoomColumn[] = []
  let used = 0

  function usedHeight(col: RoomColumn) {
    return col.boxes.reduce((sum, box) => sum + box.height, 0) + ROOM_GAP_Y * (col.boxes.length - 1)
  }

  for (const box of boxes) {
    const column = row.find((col) => box.width <= col.width && usedHeight(col) + ROOM_GAP_Y + box.height <= ROOM_ROW)
    if (column) {
      column.boxes.push(box)
      continue
    }
    const next = row.length ? used + ROOM_GAP_X + box.width : box.width
    if (row.length && next > inner) {
      rows.push(row)
      row = []
      used = 0
    }
    row.push({ width: box.width, boxes: [box] })
    used = used === 0 ? box.width : used + ROOM_GAP_X + box.width
  }
  if (row.length) rows.push(row)
  return rows
}
