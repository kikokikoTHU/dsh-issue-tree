[English](DESIGN_en.md) | 简体中文

# dsh-issue-tree · 设计

**定位：** 一份跨会话、跨项目的**树形**待办 / 问题登记册。人点树，Agent 调工具，写的是同一份数据；分类可以任意嵌套，待办是叶子。

**状态：** 已实现（存储、树模型、八个工具、悬浮面板、批量操作、Markdown 导出）。未实现：多端同步。

---

## 0. 实现说明（与最初设计稿的偏差）

落地过程中砍掉或替换了四样东西，理由都写在对应章节：

1. **通道用 HTTP 路由，不是 typert。** `/api/issue-tree/rpc` 一个端点 + `/health` + `/export`，零依赖，工具与面板共用同一个 `IssueTreeService`；围栏是自定义请求头 + 同源检查。
2. **存储是一个 JSON 文件，不是 storage domain。** `~/.dsh/issue-tree/tree.json`（可配 `storePath`），原子写 + 跨进程锁 + `.bak` 回退。
3. **状态只有 `open` / `done`。** 原来的 doing / blocked / review / cancelled 全部删除；完成是一个动作，由服务端保证「父项还有未完成子项时不能标完成」。
4. **不做导入、不做回收站/撤销、不做交接。** 历史清单由 Agent 用 `issue_tree_add_many` 重建；删除要二次确认且不可恢复；要接着某个节点的活，把路径贴给 Agent 即可。

另外补了两样最初没有的：节点有 `kind`（分类 / 待办），优先级固定三档 P0–P2（旧数据的 P3 折成 P2）。

---

## 1. 要解决的问题

一份手写的清单文件能工作，是因为它同时是清单、分类、追溯记录和交接单。它坏掉的地方只有一个：**分类靠手写的 `##` 标题维持**。加一个模块就要想「这归哪节」，条目多了以后只剩一条越来越长的平铺列表。

所以这个插件把**树**当成一等公民：分类可以任意嵌套，待办挂在分类下，进度从叶子算出来。

---

## 2. 设计原则

1. **树管分类，标签管横切。** 层级不是唯一维度；`tags` 能跨枝筛选，不必为了一个标签再造一层目录。
2. **完成是一个动作，但要有守卫。** 标 `done` 就是完成，没有中间态；父项还有未完成子项时服务端拒绝，避免「父项已完成、子项还没做」。
3. **破坏性操作要挡一下。** 删除是整枝移除、不可撤销，所以面板会二次确认并写清会带走多少子项；Agent 没有删除工具。
4. **引用稳定。** 人用路径，程序用 id，迁移用 `externalRef`；改标题不改 id。
5. **权威数据只有一份。** 存在一个 JSON 文件里；Markdown 只是导出（`mirrorPath` 可选镜像，从不回读）。

---

## 3. 数据模型

一个节点：

```jsonc
{
  "id": "n_7f3a9c",            // 稳定，创建后不变
  "parentId": null,            // null = 顶层
  "title": "atlas-desk",
  "kind": "group",             // group 可挂子节点；leaf 是待办，没有子项
  "slug": "pso",               // 同级唯一，路径用；改标题时保持
  "body": "",                  // Markdown，≤ 20k
  "status": "open",            // open | done
  "order": 1,                  // 同级排序键（数字）
  "tags": [],
  "priority": null,            // P0 | P1 | P2 | null
  "dueAt": null,               // ISO 8601
  "links": [{ "kind": "file", "value": "D:\\…\\docs\\design\\streaming.md" }],
  "steps": [{ "text": "复现", "done": true }],
  "notes": [{ "at": "…", "by": "agent", "text": "已定位到写包阻塞" }],
  "originDir": "D:\\github\\atlas-desk",   // 只在根节点上有意义
  "sessionId": null,
  "externalRef": "T-32",       // 迁移自旧清单的编号；唯一
  "archived": false,
  "createdAt": "…", "updatedAt": "…", "doneAt": null,
  "activity": [{ "at": "…", "by": "human", "kind": "created", "detail": "" }]   // 上限 50
}
```

文档结构：`{ schema: 5, nodes: [], updatedAt }`。

---

## 4. 树语义

### 4.1 结构

- `parentId` 必须指向存在的节点或为 `null`；否则 `tree-corrupt`。
- **无环**：移动时目标不能是自己或自己的子孙 → `cycle`。
- **深度**：默认不限（`maxDepth: 0`）；设了上限时 `add` / `move` 校验。
- **同级顺序**：浮点数，末尾 `last + 1`，插入取邻居中值；间隔小于 `1e-6` 时整组重编号。

