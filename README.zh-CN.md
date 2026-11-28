[English](README.md) | 简体中文

# dsh-issue-tree

树形的全局待办 / 问题登记册，DeepSeek Harness（dsh）插件。

一个节点可以挂子节点，层级不限：`shadow-of-playstation / 推流 / 断线重连`。人和 Agent 读写同一棵树，Agent 说「做完」只进待确认，人点头才算完成。

**状态：设计阶段，尚未实现。** 设计文档见 [docs/DESIGN.md](docs/DESIGN.md)（英文版 [DESIGN.en.md](docs/DESIGN.en.md)）。

## 它和普通待办清单的区别

| | 平铺清单 | dsh-issue-tree |
|---|---|---|
| 分类 | 手写 `##` 标题维持 | 树，加模块不用改结构 |
| 完成度 | 自己数 | 父节点显示 `3/7`，现算不落库 |
| 整块操作 | 一条条来 | 移动 / 删除 / 还原整枝 |
| 完成归属 | Agent 改了就算 | Agent 只到 `review`，人确认才 `done` |
| 寻址 | 行号 | id / 路径 / 旧编号（`T-05`、`OQ-11`）三选一 |

## 计划

- **P0**：存储、树模型、六个 Agent 工具、主面板（树 + 详情 + 增删改移 + 键盘）、平铺清单、从 `issues.md` 导入
- **P1**：拖放、批量操作、撤销、完成确认流、交接给会话、Markdown 镜像、手机档
- **P2**：多机同步、跨项目总览、保存的视图、模板树、依赖关系

## 许可

MIT
