# EasyEDA Agent Template

[![Offline CI](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml/badge.svg)](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml)

一个面向 AI Agent 与硬件工程师协作的 EasyEDA Pro / 嘉立创 EDA 专业版项目模板。
它以 `design.json` 为唯一设计源，使用官方 `easyeda-eprj3-skill` 生成 Git friendly
的 `.eprj3` 文件夹工程，并通过 `justfile` + Bun 统一本地检查、客户端复核和 CI。

默认示例是一块完整布线的 5 V LED 指示板：

- 2 针 2.54 mm 直插电源输入 `J1`
- 330 Ω 0603 限流电阻 `R1`
- 红色 0603 LED `D1`
- 双面板，1150 × 500 mil（29.21 × 12.70 mm）
- 顶层 20 mil 铜线完成 `+5V`、`LED_A`、`GND` 三个网络
- 原理图、PCB、官方系统库器件和网表均已生成并可打开

## 模板示例预览

| 原理图 | PCB |
| --- | --- |
| ![原理图](docs/images/schematic.png) | ![PCB](docs/images/pcb.png) |

## 特性

- `.eprj3` 文件夹格式：JSON / 纯文本逐行记录，适合 Git diff、代码审查和自动化
- 单一设计源：`design.json` 描述电路、约束、布局和走线
- 官方工具链：固定并随仓库分发 `easyeda-eprj3-skill` `2.2.13`
- 全 JS 使用 Bun：宿主侧所有 JavaScript 均由 Bun 启动
- 顶级入口统一：`justfile` 暴露构建、校验、客户端复核、截图和打开工程
- 分层检查：免客户端的离线门禁用于 CI；原生原理图/PCB DRC 用于本地 sign-off
- WSL 路径桥接：自动把 `/mnt/c/...` 转成 Windows CLI 可读路径
- GitHub Actions：托管 runner 跑离线 CI，自托管 runner 可选跑原生客户端检查

## 环境要求

- Bun `1.3+`（CI 固定为 `1.3.14`）
- `just` `1.59+`（CI 固定为 `1.59.0`）
- Git
- EasyEDA Pro 桌面客户端 `4.1.94+`（当前验证版本 `4.1.128`）

`just check` 不需要桌面客户端。`just build`、`just verify` 和
`just client-*` 需要正在运行的 EasyEDA Pro 客户端，以及可用的系统库。

当前模板在 **WSL + Windows EasyEDA Pro** 环境完成验证。其他平台可复用离线
检查；运行客户端命令时，可能需要调整 `scripts/easyeda-cli.js` 的路径转交逻辑。

## 从模板开始

1. 在 GitHub 点击 **Use this template**，或直接克隆仓库。
2. 修改 [`design.json`](design.json) 的 `name`、器件、坐标和布线。
3. 运行 `just geometry` 获取官方符号引脚和封装焊盘的真实坐标。
4. 运行 `just plan` 检查声明和连通性。
5. 运行 `just build`，由官方 skill + EasyEDA Pro 重新生成
   `hardware/<design.name>`。
6. 运行 `just check`；连接桌面客户端时再运行 `just client-check`。
7. 如需彻底验证可重现性，运行 `just verify` 或 `just ci`。

修改 `design.json` 的 `name` 后，`justfile` 会自动切换到新的
`hardware/<name>` 路径。确认新工程生成后，删除原来的示例目录。

## 常用命令

| 命令 | 作用 | 需要客户端 |
| --- | --- | --- |
| `just` / `just check` | 跑全部离线门禁，默认入口 | 否 |
| `just geometry` | 输出符号引脚、焊盘和绝对坐标 | 是 |
| `just plan` | 解析设计并预检，不写文件 | 是 |
| `just build` | 从 `design.json` 重建 `.eprj3` 并复制到仓库 | 是 |
| `just validate` | 官方格式、结构和引用完整性检查 | 否 |
| `just intent` | 极性、阻值范围等设计意图检查 | 否 |
| `just erc` | 结合 `design.json` 的逐脚 ERC | 否 |
| `just lint` | 原理图版面与可读性检查 | 否 |
| `just drc` | 离线铜皮、间距、连通与板框 DRC | 否 |
| `just netcheck` | 原理图 ↔ PCB 逐脚网表比对 | 否 |
| `just padcheck` | 真实多边形焊盘、孔、阻焊和板边检查 | 否 |
| `just verify` | 在临时目录干净重建并执行全部门禁 | 是 |
| `just ci` | `verify` + 当前工程 `check` | 是 |
| `just client-doctor` | 检查客户端版本与桥接状态 | 是 |
| `just client-check` | 原生原理图 DRC、PCB DRC、网表导出 | 是 |
| `just client-screenshots` | 导出原理图和 PCB PNG 到 `build/screenshots` | 是 |
| `just open` | 在 EasyEDA Pro GUI 中打开生成工程 | 是 |

