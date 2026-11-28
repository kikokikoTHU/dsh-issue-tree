[English](DESIGN.en.md) | 简体中文

# dsh-issue-tree · 设计

**定位：** 一份跨会话、跨项目的**树形**待办 / 问题登记册。人点树，Agent 调工具，写的是同一份数据；一个节点可以挂子节点，层级不设上限。

**状态：** 已实现 P0/P1 核心（存储、树模型、七个工具、主面板、导入、回收站）；未实现：交接、多端同步、批量操作。

---

## 0. 实现说明（与设计稿的偏差）

落地时改了三处，理由都写在下面；其余（树语义、状态机、工具边界、面板布局）与设计一致。

1. **通道用 HTTP 路由，不是 typert。** 第三方包用 typert 需要构建期装饰器、schema 注册和网关发现三件都成立，验证成本高且不在文档承诺内；改成 `/api/issue-tree/rpc` 一个端点，零依赖，工具和面板共用同一个 service。围栏是「自定义请求头 + Origin 必须与 Host 同源」，跨站写不进来。
2. **存储是一个 JSON 文件，不是 storage domain。** 路径 `~/.dsh/issue-tree/tree.json`（可配 `storePath`）。好处是可读、可备份、可放 NAS、换机带走；代价是自己实现原子写（临时文件 + rename）、跨进程锁（`.lock`，5 秒超时 → `store-busy`）和损坏回退（`.bak`）。
3. **同级顺序用浮点数，不是分数索引字符串。** 插入取两邻居中值、用尽精度后整组重编号；语义相同（只改被移动的那一条），实现与调试成本低得多。
4. **完成确认、回收站、无删除工具**按设计实现：Agent 只能到 `review`，删除只发生在面板，整枝进回收站 30 天。

---

## 1. 要解决的问题

`issues.md` 这类文件能工作，是因为它同时是四样东西：清单、分类、追溯记录、给 Agent 的交接单。它坏掉的地方只有一个：**分类是靠手写的 `##` 标题维持的**。加一个模块就要想「这归哪节」，条目多了以后只剩一个越来越长的平铺列表——这正是 `docs/` 已经用目录解决的问题，而待办还没有。

现有的 `dsh-global-todo` 把「清单」和「交接」做对了，但它的模型是**平的**：所有条目光秃秃排在一条时间线/工作区里，靠标签和分组勉强分区。给它加个 `parentId` 是不够的——树会带来一整套它没有的语义：移动、循环、顺序、父项完成度、整枝删除与恢复。

所以这个插件不是「加一层父子」，而是把**树**当成一等公民，并从树推出四件平铺清单做不到的事：

| 只有树能做 | 具体表现 |
|---|---|
| 分类可长 | `shadow-of-playstation / 推流 / 断线重连`，加模块不用改任何结构 |
| 完成度可算 | 父节点显示 `3/7`，不用自己数 |
| 整块可操作 | 移动一个模块连同子孙；删一个模块可整体撤销 |
| 语义可继承 | 项目根记录工作目录，新任务自动落进正确的树 |

**非目标：** 不做看板、不做多用户权限、不做文档库（正文仍归 `docs/`，节点只放指针）、不做 issue 依赖图（v2 再说）、不与 `issues.md` 双向同步（单向导入即可，双向同步是数据损坏的常见来源）。

---

## 2. 设计原则

1. **树管分类，标签管横切，视图管当下。** 层级不是唯一维度：`#推流` 这种标签要能跨枝筛选，一个「所有未完成叶子」的平铺视图要能替代 `issues.md` 的主列表。
2. **完成必须有主。** Agent 说「做完了」只是声明，落在 `review` 状态；人确认才变 `done`。父节点不会因为最后一个子节点关闭而自己变完成。
3. **破坏性操作可撤销。** 删除是整枝进回收站，30 天内可还原；移动、批量改状态都记活动轨迹。
4. **引用稳定。** 人用路径（`/pso/推流/断线重连`），程序用 id（`n_7f3a`），迁移用外部编号（`T-05`）。改标题只改路径，不改 id。
5. **权威数据只有一份。** 存在 DSH 的存储域里；导出文件（JSON / Markdown）是给人看和备份的**镜像**，不会被反写。

