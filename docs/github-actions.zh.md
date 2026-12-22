# GitHub Actions 说明

> [English](github-actions.md) | 简体中文

本次工作流分工的调研日期为 2026-12-22。

## 可用的 Action

GitHub Marketplace 中没有能在托管 runner 上启动 EasyEDA Pro 桌面客户端的官方
Action。检索 GitHub 代码和 Marketplace 后，发现社区项目通常在 Ubuntu 上运行
离线 `.eprj3` 检查，并把原生客户端工作放在本地或自托管 runner。本模板采用相同
的分工。

## 托管离线 CI

[`ci.yml`](../.github/workflows/ci.yml) 在 Ubuntu 上安装固定版本的 Bun 和
`just`，然后运行：

```bash
just check
```

`just check` 包含 `just docs-check` 和全部离线 EasyEDA 门禁。这个 job 不访问
EasyEDA Pro，不下载器件库，也不打开桌面会话。它检查已提交的 `.eprj3` 工程与
`design.json` 是否一致，可以作为推送或拉取请求的必需检查。

`just check` 之后，工作流会运行 `just review`，并上传 `design-review` artifact，
其中包含 `build/project-report.md` 和 `build/netlist-audit.json`。最后一步会在
检查留下任何已跟踪或未跟踪改动时失败。

工作流把每个 Action 固定到具体版本和提交：

| Action | 版本 | Commit |
| --- | --- | --- |
| [`actions/checkout`](https://github.com/actions/checkout/releases/tag/v7.0.1) | `v7.0.1` | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| [`oven-sh/setup-bun`](https://github.com/oven-sh/setup-bun/releases/tag/v2.2.0) | `v2.2.0` | `0c5077e51419868618aeaa5fe8019c62421857d6` |
| [`extractions/setup-just`](https://github.com/extractions/setup-just/releases/tag/v4) | `v4.0.0` | `53165ef7e734c5c07cb06b3c8e7b647c5aa16db3` |
| [`actions/upload-artifact`](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | `v7.0.2` | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |

## 自托管客户端检查

[`client-check.yml`](../.github/workflows/client-check.yml) 只允许手动触发。目标
runner 标签为：

```yaml
runs-on: [self-hosted, linux, easyeda-pro]
```

runner 需要 Linux 或 WSL 环境，并具备：

- 运行中的 EasyEDA Pro 桌面客户端 `4.1.94+`；
- 已连接并允许外部交互的本地 bridge；
- Bun `1.3+` 和 `just`；
- 对 `/mnt/c`、Windows Interop 和项目工作区的访问权限；
- 可选仓库变量 `LCEDA_PRO_CLI`，用于指向真实客户端可执行文件。

job 会先运行 `just client-doctor`，再运行 `just client-check`。启用
`clean_rebuild` 输入后，还会运行 `just verify`。每次运行都会写入并上传
`client-review` artifact，其中包含工程报告和网表审计。启用
`capture_screenshots` 后会运行 `just client-screenshots`，并上传
`client-screenshots` artifact。最后一步会确认工作流没有改动工作树。

自定义标签 `easyeda-pro` 已在 [`actionlint.yaml`](../.github/actionlint.yaml)
中声明。使用该显式配置时，两个工作流都通过了 actionlint 1.7.12。

## 为什么不默认使用托管 Windows

在托管 Windows runner 上安装 EasyEDA Pro 仍然需要安装包、账号或许可访问、
系统库、GUI 会话和 Electron bridge。这样的环境对公开模板来说不够稳定，也可能
需要私有凭据。把原生检查放在可选的自托管 runner 上，边界更清楚。

## 可扩展方向

- 在自托管工作流中导出 Gerber、BOM、坐标文件和 STEP 文件。
- 在版本标签触发时归档制造交付物。
- 将 `just verify` 的报告上传为 workflow artifact。
- 增加更细的 runner 标签，例如 `easyeda-pro-4-1-128`。
