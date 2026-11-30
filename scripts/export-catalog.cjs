"use strict";

// src/types/catalog.ts
var CURRENT_PLAYER_ID = "p-me";

// src/data/game-catalog.ts
function toGame(entry) {
  const file = entry.platform === "steam" ? "capsule.jpg" : "cover.jpg";
  const coverImage = `/static/games/${entry.id}/${file}`;
  return {
    ...entry,
    playerId: CURRENT_PLAYER_ID,
    coverImage,
    status: "backlog",
    note: "",
    journal: [],
    onShelf: false,
    shelfAt: 0
  };
}
var SWITCH_DB = [
  { id: "db-sw-01", title: "\u54C8\u8FEA\u65AF", summary: "\u5730\u72F1\u738B\u5B50\u4E00\u6B21\u6B21\u51B2\u51FA\u51A5\u754C\u7684\u52A8\u4F5C roguelike\u3002", tags: ["\u52A8\u4F5C", "Roguelike"], platform: "switch", coverColor: "#922B21" },
  { id: "db-sw-02", title: "\u661F\u9732\u8C37\u7269\u8BED", summary: "\u7EE7\u627F\u519C\u573A\u3001\u79CD\u690D\u517B\u6B96\uFF0C\u5E76\u4E0E\u5C0F\u9547\u5C45\u6C11\u5EFA\u7ACB\u5173\u7CFB\u3002", tags: ["\u6A21\u62DF", "\u751F\u6D3B"], platform: "switch", coverColor: "#1E8449" },
  { id: "db-sw-03", title: "\u7A7A\u6D1E\u9A91\u58EB", summary: "\u5728\u5730\u4E0B\u738B\u56FD\u4E2D\u63A2\u7D22\u3001\u6218\u6597\u5E76\u63ED\u5F00\u5931\u843D\u6587\u660E\u3002", tags: ["\u52A8\u4F5C", "\u7C7B\u94F6\u6CB3\u6218\u58EB"], platform: "switch", coverColor: "#1C2833" },
  { id: "db-sw-04", title: "\u851A\u84DD", summary: "\u5728\u5C71\u4E2D\u6500\u722C\u3001\u51B2\u523A\uFF0C\u6311\u6218\u7CBE\u5BC6\u5E73\u53F0\u5173\u5361\u3002", tags: ["\u5E73\u53F0", "\u72EC\u7ACB"], platform: "switch", coverColor: "#5DADE2" },
  { id: "db-sw-05", title: "\u6B7B\u4EA1\u7EC6\u80DE", summary: "\u5728\u4E0D\u65AD\u53D8\u5316\u7684\u57CE\u5821\u4E2D\u6218\u6597\u7684\u52A8\u4F5C roguelike\u3002", tags: ["\u52A8\u4F5C", "Roguelike"], platform: "switch", coverColor: "#196F3D" },
  { id: "db-sw-06", title: "\u8336\u676F\u5934", summary: "\u624B\u7ED81930\u5E74\u4EE3\u5361\u901A\u98CE\u683C\u7684\u6A2A\u7248\u5C04\u51FB\u3002", tags: ["\u5C04\u51FB", "\u52A8\u4F5C"], platform: "switch", coverColor: "#C0392B" },
  { id: "db-sw-07", title: "\u5965\u65E5\u4E0E\u9ED1\u6697\u68EE\u6797", summary: "\u7CBE\u7075\u5965\u65E5\u5728\u68EE\u6797\u4E2D\u5192\u9669\u7684\u52A8\u4F5C\u5E73\u53F0\u6E38\u620F\u3002", tags: ["\u5E73\u53F0", "\u5192\u9669"], platform: "switch", coverColor: "#1A5276" },
  { id: "db-sw-08", title: "\u4F20\u9001\u95E82", summary: "\u7528\u4F20\u9001\u95E8\u67AA\u89E3\u5F00\u5B9E\u9A8C\u5BA4\u8C1C\u9898\uFF0C\u542B\u5408\u4F5C\u6218\u5F79\u3002", tags: ["\u89E3\u8C1C", "\u7B2C\u4E00\u4EBA\u79F0"], platform: "switch", coverColor: "#D35400" },
  { id: "db-sw-09", title: "\u53EA\u72FC\uFF1A\u5F71\u901D\u4E8C\u5EA6", summary: "\u4EE5\u5F39\u53CD\u4E3A\u6838\u5FC3\u7684\u5FCD\u8005\u751F\u5B58\u52A8\u4F5C\u6E38\u620F\u3002", tags: ["\u52A8\u4F5C", "\u6311\u6218"], platform: "switch", coverColor: "#7B241C" },
  { id: "db-sw-10", title: "\u6CF0\u62C9\u745E\u4E9A", summary: "\u6316\u6398\u3001\u5EFA\u9020\u4E0E\u6218\u6597\u7684 2D \u6C99\u76D2\u5192\u9669\u3002", tags: ["\u6C99\u76D2", "\u5192\u9669"], platform: "switch", coverColor: "#1ABC9C" }
];
var PS5_DB = [
  { id: "db-ps-01", title: "\u827E\u5C14\u767B\u6CD5\u73AF", summary: "\u4EA4\u754C\u5730\u5F00\u653E\u4E16\u754C\u9B42\u7CFB\u5192\u9669\uFF0C\u81EA\u7531\u63A2\u7D22\u4E0E\u9AD8\u538B\u6218\u6597\u3002", tags: ["\u52A8\u4F5C", "RPG"], platform: "ps5", coverColor: "#6B4A1B" },
  { id: "db-ps-02", title: "\u6218\u795E", summary: "\u594E\u6258\u65AF\u5E26\u7740\u963F\u7279\u67D4\u65AF\u7A7F\u8D8A\u5317\u6B27\u795E\u8BDD\u4E16\u754C\u3002", tags: ["\u52A8\u4F5C", "\u53D9\u4E8B"], platform: "ps5", coverColor: "#1B4F72" },
  { id: "db-ps-03", title: "\u5BF9\u9A6C\u5C9B\u4E4B\u9B42", summary: "\u6B66\u58EB\u5883\u4E95\u4EC1\u5728\u5BF9\u9A6C\u5C9B\u62B5\u6297\u5165\u4FB5\u3002", tags: ["\u52A8\u4F5C", "\u5F00\u653E\u4E16\u754C"], platform: "ps5", coverColor: "#7B241C" },
  { id: "db-ps-04", title: "\u5730\u5E73\u7EBF \u96F6\u4E4B\u66D9\u5149", summary: "\u57C3\u6D1B\u4F0A\u5728\u673A\u5668\u91CE\u517D\u6A2A\u884C\u7684\u5927\u5730\u4E0A\u5BFB\u627E\u8EAB\u4E16\u3002", tags: ["\u52A8\u4F5C", "\u5F00\u653E\u4E16\u754C"], platform: "ps5", coverColor: "#1A5276" },
  { id: "db-ps-05", title: "\u6F2B\u5A01\u8718\u86DB\u4FA0", summary: "\u5F7C\u5F97\u5728\u7EBD\u7EA6\u6446\u8361\u3001\u6218\u6597\u5E76\u5904\u7406\u57CE\u5E02\u5371\u673A\u3002", tags: ["\u52A8\u4F5C", "\u5F00\u653E\u4E16\u754C"], platform: "ps5", coverColor: "#922B21" },
  { id: "db-ps-06", title: "\u6700\u7EC8\u5E7B\u60F37 \u91CD\u5236\u7248", summary: "\u514B\u52B3\u5FB7\u4E0E\u96EA\u5D29\u7EC4\u7EC7\u5728\u7C73\u5FB7\u52A0\u5C55\u5F00\u7684\u52A8\u4F5C RPG\u3002", tags: ["RPG", "\u52A8\u4F5C"], platform: "ps5", coverColor: "#1A5276" },
  { id: "db-ps-07", title: "\u6B7B\u4EA1\u6401\u6D45", summary: "\u5C71\u59C6\u5728\u7834\u788E\u7684\u7F8E\u56FD\u8FD0\u9001\u8D27\u7269\uFF0C\u91CD\u5EFA\u8FDE\u63A5\u3002", tags: ["\u52A8\u4F5C", "\u5192\u9669"], platform: "ps5", coverColor: "#2C3E50" },
  { id: "db-ps-08", title: "\u5F80\u65E5\u4E0D\u518D", summary: "\u8FEA\u80AF\u9A91\u6469\u6258\u8F66\u7A7F\u8D8A\u672B\u65E5\u4FC4\u52D2\u5188\u3002", tags: ["\u52A8\u4F5C", "\u5F00\u653E\u4E16\u754C"], platform: "ps5", coverColor: "#6E2C00" },
  { id: "db-ps-09", title: "\u9ED1\u795E\u8BDD\uFF1A\u609F\u7A7A", summary: "\u4EE5\u5B59\u609F\u7A7A\u4E3A\u539F\u578B\u7684\u52A8\u4F5C\u89D2\u8272\u626E\u6F14\u6E38\u620F\u3002", tags: ["\u52A8\u4F5C", "\u795E\u8BDD"], platform: "ps5", coverColor: "#6B4A1B" },
  { id: "db-ps-10", title: "\u535A\u5FB7\u4E4B\u95E83", summary: "\u57FA\u4E8E\u9F99\u4E0E\u5730\u4E0B\u57CE\u7684\u56DE\u5408\u5236\u89D2\u8272\u626E\u6F14\u3002", tags: ["RPG", "\u56DE\u5408\u5236"], platform: "ps5", coverColor: "#6C3483" }
];
var STEAM_DB = [
  { id: "db-st-01", title: "\u535A\u5FB7\u4E4B\u95E83", summary: "\u57FA\u4E8E\u9F99\u4E0E\u5730\u4E0B\u57CE\u7684\u56DE\u5408\u5236\u89D2\u8272\u626E\u6F14\u3002", tags: ["RPG", "\u56DE\u5408\u5236"], platform: "steam", coverColor: "#6C3483" },
  { id: "db-st-02", title: "\u5DEB\u5E083\uFF1A\u72C2\u730E", summary: "\u6770\u6D1B\u7279\u5728\u5F00\u653E\u4E16\u754C\u4E2D\u8FFD\u730E\u602A\u7269\u4E0E\u5BFB\u627E\u517B\u5973\u3002", tags: ["RPG", "\u5F00\u653E\u4E16\u754C"], platform: "steam", coverColor: "#1C2833" },
  { id: "db-st-03", title: "\u8D5B\u535A\u670B\u514B 2077", summary: "\u591C\u4E4B\u57CE\u7684\u5F00\u653E\u4E16\u754C\u89D2\u8272\u626E\u6F14\u4E0E\u4E49\u4F53\u6539\u9020\u3002", tags: ["RPG", "\u5F00\u653E\u4E16\u754C"], platform: "steam", coverColor: "#F1C40F" },
  { id: "db-st-04", title: "\u53CC\u4EBA\u6210\u884C", summary: "\u4E24\u540D\u6027\u683C\u8FE5\u5F02\u7684\u89D2\u8272\u5FC5\u987B\u5408\u4F5C\u901A\u5173\u3002", tags: ["\u5408\u4F5C", "\u5E73\u53F0"], platform: "steam", coverColor: "#E67E22" },
  { id: "db-st-05", title: "\u4F20\u9001\u95E82", summary: "\u7528\u4F20\u9001\u95E8\u67AA\u89E3\u5F00\u5B9E\u9A8C\u5BA4\u8C1C\u9898\uFF0C\u542B\u5408\u4F5C\u6218\u5F79\u3002", tags: ["\u89E3\u8C1C", "\u7B2C\u4E00\u4EBA\u79F0"], platform: "steam", coverColor: "#D35400" },
  { id: "db-st-06", title: "\u53EA\u72FC\uFF1A\u5F71\u901D\u4E8C\u5EA6", summary: "\u4EE5\u5F39\u53CD\u4E3A\u6838\u5FC3\u7684\u5FCD\u8005\u751F\u5B58\u52A8\u4F5C\u6E38\u620F\u3002", tags: ["\u52A8\u4F5C", "\u6311\u6218"], platform: "steam", coverColor: "#7B241C" },
  { id: "db-st-07", title: "\u6CF0\u62C9\u745E\u4E9A", summary: "\u6316\u6398\u3001\u5EFA\u9020\u4E0E\u6218\u6597\u7684 2D \u6C99\u76D2\u5192\u9669\u3002", tags: ["\u6C99\u76D2", "\u5192\u9669"], platform: "steam", coverColor: "#1ABC9C" },
  { id: "db-st-08", title: "\u827E\u5C14\u767B\u6CD5\u73AF", summary: "\u4EA4\u754C\u5730\u5F00\u653E\u4E16\u754C\u9B42\u7CFB\u5192\u9669\u3002", tags: ["\u52A8\u4F5C", "RPG"], platform: "steam", coverColor: "#6B4A1B" },
  { id: "db-st-09", title: "\u54C8\u8FEA\u65AF", summary: "\u5730\u72F1\u738B\u5B50\u4E00\u6B21\u6B21\u51B2\u51FA\u51A5\u754C\u7684\u52A8\u4F5C roguelike\u3002", tags: ["\u52A8\u4F5C", "Roguelike"], platform: "steam", coverColor: "#922B21" },
  { id: "db-st-10", title: "\u661F\u9732\u8C37\u7269\u8BED", summary: "\u7EE7\u627F\u519C\u573A\u3001\u79CD\u690D\u517B\u6B96\uFF0C\u5E76\u4E0E\u5C0F\u9547\u5C45\u6C11\u5EFA\u7ACB\u5173\u7CFB\u3002", tags: ["\u6A21\u62DF", "\u751F\u6D3B"], platform: "steam", coverColor: "#1E8449" }
];
var catalogGames = [
  ...SWITCH_DB.map((entry) => toGame(entry)),
  ...PS5_DB.map((entry) => toGame(entry)),
  ...STEAM_DB.map((entry) => toGame(entry))
];

// scripts/export-catalog.ts
var import_fs = require("fs");
var rows = catalogGames.map((game) => ({
  id: game.id,
  title: game.title,
  summary: game.summary,
  tags: game.tags,
  platform: game.platform,
  coverImage: game.coverImage || "",
  coverColor: game.coverColor
}));
(0, import_fs.mkdirSync)("server/seed", { recursive: true });
(0, import_fs.writeFileSync)("server/seed/catalog.json", JSON.stringify(rows));
console.log(rows.length);