---

## 3. 数据模型

一个节点：

```jsonc
{
  "id": "n_7f3a9c",            // 稳定，创建后不变
  "parentId": null,             // null = 根（项目）
  "title": "shadow-of-playstation",
  "slug": "pso",                // 同级唯一，路径用；改标题时保持不变，除非手动改
  "body": "",                   // Markdown，≤ 20k；长文放 docs/ 用 links 指过去
  "status": "open",             // open | doing | blocked | review | done | cancelled
  "order": "a0V",               // 同级排序键（分数索引）
  "tags": ["项目"],
  "priority": "P2",             // P0..P3 或 null；人改过一次就锁为 source:human
  "dueAt": null,                // ISO 8601
  "links": [                    // 附件与关联
    { "kind": "file", "value": "D:\\github\\shadow-of-playstation\\docs\\design\\streaming.md" },
    { "kind": "url",  "value": "https://…" },
    { "kind": "node", "value": "n_2b81" }      // 指向另一节点
  ],
  "steps": [{ "text": "复现断线", "done": true }, { "text": "退避重连", "done": false }],
  "notes": [{ "at": "2026-11-28T10:00:00+08:00", "by": "agent", "text": "已定位到 FLV 写包阻塞" }],
  "review": { "pending": true, "by": "agent", "summary": "…", "at": "…" },
  "originDir": "D:\\github\\shadow-of-playstation",   // 只在根节点上有意义
  "sessionId": null,             // 交接后绑定
  "externalRef": "T-32",         // 迁移自 issues.md 的编号；唯一
  "createdAt": "…", "updatedAt": "…", "doneAt": null, "cancelledAt": null,
  "archived": false,
  "activity": [{ "at": "…", "by": "human", "kind": "moved", "detail": "…" }]   // 上限 50 条
}
```

存储域两张表：

- `nodes`：`id → node`（扁平存，`parentId` 建指针；子节点在内存里索引，不落盘重复）
- `trash`：`id → { deletedAt, by, rootId, nodes: Node[] }`（整枝快照，30 天 TTL）

**为什么扁平存而不是嵌套 JSON：** 移动一个子树 = 改一个字段；嵌套结构要递归找、整枝搬，且并发下容易与父节点状态不一致。读取时由 `parentId` 现算树，代价是 O(n)，一万节点以内无感。

**为什么不用 `children: []`：** 两个来源（父的 children、子的 parentId）会在移动/删除时打架。单一真相是 `parentId + order`。

---

## 4. 树语义（不变量）

这些跑在 `lib/tree.js` 里，纯函数、单独测试，Host 和导入器共用。

### 4.1 结构

- `parentId` 必须指向存在的节点，或为 `null`；不存在 → `node-not-found`。
- **无环**：`move(id, newParent)` 时，`newParent` 不能是 `id` 本身或其子孙 → `cycle`。检查用祖先链上溯（O(depth)），不递归整棵树。
- **深度**：默认不设上限（`maxDepth: 0`）。设了上限时只在 `add`/`move` 与导入时校验 → `depth-limit`。UI 不假设深度。
- **同级顺序**：`(parentId, order)` 唯一。新节点默认排在末尾。

### 4.2 顺序键

同级顺序是浮点数：新节点排在末尾 `last + 1`，插到两个邻居之间取中值，插到最前取 `first - 1`。两个邻居的间隔小于 `1e-6` 时整组重编号为 `1..n`，所以不会因为反复插入把精度耗尽。

- 为什么不用整数：整数插入要给邻居留空位，连续插入几十次就要整体重写。
- 为什么不用户设计稿里的分数索引字符串：语义一样（插入只改一条），但浮点数的边界情况少得多，重编号也好写。

### 4.3 状态与完成度

状态机：

