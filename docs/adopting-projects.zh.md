# 接管已有工程

> [English](adopting-projects.md) | 简体中文

已有 EasyEDA Pro 工程可以通过受控导入进入声明式工作流。流程会提取声明式
设计源，在 Windows 盘的 `build/.work` 中重新构建，并把重建结果与原始 `.eprj3`
工程比较。检查、提取和验证都不会修改源工程。

## 三种源模式

| 模式 | 事实源 | 适用场景 |
| --- | --- | --- |
| 声明式 | `design.json` | 新建电路板，以及使用系统库或内联器件重建的工程 |
| 带内嵌库的声明式 | 包含 `libraries` 的 `design.json` | 必须保留原始内嵌符号和封装几何的导入工程 |
| 原生 | `.eprj3` 文件夹工程 | 包含 `design.json` 无法表达特性的已有工程 |

只有当源工程的全部特性都能表达，并且重建工程同时通过项目模型等价校验和
设计投影等价校验时，导入流程才会把工程切换到声明式模式。

## 检查与提取

```bash
just inspect-project path/to/MyBoard
just extract-design path/to/MyBoard
```

`just inspect-project` 不需要 EasyEDA Pro。它会用官方格式校验器检查源工程，
读取工程和原理图文件，并写入：

- `build/import/<name>/project-model.json`，机读工程模型；
- `build/import/<name>/report.md`，按能力和问题代码分组的报告。

真实客户端保存的文件会为已删除对象保留空 body 记录。导入器会统计并忽略这些
墓碑记录，完整明细仍保存在 `project-model.json` 中。当导线保存的 `NET` 值为空
时，导入器会根据相连的电源符号、网络端口和具名引脚恢复网络名。仍然无法恢复
网络名的导线会阻止提取。

只有当不存在不支持特性时，`just extract-design` 才会写入
`build/import/<name>/design.json`。草稿在顶层 `libraries` 映射中保存内嵌符号和
封装文档；每个器件通过 `symbol` 和 `footprint` 字段引用这些条目，并保留可用的
`lcsc`、`manufacturerPart`、`value` 和显示名称。提取被阻止时，命令会删除旧草稿
并以非零状态退出。

## 验证转换结果

```bash
just verify-import path/to/MyBoard
```

这个命令需要 WSL Windows 盘宿主布局，以及 Windows 中运行并开启 CLI bridge 和
MCP 服务的 EasyEDA Pro。它会在同一 Windows 盘的 `build/.work` 中重建提取出的
设计，运行官方构建门禁、`padcheck` 以及更严格的布局和 DRC 分数门槛。构建封装会
把 `design.json.libraries` 提供给随仓库分发的构建脚本，恢复 LCSC、制造商和值
属性，并为没有 `ic` 器件的设计补跑客户端 `importChanges`。布局回放会恢复原始
位置，同时保留已有走线和过孔。

随后命令会在两个方向检查等价：

1. 源工程模型与重建工程模型必须一致。
2. 再次提取重建工程时，导入器比较的每个规范字段都必须与提取出的设计一致。

项目模型等价校验会比较页名、器件身份、引脚、内嵌库指纹、原理图位置、导线、
电源符号、网络端口、功能块图框、板框尺寸与层数、PCB 模式与规则、器件位置、
走线、过孔和电源方向。库指纹对文档头之后的符号和封装记录计算哈希，因此引脚
几何、焊盘几何和丝印图形都会一起核对。

结果写入 `build/import/<name>/parity.json` 和
`build/import/<name>/parity-report.md`。出现任何差异时流程都会停止。

## 接管设计源

```bash
just adopt-design path/to/MyBoard
```

接管流程会先执行同样的验证。成功后，它会把当前的 `design.json`，以及同名或
上一版 `hardware/<name>` 工程和锁定文件备份到
`build/import/<name>/backup/`。然后写入提取出的 `design.json`，原子发布重建工程
和锁定文件；如果工程名发生变化，会删除上一版生成工程。构建失败时会恢复上一版
`design.json`，原有工程和锁定文件保持不变。