### 4.2 类型：分类与待办

- `kind: "group"`（分类）：可以挂子节点；详情底部有「＋ 新建分类」「＋ 新建待办」；树行状态点只读。
- `kind: "leaf"`（待办）：不显示添加按钮；树行状态点可点着切换完成。
- 往待办下面加子项（Agent / 拖放）时，该节点自动升级为 `group`。
- 旧数据没有 `kind`：读取时按「有子项 → group，没有 → leaf」补齐。

### 4.3 状态

只有 `open` 和 `done`。

- **完成**：任何节点都能被标 `done`；但还有未完成子孙时服务端拒绝（`has-open-children`，最多列 5 条路径）。
- **重开**：`done → open` 随时可以，`doneAt` 清空。
- **自动收父项**：最后一个子项完成时，服务端把祖先链自动标为 `done`（记 `auto-completed`）；重开任一子项会把这条链重新打开（`auto-reopened`）。
- **进度**：按叶子算 `已完成叶子 / 全部叶子`，面板显示百分比；到 100% 时 `status` 已经是 `done`。
- **新建**：在 `done` 父节点下加子项时，父项自动回 `open` 并记一条 `reopened: new child`。

### 4.4 优先级

- 服务端只接受 `P0` / `P1` / `P2`；旧数据的 `P3` 在读取时折成 `P2`。
- **分类**：只显示自己设的值，没设就是 `N/A`；面板只读。
- **待办**：自己的值优先，否则继承最近祖先，整条链都没有则 `P0`；面板下拉可选 P0/P1/P2（显示的是有效值，选一项就显式写到该待办上）。

### 4.5 删除

- `remove(id)` 默认**整枝**：节点及所有子孙从 `nodes` 移除，**不可撤销**。
- 可选 `keepChildren`：只删当前节点，子节点上移一层。
- 面板删除前二次确认，并写明会带走多少子项；Agent 工具没有删除能力。

---

## 5. 引用与寻址

`resolveRef()` 支持三种写法：

| 形式 | 例 | 用途 |
|---|---|---|
| id | `n_7f3a9c` | 稳定引用 |
| 路径 | `/atlas-desk/同步/冲突合并` | 人读、Agent 自然 |
| 外部编号 | `T-05`、`OQ-11` | 从旧清单迁来的编号 |

路径按 `slug` 逐级匹配，大小写不敏感；歧义或找不到时返回候选。

---

## 6. Agent 工具

八个工具，`issue_tree_` 前缀。**没有删除、没有导入**。

| 工具 | 必填 | 可选 | 说明 |
|---|---|---|---|
| `issue_tree_browse` | — | `root`、`depth`(1–4)、`status[]`、`query`、`limit` | 缩进大纲，行内带 id、路径、状态、`done/total`、截止 |
| `issue_tree_get` | `ref` | `include` | 单节点全文 + 祖先 + 直接子节点 |
| `issue_tree_add` | `title` | `parent`、`kind`、`body`、`status`、`tags`、`priority`、`dueAt`、`links`、`steps`、`externalRef`、`originDir` | 建节点；同父同标题返回 `duplicateOf` |
| `issue_tree_add_many` | `items[]` | 每条含 `ref`/`parentRef`/`parent`/`kind`/… | 批量建，坏的那条只跳过自己 |
| `issue_tree_update` | `ref` | 任意字段（`status` 只接受 open/done）、`ifUpdatedAt` | 改字段；父项有未完成子项时不能标 done |
| `issue_tree_move` | `ref`、`parent` | `position`（before/after/index） | 改父级；不能移进自己的子树 |
| `issue_tree_done` | `ref` | `summary` | 标完成；`summary` 追加为进展；有未完成子项时拒绝 |
| `issue_tree_note` | `ref`、`text` | — | 追加一条进展 |
| `issue_tree_link_session` | `ref`、`sessionId` | `recursive` | 关联到 DSH 会话；分类递归关联子项，空 `sessionId` 解除 |

`add_many` 的 `ref` 是批内临时名，`parentRef` 指向同批创建的节点，所以「分类 + 子分类 + 一串待办」一次调用能建完。

### 6.1 系统提示词引导