| 从 | 到 | 谁可以 | 规则 |
|---|---|---|---|
| `open` | `doing` | 人 / Agent | 同一父节点下允许多个 `doing`（并行工作） |
| `open`/`doing` | `blocked` | 人 / Agent | 必填 `blockSummary`（等谁、等什么） |
| `open`/`doing`/`blocked` | `review` | Agent | Agent 声明完成；写 `review.pending` + `summary` |
| `review` | `done` | 人 | 确认完成，记 `doneAt`、清 `review` |
| `review` | `doing` | 人 | 退回，清 `review`，写一条 `reopened` 活动 |
| `done` | `open` | 人 / Agent | 重开；子孙状态不动 |
| 任意 | `cancelled` | 人 | 记 `cancelledAt`；可还原 |

**父节点完成**：要求整棵子树里没有 `open`/`doing`/`blocked`/`review`。否则 `has-open-children`，错误里带未完成子孙的路径与数量（最多列 5 条），不静默级联。
**最后一个子节点关闭时**：按 `autoCloseParents`（默认 `prompt`）在面板弹一句「都完成了，收掉父项？」；Agent 侧只把父项建议放进返回结果，不自行改。**永远不自动标完成**，因为「模块做完了」是人的判断。

**完成度**：`rollup(node)` = 叶子计数。`done/total`；`cancelled` 计入分母但不计入 done（显示 `3/7 · 1 取消`）。父节点行右侧显示，不写库。

### 4.4 删除与恢复

- `remove(id)` 默认**整枝**：把该节点及所有子孙打包进 `trash`（同一个 `rootId`），从 `nodes` 移除。
- 可选 `keepChildren`：只删当前节点，子节点上移一层（同 `/` 位置），用于「这层分类不要了」。
- 恢复：整枝原样写回（同 id、同 `order`、同 `createdAt`），若父节点已不存在则落到根。
- 永久删除只允许在回收站里操作；`trash` 保留 30 天（`trashRetentionDays`，0 = 永久）。
- **Agent 工具没有删除**。Agent 只能 `update` 状态到 `cancelled` 或 `archived`——删除是人的动作。

### 4.5 新建子节点时的父项

在 `done` / `cancelled` 父节点下新建：允许，但父节点自动回 `open`，并写一条 `reopened: new child` 活动。理由：允许「补一个漏掉的子任务」比报错更有用，且状态必须诚实。

---

## 5. 引用与寻址

三种写法都进同一个解析器 `resolveRef()`：

| 形式 | 例 | 用途 |
|---|---|---|
| id | `n_7f3a9c` | 稳定引用（链接、note、工具结果） |
| 路径 | `/pso/推流/断线重连`，或相对 `推流/断线重连` | 人读、Agent 用起来自然 |
| 外部编号 | `T-05`、`OQ-11` | 从 `issues.md` 迁来的历史编号 |

- 路径按 `slug` 逐级匹配，大小写与首尾斜杠不敏感；CJK 直接出现在路径里（`slug` 保留中文，空格转 `-`）。
- 歧义（同层 slug 冲突，理论上不会，但导入可能造成）→ `ambiguous-ref`，返回候选的 id + 完整路径，让调用方选。
- 找不到 → `node-not-found`，返回最接近的 3 条（编辑距离），避免 Agent 反复猜。

---

## 6. Agent 工具

六个工具，`issue_tree_` 前缀。刻意不做的：`remove`（破坏性）、`import`（人的动作）、`list_all`（会把上下文撑爆）。

