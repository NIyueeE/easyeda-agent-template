# 项目结构

> [English](structure.md) | 简体中文

| 路径 | 用途 |
| --- | --- |
| `design.json` | 设计源：器件、网络、规则、原理图和 PCB 坐标、铜线 |
| `justfile` | 顶层入口：校验、构建、原生检查、截图和打开工程 |
| `hardware/example-env-sensor/` | 随模板提供的 30 器件环境传感器样例 `.eprj3` 文件夹工程 |
| `scripts/build-project.js` | 运行随仓库分发的构建、在 Windows 上暂存 WSL 工作、归一生成文件权限并支持干净校验 |
| `scripts/capture-screenshots.js` | 导出各张原理图页和 PCB，并从 EasyEDA 多页原理图的 ZIP 中提取真实 PNG |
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
| `build/` | 本地报告、导出网表和截图（不提交） |
| `.mcp.json` | 可选的本地 bridge 配置和令牌（已忽略） |

延伸阅读：[从本模板开始](using-this-template.zh.md)、[检查](checks.zh.md)、
[设计工作流](design-workflow.zh.md)。