`ctx.systemPrompt.section()` 注入一段，重点写**什么时候不要记**：跨会话/跨天/等回复的才记；本会话一步能做完的、已完成的、纯讨论的不记；先 `browse` 再决定；完成后调 `issue_tree_done`。

---

## 7. 宿主实现

### 7.1 组成

```
dsh-issue-tree/
  package.json          dsh.bundle.patch + dsh.client
  cordis.patch.yml      插入一行 id: issue-tree
  index.js              apply(ctx, config) → 服务、工具、提示词、路由
  lib/
    model.js            节点校验、状态机、字段上限
    tree.js             纯树操作：插入 / 移动 / 环检测 / rollup / 路径
    order.js            同级排序键 between/after/重编号
    store.js            文件存储、锁、版本迁移、镜像导出
    service.js          IssueTreeService（增删改查、导出、removeCompleted）
    tools.js            八个 Agent 工具
    prompt.js           系统提示词段落
    routes.js           /api/issue-tree/rpc、/health、/export
    markdown.js         Markdown 导出
  client.js             面板（树 + 详情 + 批量）
  locale/{en,zh}.json   插件元数据
  icon.svg
  docs/DETAIL_zh.md     插件详情页
  test/                 纯函数 + store + 工具 + 路由
```

### 7.2 存储

- 文件：`~/.dsh/issue-tree/tree.json`（`storePath` 可改）。
- 写入：临时文件 → 备份 `.bak` → `rename`；进程内串行链 + 跨进程 `tree.json.lock`（5 秒超时 → `store-busy`）。
- 损坏：JSON 解析失败回退 `.bak`，再失败报 `store-corrupt`。
- 迁移：读取 1–5 版文件并统一成当前 schema 5（状态与优先级按新规则折叠、缺 `kind` 的按子项推断）。

### 7.3 Host 与客户端的通道

| 方法 | 路径 | 用途 |
|---|---|---|
| POST | `/api/issue-tree/rpc` | `{op, args}` → `{ok, value}` / `{ok:false, error}` |
| GET | `/api/issue-tree/health` | 存储位置、节点数、镜像状态 |
| GET | `/api/issue-tree/export` | Markdown 导出 |

`op`：`snapshot`、`query`、`get`、`add`、`addMany`、`update`、`move`、`done`、`note`、`linkSession`、`remove`、`removeCompleted`、`exportMarkdown`，以及把待办发到关联会话的 `run`。工具直接调 service，不绕 HTTP。

围栏：请求必须带 `x-issue-tree-client: 1`，`Origin`（若有）必须与 `Host` 同源，`OPTIONS` 一律 405。变更用「写后立即刷新 + 5 秒轮询」，不做 SSE。

---

## 8. 客户端面板

### 8.1 入口与容器

- **入口**：会话标题栏 `conversation.session.header.utilities`（`order: -15`，在「…」左侧），一个 16px 树图标。
- **面板**：点图标在按钮下方展开 fixed 悬浮卡片（宽 `min(720px, 100vw-32px)`，高 `min(72vh, 640px)`），不占侧栏、不注册 `main`。
- **固定**：图钉按钮切换，固定后点外部不关闭、`Esc` 仍可关；状态写 `localStorage`（`issue-tree:pinned`）。
- README 里的两张预览图由 `tools/mock/panel.html` 渲染（`tools/mock/render.ps1`），是 mock 而不是实时截图。

### 8.2 工具条

从左到右：统计（`N 未完成 · M 已完成`）、搜索框（`搜索…`）、＋（新建项目/根）、眼睛（显示/隐藏已完成）、多选、图钉、×。

- 眼睛偏好写 `localStorage`（`issue-tree:showDone`）；隐藏时 `done` 节点及其子节点不渲染，父节点百分比仍按全部叶子算。
- 多选模式不持久化；进入/退出都清空选择。

### 8.3 树行

`复选框（仅多选）· 折叠箭头 · 状态点 · 标题 · 完成百分比 · 截止 chip · 优先级 chip · ✕`

- 状态点：`●` 100% / `○` 未满；**分类（group）只读**，待办（leaf）可点着切换 open/done。
- 完成百分比按叶子算；100% 视为已完成（即使 `status` 仍是 open）。
- 优先级 chip：分类只显示自己设的值（没设不显示）；待办显示有效值（自己 → 祖先 → P0）。
- 拖放：拖到某一行 = 变成它的子项；拖到空白处 = 移到顶层。多选模式下禁用拖放，点整行改为勾选。

### 8.4 详情

