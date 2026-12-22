# easyeda-agent-template

> 一个 EasyEDA Pro 硬件模板：以声明式设计文件为源，提供受控导入与官方检查，可重复生成 `.eprj3` 工程，并附带一个 30 器件样例板。

[![Offline CI](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml/badge.svg)](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml)

[English](README.md) | [简体中文](README.zh.md)

本模板把电路定义保存在 `design.json` 中，使用随仓库分发的官方
`easyeda-eprj3-skill` 生成适合 Git 管理的 `.eprj3` 文件夹工程，并通过 Bun
运行项目 JavaScript。根目录的 `justfile` 统一提供校验、脚本 lint、评审报告、
客户端检查和打开工程等入口。

支持的 EDA 宿主固定为“Windows 本地仓库 + WSL 操作”。Windows 运行启动了 CLI
bridge 和 MCP 服务的 EasyEDA Pro；WSL 提供 Bun 并驱动全部项目命令。

已有 `.eprj3` 工程可以通过受控导入进入声明式工作流。导入器会保留内嵌的符号和
封装文档，重新构建工程，并在项目模型和设计投影都通过等价校验后才允许接管。

仓库附带的 `example-env-sensor` 是一块由 USB-C 供电的 ESP32-C3 电路板，包含
两张原理图页、四层 PCB、AMS1117-3.3 稳压器、SHT31 I2C 传感器、原生 USB、
复位/启动/用户按键、状态 LED，以及 UART 和 OLED 排针。

| 电源与 USB 原理图 | MCU 与传感器原理图 |
| --- | --- |
| ![电源与 USB 原理图](docs/images/schematic-power.png) | ![MCU 与传感器原理图](docs/images/schematic-mcu.png) |

![Env Sensor PCB](docs/images/pcb.png)

## 功能

- `design.json` 定义电路、约束、布局和铜线，生成文件位于
  `hardware/<design.name>/`。导入工程或自定义器件使用
  `design.json.libraries` 中的 `symbolDoc` 和 `footprintDoc`。
- 样例工程包含 30 个器件、两张原理图页、315 段铜线、70 个过孔和一块
  2600 × 1600 mil 的四层板。
- 官方 `easyeda-eprj3-skill` `2.2.13` 固定在 `vendor/` 中。
- Bun 内置 linter 检查仓库内全部自行维护的 JavaScript 文件，不允许任何警告。
  `just check` 通过 `just lint-js` 运行它。
- 离线门禁覆盖格式、设计源与生成工程的锁定完整性、设计意图、ERC、原理图版面、
  铜皮 DRC、网表、焊盘几何和导入往返检查。
- EasyEDA Pro 命令覆盖原生原理图 DRC、PCB DRC、网表导出、干净重建校验
  和交互打开。
- 已有 `.eprj3` 工程可以生成语义模型；在全部特性都可表达时，经过重建语义
  检查后提取并接管为 `design.json`。导入器会忽略客户端留下的空墓碑记录，
  在导线 `NET` 值为空时根据连接关系恢复网络名；不支持的特性会阻止导入，
  不会被静默丢弃。
- `just review` 会把官方工程报告和独立网表审计包写入 `build/`。客户端构建只有
  在全部构建检查通过后，才会替换现有生成工程及其锁定文件。
- 托管 Ubuntu CI 运行离线门禁并上传评审产物。另有一条手动工作流，在自托管
  runner 上执行原生客户端检查、干净重建和评审产物生成。
- `just hooks-install` 可以启用本地离线 pre-commit hook。
- 项目 JavaScript 通过 Bun 运行，`justfile` 是统一入口。

## 环境要求

- 仓库位于 Windows 本地盘，并从 WSL 通过 `/mnt/<盘符>/...` 访问，例如
  `C:\work\easyeda-agent-template` 和 `/mnt/c/work/easyeda-agent-template`
- WSL 中安装 Bun `1.5+`（CI 固定为 `1.5.0`）
- `just` `1.59+`（CI 固定为 `1.59.0`）
- Git
- 原生检查需要 Windows 中运行的 EasyEDA Pro `4.1.94+`，并开启本地 CLI bridge
  和 MCP 服务（已在 `4.1.128` 上验证）

## 快速开始

1. 在 GitHub 选择 `Use this template`，或把仓库克隆到 `C:\work\easyeda-agent-template`
   这样的 Windows 本地目录，再从 WSL 打开 `/mnt/c/work/easyeda-agent-template`。
2. 运行 `just hooks-install`，启用离线 pre-commit 检查。
3. 修改 `design.json` 中的 `name`、器件、网络、板框、坐标和走线。
4. 运行 `just geometry`，读取真实的符号引脚和封装焊盘。
5. 运行 `just plan`，再运行 `just build`，重新生成 `hardware/<design.name>`。
6. 运行 `just check`。EasyEDA Pro 运行时，再运行 `just client-check`；需要全部
   离线检查和一次干净重建时，运行 `just verify`。

