# 部署准备

微信接入、旧库升级与模拟测试见 [v0.51](../../docs/v0.51.md)。现有 Caddyfile 是私人访问示例，整站 Basic Auth 会拦截小程序请求。不要直接作为微信多用户部署配置。真实域名和线上授权尚未验收。

这一份只说明怎么在本机把服务准备好。服务器、域名和真实数据库还没买，也不要拿本机 `server/data/pg` 去覆盖。

Node 需要 20 或更新。本机核对过的是 24。在 `server/` 里用锁文件安装，再构建：

```bash
npm ci
npm run build
```

`build` 会编译出 `dist/`，并带上 `schema.sql`、`auth.sql` 和资料目录。类型检查是 `npm run typecheck`，它不生成可运行文件。正式启动用编译结果，不依赖 tsx：

```bash
node dist/main.js
```

开发时仍然是 `npm start`，不设变量时监听 `127.0.0.1:3000`，数据库仍是本机 `127.0.0.1:54329`。

## 第一次建库

普通启动只连接已经建好的库。建库、资料同步和手账旧图清理要单独执行，而且要先停掉正在跑的后端：

```bash
npm run db:init
npm run catalog:sync
npm run journal:prepare
```

库已经存在时，`db:init` 不会再执行一遍表结构。旧库升级 v0.51 时备份后单独运行 `npm run auth:prepare`，本版另需运行 `npm run catalog:prepare`。按 [v0.50 使用说明](../../docs/v0.50.md) 预演并同步，手账图片无需清理。

## 正式环境

示例在同目录：

- `env.example`：监听、数据库、微信应用参数、图片目录和允许来源。口令是 `replace-me`。
- `Caddyfile`：HTTPS 入口用单账号认证挡住页面、接口、上传和图片。后端只反代到 `127.0.0.1:3000`。
- `playerroom.service`：进程异常后自动拉起。工作目录是发布目录，数据库和图片放在外面。

发布目录可以整份换掉。`PLAYERROOM_DATABASE_URL` 和 `PLAYERROOM_ASSETS` 指向发布目录外面，所以换目录不会带走数据库和图片。数据库端口不要映射到公网。

健康检查是 `GET /api/v1/health`，成功只返回 `{ "ok": true }`。
