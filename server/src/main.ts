import { startWorker } from './catalog-jobs'
import 'reflect-metadata'
import { randomUUID } from 'crypto'
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { memoryStorage } from 'multer'
import { ApiError } from './library'
import * as library from './library'
import * as plans from './plans'
import * as journal from './journal'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { actors } from './actor'
import { LoginController, SessionGuard, logout } from './auth'
import { profile, editProfile, closeAccount } from './accounts'
import { loadConfig } from './config'
import { connectDatabase, pool, stopDatabase } from './database'

@Catch()
class ApiFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse()
    const traceId = randomUUID()
    if (error instanceof HttpException) {
      response.status(error.getStatus()).json(error.getResponse())
      return
    }
    const multerCode = (error as { code?: string }).code
    if (multerCode === 'LIMIT_FILE_SIZE') {
      response.status(400).json({ code: 'invalid', message: '单张图片不能超过 10MB', traceId })
      return
    }
    if (error instanceof ApiError) {
      response.status(error.status).json({ code: error.code, message: error.message, traceId })
      return
    }
    console.error('请求失败', traceId, (error as {code?: string})?.code || 'unknown')
    response.status(500).json({ code: 'failed', message: '保存失败', traceId })
  }
}

@Controller()
class ApiController {
  @Get('health')
  async health() {
    try {
      await pool.query('SELECT 1')
    } catch {
      throw new HttpException({ ok: false }, 503)
    }
    return { ok: true }
  }

  @Get('catalog/games')
  catalog(
    @Query('platform') platform?: string,
    @Query('q') q?: string,
    @Query('cursor') cursor?: string,
    @Query('pageSize') pageSize?: string,
    @Query('discover') discover?: string,
  ) {
    return library.searchCatalog(platform, q, cursor, Number(pageSize), discover === '1')
  }

  @Get('catalog/editions/:editionId')
  edition(@Param('editionId') editionId: string) {
    return library.getEdition(editionId)
  }

  @Get('me')
  me() { return profile() }

  @Patch('me')
  edit(@Body() body: { name: string; bio: string; avatarId?: string }) {
    return editProfile(body)
  }

  @Post('auth/logout')
  exit(@Res({ passthrough: true }) res: ServerResponse) { return logout(res) }

  @Delete('me')
  async close(@Body() body: { confirm?: string }, @Res({ passthrough: true }) res: ServerResponse) {
    const result = await closeAccount(body?.confirm)
    await logout(res)
    return result
  }

  @Get('me/games')
  games() {
    return library.listOwned()
  }

  @Post('me/games')
  join(@Body() body: { editionId: string }) {
    return library.joinEdition(body.editionId)
  }

  @Patch('me/games/:id')
  patchGame(@Param('id') id: string, @Body() body: { status?: string; note?: string; onShelf?: boolean; version?: number }) {
    return library.patchOwned(id, body)
  }

  @Delete('me/games/:id')
  removeGame(@Param('id') id: string) {
    return library.removeOwned(id)
  }

  @Post('me/games/:id/plans')
  addPlan(@Param('id') id: string, @Body() body: { at: number; target?: string; tasks?: unknown }) {
    return plans.addPlan(id, body.at, body)
  }

  @Post('me/games/:id/plans/batch')
  addPlans(@Param('id') id: string, @Body() body: { startAt: number; endAt: number; target?: string; tasks?: unknown }) {
    return plans.addPlanRange(id, body.startAt, body.endAt, body.target, body.tasks)
  }

  @Patch('me/plans/:id')
  patchPlan(@Param('id') id: string, @Body() body: { at?: number; played?: boolean; target?: string; tasks?: unknown; version?: number }) {
    return plans.patchPlan(id, body)
  }

  @Post('me/plans/:id/tasks')
  addTask(@Param('id') id: string, @Body() body: { text: string; version?: number; idempotencyKey?: string }) {
    return plans.addPlanTask(id, body.text, body.version, body.idempotencyKey)
  }

  @Patch('me/plans/:id/tasks/:taskId')
  setTask(
    @Param('id') id: string,
    @Param('taskId') taskId: string,
    @Body() body: { done?: boolean; text?: string; version?: number },
  ) {
    return plans.patchPlanTask(id, taskId, body)
  }

  @Delete('me/plans/:id/tasks/:taskId')
  deleteTask(@Param('id') id: string, @Param('taskId') taskId: string, @Body() body: { version?: number }) {
    return plans.deletePlanTask(id, taskId, body?.version)
  }