示例：

```bash
just check
just geometry | head
just build
just client-check
just ci
```

## 设计与修改规则

- `design.json` 是唯一设计源。`.esch2`、`.epcb2` 和 `.eprj3` 是生成物。
- 器件优先使用官方系统库，通过 `ic` + `lcsc` 指定，避免手抄真实引脚。
- 需要重新生成时用 `just build`，不要尝试让 GUI 与生成器双向同时写入。
- 原理图导线端点必须精确落在引脚连接点；不要凭符号外观估算。
- PCB 走线端点必须精确落在真实焊盘中心；用 `just geometry` 获取坐标。
- `.eprj3` / `.esch2` / `.epcb2` 必须保持一行一条记录和 LF 换行，
  不能交给 Prettier 或普通 JSON 格式化器。
- **客户端导入很重要**：只做离线生成时，原理图与 PCB 的逐脚网表可以一致，
  但 EasyEDA Pro 可能仍显示 `Import Changes: Netlist Error`。本模板通过
  `ic` 器件和客户端 `importChanges` 流程规避该问题。
- 简单板可以有意不铺铜；本示例的 `D006` 是已记录的设计选择。复杂板应先在
  EasyEDA Pro 中规划并填充铺铜，再做原生 DRC。

更完整的经验记录见：

- [`docs/design-workflow.md`](docs/design-workflow.md)
- [`docs/github-actions.md`](docs/github-actions.md)
- [`vendor/easyeda-eprj3-skill/docs/checks.md`](vendor/easyeda-eprj3-skill/docs/checks.md)
- [`vendor/easyeda-eprj3-skill/docs/cli.md`](vendor/easyeda-eprj3-skill/docs/cli.md)

## 检查分层

```text
edit design.json
  └─ just plan / just geometry
       └─ just build              (official skill + EasyEDA Pro import)
            ├─ just check         (offline, fast, CI-safe)
            └─ just client-check  (native EasyEDA Pro DRC/netlist)
```

离线门禁可以在没有 GUI 的 Ubuntu runner 上运行；原生门禁需要桌面客户端、用户
会话和系统库。两者互补，不能用离线 DRC 代替客户端 DRC、叠层检查和制造规则。

## GitHub Actions

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml)
  在 `ubuntu-latest` 上安装固定版本的 Bun 和 `just`，运行 `just check`。
- [`.github/workflows/client-check.yml`](.github/workflows/client-check.yml)
  仅手动触发，运行在带 `easyeda-pro` 标签的自托管 runner 上。
- [`.github/dependabot.yml`](.github/dependabot.yml)
  每周检查固定 SHA 的 GitHub Actions 更新。

截至 2026-12-22，没有找到可直接信任的 EasyEDA Pro 官方 Marketplace Action。
社区仓库通常把离线 `.eprj3` 审计放在托管 runner，把需要桌面客户端的原生检查放在
本地或自托管 runner。本模板采用相同的分层方式，详情见
[`docs/github-actions.md`](docs/github-actions.md)。

## 仓库结构

```text
.
├── design.json                  # 唯一设计源
├── justfile                     # 项目顶级入口
├── scripts/
│   ├── build-project.js         # 客户端本地 staging、重建和回拷
│   ├── easyeda-cli.js           # WSL → Windows 路径桥
│   ├── stage-client-project.js  # 客户端检查用 staging
│   └── eda-pcb-drc.js           # 客户端 API 内的 PCB DRC 片段
├── vendor/easyeda-eprj3-skill/  # 固定提交的官方 skill
├── hardware/example-led/        # 由模板生成的可打开 .eprj3 工程
├── .github/workflows/           # 离线 CI 与自托管客户端检查
└── docs/                        # 工作流、经验和 Actions 说明
```

`build/` 下的报告、网表、截图和临时目录均为本地生成物，默认被 Git 忽略。
`.mcp.json` 可能包含本机桥接令牌，也默认被忽略。

## 许可

模板中的官方 `easyeda-eprj3-skill` 文件采用 MIT 许可，许可文本保留在
`vendor/easyeda-eprj3-skill/LICENSE`。发布自己的设计或项目前，请按你的需要为
根目录补充许可证。
