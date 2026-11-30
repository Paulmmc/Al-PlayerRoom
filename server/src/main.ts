import 'reflect-metadata'
import { randomUUID } from 'crypto'
import { ArgumentsHost, Catch, ExceptionFilter, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { Controller, Get, Post, Patch, Delete, Body, Param, Query } from '@nestjs/common'
import { ApiError } from './library'
import * as library from './library'
import { startDatabase } from './database'
import { seedCatalog } from './seed'

@Catch()
class ApiFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse()
    const traceId = randomUUID()
    if (error instanceof ApiError) {
      response.status(error.status).json({ code: error.code, message: error.message, traceId })
      return
    }
    console.error(error)
    response.status(500).json({ code: 'failed', message: '保存失败', traceId })
  }
}

@Controller()
class ApiController {
  @Get('catalog/games')
  catalog(
    @Query('platform') platform?: string,
    @Query('q') q?: string,
    @Query('cursor') cursor?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return library.searchCatalog(platform, q, cursor, Number(pageSize))
  }

  @Get('catalog/editions/:editionId')
  edition(@Param('editionId') editionId: string) {
    return library.getEdition(editionId)
  }

  @Get('me')
  me() {
    return { id: 'p-me', name: '我', bio: '我的 Switch / PS5 / Steam 游戏库', timezone: 'Asia/Shanghai' }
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
    return library.addPlan(id, body.at, body)
  }

  @Post('me/games/:id/plans/batch')
  addPlans(@Param('id') id: string, @Body() body: { startAt: number; endAt: number; target?: string; tasks?: unknown }) {
    return library.addPlanRange(id, body.startAt, body.endAt, body.target, body.tasks)
  }

  @Patch('me/plans/:id')
  patchPlan(@Param('id') id: string, @Body() body: { at?: number; played?: boolean; target?: string; tasks?: unknown; version?: number }) {
    return library.patchPlan(id, body)
  }

  @Post('me/plans/:id/tasks')
  addTask(@Param('id') id: string, @Body() body: { text: string; version?: number; idempotencyKey?: string }) {
    return library.addPlanTask(id, body.text, body.version, body.idempotencyKey)
  }

  @Patch('me/plans/:id/tasks/:taskId')
  setTask(
    @Param('id') id: string,
    @Param('taskId') taskId: string,
    @Body() body: { done?: boolean; text?: string; version?: number },
  ) {
    return library.patchPlanTask(id, taskId, body)
  }

  @Delete('me/plans/:id/tasks/:taskId')
  deleteTask(@Param('id') id: string, @Param('taskId') taskId: string, @Body() body: { version?: number }) {
    return library.deletePlanTask(id, taskId, body?.version)
  }

  @Delete('me/plans/:id')
  deletePlan(@Param('id') id: string) {
    return library.deletePlan(id)
  }

  @Post('me/plans/:id/restore')
  restore(@Param('id') id: string, @Body() body: { userGameId: string; at: number; played?: boolean; target?: string; tasks?: unknown }) {
    return library.restorePlan(body.userGameId, { id, ...body })
  }

  @Post('me/games/:id/journals')
  addJournal(@Param('id') id: string, @Body() body: { at: number; text: string; image?: string }) {
    return library.addJournal(id, body)
  }

  @Patch('me/journals/:id')
  patchJournal(@Param('id') id: string, @Body() body: { at?: number; text?: string; image?: string }) {
    return library.patchJournal(id, body)
  }

  @Delete('me/journals/:id')
  deleteJournal(@Param('id') id: string) {
    return library.deleteJournal(id)
  }
}

@Module({ controllers: [ApiController] })
class AppModule {}

async function bootstrap() {
  await startDatabase()
  await seedCatalog()
  const app = await NestFactory.create(AppModule)
  app.setGlobalPrefix('api/v1')
  app.enableCors({ origin: true })
  app.useGlobalFilters(new ApiFilter())
  await app.listen(3000)
  console.log('playerroom api http://127.0.0.1:3000/api/v1')
}

bootstrap()