备份和替换记录写入 `build/import/<name>/adoption.json`。接管完成后，先运行
`just check`、`just verify`、`just client-check` 和 `just review`，再继续开发。

## 可恢复、可推断与会被拒绝的内容

| 类别 | 内容 |
| --- | --- |
| 已恢复 | 工程和页名、内嵌符号与封装文档、系统库或自定义库器件、LCSC 和制造商元数据、值与显示名称、3D 模型元数据、引脚网络、原理图位置、导线、电源符号、网络端口、功能块图框、PCB 器件位置、走线、过孔、板框尺寸和已启用铜层 |
| 推断 | 电源轨方向、功能块成员关系、转换为 `NC` 的未连接引脚、PCB 模式、DRC 规则下限，以及根据连接关系推导的导线网络 |
| 标记为丢失 | `description`、`meta`、`expect`、极性和角色标记、`autoNC`、`multiUnitBase`、网络线宽和类别、图框选项、`pcb.review`、自定义原理图名称覆盖、电源符号和网络端口图形，以及名称、值、LCSC、制造商料号和 3D 模型之外的设备元数据 |
| 会被拒绝 | 铺铜、填充和区域；底层器件；非矩形板框或起点不在 `0,0` 的板框；盲孔或埋孔；自定义原生规则；可复用 CBB 层次结构；面板；仿真；多个板、原理图或 PCB；缺失的内嵌符号或封装文档；以及圆弧、泪滴、页级 PCB 文本、游离焊盘等不支持的记录类型 |

只要内嵌符号和封装文档完整，自定义库器件就可以导入。这类器件的 LCSC 元数据是
可选的，因为几何信息已经包含在内嵌文档中。新建设计仍应优先使用系统库器件
（`ic` + `lcsc`）。

被拒绝的特性不会被丢弃或近似处理。使用这些特性的工程继续以 `.eprj3` 文件作为
原生源，`just inspect-project` 仍会生成可读模型。未通过官方格式校验的工程也会
在提取前被拒绝。

## 已验证的外部输入

以下公开工程已在列出的提交上作为本地验收样例使用。它们不是仓库内附带的固定
测试数据，仓库也不为这些设计的制造可用性背书。

| 工程 | 来源 | 结果 |
| --- | --- | --- |
| `typec_555_breath_led` | [linxi27667/agent-eda-flow](https://github.com/linxi27667/agent-eda-flow/tree/a7cad6f85288a42f9f742947bf2d7c6166f50125/examples/case1-555-typec-breath-led/board_eprj3) | 10 个器件、没有走线；检查、提取、`verify-import` 和 `adopt-design` 通过。源板没有布线，因此原生 PCB DRC 仍会报告未连接焊盘。 |
| `blink` | [pwdh2026/boardsentinel](https://github.com/pwdh2026/boardsentinel/tree/e65390a4c3703037872322ee76a356c25af9bd30/tests/fixtures/blink-clean) | 3 个器件、9 段走线、2 个过孔；接管、`verify`、`client-check`、`review`、`plan`、`geometry` 和再次提取全部通过，包括原生 PCB DRC。 |
| `eprj3-example` | [easyeda/easyeda-eprj3-format](https://github.com/easyeda/easyeda-eprj3-format/tree/211ebee8cb269a7c7b05950e4f9f1d443b293859/example/eprj3-example) | 3 张原理图页、12 个器件、2 块铺铜、一个面板和仿真文档；检查通过，提取正确阻止了不支持的数据。 |

`just check` 内的离线自测覆盖当前仓库的工程：内嵌库保留、墓碑记录、导线网络
推断、不支持特性拒绝，以及离线 `.eprj3 -> design.json -> .eprj3 -> design.json`
往返。修改导入代码时，还需要用公开或本地工程运行 `just verify-import`。

延伸阅读：[检查](checks.zh.md)、[设计工作流](design-workflow.zh.md)。
