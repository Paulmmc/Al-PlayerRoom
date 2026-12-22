# PlayerRoom

个人游戏库。前端是 uni-app（Vue 3），后端是本机 Nest，数据在 PostgreSQL。

开工先读 [docs/协作.md](docs/协作.md)。当前行为以 [docs/开发记录.md](docs/开发记录.md) 的「现在代码在哪」和最后一条已落地为准。本文只指出入口，不另写一套规格。

## 先看哪里

- 用户没点名文件时，读开发记录的「现在代码在哪」、最后几条，再对当前代码。
- 未做的规格以协作说明里的表为准。表上写「不能」的历史文档不要再实现。
- 做完后按协作说明「做完怎么交接」改开发记录，并在那份规格开头标明已落地。

## 结构

- 页面在 `src/pages`。启动先检查微信会话，登录后进入首页 `dashboard`。菜单是首页、游戏库 `home`、排期 `schedule`、手账 `journal`。
- 个人库、排期、手账的读写只走 `src/services/catalog.ts`。
- 后端在 `server/src`。普通启动只连接已有库。建库、资料同步、手账旧图清理是单独命令。
- 资料库页面在 `src/pages/catalog`。审核清单在 `server/seed/catalog.json`，旧缓存兼容表由 catalog:export 生成。升级见 docs/v0.50.md。封面在 `src/static/games/<编号>/`：Switch、PS5 用 `cover.jpg`，Steam 用 `capsule.jpg`。`preview-*` 文件夹没有接进资料库。

## 本地

在项目根目录分别打开两个终端，运行 `npm --prefix server run start:test` 和 `npm run dev:h5`，浏览器打开 [http://localhost:5173/](http://localhost:5173/)。测试账号无需密码或微信授权，操作会保存到原个人数据库。已有后端先按 Ctrl+C 停止，切换启动模式后刷新网页。完整步骤与排查见 [v0.51 第 4 节](docs/v0.51.md)。

默认使用微信登录。旧库升级、测试账号和本机联调见 [v0.51 第 4 节](docs/v0.51.md)。`server/` 运行 `npm run start:test` 使用原个人库测试账号 `p-me`，禁止绑定微信。林夏仍是本机演示账号 `p-demo`。库在 `server/data/pg`。不要清掉这份库，也不要拿演练覆盖它。

## 不要改回去

- 不要加底部导航，不要把封盘回忆或设置放进主菜单。
- 不要恢复想玩、在玩、已通关、搁置，也不要把界面写回上架、下架、在架。
- 排期保留「本次已游玩」，手账类型保留「通关」。界面称「目标」，存储仍是任务。
- 不要再接 `src/services/journal.ts`。`CasePack.vue`、`PackShelf.vue` 不要接回页面。
- 滑块继续用 `SlidePick`，主页面切换继续用 `root-transition.ts`。不要把滑块收进轨道里。
- 手账卡片右上角的「更多」是三颗圆点，留在卡片里面。游戏详情上的最近手账不重复封面和名字。
- 服务器和域名还没买。不要自行购买，也不要改真实域名。
- 会员、CDN、对象存储和小程序上架没有立项。微信小程序构建后的接口仍是本机 `http://127.0.0.1:3000/api/v1`。
