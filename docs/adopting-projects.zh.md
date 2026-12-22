# 接管已有工程

> [English](adopting-projects.md) | 简体中文

已有 EasyEDA Pro 工程可以通过受控导入进入声明式工作流。流程会提取声明式
设计源，在临时目录重新构建，并把结果与原始 `.eprj3` 工程做语义比较。检查、
提取和验证过程中不会修改原始工程。

## 两种源模式

| 模式 | 事实源 | 适用场景 |
| --- | --- | --- |
| 声明式 | `design.json` | 新建电路板，以及能够通过当前支持的 schema 完整重建的工程 |
| 原生 | `.eprj3` 文件夹工程 | 包含 `design.json` 无法表达特性的已有工程 |

当源工程的全部特性都能表达，并且重建结果与源工程语义等价时，导入流程会把
工程从原生模式切换到声明式模式。

## 检查与提取

```bash
just inspect-project path/to/MyBoard
just extract-design path/to/MyBoard
```

`just inspect-project` 不需要 EasyEDA Pro。它会把紧凑的工程模型写入
`build/import/<name>/project-model.json`，并把可读报告写入
`build/import/<name>/report.md`。报告会列出已恢复、推断得出和不支持的内容。

只有当工程没有不支持特性时，`just extract-design` 才会把草稿写入
`build/import/<name>/design.json`。如果某项特性无法表达，命令会失败，并保留
报告和工程模型供检查。

## 验证转换结果

```bash
just verify-import path/to/MyBoard
```

这个命令需要运行中的 EasyEDA Pro 客户端。它会在 Windows 临时目录重新构建
提取出的设计，运行官方构建门禁、`padcheck` 以及更严格的布局和 DRC 分数门槛，
然后按以下内容比较重建工程与源工程：

- 原理图页名、器件、LCSC 标识和引脚到网络的映射；
- 原理图位置、导线、电源符号和网络端口；
- 功能块标题、图框和成员关系；
- 板框尺寸和铜层数量；
- PCB 器件位置、铜线段和过孔。

结果写入 `build/import/<name>/parity-report.md` 和
`build/import/<name>/parity.json`。出现差异时流程会停止。

## 接管设计源

```bash
just adopt-design path/to/MyBoard
```

接管流程会先执行同样的验证。成功后，它会把当前的 `design.json` 以及匹配的
`hardware/<name>` 内容备份到 `build/import/<name>/backup/`，写入提取出的
`design.json`，再发布重建工程及其锁定文件。如果构建失败，会恢复上一版
`design.json`，原有工程和锁定文件保持不变。

接管完成后，先运行 `just check`，并在 Git 中复查新的设计源后再继续开发。

## 可恢复、可推断与会被拒绝的内容

| 类别 | 内容 |
| --- | --- |
| 已恢复 | 工程和页名、带 LCSC 编号的系统库器件、引脚网络、原理图位置、导线、电源符号、网络端口、功能块图框、PCB 器件位置、铜线、过孔、矩形板框和已启用铜层 |
| 推断 | 电源轨方向、功能块成员关系、转换为 NC 的未连接引脚、PCB 模式和 DRC 规则下限 |
| 标记为丢失 | `description`、`meta`、`expect`、极性和角色标记，以及自定义的原理图值或名称覆盖 |
| 会被拒绝 | 铺铜、填充、区域、底层器件、非矩形板框、圆弧和泪滴、盲埋孔、自定义原生规则、可复用 CBB 层次结构、面板、多个原理图或 PCB、没有 LCSC 元数据的自定义库器件，以及不支持的记录类型 |

被拒绝的特性不会静默丢弃或近似处理。使用这些特性的工程继续以 `.eprj3`
文件作为原生源。`just inspect-project` 仍然可以提供面向 agent 的只读模型。

导入器复用随仓库分发 skill 中的官方格式、网表、DRC 和 PCB preamble 模块，
不定义新的记录语法。离线自测包含在 `just check` 中，同时验证样例工程的投影
和对不支持铺铜记录的安全拒绝。

延伸阅读：[检查](checks.zh.md)、[设计工作流](design-workflow.zh.md)。