| 工具 | 必填 | 可选 | 返回 |
|---|---|---|---|
| `issue_tree_browse` | — | `scope`（`workspace`\|`all`\|ref）、`depth`（1–4，默认 1）、`status[]`、`tags[]`、`query`、`limit`（默认 80） | 缩进大纲，每行含 id、路径、状态、`done/total`、截止；超限给 `truncated: true` + 收窄建议 |
| `issue_tree_get` | `ref` | `include`（`body`/`notes`/`steps`/`links`/`activity`/`children`，默认全给但有上限） | 单节点全文 + 直接子节点摘要 |
| `issue_tree_add` | `title` | `parent`、`body`、`status`、`tags`、`priority`、`dueAt`、`links`、`steps`、`externalRef` | `{ id, path, duplicateOf? }` |
| `issue_tree_update` | `ref` | 除结构外的任意字段（`parent`/`order` 只能走 `move`）、`ifUpdatedAt` | 新节点摘要 |
| `issue_tree_move` | `ref`、`parent` | `before`/`after`/`index` | 新路径（子孙路径随之改变，一并返回） |
| `issue_tree_done` | `ref` | `summary`、`artifacts[]`、`cascade: false` | 进入 `review` 或 `has-open-children` 错误 |
| `issue_tree_note` | `ref`、`text` | — | 追加后的 note 计数 |

`add` 的两个细节：

- **不给 `parent` 时**：解析当前会话的工作目录，找 `originDir` 相同的根节点；没有就**报错并给出创建根的建议**，不猜、不建。自动建根只发生在面板的「创建项目节点」入口。
- **重复检测**：同一父节点下，标题规范化（全半角、大小写、标点折叠）后完全相同 → 返回 `duplicateOf`，仍然创建但标记，由调用方决定是否合并。跨父节点不查重（同名模块在不同项目下是合法）。

`done` 的门槛：Agent 只能到 `review`；即使传 `cascade` 也不越过这个门。返回文案固定说清「已提交，等待确认」，避免模型对用户说「已完成」。

### 6.1 系统提示词引导

用 `ctx.systemPrompt.section()` 注入一段，原则是**写清什么时候不要记**，否则清单会被噪音淹没：

- 长任务（跨会话、跨多天、有明显阶段）开始时，先 `browse({ scope: 'workspace' })` 看有没有现成的根与模块，**有就复用，没有才 add**；
- 一轮里发现「要等对方回复」「下周才做」「答应过别人的事」→ 记到对应的模块节点，不新建项目根；
- **不要记**：本会话一步能做完的、已经做完的、纯讨论；
- 记完用一句话说明记到哪个路径，不复述正文；
- 报完成走 `issue_tree_done`，不说「已完成」。

`guidance: false` 可关闭（有人在会话里只想聊天）。

---

## 7. Host 侧实现

### 7.1 组成

```
dsh-issue-tree/
  package.json          dsh.bundle.patch + dsh.client
  cordis.patch.yml      插入一行 id: issue-tree
  index.js              apply(ctx, config) → 挂服务、工具、提示词
  lib/
    model.js            节点校验、状态机、字段上限
    tree.js             纯树操作：插入 / 移动 / 环检测 / rollup
    order.js            分数索引 between/after/重编号
    store.js            storageDomain 打开、trash、镜像导出
    service.js          IssueTreeService（TypertRemoteService）
    tools.js            六个工具
    prompt.js           系统提示词段落
    refs.js             resolveRef / 路径 / 外部编号
    markdown.js         导入解析、Markdown 导出
    dispatch.js         交接与 turn/end 观察
  client.js             面板（树 + 详情）
  locale/{en,zh}.json
  icon.svg
  docs/DETAIL.md        插件详情页
  test/                 纯函数 + store + 工具 schema
```

### 7.2 存储

权威数据是一个 JSON 文件：`~/.dsh/issue-tree/tree.json`，可用 `storePath` 指到任意绝对路径（仓库或 NAS）。文档结构是 `{ schema, seq, nodes: [], trash: [], updatedAt }`：

- 写入：`tree.json.tmp-<pid>-<time>` → 覆盖前把旧文件复制成 `tree.json.bak` → `rename` 覆盖。崩溃时最坏丢一次未提交的写。
- 并发：进程内用 promise 串行链；跨进程用 `tree.json.lock`（`wx` 独占创建，15 秒视为过期），5 秒拿不到 → `store-busy`。
- 损坏：JSON 解析失败先回退 `.bak`，仍失败 → `store-corrupt`，不静默清空。
- 版本：`schema` 不匹配直接报错；升级脚本放在 `lib/store.js`，升级前把整库导出到 `~/.dsh/issue-tree/backup-<version>.json`。