`标题 · 路径行 · 状态（与优先级同一行）· 优先级 · 会话 · 描述`

- 优先级：待办是 P0/P1/P2 下拉（显示有效值，选中即显式写入）；分类只读显示自己的值或 `N/A`。
- 会话：关联当前会话 / 重新关联 / 解除；分类递归应用到全部子项。叶子关联后行尾出现 ▶，点击把「开始处理这个待办」发进关联会话：`ctx.agents.get(sessionId)` 有 live agent 就直接 `followup`，没有就 `ctx.agents.resume({ resumeSessionId })` 在后台把会话拉起来再投递，**不需要在界面上打开它**；resume 失败报 `session-resume-failed`。
- 只有分类在底部有「＋ 新建分类」「＋ 新建待办」；待办没有。
- 新建后自动展开父项并选中新节点。

### 8.5 批量栏

只在「多选开启 + 至少选中一项」时出现：`已选 N 项`、`标为完成`、`删除`，以及存在已完成项时的 `删除已完成（N）`。

- 批量删除、删除已完成都要二次确认；删除已完成自底向上删，仍挂着未完成子项的父项保留。

### 8.6 文案与语言

全部文案走 `ctx.locale`，内置 `zh` / `en` 字典，跟随 DSH 的 Language 设置实时切换（`locale.subscribe` 触发重渲染）；其它语言按回退链落到 `en`。

### 8.7 键盘

- `Delete`：删除当前选中节点（带确认）。
- `n`：没有选中时聚焦搜索框。
- 其余交互（新建、移动、切换状态）以鼠标/触摸为主。

### 8.8 窄屏

≤720px 时面板改为单列：显示树时隐藏详情，选中节点后隐藏树显示详情；按钮保持 44px 触摸目标。

---

## 9. 配置

| 键 | 默认 | 说明 |
|---|---|---|
| `storePath` | `~/.dsh/issue-tree/tree.json` | 存储文件 |
| `mirrorPath` | `""` | 每次写入后刷新的 Markdown 镜像（只读） |
| `maxDepth` | `0` | 深度上限；`0` = 不限 |
| `toolGroups` | `all` | `all` / `core` / `none` |
| `guidance` | `true` | 是否注入系统提示词引导 |

---

## 10. 不提供导入

没有 `importPreview` / `importApply`，解析器已删除。旧清单由 Agent 读文件后用 `issue_tree_add_many` 重建，旧编号填 `externalRef`；Markdown 只导出，不回读。

---

## 11. 不提供交接

面板没有「交给新会话」按钮，也没有宿主侧 `turn/end` 观察者。继续某个节点的活：把节点路径贴给 Agent，或在对话里说「按这个节点的描述继续」，`issue_tree_get` 能读全文。

---

## 12. 错误与可观测性

- 错误码：`node-not-found` / `ambiguous-ref` / `cycle` / `depth-limit` / `has-open-children` / `conflict` / `invalid-status` / `invalid-order` / `store-busy` / `store-corrupt`。
- `health()`：文件路径、节点数、字节数、更新时间、镜像路径与最近一次镜像错误。

---

## 13. 测试与验收

- 17 个 `node:test` 用例：纯函数（slug、排序、树、路径、rollup）、存储与迁移、状态与父项守卫、remove/removeCompleted、addMany、会话关联（递归与解除）、镜像、路由围栏、工具与路由共用同一 service。
- 验收：手工建分类与待办、完成待办后父项百分比更新、分类状态点不可点、详情只对分类显示添加按钮、批量完成/删除、删除已完成。

---

## 14. 风险

| 风险 | 影响 | 对策 |
|---|---|---|
| 单文件只能一个 Host 写 | 两台机器同时写互相覆盖 | `.lock` 让第二个写者 `store-busy`；多端同步留到 P2 |
| 深树 UI 难用 | 8 层以后标题被挤 | 缩进封顶 + 路径提示 + 搜索定位 |
| Agent 造节点噪音 | 清单烂掉 | 提示词写清「不要记什么」；同名去重；可批量删除 |
| 单文档变大 | 首屏慢 | 10k 节点前不分片；列表按深度/条数截断 |

---

## 15. 分期

**已完成**：文件存储与迁移、树模型、八个工具、悬浮面板（固定/隐藏已完成/多选/批量）、分类与待办、优先级三档与继承、Markdown 导出与镜像、中英双语、手机档。

**未做**：多端同步、跨项目总览、保存的视图、模板树、依赖关系、交接。
