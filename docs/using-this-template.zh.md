# 从本模板开始

> [English](using-this-template.md) | 简体中文

选择 `Use this template` 后，仓库已经包含可运行的示例、离线检查、托管 CI 和
手动客户端检查工作流。下面的清单列出为自有电路板需要修改的文件。要查找模板名
或示例工程的残留引用：

```bash
grep -rnE "easyeda-agent-template|example-env-sensor" . --exclude-dir=.git --exclude-dir=vendor
```

## 改名清单

| # | 文件 | 要改什么 |
| --- | --- | --- |
| 1 | `design.json` | 设置 `name`；更新器件、网络、板框、原理图和 PCB 坐标、走线及设计规则 |
| 2 | `hardware/example-env-sensor/` | `just build` 生成自己的工程目录后，删除示例工程 |
| 3 | `README.md` / `README.zh.md` | 标题、截图、功能列表、文档链接和许可说明 |
| 4 | `.github/workflows/client-check.yml` | 调整自托管 runner 的标签、`clean_rebuild` 行为和 `LCEDA_PRO_CLI` |
| 5 | `scripts/easyeda-cli.js` | 根据宿主平台调整 Windows 可执行文件查找或 WSL 路径转换 |
| 6 | `LICENSE` | 发布自己的设计或项目前，在根目录补充许可证 |
| 7 | `vendor/easyeda-eprj3-skill/UPSTREAM.md` | 只有主动更换固定 upstream skill 版本时才更新 |

通常不需要修改的文件包括 `justfile`、`scripts/check-docs.js`、
`scripts/check-design-sync.js`、`scripts/build-project.js`、
`scripts/capture-screenshots.js`、`scripts/report-project.js`、
`scripts/audit-netlist.js`、`.githooks/pre-commit`、
`.github/workflows/ci.yml` 和 `.gitattributes`。构建脚本会从 `design.json`
推导硬件工程目录。

## 改完之后

```bash
just hooks-install
just check
just review
just geometry
just build
just client-check
just ci
```

`just check` 不需要桌面客户端，负责校验文档和仓库工程。`just build` 通过
EasyEDA Pro 在临时目录重新生成工程，只有全部构建检查通过后才替换
`hardware/<design.name>`。`just check` 还会校验 `design.json` 与生成工程之间的
几何一致性。`just review` 会把官方工程报告和网表审计包写入 `build/`。
`just client-check` 执行原生客户端检查，`just ci` 先做干净重建，再运行一次
`just check`。所有命令及环境要求见[检查](checks.zh.md)。

## 日常开发

- 修改 `design.json` 后，依次运行 `just plan` 和 `just build`。
- 如果只改了 `design.json` 而没有重建，可以运行 `just sync-check`。器件位置、
  导线、铜线、过孔、板框或层数仍指向旧工程时，这项检查会失败。
- 如果在 EasyEDA Pro GUI 中修改设计，把确认后的改动写回 `design.json` 再重建。
  不要让两边各自继续修改。
- 每次设计改动后运行 `just check`。需要验证原生客户端路径时，运行
  `just client-check`。
- 英文和中文文档要在同一次改动中同步更新，然后运行 `just docs-check`。
  `just check` 已经包含这道检查。
- 生成的 `.eprj3`、`.esch2`、`.epcb2`、`.ecfg` 和 `.evar` 保持按行记录并使用
  LF 换行。需要更新时重新构建，不要重新排版。
- 交付设计前运行 `just verify` 或 `just ci`。`just ci` 是覆盖最完整的本地检查。
- 如果希望每次提交前自动运行 `just check`，每个克隆运行一次
  `just hooks-install`。

## 发布电路板之前

补充根目录许可证，在 EasyEDA Pro 中复查最终原理图和 PCB，并导出实际要交付的
制造文件。通过 `just check` 和 `just client-check` 不代表已经完成叠层、阻抗、
铺铜填充、3D 净空或生产签核。`build/` 下的文件只是评审辅助材料，不能替代
制造交付物和客户端签核。

样例中的 `D006` 警告是有意保留的，因为它用第 4 层走线树连接 `GND`，没有铺设
地铜。在把这块板视为可生产设计前，请用经过验证的地铜替换这组走线。
