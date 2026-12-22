# GitHub Actions notes

调研日期：2026-12-22。

## 结论

没有找到可以直接信任、可在 GitHub-hosted runner 中启动 EasyEDA Pro
桌面客户端的官方 Marketplace Action。常见项目采用两层：

1. **托管 runner**：跑不需要 GUI 的格式、ERC、布局、DRC 预检和网表检查。
2. **本地或自托管 runner**：运行需要 EasyEDA Pro 桌面客户端、用户会话和系统
   库的原生 DRC/导出。

本模板采用这个分层，而不是把桌面 Electron 应用硬塞进 `ubuntu-latest`。

## 托管 CI：`.github/workflows/ci.yml`

在 Ubuntu 上安装固定版本的 Bun 和 `just`，然后运行：

```bash
just check
```

这一步不访问 EasyEDA Pro，不下载器件库，也不依赖桌面会话。它检查仓库中的
`.eprj3` 工程和 `design.json` 的一致性，适合作为 push / PR 的必需检查。

使用的固定依赖：

| Action | 版本 | Commit |
| --- | --- | --- |
| `actions/checkout` | `v7.0.1` | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `oven-sh/setup-bun` | `v2.2.0` | `0c5077e51419868618aeaa5fe8019c62421857d6` |
| `extractions/setup-just` | `v4.0.0` | `53165ef7e734c5c07cb06b3c8e7b647c5aa16db3` |

第三方 Action 使用 commit SHA 是供应链安全上的保守默认值。

## 自托管原生检查：`.github/workflows/client-check.yml`

该 workflow 只手动触发，默认 job labels：

```yaml
runs-on: [self-hosted, linux, easyeda-pro]
```

runner 需要是 Linux / WSL 环境，并具备：

- 可运行的 EasyEDA Pro 桌面客户端 `4.1.94+`；
- 已连接并允许外部交互的本地 bridge；
- Bun `1.3+` 和 `just`；
- 对 `/mnt/c`、Windows Interop 和项目工作区的访问权限；
- 可选仓库变量 `LCEDA_PRO_CLI`，指向真实客户端可执行文件。

工作流先跑 `just client-doctor`，再跑 `just client-check`。勾选
`clean_rebuild` 输入时会额外跑 `just verify`。

## 为什么不在 GitHub-hosted Windows 上装 EasyEDA Pro

即使 Windows runner 存在，也需要处理安装包、账号/许可、系统库、GUI 会话和
Electron bridge。它不适合作为公开模板的默认 CI：运行环境不稳定、不可审计，
而且会泄露或要求维护私有凭据。将原生检查留在可选自托管 runner 更清晰。

## 后续可扩展

- 在自托管 workflow 中导出 Gerber、BOM、坐标文件和 STEP；
- 用单独的 release workflow 归档制造交付物；
- 用 Dependabot 保持 SHA 固定的 Action 版本更新；
- 将 `just verify` 的报告上传为 artifact；
- 为自托管 runner 增加更细的标签，如 `easyeda-pro-4-1-128`。
