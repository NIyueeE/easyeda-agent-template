# 设计工作流说明

> [English](design-workflow.md) | 简体中文

EasyEDA Pro `.eprj3` 工程把源数据保存为一个目录，其中每个文件都按行记录文本。
下面的流程已在 EasyEDA Pro 4.1.128 上验证，重点是让生成过程可重复，并用检查
发现真实的连接错误。

`design.json` 是声明式设计源。`just build` 从它生成 `.eprj3` 文件夹工程，导入器
则把可表达的已有 `.eprj3` 工程转换回 `design.json`。

## 示例工程

仓库包含的 `example-env-sensor` 是一个 30 器件的环境传感器节点：

- 两张原理图页：`Power_USB` 和 `MCU_Sensor`
- USB-C 输入、5.1 kΩ CC 电阻、AMS1117-3.3 稳压器和去耦电容
- ESP32-C3-WROOM-02-N4，带原生 USB、UART 和 OLED 排针、复位/启动/用户按键
  以及状态 LED
- SHT31-DIS-B2.5kS I2C 温湿度传感器及上拉电阻
- 四层 PCB，板框 2600 × 1600 mil，包含 315 段铜线和 70 个过孔
- 细间距扇出使用 6 mil 最小线宽，铜间距为 10 mil

原理图、PCB、官方库器件和网表都可以在 EasyEDA Pro 中打开。

## 使用文件夹格式

`.eprj3` 格式为每类源数据提供了独立文件：

- `*.eprj3`：工程索引和元数据
- `sch/<schematic>/<page>.esch2`：原理图页和嵌入文档
- `pcb/<pcb>.epcb2`：PCB、封装和设备文档
- `*.ecfg` 和 `*.evar`：配置与装配变量

旧 `.eprj` 和 `.eprj2` 工程使用单文件 SQLite 数据库，在 Git 中很难审查。
新项目应使用 `.eprj3`。

每条记录占一行：

```text
{"type":"...","ticket":N,"id":"..."}||{...}|
```

Prettier 和普通 JSON 格式化器会破坏这种布局。请保持一行一条记录，并使用 LF
换行。

## 以 `design.json` 为设计源

可重复的工作流从一个声明式设计文件开始：

1. 在 `design.json` 中写入器件、网络、板框、原理图坐标、PCB 坐标和铜线。
2. 运行 `just geometry`，从官方库读取真实的符号引脚和封装焊盘。
3. 运行 `just plan`，在写入任何文件前检查声明、几何和连通关系。
4. 运行 `just build`，生成 `hardware/<design.name>` 及其源锁定文件。
5. 无客户端时运行 `just check` 执行离线门禁。EasyEDA Pro 运行时再运行
   `just client-check`；需要全部离线检查和一次干净重建时，运行 `just verify`。

这是 `design.json -> hardware/<design.name>` 的生成方向。构建会提供内嵌库、应用
设计中的布局和铜线数据，并走与新系统库工程相同的客户端导入路径。

不要在修改 `design.json` 的同时，在 GUI 中编辑生成工程。先确定哪一边是源。
如果 GUI 中的修改需要保留，就把它迁移回 `design.json` 后重新构建。

`just sync-check` 会校验覆盖 `design.json` 和生成工程全部文件的 SHA-256 锁定
文件。它包含在 `just check` 中，因此只要源码或生成文件发生改动而没有重建，
即使旧工程仍能通过自身的 ERC 和 DRC，这项检查也会失败。锁定文件保存在
`hardware/<design.name>.lock.json`。

可选的 `meta` 字段，例如 `function`、`input`、`mcu`、`layers`、`package` 和
`interfaces`，会用于生成官方工程报告。请保持 `meta.layers` 与 `board.layers`
一致，`just sync-check` 会检查这一对字段。

## 通过 Bun 运行项目脚本

全部自行维护的 JavaScript 文件都通过 Bun `1.5+` 运行。`just lint-js` 使用
`bunfig.toml` 中的严格分类和规则执行 `bun lint --max-warnings 0`。固定在
`vendor/` 中的上游快照不在检查范围内，`just check` 已包含这次 lint。

## 接管已有工程

该流程执行 `.eprj3 -> design.json` 的反方向转换。已有工程无需手写记录文件就能
进入声明式工作流；在临时重建结果与源工程语义一致之前，源工程保持不变。

1. 运行 `just inspect-project <project>` 校验源工程，并在
   `build/import/<name>/` 中写入语义模型和能力报告。导入器会保留内嵌符号和封装
   文档，忽略客户端留下的空墓碑记录，并在保存的 `NET` 值为空时，根据相连的
   电源符号、网络端口和具名引脚恢复导线网络名。
2. 全部特性都能表达时，运行 `just extract-design <project>` 写入 `design.json`
   草稿。导入器件通过 `design.json.libraries` 引用内嵌文档。
3. 运行 `just verify-import <project>`，通过 EasyEDA Pro 重建草稿并比较源工程
   模型和重建模型。检查还会再次提取重建工程，将其设计投影与草稿比较，覆盖位置、
   导线、网络、功能块、库、铜线、过孔和板级结构。
4. 运行 `just adopt-design <project>`，备份当前源工程和生成工程，写入
   `design.json`，再发布对应的生成工程和锁定文件。

