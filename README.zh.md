# EasyEDA Agent Template

[English](README.md) | [简体中文](README.zh.md)

[![Offline CI](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml/badge.svg)](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml)

本仓库把电路定义保存在 `design.json` 中，使用随仓库分发的官方
`easyeda-eprj3-skill` 生成 Git friendly 的 `.eprj3` 文件夹工程，并通过 Bun
运行宿主侧 JavaScript。根目录的 `justfile` 提供离线校验、EasyEDA Pro
客户端检查、截图和打开工程等入口。

## 默认示例

生成的示例是一块已布线的 5 V LED 指示板：

- 2 针、2.54 mm 直插电源输入 `J1`
- 330 Ω、0603 限流电阻 `R1`
- 红色 0603 LED `D1`
- 双面板，板框 1150 × 500 mil（29.21 × 12.70 mm）
- 顶层 20 mil 铜线连接 `+5V`、`LED_A` 和 `GND`
- 原理图、PCB、官方库器件和网表均可在 EasyEDA Pro 中打开

| 原理图 | PCB |
| --- | --- |
| ![原理图](docs/images/schematic.png) | ![PCB](docs/images/pcb.png) |

## 包含的工作流

- `design.json` 定义电路、约束、布局和铜线。
- `hardware/example-led/` 保存生成的 `.eprj3` 工程。
- 官方 `easyeda-eprj3-skill` `2.2.13` 固定在 `vendor/` 中。
- 离线检查覆盖格式、设计意图、ERC、原理图版面、铜皮 DRC、网表和焊盘几何。
- EasyEDA Pro 命令覆盖客户端原理图 DRC、PCB DRC、网表导出、截图和交互打开。
- `scripts/easyeda-cli.js` 为 Windows 客户端转换 WSL 路径，构建脚本会把客户端
  工作复制到 Windows 可访问的磁盘。
- GitHub Actions 在托管 Ubuntu runner 上运行离线检查，并提供可选的手动工作流，
  供自托管 EasyEDA Pro runner 使用。

## 环境要求

- Bun `1.3+`（CI 固定为 `1.3.14`）
- `just` `1.59+`（CI 固定为 `1.59.0`）
- Git
- EasyEDA Pro 桌面客户端 `4.1.94+`（已在 `4.1.128` 上验证）

`just check` 不需要 EasyEDA Pro。`just build`、`just verify` 和
`just client-*` 需要运行中的桌面客户端，并能访问系统库。

当前配置已在 WSL + Windows EasyEDA Pro 环境验证。离线检查可在其他平台运行；
在原生 Linux、macOS 或 Windows 上执行客户端命令时，可能需要调整
`scripts/easyeda-cli.js` 的路径处理。

## 从模板开始

1. 在 GitHub 点击 `Use this template`，或直接克隆仓库。
2. 修改 [`design.json`](design.json) 中的 `name`、器件、坐标和走线。
3. 运行 `just geometry`，读取真实的符号引脚和封装焊盘坐标。
4. 运行 `just plan`，在写盘前检查声明和连通关系。
5. 运行 `just build`，通过 EasyEDA Pro 重新生成 `hardware/<design.name>`。
6. 运行 `just check`；桌面客户端可用时，再运行 `just client-check`。
7. 需要干净重建并执行全部检查时，运行 `just verify` 或 `just ci`。

修改 `design.json` 的 `name` 后，`hardware/<name>` 会自动切换。生成自己的工程
后，请删除 `hardware/example-led`。

## 常用命令

| 命令 | 作用 | 需要客户端 |
| --- | --- | --- |
| `just` / `just check` | 运行全部离线门禁；默认入口 | 否 |
| `just geometry` | 输出符号引脚、封装焊盘和绝对坐标 | 是 |
| `just plan` | 校验设计，不写入生成文件 | 是 |
| `just build` | 从 `design.json` 重建 `.eprj3` 并复制到仓库 | 是 |
| `just validate` | 检查格式、结构和引用完整性 | 否 |
| `just intent` | 检查极性、电阻范围和已声明的设计意图 | 否 |
| `just erc` | 结合 `design.json` 执行逐脚 ERC | 否 |
| `just lint` | 检查原理图版面与可读性 | 否 |
| `just drc` | 运行离线铜皮、间距、连通和板框 DRC | 否 |
| `just netcheck` | 逐脚比较原理图和 PCB 网表 | 否 |
| `just padcheck` | 检查焊盘、钻孔、阻焊和板边几何 | 否 |
| `just verify` | 在临时目录干净重建并执行全部门禁 | 是 |
| `just ci` | 对仓库工程执行 `verify` 和 `check` | 是 |
| `just client-doctor` | 检查桌面客户端版本和桥接状态 | 是 |
| `just client-check` | 运行原生原理图 DRC、PCB DRC 和网表导出 | 是 |
| `just client-screenshots` | 将原理图和 PCB PNG 写入 `build/screenshots` | 是 |
| `just open` | 在 EasyEDA Pro GUI 中打开生成工程 | 是 |

