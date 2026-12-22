# 项目结构

> [English](structure.md) | 简体中文

| 路径 | 用途 |
| --- | --- |
| `design.json` | 声明式工程的设计源：器件、网络、规则、坐标、走线，以及 `libraries` 中的可选内嵌符号和封装文档 |
| `justfile` | 顶层入口：lint、校验、构建、接管、原生检查、审查和打开工程 |
| `bunfig.toml` | Bun linter 配置：启用严格的正确性、可疑问题和性能规则，并排除固定的 `vendor/` 快照 |
| `.githooks/pre-commit` | 可选的离线 hook；执行 `just hooks-install` 后，Git 会在提交前运行 `just check` |
| `hardware/example-env-sensor/`, `hardware/example-env-sensor.lock.json` | 随模板提供的 30 器件环境传感器样例 `.eprj3` 文件夹工程及源锁定文件 |
| `scripts/project-lock.js` | 对 `design.json` 和生成工程计算哈希，写入旁路锁定文件，并在任一侧未经重建发生改动时失败 |
| `scripts/build-project.js` | `--geometry`、`--plan`、受控构建和干净重建验证的入口 |
| `scripts/lib/project-build.js` | 提供内嵌库，在 `build/.work` 中运行官方构建和元数据回填，为没有 `ic` 器件的构建补跑客户端 `importChanges`，再执行可选的严格门禁 |
| `scripts/lib/easyeda-library-preload.js`, `scripts/lib/project-metadata.js` | 在官方构建中解析内嵌符号和封装文档，再恢复 LCSC、制造商和值属性 |
| `scripts/lib/project-publish.js` | 归一待发布文件权限，原子替换工程和锁定文件，失败时回滚 |
| `scripts/import-project.js`, `scripts/lib/project-model.js` | 检查、提取、验证并接管已有 `.eprj3` 工程；比较项目模型和设计投影，并在特性无法表达时安全拒绝 |
| `scripts/test-import.js` | 针对当前工程的离线自测：内嵌库、墓碑记录、导线网络推断、不支持特性拒绝，以及 `.eprj3 -> design.json -> .eprj3 -> design.json` 往返 |
| `scripts/review.js` | 在 `build/` 中写入官方工程报告和经过校验的独立网表审计包 |
| `scripts/project-info.js` | 读取 `design.json` 并输出工程名 |
| `scripts/check-host.js` | 要求 WSL、位于 `/mnt/<盘符>/` 的仓库、Bun `1.5+` 和 Windows EasyEDA Pro 可执行文件 |
| `scripts/easyeda-cli.js` | 把 `/mnt/<盘符>/` 路径转换为 Windows 路径，拒绝 UNC WSL 路径，并调用 Windows EasyEDA Pro 可执行文件 |
| `scripts/lib/client-stage.js`, `scripts/client-project.js` | 要求 Windows 盘工作区，并把工程复制到 `build/.work/client-stage` |
| `scripts/eda-pcb-drc.cjs`, `scripts/assert-pcb-drc.js` | 在客户端中运行原生 PCB DRC，并在出现错误时失败；`.cjs` 保存客户端异步命令体 |
| `scripts/check-docs.js` | 校验中英文文档结构、链接、README 索引和 recipe 引用 |
| `vendor/easyeda-eprj3-skill/` | 固定的官方 skill `2.2.13`（MIT）；`UPSTREAM.md` 记录来源 |
| `.github/workflows/ci.yml` | 托管 Ubuntu CI：固定 Bun `1.5.0` / `just` `1.59.0` 并运行 `just check` |
| `.github/workflows/client-check.yml` | 在 Windows 盘 checkout 上手动触发自托管 EasyEDA Pro 检查、干净重建和审查产物生成 |
| `.github/dependabot.yml` | 每周检查 GitHub Actions 更新 |
| `.github/actionlint.yaml` | 声明自定义 `easyeda-pro` runner 标签 |
| `docs/` | 英文源文档和 `.zh.md` 简体中文镜像 |
| `README.md` / `README.zh.md` | 英文和中文入口页 |
| `AGENTS.md` | 面向代理和贡献者的仓库规则（仅英文） |
| `.gitattributes`, `.gitignore` | LF 换行约定和本地忽略项 |
| `build/` | `build/.work` 工作暂存、本地构建报告、工程报告、网表审计、导出网表以及导入和接管产物（不提交） |
| `.mcp.json` | 可选的本地 MCP 或 bridge 配置和令牌（已忽略） |

延伸阅读：[从本模板开始](using-this-template.zh.md)、[检查](checks.zh.md)、
[接管已有工程](adopting-projects.zh.md)、[设计工作流](design-workflow.zh.md)。
