[English](README.md) | 简体中文

# dsh-issue-tree

树形的跨会话待办与问题登记册，DeepSeek Harness（dsh）插件。

一个节点可以挂子节点，层级不限：`shadow-of-playstation / 推流 / 断线重连`。人和 Agent 读写同一棵树，Agent 说「做完」只进待确认，人点头才算完成。

**状态：P0/P1 核心已实现并在跑**，宿主 `0.2.2-rc.5`（desktop profile）。设计文档：[中文](docs/DESIGN.md) · [English](docs/DESIGN.en.md)。

## 现在能用的

- **标题栏入口 + 悬浮窗**：会话标题栏「…」左侧一个树图标，点开是浮在会话上的卡片（左树右详情），可固定住不被点外部关掉；标题、正文、状态、优先级、截止、标签、步骤、链接都能就地编辑，能记进展。
- **平铺清单**：所有未完成叶子，按「逾期 → 今天 → 一周内 → 以后」分组——它就是 `issues.md` 那张主列表的替代品。
- **完成确认**：Agent 只能把节点推到「待确认」，人确认才变「已完成」；子项没关完，父项关不掉。
- **撤销代替回收站**：最近 10 个操作（删除、移动、编辑、改状态、新建）可以逐条回退，工具条按钮、`Ctrl+Z` 或「历史」对话框都行；删掉的一枝会整枝还原。
- **拖放**：拖到某一行上变成它的子项，拖到空白处移到顶层；另有键盘可用的「移动到…」对话框。
- **批量选择**：勾几行，一起标完成、加标签、归档或删除。
- **交接**：一个按钮把节点（路径、正文、编号步骤）拼成交接提示词，开一个新会话继续干。
- **Markdown 镜像**：配 `mirrorPath`，每次写入后刷新一份可读的 `issues.md` 形状副本。
- **八个 Agent 工具**：`issue_tree_browse`、`issue_tree_get`、`issue_tree_add`、`issue_tree_add_many`（批量，单次最多 200 条，`parentRef` 可以指向同批创建的条目）、`issue_tree_update`、`issue_tree_move`、`issue_tree_done`、`issue_tree_note`。
- **Markdown 导出**：`GET /api/issue-tree/export`；`GET /api/issue-tree/health` 看存储状态。不提供导入——树是唯一真相，Markdown 只出不进。

## 用 Agent 重建旧清单

插件没有导入器，这是有意的：旧 `issues.md` 由 Agent 用同一套工具重建。

1. Agent 用自己的读文件工具读原文；
2. 先建项目根，再按 `##` 建模块节点，最后逐条建任务，旧编号填进 `externalRef`（`T-01`、`OQ-05`）。一次 `issue_tree_add_many` 就能带上整批：`ref` 是批内临时名，`parentRef` 让一条挂在另一条下面；
3. 已完成项用 `status: "done"` 建；待决问题打 `tags: ["oq"]`，结论写进正文；
4. 真正属于「已定架构决策」的内容归 `docs/`，不要进树。

本工作区的 Shadow of PlayStation 树就是这么建的（53 个节点）。有了 `add_many`，同样的重建是一两次调用，而不是四轮 `add`。

## 安装

```sh
dsh plugin --profile <profile> add D:/github/dsh-issue-tree
```

装完重启宿主、刷新页面。数据在 `~/.dsh/issue-tree/tree.json`；要放别处就在 `cordis.patch.yml` 里配 `storePath`。

## 开发

没有构建步骤：宿主机半区是纯 ESM，客户端是单个浏览器模块。

```sh
npm test        # node --test：纯函数、存储、service、路由、工具
```

本地安装是把文件复制进 profile，所以改完宿主或客户端文件后要重装 bundle（或把文件同步进 profile 包）再看面板。

## 还没做

多端同步（P2）、保存的视图、模板树、依赖关系，以及「交给会话后干净收尾就自动把节点置待确认」的 turn/end 观察者。

## 许可

MIT