例如：

```bash
just check
just geometry | head
just build
just client-check
just ci
```

## 设计规则

- 只把 `design.json` 当作设计源。`.esch2`、`.epcb2` 和 `.eprj3` 都是生成物。
- 使用 `ic` 和 `lcsc` 声明系统库器件，让 EasyEDA Pro 解析真实的符号和封装。
- 用 `just build` 重建工程。不要在生成工程中同时进行 GUI 编辑。
- 原理图导线要结束在引脚连接点上。使用 `just geometry`，不要根据符号图估算位置。
- PCB 走线要结束在真实焊盘中心。差几个 mil 就可能留下断开的走线。
- `.eprj3`、`.esch2` 和 `.epcb2` 必须保持一行一条记录，并使用 LF 换行。
  Prettier 和普通 JSON 格式化器会破坏这种格式。
- 让 EasyEDA Pro 把原理图导入 PCB。纯离线预设生成可以得到逐脚一致的网表，
  但客户端仍可能显示 `Import Changes: Netlist Error`。本模板的库器件和导入
  流程避免了这条残留提示。
- 示例有意不铺地铜，所以离线 DRC 会把 `D006` 作为警告报告。更大的板应先在
  EasyEDA Pro 中规划并填充铺铜，再执行原生检查。

## 检查分层

```text
edit design.json
  └─ just plan / just geometry
       └─ just build              (official skill + EasyEDA Pro import)
            ├─ just check         (offline, fast, CI-safe)
            └─ just client-check  (native EasyEDA Pro DRC and netlist)
```

离线门禁可以运行在没有 GUI 的托管 Ubuntu runner 上。原生门禁需要桌面客户端、
用户会话和系统库。两层检查各有作用，离线 DRC 不能替代客户端 DRC、叠层检查或
制造规则。

## GitHub Actions

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) 在 `ubuntu-latest` 上安装
  固定版本的 Bun 和 `just`，然后运行 `just check`。
- [`.github/workflows/client-check.yml`](.github/workflows/client-check.yml) 仅在
  手动触发时运行，目标 runner 带有 `easyeda-pro` 标签。
- [`.github/dependabot.yml`](.github/dependabot.yml) 每周检查使用 SHA 固定的
  GitHub Actions 更新。

截至 2026-12-22，没有找到能在托管 runner 上可靠启动 EasyEDA Pro 桌面客户端的
官方 Marketplace Action。社区项目通常把离线 `.eprj3` 检查放在托管 runner，
把原生客户端检查放在本地或自托管 runner。本模板沿用这一分工。细节见
[英文说明](docs/github-actions.md)或[中文说明](docs/github-actions.zh.md)。

## 仓库结构

```text
.
├── design.json
├── justfile
├── AGENTS.md
├── scripts/
│   ├── build-project.js
│   ├── easyeda-cli.js
│   ├── stage-client-project.js
│   └── eda-pcb-drc.js
├── vendor/easyeda-eprj3-skill/
├── hardware/example-led/
├── .github/workflows/
└── docs/
```

`build/` 下的报告、导出网表、截图和临时目录属于本地产物，不会提交。`.mcp.json`
可能包含本地桥接令牌，默认也被忽略。

## 文档

| 主题 | English | 中文 |
| --- | --- | --- |
| 设计工作流 | [design-workflow.md](docs/design-workflow.md) | [design-workflow.zh.md](docs/design-workflow.zh.md) |
| GitHub Actions | [github-actions.md](docs/github-actions.md) | [github-actions.zh.md](docs/github-actions.zh.md) |
| Agent 规则 | [AGENTS.md](AGENTS.md) | 仅英文 |
| 官方检查 | [checks.md](vendor/easyeda-eprj3-skill/docs/checks.md) | 仅上游 |
| 客户端 CLI | [cli.md](vendor/easyeda-eprj3-skill/docs/cli.md) | 仅上游 |

## Git 与生成文件

- `.gitattributes` 让 EDA 源文件和项目脚本使用 LF 换行。
- `build/`、`.tmp/` 和 `vendor/easyeda-eprj3-skill/tmp/` 不进入 Git。
- `.mcp.json` 和本地客户端配置不进入 Git。
- 通过 `just build` 更新生成文件，不要同时编辑 `design.json` 和生成工程。

## 许可

随仓库分发的 `easyeda-eprj3-skill` 文件采用 MIT 许可，许可文本位于
[`vendor/easyeda-eprj3-skill/LICENSE`](vendor/easyeda-eprj3-skill/LICENSE)。
发布自己的设计或项目前，请在根目录补充许可证。