包含铺铜、底层器件、非矩形板框、自定义原生规则或其他不支持特性的工程，继续
把 `.eprj3` 作为原生源。详见[接管已有工程](adopting-projects.zh.md)。

## 通过官方库解析器件

示例使用官方系统库器件：

| 器件 | LCSC |
| --- | --- |
| `J1` USB-C 母座，`TYPE-C-USB-5-s` | `C9900006502` |
| `U1` AMS1117-3.3 稳压器 | `C6186` |
| `U2` ESP32-C3-WROOM-02-N4 模组 | `C2934560` |
| `U3` SHT31-DIS-B2.5kS 传感器 | `C80862` |
| `H1`、`H2` 4 针 2.54 mm 排针 | `C124378` |

对于系统库器件，构建通过 EasyEDA Pro CLI 解析每个 `ic` 器件、放置官方符号，
并运行客户端的 `importChanges` 操作来创建 PCB 封装和焊盘网络，然后应用
`design.json` 中的坐标和走线。

在 `design.json` 中通过 `ic` 和 `lcsc` 字段声明系统库器件，让 EasyEDA Pro 解析
真实的符号和封装。

导入器件或自定义器件会把完整的 `symbolDoc` 和 `footprintDoc` 记录保存在
`design.json.libraries` 中。`scripts/lib/project-build.js` 会把这些记录提供给
官方构建脚本。设计中没有 `ic` 器件时，封装会在离线输出之后补跑同样的客户端
`importChanges`，恢复设计中的位置，并保留已有走线和过孔。这样可以避免只写入
离线预设文件时残留的 `Import Changes: Netlist Error` 提示。

## 从几何 API 获取坐标

- 原理图导线必须结束在引脚连接点上。导线穿过引脚中段不会建立连接。
- PCB 走线必须结束在真实焊盘中心。相差几个 mil 就可能留下悬空走线。
- `just geometry` 会报告引脚绝对坐标、封装焊盘坐标、旋转和尺寸。
- 电源和地 flag 需要一段短导线，或者落在导线端点上。flag 没有连接时，ERC
  会把对应电源网络报告为缺少 flag。

## 使用固定的 WSL 宿主布局

支持的 EDA 宿主固定如下：

- 把仓库放在 Windows 本地盘，例如 `C:\work\easyeda-agent-template`，再从 WSL
  通过 `/mnt/c/work/easyeda-agent-template` 打开。
- 在 Windows 中运行 EasyEDA Pro `4.1.94+`，并开启本地 CLI bridge 和 MCP 服务。
  `just` 目标通过 CLI bridge 操作同一个客户端，代理会话通过 MCP 服务操作它。
- 在 WSL 中运行 Bun `1.5+` 和 `just`。仓库不在 `/mnt/<盘符>/` 下时，客户端命令
  会直接失败。

路径桥只接受 Windows 盘路径：

- `/mnt/<盘符>/...` 路径在传给 Windows 客户端前转换为 `C:\...`。
- UNC 形式的 WSL 路径会被拒绝，EasyEDA Pro 不会收到指向 EDA 文件的
  `\\wsl.localhost\...` 路径。
- 客户端构建、客户端检查副本以及 `plan`/`geometry` 临时文件都保存在同一 Windows
  盘的 `build/.work`，所有 EDA 文件都留在 Windows 工作区内。
- 构建会先写入 `build/.work`，执行官方构建门禁和 `padcheck`，写入源锁定文件，
  全部通过后一起替换 `hardware/<design.name>` 及其锁定文件。发布后的文件权限
  统一为 `0644`，避免 WSL 产生可执行位变化。
- 项目宿主脚本通过 WSL 中的 Bun 运行。

## 了解离线检查的覆盖范围

离线门禁适合 CI 和快速迭代，检查内容包括：

- Bun 严格 JavaScript lint 规则和中英文文档对齐；
- 格式、结构和引用；
- `design.json` 与生成工程之间的 SHA-256 源锁定文件；
- 已声明的设计意图和极性；
- 原理图 ERC 和版面；
- 原理图与 PCB 网表；
- 铜线连通、间距、板边、钻孔和真实焊盘多边形；
- 离线 `.eprj3 -> design.json -> .eprj3 -> design.json` 导入往返。

仍需要在原生环境中检查：

- EasyEDA Pro 客户端 DRC；
- 客户端工程中保存的原生安全间距、过孔和走线规则集；
- 叠层、阻抗和差分约束；
- 实际铺铜填充、孤岛和回流路径；
- 3D 装配、丝印和生产资料；
- Gerber、BOM 和坐标文件。

样例把 `GND` 作为第 4 层的走线树连接，没有铺设地铜，因此离线 DRC 会报告一个
`D006` 警告，错误数为零。只有在 EasyEDA Pro 生成并验证填充后，才应添加地铜。

## 不把生成数据和密钥提交到 Git

- `.mcp.json` 可能包含本地 MCP 或桥接 bearer token，请保持忽略。
- 不要提交 `build/`、临时 staging 目录或 `*.tmp`。
- EDA 源文件使用 LF 换行，并在 `.gitattributes` 中声明。
- 发布自己的设计前先选择根目录许可证。第三方 skill 的 MIT 许可仍保存在
  `vendor/` 中。
