简体中文 | [English](README_en.md)

# dsh-issue-tree

树形的跨会话待办登记册，DeepSeek Harness（dsh）插件。

分类可以任意嵌套（`atlas-desk / 同步 / 合并`），待办是叶子；人和 Agent 读写同一棵树。完成度从叶子算出来，分类到 100% 就按已完成显示。

**状态：** 已实现并在跑；`engines.dsh` 对所有 `>=0.2.0-rc.1` 的版本开放（无上限，含 0.4.0 预发布）；在 `0.2.2-rc.5` 上实测过。设计文档：[中文](docs/DESIGN_zh.md) · [English](docs/DESIGN_en.md)。

## 怎么用

![待办树面板：选中一个待办，右侧是它的详情、关联的会话和运行按钮](docs/screenshots/panel-v2.png)

1. 点会话标题栏「…」左侧的树图标打开面板。
2. 分类的详情底部有 **＋ 新建分类** 和 **＋ 新建待办**；待办没有这两个按钮。
3. 点待办的状态点即可完成，父分类的百分比随之变化。
4. 开「多选」后行首出现复选框，可以批量 **标为完成** / **删除** / **删除已完成**。
5. 眼睛图标隐藏已完成项；图钉让面板在你点别处时不关闭。
6. 在详情里把待办关联到当前会话，右侧的 ▶ 会让那个会话开始处理这个待办。

多选模式下每行都有复选框，上方出现批量栏：

![多选模式：每行一个复选框，批量栏里有标为完成、删除、删除已完成](docs/screenshots/panel-select-v2.png)

> 两张图是用 [`tools/mock/panel.html`](tools/mock/panel.html) 渲染的 mock 预览，不是实时截图。


## 关联会话并运行

把待办关联到 DSH 会话后，详情里的 ▶ 会把这个待办发进那个会话，Agent 直接开始处理：

![关联会话与运行](docs/screenshots/session-link-v2.png)

- 「会话」一栏：chip 显示关联的 session，右上角 × 解除，🔗 重新关联。
- 分类关联会**递归**应用到所有子项；重复关联直接覆盖旧会话。
- 目标会话没打开时，宿主会在后台 `resume` 它再投递，全程不需要手动打开。
- 链接图标与 ▶ 之间还有一个 🔍：把「分析这个待办」发进关联会话，只做可行性、拆分步骤、风险和优先级分析，不改文件。
- Agent 侧也可以用 `issue_tree_link_session` 建立同样的关联。

## 功能

- **只有两种状态**：未完成 / 已完成。分类还有未完成子项时不能标完成，所以不会出现「父项完成、子项没做」；分类的状态点只读，按子项完成度显示。
- **完成百分比**：每行按叶子计算；到 100% 时服务端自动把状态切成已完成，重开任一子项会自动把祖先链重新打开。
- **优先级 P0–P2**：待办显示自己的值，没有就继承最近祖先，再没有则 `P0`，可在详情下拉里设置；分类只显示自己设的值（没设就是 `N/A`），面板只读。
- **拖放**：拖到某一行变成它的子项，拖到空白处移到顶层。
- **批量操作**（多选模式）：标完成、删除、删除全部已完成（自底向上，仍挂着未完成子项的父项保留）。
- **会话关联**：把待办（或整个分类）关联到 DSH 会话，分类会递归关联所有子项；叶子详情里的 ▶ 会把这个待办发到关联会话里开始处理。
- **删除要确认**且不可恢复；Agent 工具没有删除能力。
- **八个 Agent 工具**：`issue_tree_browse`、`issue_tree_get`、`issue_tree_add`、`issue_tree_add_many`（批量，可在同批内指定父节点）、`issue_tree_update`、`issue_tree_move`、`issue_tree_done`、`issue_tree_note`。
- **文档自动成树**：把文档交给 Agent 让它生成 issue tree，一次 `issue_tree_add_many` 就能建出完整的分类/待办层级。
- **Markdown 导出**：`GET /api/issue-tree/export`，另可配 `mirrorPath` 每次写入刷新一份只读镜像。
- **文案跟随 DSH 语言设置**（内置中英），面板适配窄屏。

## 安装

从 npm 安装（当前版本 `0.2.3`；不写版本号默认取 `latest`）：

```sh
dsh plugin --profile <profile> add dsh-issue-tree@0.2.3
```

或从 GitHub 仓库安装：

```sh
dsh plugin --profile <profile> add github:kikokikoTHU/dsh-issue-tree
```

也可以直接用 release 里的 tarball：

```sh
dsh plugin --profile <profile> add https://github.com/kikokikoTHU/dsh-issue-tree/releases/download/v0.2.3/dsh-issue-tree-0.2.3.tgz
```

本地开发时把 `add` 后面换成仓库目录即可。

装完重启宿主、刷新页面。数据在 `~/.dsh/issue-tree/tree.json`；要放别处就在 `cordis.patch.yml` 里配 `storePath`。

## 配置

| 键 | 默认 | 说明 |
|---|---|---|
| `storePath` | `~/.dsh/issue-tree/tree.json` | 存储文件 |
| `mirrorPath` | `""` | 每次写入后刷新的 Markdown 镜像（只读） |
| `maxDepth` | `0` | 深度上限；`0` = 不限 |
| `toolGroups` | `all` | `all` / `core` / `none` |
| `guidance` | `true` | 是否注入系统提示词引导 |

## 把文档变成树

插件没有导入器界面。把一份文档（Markdown 清单、会议记录、backlog 都行）交给 Agent，让它把文档转换成 issue tree：它会读文档并调用 `issue_tree_add_many`，用 `externalRef` 保留原编号、用 `kind: "group"` 标出分类。真正属于「已定决策」的内容归 `docs/`，不要进树。

## 还没做

多端同步、跨项目总览、保存的视图、模板树、依赖关系。

## 许可

MIT
