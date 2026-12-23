# 检查

> [English](checks.md) | 简体中文

离线检查在托管 CI 中运行。原生检查需要运行中的 EasyEDA Pro 桌面客户端。
不带参数运行 `just` 会执行默认的 `just check`；客户端可用时，`just verify` 是覆盖
最完整的本地检查。
项目 JavaScript 通过 Bun `1.5+` 运行。`just lint-js` 会对全部自行维护的脚本执行
Bun 严格 lint；固定的 `vendor/` 快照不在检查范围内。

## 环境要求

- 原生客户端命令要求仓库位于 Windows 盘，并从 WSL 通过 `/mnt/<盘符>/...`
  访问
- WSL 中安装 Bun `1.5+`（CI 固定为 `1.5.0`）
- `just` `1.59+`（CI 固定为 `1.59.0`）
- Git
- Windows 中运行的 EasyEDA Pro `4.1.94+`，并开启本地 CLI bridge 和 MCP 服务
  （已在 `4.1.128` 上验证）
- 可选的 `LCEDA_PRO_CLI` 变量，用 `/mnt/<盘符>/...` 路径指向 Windows 可执行
  文件

## 离线检查

`just check` 运行 `just lint-js`、`just docs-check` 以及下表全部设计门禁。这些
命令都不会启动 EasyEDA Pro。离线检查也可以在托管 Linux CI 中运行，不需要满足
Windows 盘客户端宿主布局。

| 命令 | 检查内容 |
| --- | --- |
| `just lint-js` | 按 `bunfig.toml` 的严格规则检查全部自行维护的 JavaScript 文件 |
| `just docs-check` | 中英文页面对齐、标题和代码块结构、链接目标、README 文档索引和 `just` recipe 引用 |
| `just validate` | 格式、记录结构、JSON 载荷、文档头、必填字段、跨记录引用和分组 |
| `just sync-check` | 校验覆盖 `design.json` 和生成工程全部文件的 SHA-256 锁定文件 |
| `just intent` | 极性、电阻值以及 `design.json` 声明的规则 |
| `just erc` | 结合 `design.json` 执行逐脚电气规则检查 |
| `just lint` | 原理图布局、走线几何和可读性（最低分 90） |
| `just drc` | 按 `design.json` 中的规则和 NC 引脚执行离线铜线连通、间距、板边检查和评分（最低分 90） |
| `just netcheck` | 逐脚比较原理图和 PCB 网表 |
| `just padcheck` | 真实焊盘多边形、钻孔、阻焊和板边几何 |
| `just check` | `just lint-js`、`just docs-check`、`just sync-check`、上述全部设计门禁以及离线导入自测 |

`just check` 遇到第一个失败项就会停止。`just drc` 会把 `design.json` 传给
官方 DRC，用它声明的最小线宽、间距和 NC 引脚列表进行检查。样例把 `GND` 作为
第 4 层走线树连接并省略地铜，所以会报告一个 `D006` 警告，错误数为零。

`just hooks-install` 会把 `core.hooksPath` 指向 `.githooks`。pre-commit hook
会在每次提交前运行 `just check`。

## 接管已有工程

`just build` 从 `design.json` 生成 `.eprj3` 工程。下面这些命令执行反方向转换，
把已有 `.eprj3` 工程转换成受控的 `design.json`。`just inspect-project` 和
`just extract-design` 可以离线运行；`just verify-import` 和
`just adopt-design` 需要 WSL Windows 盘宿主布局和运行中的 EasyEDA Pro。完整约定
见[接管已有工程](adopting-projects.zh.md)。

| 命令 | 作用 |
| --- | --- |
| `just inspect-project <project>` | 在不修改源工程的情况下写入 `build/import/<name>/project-model.json` 和 `report.md` |
| `just extract-design <project>` | 只有在全部特性都能表达时才写入 `design.json` 草稿 |
| `just verify-import <project>` | 在 Windows 盘的 `build/.work` 中重建、执行严格门禁，并与源工程比较语义 |
| `just adopt-design <project>` | 验证、备份当前文件、写入 `design.json`，并发布工程和锁定文件 |

如果工程包含不支持的特性，继续把 `.eprj3` 工程作为原生源。
`just inspect-project` 仍然可以生成可读模型。

## 评审产物

`just review` 读取生成工程，不会启动 EasyEDA Pro：