```bash
just hooks-install
just lint-js
just geometry
just plan
just build
just check
just review
just client-check
just verify
```

`just check` 不需要桌面客户端，覆盖脚本 lint、文档、全部离线 EasyEDA 门禁和
导入往返自测；它也可以在托管 Linux CI 中运行。

`geometry`、`plan`、`build`、`verify`、`client-*`、`open`、`verify-import` 和
`adopt-design` recipe 要求上述固定 WSL 宿主布局。仓库不在 `/mnt/<盘符>/` 下时，
这些命令会直接失败；随后由 `just client-doctor` 检查 Windows 可执行文件和本地
bridge。客户端暂存始终位于同一 Windows 盘的 `build/.work`。没有 `ic` 器件的
构建会在离线输出之后补一次客户端 `importChanges`，再恢复原始布局并保留已有
走线和过孔。

要把已有 EasyEDA 工程接入这套流程，可以先运行
`just inspect-project <path>`，再按照[接管指南](docs/adopting-projects.zh.md)
继续。

## 设计规则

- 在声明式模式下，把 `design.json` 当作设计源。`.esch2`、`.epcb2` 和
  `.eprj3` 都是生成物。新建电路板优先使用 `ic` + `lcsc`，由 EasyEDA Pro
  解析官方库器件。导入工程则把内嵌的 `symbolDoc` 和 `footprintDoc` 保存在
  `design.json.libraries` 中；只按 LCSC 重新解析可能在系统库更新后改变引脚
  几何。
- 原理图导线要结束在精确的引脚连接点上，PCB 走线要结束在真实焊盘中心。
  `just geometry` 可以报告这两类坐标。
- 修改 `design.json` 后运行 `just sync-check`。它会校验覆盖 `design.json`
  和生成工程全部文件的 SHA-256 锁定文件。`just build` 会在构建成功后更新
  锁定文件，`just check` 已经包含这项检查。
- 把仓库保留在 Windows 盘，不要把客户端暂存移回 `AppData\Local\Temp`。
  `build/.work` 提供同样的失败回滚边界，同时避免跨文件系统复制。
- `.eprj3`、`.esch2` 和 `.epcb2` 必须保持一行一条记录，并使用 LF 换行。
  Prettier 和普通 JSON 格式化器会破坏这种布局。
- 让 EasyEDA Pro 把原理图导入 PCB。系统库构建会为 `ic` 器件执行导入；没有
  `ic` 器件的离线生成构建也会补跑同一步。即使网表一致，跳过导入仍可能在原生
  DRC 中留下 `Import Changes: Netlist Error`。
- `just drc` 会把 `design.json` 传给官方 DRC，使用声明的线宽、间距和 NC 引脚，
  不采用工具的默认回退值。
- 样例把 `GND` 作为第 4 层的走线树连接，未铺设铜皮，因此离线 DRC 会报告一个
  `D006` 警告。在把这块板视为可生产设计前，需要补充并验证地铜。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/using-this-template.zh.md](docs/using-this-template.zh.md) | 改名清单、首次构建、日常修改 |
| [docs/checks.zh.md](docs/checks.zh.md) | 离线门禁、原生客户端检查、CI 边界 |
| [docs/adopting-projects.zh.md](docs/adopting-projects.zh.md) | 检查、提取、验证并接管已有 `.eprj3` 工程 |
| [docs/design-workflow.zh.md](docs/design-workflow.zh.md) | 设计源、官方库器件、坐标、WSL 桥接 |
| [docs/github-actions.zh.md](docs/github-actions.zh.md) | 托管 CI、自托管 runner、可用 Action |
| [docs/structure.zh.md](docs/structure.zh.md) | 每个文件和目录的用途 |
| [AGENTS.md](AGENTS.md) | AI 编码代理的仓库规则（仅英文） |
| [官方检查](vendor/easyeda-eprj3-skill/docs/checks.md) | 随仓库分发 skill 的上游参考 |
| [客户端 CLI](vendor/easyeda-eprj3-skill/docs/cli.md) | 上游 EasyEDA Pro CLI 和 API 指南 |

`docs/` 下每个页面都有对应的 `*.zh.md` 简体中文版本，`README.zh.md` 与本文件
保持同步。`AGENTS.md` 和随仓库分发的上游文档只提供英文。

## 许可

随仓库分发的 `easyeda-eprj3-skill` 采用 MIT 许可，见
[`vendor/easyeda-eprj3-skill/LICENSE`](vendor/easyeda-eprj3-skill/LICENSE)。
发布自己的设计或项目前，请在根目录补充许可证。
