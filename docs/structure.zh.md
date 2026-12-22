# 项目结构

> [English](structure.md) | 简体中文

| 路径 | 用途 |
| --- | --- |
| `design.json` | 声明式工程的设计源：器件、网络、规则、原理图和 PCB 坐标、铜线 |
| `justfile` | 顶层入口：校验、构建、接管、原生检查、审查和打开工程 |
| `.githooks/pre-commit` | 可选的离线 hook；执行 `just hooks-install` 后，Git 会在提交前运行 `just check` |
| `hardware/example-env-sensor/`, `hardware/example-env-sensor.lock.json` | 随模板提供的 30 器件环境传感器样例 `.eprj3` 文件夹工程及源锁定文件 |
| `scripts/project-lock.js` | 对 `design.json` 和生成工程计算哈希，写入旁路锁定文件，并在任一侧未经重建发生改动时失败 |
| `scripts/lib/project-build.js` | 在临时目录运行官方构建、`padcheck` 以及可选的严格布局和 DRC 门禁 |
| `scripts/build-project.js`, `scripts/lib/project-publish.js` | 在临时目录运行官方构建和 `padcheck`、生成工程锁定文件、归一文件权限，并在全部检查通过后一起发布 |
| `scripts/import-project.js`, `scripts/lib/project-model.js` | 检查、提取、验证并接管已有 `.eprj3` 工程；特性无法在 `design.json` 中表达时安全拒绝 |
| `scripts/test-import.js` | 离线自测：验证样例投影和不支持特性的拒绝行为 |
| `scripts/review.js` | 在 `build/` 中写入官方工程报告和经过校验的独立网表审计包 |
| `scripts/project-info.js` | 读取 `design.json` 并输出工程名 |
| `scripts/easyeda-cli.js` | 转换 WSL 路径并向 Windows EasyEDA Pro 可执行文件传递命令 |
| `scripts/lib/client-stage.js`, `scripts/client-project.js` | 查找并输出 Windows 可见暂存目录，再复制工程 |
| `scripts/eda-pcb-drc.js`, `scripts/assert-pcb-drc.js` | 在客户端中运行原生 PCB DRC，并在出现错误时失败 |
| `scripts/check-docs.js` | 校验中英文文档结构、链接、README 索引和 recipe 引用 |
| `vendor/easyeda-eprj3-skill/` | 固定的官方 skill `2.2.13`（MIT）；`UPSTREAM.md` 记录来源 |
| `.github/workflows/ci.yml` | 托管 Ubuntu CI：固定 Bun/just 版本并运行 `just check` |
| `.github/workflows/client-check.yml` | 手动触发的自托管 EasyEDA Pro 检查、干净重建和审查产物生成 |
| `.github/dependabot.yml` | 每周检查 GitHub Actions 更新 |
| `.github/actionlint.yaml` | 声明自定义 `easyeda-pro` runner 标签 |
| `docs/` | 英文源文档和 `.zh.md` 简体中文镜像 |
| `README.md` / `README.zh.md` | 英文和中文入口页 |
| `AGENTS.md` | 面向代理和贡献者的仓库规则（仅英文） |
| `.gitattributes`, `.gitignore` | LF 换行约定和本地忽略项 |
| `build/` | 本地构建报告、工程报告、网表审计、导出网表以及导入和接管产物（不提交） |
| `.mcp.json` | 可选的本地 bridge 配置和令牌（已忽略） |

延伸阅读：[从本模板开始](using-this-template.zh.md)、[检查](checks.zh.md)、
[接管已有工程](adopting-projects.zh.md)、[设计工作流](design-workflow.zh.md)。