### 7.3 Host 与客户端的通道

三个路由注册在 `ctx.webServer`：

| 方法 | 路径 | 用途 |
|---|---|---|
| POST | `/api/issue-tree/rpc` | 所有读写：`{op, args}` → `{ok, value}` / `{ok:false, error:{code,message,details}}` |
| GET | `/api/issue-tree/health` | 存储位置、节点数、根数 |
| GET | `/api/issue-tree/export` | 导出的 Markdown（`?title=`） |

`op` 有：`snapshot`、`query`、`get`、`add`、`update`、`move`、`done`、`review`、`note`、`remove`、`restore`、`exportMarkdown`、`importPreview`、`importApply`。工具直接调同一个 `IssueTreeService`，不绕 HTTP。

围栏：请求必须带 `x-issue-tree-client: 1`（跨站表单带不了自定义头），且 `Origin`（若有）必须和 `Host` 同源；`OPTIONS` 一律 405，不给 CORS 预检放行。变更推送用面板 5 秒轮询 + 每次写后立即刷新，不做 SSE——数据量小，轮询更简单也更抗断线。


### 7.4 写路径

所有写入走 service 里的一个 `mutate()`：

1. 取内存索引快照 → 校验（结构、状态机、引用、乐观并发 `ifUpdatedAt`）
2. 逐条写 domain 表（`nodes` / `trash`），同一事务语义内完成
3. 更新内存索引、追加 `activity`（上限 50 条，超出从最旧丢）
4. `emitChanged()`；若配了镜像，排一次 debounce 导出

并发：单 Host 进程内串行；多个 Host 同时开同一 domain 由存储域的 backend 决定，插件不假设更强的一致性。UI 侧用 `ifUpdatedAt` 做乐观并发，冲突返回 `conflict` 并让面板重取。

---

## 8. 客户端面板

### 8.1 挂载点（已确认可用）

- **入口**：会话标题栏的 `conversation.session.header.utilities`（`id: 'issue-tree'`，`order: -15`，排在「…」溢出菜单左侧），只渲染一个 16px 的树图标按钮。
- **面板**：点图标在按钮下方展开一个 fixed 定位的悬浮卡片（宽 `min(720px, 100vw - 32px)`，高 `min(72vh, 640px)`），不在侧栏占位，也不注册 `main` 页面。
- **固定**：卡片工具条右侧有「固定」开关（`aria-pressed`），固定后点外部不关闭、`Esc` 仍可关；开关状态写进 `localStorage`，下次打开沿用。未固定时点外部或按 `Esc` 关闭。
- 撤销 toast 仍在 `shell.overlay` 之外由页面内渲染，文案走 `ctx.locale`。

> 为什么不是 `main` 页面：待办是「随时瞄一眼」的东西，进主视图会把当前对话挤走；悬浮卡片能在不离开会话的情况下看树、改状态。

### 8.2 布局

```
┌ 工具条 ─ 搜索 / 状态筛选 / 标签 / 全部|未完成 / 新建根 ──────────────┐
├ 树（左，可调宽） ─────────────┬ 详情（右） ────────────────────────┤
│ ▾ shadow-of-playstation  3/7 │ 推流 / 断线重连            [×]      │
│   ▾ 推流                 2/5 │ ● open  P1  截止 12-05  #推流       │
│     • 断线重连       ●  1/2  │ ── 描述 ─────────────────────────── │
│     • 自动降码率     ○       │ ── 步骤 1/2 ─────────────────────── │
│   ▸ 脚本录制            0/4  │ ── 关联文档 ─────────────────────── │
│ ▸ 其他项目              0/9  │ ── 进展 3 ─────────────────────────  │
└──────────────────────────────┴───────────────────────────────────┘
```

