# 项目结构

> [English](structure.md) | 简体中文

| 路径 | 用途 |
| --- | --- |
| `design.json` | 设计源：器件、网络、规则、原理图和 PCB 坐标、铜线 |
| `justfile` | 顶层入口：校验、构建、原生检查、截图和打开工程 |
| `.githooks/pre-commit` | 可选的离线 hook；执行 `just hooks-install` 后，Git 会在提交前运行 `just check` |
| `hardware/example-env-sensor/` | 随模板提供的 30 器件环境传感器样例 `.eprj3` 文件夹工程 |
| `scripts/check-design-sync.js` | 将工程名、器件位置、原理图导线、板框、铜层、铜线和过孔与生成工程比对 |
| `scripts/build-project.js`, `scripts/lib/project-publish.js` | 在临时目录运行构建、生成报告和审计数据、归一文件权限，并在全部检查通过后发布 |
| `scripts/capture-screenshots.js` | 导出各张原理图页和 PCB，并从 EasyEDA 多页原理图的 ZIP 中提取真实 PNG |
| `scripts/report-project.js`, `scripts/audit-netlist.js` | 在 `build/` 中写入官方工程报告和经过校验的独立网表审计包 |
| `scripts/project-info.js` | 读取 `design.json` 并解析工程名和目录 |
| `scripts/easyeda-cli.js` | 转换 WSL 路径并向 Windows EasyEDA Pro 可执行文件传递命令 |
| `scripts/lib/client-stage.js`, `scripts/client-stage-path.js`, `scripts/stage-client-project.js` | 查找 Windows 可见暂存目录、输出路径并复制工程 |
| `scripts/eda-pcb-drc.js`, `scripts/assert-pcb-drc.js` | 在客户端中运行原生 PCB DRC，并在出现错误时失败 |
| `scripts/check-docs.js` | 校验中英文文档结构、链接、README 索引和 recipe 引用 |
| `vendor/easyeda-eprj3-skill/` | 固定的官方 skill `2.2.13`（MIT）；`UPSTREAM.md` 记录来源 |
| `.github/workflows/ci.yml` | 托管 Ubuntu CI：固定 Bun/just 版本并运行 `just check` |
| `.github/workflows/client-check.yml` | 手动触发的自托管 EasyEDA Pro 检查 |
| `.github/dependabot.yml` | 每周检查 GitHub Actions 更新 |
| `.github/actionlint.yaml` | 声明自定义 `easyeda-pro` runner 标签 |
| `docs/` | 英文源文档和 `.zh.md` 简体中文镜像 |
| `README.md` / `README.zh.md` | 英文和中文入口页 |
| `AGENTS.md` | 面向代理和贡献者的仓库规则（仅英文） |
| `.gitattributes`, `.gitignore` | LF 换行约定和本地忽略项 |
| `build/` | 本地构建报告、工程报告、网表审计、导出网表和截图（不提交） |
| `.mcp.json` | 可选的本地 bridge 配置和令牌（已忽略） |

延伸阅读：[从本模板开始](using-this-template.zh.md)、[检查](checks.zh.md)、
[设计工作流](design-workflow.zh.md)。
