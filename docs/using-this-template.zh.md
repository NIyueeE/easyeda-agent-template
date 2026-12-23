# 从本模板开始

> [English](using-this-template.md) | 简体中文

选择 `Use this template` 后，仓库已经包含可运行的示例、离线检查、托管 CI 和
手动客户端检查工作流。下面的清单列出为自有电路板需要修改的文件。要查找模板名
或示例工程的残留引用：

```bash
grep -rnE "easyeda-agent-template|example-env-sensor" . --exclude-dir=.git --exclude-dir=vendor
```

## 宿主布局

客户端命令假定下面这套固定布局：

- 仓库位于 Windows 本地盘，并从 WSL 通过 `/mnt/<盘符>/...` 打开；
- EasyEDA Pro `4.1.94+` 在 Windows 中运行，并开启本地 CLI bridge 和 MCP 服务；
- WSL 中提供 Bun `1.5+` 和 `just`。

`just client-doctor` 会在原生操作前检查 WSL 布局、Windows 可执行文件和 CLI
bridge。供代理访问的 EasyEDA Pro 必须已经启动 MCP 服务。`just check` 和
`just review` 等离线命令仍可在托管 Linux CI 中运行。

如需提供 MCP 端点，可在 Windows 中启动 HTTP 服务：

```bash
easyeda-pro --mcp http --port 3030 --token <token> --host 127.0.0.1 --cors http://localhost
```

读取项目级 `.mcp.json` 的 MCP 客户端可以使用：

```json
{
  "mcpServers": {
    "easyeda-pro": {
      "type": "http",
      "url": "http://127.0.0.1:3030/mcp",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```

把它保存为仓库根目录的 `.mcp.json`。文件包含 bearer token，因此 Git 会忽略它。
HTTP MCP 请求成功只说明 MCP 服务可以访问；`just client-doctor` 检查的是桌面
CLI bridge。如果它报告 `CLI_NOT_CONNECTED`，请在 Windows 中启动 EasyEDA Pro
或运行 `easyeda-pro activate`，然后重试。

如果 WSL 中的 `bun` 低于 1.5，请安装受支持的版本，或通过 `BUN` 指向另一个
可执行文件，例如 `BUN=/path/to/bun just check`。

## 改名清单

| # | 文件 | 要改什么 |
| --- | --- | --- |
| 1 | `design.json` | 设置 `name`；更新器件、网络、板框、原理图和 PCB 坐标、走线及设计规则 |
| 2 | `hardware/example-env-sensor/` | `just build` 生成自己的工程后，删除示例工程及其 `.lock.json` 文件 |
| 3 | `README.md` / `README.zh.md` | 标题、截图、功能列表、文档链接和许可说明 |
| 4 | `.github/workflows/client-check.yml` | 调整自托管 runner 的标签和 `LCEDA_PRO_CLI` |
| 5 | `scripts/easyeda-cli.js` | 保持不改；EasyEDA Pro 不在默认 Windows 路径时设置 `LCEDA_PRO_CLI` |
| 6 | `LICENSE` | 发布自己的设计或项目前，在根目录补充许可证 |
| 7 | `vendor/easyeda-eprj3-skill/UPSTREAM.md` | 只有主动更换固定 upstream skill 版本时才更新 |

通常不需要修改的文件包括 `justfile`、`bunfig.toml`、`scripts/check-docs.js`、
`scripts/project-lock.js`、`scripts/lib/project-build.js`、
`scripts/lib/easyeda-library-preload.js`、`scripts/lib/project-metadata.js`、
`scripts/build-project.js`、`scripts/import-project.js`、
`scripts/lib/project-model.js`、`scripts/test-import.js`、`scripts/review.js`、
`scripts/client-project.js`、`scripts/check-host.js`、`.githooks/pre-commit`、
`.github/workflows/ci.yml` 和 `.gitattributes`。构建脚本会从 `design.json`
推导硬件工程目录。

## 从已有工程开始

如果已有 `.eprj3` 工程，可以先检查它，不需要手工复制数据：

```bash
just inspect-project path/to/MyBoard
just extract-design path/to/MyBoard
just verify-import path/to/MyBoard
just adopt-design path/to/MyBoard
```

这些命令把 `.eprj3` 工程转换为 `design.json`；`just build` 执行反方向转换，
从 `design.json` 生成 `.eprj3` 工程。检查会写入语义模型和能力报告。只有当全部
特性都能表达时，提取才会生成带有 `design.json.libraries` 内嵌符号和封装记录的
草稿。验证会用 EasyEDA Pro 重建草稿、比较项目模型，并再次提取重建工程来比较
设计投影。只有验证通过后，接管流程才会写入设计源和生成工程。包含不支持特性的
工程继续以 `.eprj3` 作为原生源。详见[接管已有工程](adopting-projects.zh.md)。

检查和提取可以离线运行。验证和接管需要上面要求的 WSL Windows 盘宿主布局。

## 改完之后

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

`just check` 不需要桌面客户端，负责运行 Bun lint、文档检查、源锁定、全部离线
门禁和导入自测。`just build` 在 Windows 盘的 `build/.work` 中运行官方构建和
`padcheck`、提供内嵌库、恢复元数据，并为没有 `ic` 器件的设计补跑客户端
`importChanges`。只有全部检查通过后，它才会替换 `hardware/<design.name>` 及其
锁定文件。`just review` 会把官方工程报告和网表审计包写入 `build/`。
`just client-check` 执行原生客户端检查，`just verify` 运行全部离线检查，并在
`build/.work` 中执行一次干净客户端构建。所有命令及环境要求见[检查](checks.zh.md)。

## 日常开发

- 修改 `design.json` 后，依次运行 `just plan` 和 `just build`。
- 运行 `just sync-check` 可以检查源锁定文件。上次构建后，只要 `design.json`
  或生成工程发生改动，这项检查就会失败；此时运行 `just build`。
- 如果在 EasyEDA Pro GUI 中修改设计，把确认后的改动写回 `design.json` 再重建。
  不要让两边各自继续修改。
- 修改脚本后运行 `just lint-js`。它使用 `bunfig.toml` 执行 Bun `1.5+` 严格 lint，
  并排除固定的 `vendor/` 快照；`just check` 已经包含它。
- 每次设计改动后运行 `just check`。需要验证原生客户端路径时，运行
  `just client-check`。
- 启动 EasyEDA Pro 并开启 MCP 和本地 bridge 后，运行 `just client-doctor`；
  Windows 可执行文件路径变化时也要重新运行。
- 英文和中文文档要在同一次改动中同步更新，然后运行 `just docs-check`。
  `just check` 已经包含这道检查。
- 生成的 `.eprj3`、`.esch2`、`.epcb2`、`.ecfg` 和 `.evar` 保持按行记录并使用
  LF 换行。需要更新时重新构建，不要重新排版。
- 交付设计前运行 `just verify`。它会执行全部离线检查，并完成一次不发布结果的
  干净客户端构建。
- 如果希望每次提交前自动运行 `just check`，每个克隆运行一次
  `just hooks-install`。

## 发布电路板之前

补充根目录许可证，在 EasyEDA Pro 中复查最终原理图和 PCB，并导出实际要交付的
制造文件。通过 `just check` 和 `just client-check` 不代表已经完成叠层、阻抗、
铺铜填充、3D 净空或生产签核。`build/` 下的文件只是评审辅助材料，不能替代
制造交付物和客户端签核。

样例中的 `D006` 警告是有意保留的，因为它用第 4 层走线树连接 `GND`，没有铺设
地铜。在把这块板视为可生产设计前，请用经过验证的地铜替换这组走线。