- **树行**：折叠箭头、状态点（`○` open / `◐` doing / `⊘` blocked / `◎` review / `●` done / `✕` cancelled）、标题、`done/total`、截止 chip、待确认徽标。缩进 14px/级；超过 5 级后不再加缩进，改在标题前显示 `⋯3` 并可悬停看完整路径，避免第 8 层把标题挤成竖排。
- **平铺视图**：工具条右侧一个「清单」开关，显示所有未完成叶子，按「逾期 → 今天 → 一周内 → 其余」分组。这是 `issues.md` 主列表的替代品——树负责归位，平铺负责今天。
- **详情**：就地编辑标题/正文/状态/优先级/截止/标签/步骤/链接；活动轨迹默认折叠；`⌘Z` 撤销 8 秒内的删除。
- **拖放**：拖动行到另一行上 = 变成子节点（放到行下部 1/3 = 同级 + 排序）。所有拖放都有键盘等价物（`m` 打开「移动到…」选择器，↑↓ 选目标，Enter 确认），否则可访问性为零。

### 8.3 键盘

`↑/↓` 行间移动 · `←/→` 折叠/展开 · `Enter` 打开详情 · `n` 新建子项 · `⇧N` 新建同级 · `e` 改名 · `Space` 完成（人直接 done） · `m` 移动 · `Delete` 删除（带撤销） · `/` 搜索 · `Esc` 关详情/清搜索。

### 8.4 空状态与首次使用

- 没有任何根：列出最近打开的 Workspace 目录，一键「作为项目节点创建」（写 `originDir`）。
- 空节点：一行「添加第一个子项」。
- 首次打开给一段 3 行说明：「树是分类，标签是横切，清单是今天」。

### 8.5 手机

单列 + 下钻：列表 → 点进节点 → 子节点列表 + 详情抽屉；面包屑吸顶，返回键回到上一层。44px 触摸目标；拖放不可用，改用「移动到…」。

### 8.6 视觉

只使用 `--dsw-alias-*` 主题令牌；间距、行高、筛选胶囊照抄 Plugin Manager / 任务页同类控件。不引 `dsh-client-ui-primitives`（会随版本变），控件用原生元素 + 同款样式。

---

## 9. 配置

| 键 | 默认 | 说明 |
|---|---|---|
| `storePath` | `~/.dsh/issue-tree/tree.json` | 存储文件；可指到仓库或 NAS |
| `trashRetentionDays` | `30` | 回收站保留天数；`0` = 永久 |
| `maxDepth` | `0` | 深度上限；`0` = 不限 |
| `toolGroups` | `all` | `all` / `core`（browse/get/add/update/note） / `none` |
| `guidance` | `true` | 是否注入系统提示词引导 |
| `mirrorPath` | `""` | 每次写入后刷新的 Markdown 镜像（只读，不回读） |

没有 `doneRetentionDays`：已完成节点永久保留（`issues.md` 的追溯需求），要清理就显式删除。改配置走 `cordis.patch.yml`，用户层 patch 在升级后保留。

---

## 10. 从 `issues.md` 导入

一次性的，`importPreview` → 人看计划 → `importApply`。

**解析规则**（`lib/markdown.js`）：

| 源 | 目标 |
|---|---|
| 无 | 根节点 `shadow-of-playstation`（`originDir` 取文件所在目录） |
| `## 任务 · 现在就能做` | 子节点「任务 · 现在就能做」 |
| `- [ ] \`T-01\` **标题**：正文…` | 叶子：`title`、`externalRef: T-01`、`body`、`status: open` |
| `- [x] \`T-21\` …` | `status: done`，`doneAt` 取不到就留空 |
| `## 待决问题` 下的 `OQ-xx` | 子节点「待决问题」下，`tags: ["oq"]`；`→ 已定：…` 写成 note 并置 done |
| `## 已定但不在上表里的架构决策` | **不导入**，预览里列为「应并入 `docs/architecture.md`」 |

- 幂等：`externalRef` 已存在则**更新**而不是新建（这点比 `dsh-global-todo` 的 Markdown 导入强——它的导入永远新建）。
- 预览返回：将创建 / 将更新 / 将跳过（及原因）/ 冲突（同 externalRef 但标题差异大）。
- 导入后 `issues.md` 留一份 `.bak` 在仓库外，然后从仓库删除或继续 gitignore；`sop-docs` 里「TODO 归 issues.md」那条要改成「TODO 归 issue tree，仓库内不留清单」。

