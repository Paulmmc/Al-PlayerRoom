import { Body, CanActivate, Controller, ExecutionContext, Get, Post, Query, Req, Res } from '@nestjs/common'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { actors, actor } from './actor'
import { digest, nonce, signIn, termsVersion } from './accounts'
import { loadConfig } from './config'
import { pool } from './database'
import { ApiError } from './errors'

type Channel = 'MP' | 'OA' | 'WEB'
type Request = IncomingMessage
const unauthorized = () => new ApiError(401, 'unauthorized', '登录已过期，请重新登录')
const unavailable = () => new ApiError(503, 'unconfigured', '此入口尚未配置微信登录')
const invalid = () => new ApiError(400, 'invalid_login', '微信授权无效或已过期，请重试')

function site() {
  const origin = process.env.PLAYERROOM_WEB_ORIGIN?.trim()
  if (!origin || !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) throw unavailable()
  return origin
}

function credentials(channel: Channel) {
  const appId = process.env[`WECHAT_${channel}_APP_ID`]?.trim()
  const secret = process.env[`WECHAT_${channel}_SECRET`]?.trim()
  const platform = process.env[`WECHAT_${channel}_PLATFORM`]?.trim()
  if (!appId || !secret) throw unavailable()
  return { appId, secret, platform }
}

function cookie(req: Request, key: string) {
  return req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(key + '='))?.slice(key.length + 1) || ''
}

function webCookie(value: string, age: number) {
  return `__Host-playerroom=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`
}

function checkConsent(version: unknown) {
  if (version !== termsVersion) throw new ApiError(400, 'consent', '请阅读并同意用户协议和隐私政策')
}

async function exchange(channel: Channel, code: unknown) {
  const { appId, secret, platform } = credentials(channel)
  if (typeof code !== 'string' || !code || code.length > 512) throw invalid()
  const mini = channel === 'MP'
  const url = new URL(mini ? 'https://api.weixin.qq.com/sns/jscode2session' : 'https://api.weixin.qq.com/sns/oauth2/access_token')
  url.search = new URLSearchParams({
    appid: appId, secret, [mini ? 'js_code' : 'code']: code, grant_type: 'authorization_code',
  }).toString()
  let data
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6500), redirect: 'error' })
    if (!response.ok) throw invalid()
    data = await response.json() as { openid?: string; unionid?: string; errcode?: number }
  } catch {
    throw new ApiError(502, 'provider', '微信服务暂时不可用，请稍后重试')
  }
  if (data?.errcode || typeof data?.openid !== 'string' || !data.openid) throw invalid()
  return signIn({ appId, openId: data.openid, unionId: data.unionid, platform })
}

@Controller('auth')
export class LoginController {
  @Post('mini')
  async mini(@Body() body: { code?: string; terms?: string }) {
    checkConsent(body?.terms)
    return exchange('MP', body.code)
  }

  @Post('start')
  async start(@Body() body: { channel: string; terms: string }, @Res({ passthrough: true }) res: ServerResponse) {
    checkConsent(body?.terms)
    const channel = body.channel
    if (channel !== 'WEB' && channel !== 'OA') throw invalid()
    const { appId } = credentials(channel)
    const origin = site()
    const state = nonce()
    const browser = nonce()
    await pool.query('DELETE FROM wechat_states WHERE expires_at<=now()')
    await pool.query("INSERT INTO wechat_states VALUES ($1,$2,$3,now()+interval '5 minutes')", [digest(state), digest(browser), channel])
    res.setHeader('Set-Cookie', `__Host-prstate=${browser}; Path=/; Max-Age=300; Secure; HttpOnly; SameSite=Lax`)
    const endpoint = channel === 'OA' ? 'oauth2/authorize' : 'qrconnect'
    const params = new URLSearchParams({
      appid: appId, redirect_uri: origin + '/api/v1/auth/callback', response_type: 'code',
      scope: channel === 'OA' ? 'snsapi_base' : 'snsapi_login', state,
    })
    return { url: `https://open.weixin.qq.com/connect/${endpoint}?${params}#wechat_redirect` }
  }

  @Get('callback')
  async callback(@Req() req: Request, @Res() res: ServerResponse, @Query('state') state: string, @Query('code') code: string) {
    const origin = site()
    let next = '/#/pages/auth/index?error=cancelled'
    res.setHeader('Referrer-Policy', 'no-referrer')
    try {
      const browser = cookie(req, '__Host-prstate')
      if (!browser || typeof state !== 'string' || !state) throw invalid()
      const { rows } = await pool.query(
        'DELETE FROM wechat_states WHERE state_hash=$1 AND browser_hash=$2 AND expires_at>now() RETURNING channel',
        [digest(state), digest(browser)],
      )
      if (!rows.length) throw invalid()
      const login = await exchange(rows[0].channel, code)
      res.setHeader('Set-Cookie', [webCookie(login.token, 2592000), '__Host-prstate=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax'])
      next = login.fresh ? '/#/pages/player/profile?welcome=1' : '/#/pages/dashboard/index'
    } catch (error) {
      if (error instanceof ApiError && error.code === 'identity_conflict') next = '/#/pages/auth/index?error=conflict'
    }
    res.writeHead(303, { Location: origin + next })
    res.end()
  }
}

export class SessionGuard implements CanActivate {
  private config = loadConfig()

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Request>()
    const res = ctx.switchToHttp().getResponse<ServerResponse>()
    res.setHeader('Cache-Control', 'private, no-store')
    if (ctx.getHandler().name === 'health') return true
    if (ctx.getClass() === LoginController) {
      if (this.config.local) throw unavailable()
      return true
    }
    const scope = actors.getStore()
    if (!scope) throw unauthorized()
    if (this.config.local && !this.config.production &&
        this.config.host === '127.0.0.1' && req.socket.remoteAddress === '127.0.0.1') {
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) throw unauthorized()
      if (req.headers.origin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin)) throw unauthorized()
      scope.userId = this.config.userId
      return true
    }
    const bearer = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1]
    const token = bearer || cookie(req, '__Host-playerroom')
    if (!token || !/^[a-f0-9]{64}$/.test(token)) throw unauthorized()
    if (!bearer && req.method !== 'GET' && req.method !== 'HEAD' && req.headers.origin !== site()) {
      throw new ApiError(403, 'origin', '请求来源无效')
    }
    const hash = digest(token)
    const result = await pool.query(
      "SELECT s.user_id, s.issued_at>now()-interval '10 minutes' AS recent FROM login_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND NOT u.is_test", [hash],
    )
    const row = result.rows[0]
    if (!row || (req.headers['x-player-id'] && req.headers['x-player-id'] !== row.user_id)) throw unauthorized()
    Object.assign(scope, { userId: row.user_id, session: hash, recent: row.recent })
    return true
  }
}

export async function logout(res: ServerResponse) {
  await pool.query('DELETE FROM login_sessions WHERE token_hash=$1', [actor().session])
  res.setHeader('Set-Cookie', webCookie('', 0))
  return { ok: true }
}