  @Delete('me/plans/:id')
  deletePlan(@Param('id') id: string) {
    return plans.deletePlan(id)
  }

  @Post('me/plans/:id/restore')
  restore(@Param('id') id: string, @Body() body: { userGameId: string; at: number; played?: boolean; target?: string; tasks?: unknown }) {
    return plans.restorePlan(body.userGameId, { id, ...body })
  }

  @Get('me/games/:id/journal-count')
  journalCount(@Param('id') id: string) {
    return journal.journalCount(id)
  }

  @Get('me/journals/stats')
  journalStats(@Query('monthCursor') monthCursor?: string) {
    return journal.journalStats(monthCursor)
  }

  @Get('me/journals/review')
  journalReview(@Query('month') month?: string) {
    return journal.reviewMonth(month)
  }

  @Get('me/journals')
  journals(
    @Query('userGameId') userGameId?: string,
    @Query('month') month?: string,
    @Query('kind') kind?: string,
    @Query('featured') featured?: string,
    @Query('cursor') cursor?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return journal.listJournals({ userGameId, month, kind, featured, cursor, pageSize })
  }

  @Get('me/journals/:id')
  journalOne(@Param('id') id: string) {
    return journal.getJournal(id)
  }

  @Post('me/games/:id/journals')
  async addJournal(
    @Param('id') id: string,
    @Body() body: { entryDate?: string; text?: string; kind?: string; images?: unknown; idempotencyKey?: string },
  ) {
    const entry = await journal.createJournal(id, body)
    return { entry, game: await library.getOwned(id) }
  }

  @Patch('me/journals/:id')
  async patchJournal(
    @Param('id') id: string,
    @Body() body: { entryDate?: string; text?: string; kind?: string; images?: unknown; featured?: boolean; version?: number },
  ) {
    const entry = await journal.patchJournal(id, body)
    return { entry, game: await library.getOwned(entry.game.userGameId) }
  }

  @Delete('me/journals/:id')
  async deleteJournal(@Param('id') id: string, @Body() body: { version?: number }) {
    const result = await journal.deleteJournal(id, body?.version)
    return { ok: true, game: await library.getOwned(result.userGameId) }
  }

  @Post('me/assets')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }))
  upload(@UploadedFile() file: { buffer: Buffer; size: number }) {
    return journal.saveUpload(file)
  }

  @Get('me/assets/:id/content')
  async asset(@Param('id') id: string, @Res() res: { setHeader: (name: string, value: string) => void; end: (body: Buffer) => void }) {
    const file = await journal.readAssetFile(id)
    res.setHeader('Content-Type', file.mime)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.end(file.body)
  }
}

@Module({ controllers: [ApiController, LoginController] })
class AppModule {}

export async function createApp() {
  const config = loadConfig()
  const app = await NestFactory.create(AppModule)
  app.setGlobalPrefix('api/v1')
  if (config.origins === true) app.enableCors({ origin: true })
  else if (config.origins.length) app.enableCors({ origin: config.origins })
  app.use((_req: IncomingMessage, _res: ServerResponse, next: () => void) => {
    _res.setHeader('Cache-Control', 'private, no-store')
    actors.run({ userId: '', session: '', recent: false }, next)
  })
  app.useGlobalGuards(new SessionGuard())
  app.useGlobalFilters(new ApiFilter())
  return app
}

async function bootstrap() {
  const config = loadConfig()
  await connectDatabase()
  const check = await pool.query("SELECT to_regclass('public.login_sessions') IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='users' AND column_name='is_test') AS present")
  if (!check.rows[0].present) throw new Error('请先在 server 目录运行 npm run auth:prepare')
  if (!(await pool.query("SELECT to_regclass('public.catalog_revision') AS name")).rows[0].name) throw Error('请先运行 npm run catalog:prepare')
  const app = await createApp()
  await app.listen(config.port, config.host)
  console.log(`playerroom api http://${config.host}:${config.port}/api/v1 auth=${config.local ? config.userId : 'wechat'}`)
  const stopWorker = startWorker()
  const close = async () => {
    stopWorker()
    await app.close()
    await stopDatabase()
    process.exit(0)
  }
  process.once('SIGINT', () => { void close() })
  process.once('SIGTERM', () => { void close() })
}

if (require.main === module) bootstrap().catch(async error => {
  console.error(error.message)
  await stopDatabase()
  process.exitCode = 1
})