---

## 11. 交接（P1，当前是手动版）

面板上的「交给新会话」把节点路径、正文和编号步骤拼成交接提示词，交给 `uiWorkspace.startSession`，新会话带着上下文开工。`issue_tree_done` 在交接提示词里被明确要求调用，所以 Agent 收尾时会把节点推到 `review`。

尚未实现的是**宿主侧观察者**：会话干净收尾（`turn/end: completed`）时自动把节点置 `review` 并附上最后一轮回复与改动文件。它需要先在交接时把新会话 id 绑到节点上，再在宿主侧订阅该会话的回合结束事件；P0/P1 不做，等手动交接用顺了再加。

---

## 12. 可观测性与错误

- `GET /health` 等价物：`issueTree.health()` 返回节点数、深度分布、上次写入、镜像状态、工具注册数。
- 错误码：`node-not-found` / `ambiguous-ref` / `cycle` / `depth-limit` / `has-open-children` / `conflict` / `invalid-status` / `invalid-order` / `trash-expired`。全部带 `reason` 与可读的中文兜底描述，面板和工具共用同一套。
- 写入失败不吞：面板显示行内错误 + 「重试」；工具返回结构化错误而不是抛字符串。

---

## 13. 测试与验收

| 层 | 内容 |
|---|---|
| 纯函数 | 分数索引（随机插入 10k 次后仍有序、键长有界）、移动/环检测、rollup、状态机、ref 解析（歧义/不存在/大小写）、markdown 解析（真实 `issues.md` 做夹具） |
| 存储 | 写入-重载一致、trash 往返、schema 升级、并发 `ifUpdatedAt` 冲突 |
| 工具 | 六个工具的 schema 用宿主自己的校验器过一遍；错误路径断言（父项有未完成子项、跨项目同名、超深） |
| UI | 390 / 601 / 1280 三档预览渲染；树 8 层缩进不溢出；键盘导航；拖放的键盘等价物 |
| 验收 | 把真 `issues.md` 导进去，能按项目/模块浏览，能在平铺视图里完成一条，Agent 能 `add` 一条并 `browse` 回来，删一个模块能整体还原 |

---

## 14. 风险

| 风险 | 影响 | 对策 |
|---|---|---|
| 存储域只支持单 Host 写入 | 多端同时开时后写覆盖 | P0 单端；P2 再评估「文件 + 补丁重放」模式，不要在 v1 假装支持 |
| 树深了以后 UI 难用 | 8 层以后标题被挤 | 缩进封顶 + 路径面包屑 + 「移动到…」键盘操作 + 平铺视图兜底 |
| Agent 造节点噪音 | 清单烂掉 | 引导写明「不要记什么」；同名去重；`add` 必须在已有根下；面板可批量归档 |
| typert 在第三方包里不可用 | 通道方案要改 | P0 第一件事验证；备选 `webServer` 路由 |
| 导入破坏历史编号 | 追溯断 | `externalRef` 唯一 + 幂等更新 + 导入预览 |
| 单文档变大 | 面板首屏慢 | 10k 节点前不做分片；列表按深度/分页截断，客户端虚拟滚动阈值 500 行 |

---

## 15. 分期

P0 与 P1 的核心已经落地（批量操作与交接除外）；剩余项见 README「还没做」。

**P0（可用）**：domain 存储、树模型与纯函数、六个工具、`main` 面板（树 + 详情 + 增删改移 + 键盘）、平铺清单、导入 `issues.md`、`sop-docs` 同步修改。

**P1（顺手）**：拖放、批量操作、撤销 toast、`review` 确认流、交接与 turn/end 观察、Markdown 镜像、手机档。

**P2（跨端）**：多机同步（文件 + 补丁重放，或共享存储后端）、跨项目总览、保存的视图、模板树（新建项目时一键生成 `模块/发布/质量` 骨架）、依赖关系。
