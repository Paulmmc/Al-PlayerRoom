import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'

export type Entry = {
  id: string
  platform: string
  title: string
  status: 'active' | 'archived'
  manual: boolean
  reviewedAt: string
  details: Record<string, string>
  originalTitle: string
  summary: string
  aliases: string[]
  tags: string[]
  coverImage: string
  coverColor: string
}

const fields = 'id platform title status manual reviewedAt details originalTitle summary aliases tags coverImage coverColor'.split(' ')
const facts = 'version region storeUrl storeId source developer publisher releaseDate language mode coverSource igdbId'.split(' ')
const filled = (x: unknown) => typeof x === 'string' && x.trim() !== ''
const unique = (v: string[]) => Array.isArray(v) && v.every(filled) && new Set(v.map(x => x.trim().toLowerCase())).size === v.length
function https(value: string) {
  try {
    const u = new URL(value)
    return u.protocol === 'https:' && !u.username && !u.password
  } catch { return false }
}

export function validate(rows: Entry[]) {
  if (!Array.isArray(rows) || !rows.length) throw Error('清单不能为空')
  const ids = new Set<string>()
  const products = new Set<string>()
  for (const r of rows) {
    const fail = (message: string): never => { throw Error(r?.id + ' ' + message) }
    if (!r || !filled(r.id) || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(r.id) || ids.has(r.id)) fail('编号无效或重复')
    ids.add(r.id)
    const d = r.details
    if (!['switch','ps5','steam'].includes(r.platform) || !filled(r.title) || r.manual !== true ||
        !/^\d{4}-\d\d-\d\d$/.test(r.reviewedAt) || !Number.isFinite(Date.parse(r.reviewedAt)) ||
        new Date(r.reviewedAt).toISOString().slice(0,10) !== r.reviewedAt ||
        Object.keys(r).some(k => !fields.includes(k)) || !d || !https(d.storeUrl) || !filled(d.source) ||
        Object.entries(d).some(([k,v]) => !facts.includes(k) || !filled(v))) fail('平台、来源或人工审核无效')
    if (r.status === 'archived') continue
    if (r.status !== 'active' || ![r.originalTitle,r.summary,d.region,d.version,d.coverSource].every(filled) ||
        !/[\u3400-\u9fff]/.test(r.summary) || !unique(r.tags) || r.tags.length < 2 || r.tags.length > 4 ||
        !unique(r.aliases) || !/^#[0-9a-f]{6}$/i.test(r.coverColor)) fail('资料不完整')
    const file = r.platform === 'steam' ? 'capsule.jpg' : 'cover.jpg'
    if (typeof r.coverImage !== 'string') fail('缺少封面路径或空字符串')
    if (r.coverImage !== '' && r.coverImage !== '/static/games/' + r.id + '/' + file &&
        !(https(r.coverImage) && !/preview|screenshot/i.test(r.coverImage))) fail('封面不匹配')
    if (d.igdbId && !/^[1-9]\d*$/.test(d.igdbId)) fail('IGDB 编号无效')
    if (r.platform === 'steam' && (!/^[1-9]\d*$/.test(d.storeId) ||
        !d.storeUrl.startsWith('https://store.steampowered.com/app/' + d.storeId + '/'))) fail('Steam AppID 不匹配')
    for (const key of [d.storeUrl, d.storeId && 'id:' + d.storeId].filter(Boolean)) {
      const product = r.platform + ':' + key.replace(/\/$/, '')
      if (products.has(product)) fail('重复商品')
      products.add(product)
    }
  }
  return rows
}

export function readCatalog(file: string) {
  return validate(JSON.parse(readFileSync(file, 'utf8').trim()))
}

export function compare(old: Entry | undefined, row: Entry) {
  if (!old) return 'add'
  if (old.platform !== row.platform || (old.title !== row.title && (!old.originalTitle || old.originalTitle !== row.originalTitle)) ||
      (old.originalTitle && row.originalTitle && old.originalTitle !== row.originalTitle) ||
      (old.details.storeId && row.status === 'active' && old.details.storeId !== row.details.storeId)) {
    throw Error(row.id + ' 禁止复用编号')
  }
  if (old.reviewedAt && old.reviewedAt > row.reviewedAt) throw Error(row.id + ' 禁止回退审核日期')
  if (row.status === 'archived') return old.status === 'archived' ? 'same' : 'archive'
  if (isDeepStrictEqual(old, row)) return 'same'
  if (old.reviewedAt === row.reviewedAt) throw Error(row.id + ' 修订请使用更新的审核日期')
  return 'update'
}