| 命令 | 输出 |
| --- | --- |
| `just review` | 写入 `build/project-report.md` 和 `build/netlist-audit.json`；审计中的 `mechanical.ok` 为 false 时失败 |

如果最近一次 `just build` 或 `just verify` 留下了 `build/build-report.json`，
`just review` 会用它填写报告里的门禁结果。

## 原生 EasyEDA Pro 检查

这些命令需要桌面客户端和本地 bridge。

| 命令 | 作用 |
| --- | --- |
| `just geometry` | 从官方库输出符号引脚、封装焊盘、旋转、尺寸和绝对坐标 |
| `just plan` | 校验声明的设计并输出构建计划，不写入文件 |
| `just build` | 在 `build/.work` 中重建、提供内嵌库、运行官方构建门禁、`padcheck` 和客户端导入，再发布 `hardware/<design.name>` 及其锁定文件 |
| `just verify` | 先运行 `just check`，再在 `build/.work` 中从 `design.json` 执行干净构建并验证，不发布结果 |
| `just client-doctor` | 检查 WSL 宿主布局、Windows 可执行文件、EasyEDA Pro 版本和 bridge 连接 |
| `just client-check` | 运行 `just client-doctor`、原生原理图 DRC、网表导出和原生 PCB DRC |
| `just open` | 在可见的 EasyEDA Pro GUI 中打开生成的 `.eprj3` 工程 |

`just geometry` 把 JSON 文档写入 stdout，把宿主诊断信息写入 stderr，因此重定向
后的输出仍是合法 JSON。

客户端命令要求 WSL、位于 `/mnt/<盘符>/` 的仓库、Bun `1.5+` 和 Windows
EasyEDA Pro 可执行文件。`just client-doctor` 会检查版本，并针对运行中的 Windows
客户端验证本地 CLI bridge；MCP 会话使用同一个 EasyEDA Pro 实例。构建把工作内容
暂存在同一 Windows 盘的 `build/.work`，先检查临时工程，再替换 `hardware/` 中的
上一版工程和源锁定文件。客户端构建会解析系统库 `ic` 器件、放置符号，并执行
客户端的 `importChanges` 操作。没有 `ic` 器件的构建会在离线输出之后补跑同一步，
再恢复设计中的位置，并保留已有走线和过孔。

`design.json` 提供构建和离线 DRC 使用的规则。EasyEDA Pro 工程保留自己的原生
安全间距、过孔和走线规则。构建会启用声明的铜层，但不会重写完整的客户端规则
集，因此签核前仍需要在客户端检查这些规则。

## 检查如何配合

```text
edit design.json
  ├─ just sync-check (fails until the project is rebuilt)
  ├─ just geometry / just plan
  └─ just build
       ├─ just check
       ├─ just review
       └─ just client-check
```

离线检查速度快、可重复，适合托管 runner。原生检查会实际运行 EasyEDA Pro
客户端及其库数据。两层都通过后，叠层、铺铜、3D 净空和制造文件仍需要单独检查。

## CI

[`ci.yml`](../.github/workflows/ci.yml) 在 `ubuntu-latest` 上安装固定版本的 Bun
和 `just`，运行 `just check` 和 `just review`，上传评审文件，并确认工作树保持
干净。`just check` 已包含 Bun lint 和导入自测。这个 job 不访问 EasyEDA Pro。
[`client-check.yml`](../.github/workflows/client-check.yml) 只能手动触发，目标
runner 带有 `easyeda-pro` 标签，并且 checkout 工作区要配置在 `/mnt/<盘符>/`
下的 Windows 盘。每次运行都会执行原生客户端检查、干净重建、全部离线检查和
评审产物生成，然后上传工程报告和审计包。runner 配置见
[GitHub Actions](github-actions.zh.md)。

## 检查失败时

修改设计源并重新构建。同步检查失败说明 `design.json` 或生成工程在上次构建后
发生了改动，应先运行 `just build`，再判断是否存在布局问题。规则与电路板冲突时，
更新声明的规则或布局，并在设计审查中记录原因。遇到原生 DRC 问题时，在
EasyEDA Pro 中检查对应项目，重建后再次运行 `just client-check`。

如果 `just client-doctor` 报告 `CLI_NOT_CONNECTED`，请在 Windows 中启动
EasyEDA Pro 或运行 `easyeda-pro activate`，然后重试。MCP HTTP 端点和桌面 CLI
bridge 分别启动；MCP 请求成功并不表示 bridge 已经连接。
