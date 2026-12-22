# 检查

> [English](checks.md) | 简体中文

离线检查在托管 CI 中运行。原生检查需要运行中的 EasyEDA Pro 桌面客户端。
不带参数运行 `just` 会执行默认的 `just check`；客户端可用时，`just ci` 是覆盖
最完整的本地检查。

## 环境要求

- Bun `1.3+`（CI 固定为 `1.3.14`）
- `just` `1.59+`（CI 固定为 `1.59.0`）
- Git
- 原生检查需要 EasyEDA Pro `4.1.94+`（已在 `4.1.128` 上验证）、运行中的桌面
  会话，以及已连接并允许外部交互的本地 bridge
- WSL 需要访问 `/mnt/c` 和 Windows Interop；可选 `LCEDA_PRO_CLI` 变量用于指向
  客户端可执行文件

## 离线检查

`just check` 运行 `just docs-check` 以及下表全部设计门禁。这些命令都不会启动
EasyEDA Pro。

| 命令 | 检查内容 |
| --- | --- |
| `just docs-check` | 中英文页面对齐、标题和代码块结构、链接目标、README 文档索引和 `just` recipe 引用 |
| `just validate` | 格式、记录结构、JSON 载荷、文档头、必填字段、跨记录引用和分组 |
| `just intent` | 极性、电阻值以及 `design.json` 声明的规则 |
| `just erc` | 结合 `design.json` 执行逐脚电气规则检查 |
| `just lint` | 原理图布局、走线几何和可读性（最低分 90） |
| `just drc` | 按 `design.json` 中的规则和 NC 引脚执行离线铜线连通、间距、板边检查和评分（最低分 90） |
| `just netcheck` | 逐脚比较原理图和 PCB 网表 |
| `just padcheck` | 真实焊盘多边形、钻孔、阻焊和板边几何 |
| `just check` | `just docs-check` 以及上述全部离线门禁 |

`just check` 遇到第一个失败项就会停止。`just drc` 会把 `design.json` 传给
官方 DRC，用它声明的最小线宽、间距和 NC 引脚列表进行检查。样例把 `GND` 作为
第 4 层走线树连接并省略地铜，所以会报告一个 `D006` 警告，错误数为零。

## 原生 EasyEDA Pro 检查

这些命令需要桌面客户端和本地 bridge。

| 命令 | 作用 |
| --- | --- |
| `just geometry` | 从官方库输出符号引脚、封装焊盘、旋转、尺寸和绝对坐标 |
| `just plan` | 校验声明的设计并输出构建计划，不写入文件 |
| `just build` | 通过 EasyEDA Pro 重新生成 `hardware/<design.name>` |
| `just verify` | 在临时目录执行干净客户端构建、构建内置设计门禁和 `padcheck` |
| `just ci` | 先运行 `just verify`，再对仓库工程运行 `just check` |
| `just client-doctor` | 检查 EasyEDA Pro 版本和 bridge 连接 |
| `just client-check` | 运行 `just client-doctor`、原生原理图 DRC、网表导出和原生 PCB DRC |
| `just client-screenshots` | 将每张原理图页和 PCB 作为 PNG 导出到 `build/screenshots` |
| `just open` | 在可见的 EasyEDA Pro GUI 中打开生成的 `.eprj3` 工程 |

在 WSL 中，构建会把客户端工作复制到 Windows 可访问的本地磁盘，再把完成后的
工程复制回仓库。客户端构建会解析官方库器件、放置符号、执行客户端的
`importChanges` 操作，并用其结果执行后续检查。

EasyEDA Pro 会把多页原理图导出为 ZIP 压缩包。截图 recipe 会运行
`scripts/capture-screenshots.js`，从中提取 PNG，并按 `design.sheetNames`
命名每张原理图页。

## 检查如何配合

```text
edit design.json
  ├─ just geometry / just plan
  └─ just build
       ├─ just check
       └─ just client-check
```

离线检查速度快、可重复，适合托管 runner。原生检查会实际运行 EasyEDA Pro
客户端及其库数据。两层都通过后，叠层、铺铜、3D 净空和制造文件仍需要单独检查。

## CI

[`ci.yml`](../.github/workflows/ci.yml) 在 `ubuntu-latest` 上安装固定版本的 Bun
和 `just`，然后运行 `just check`。这个 job 不访问 EasyEDA Pro。
[`client-check.yml`](../.github/workflows/client-check.yml) 只能手动触发，目标
runner 带有 `easyeda-pro` 标签。runner 配置见
[GitHub Actions](github-actions.zh.md)。

## 检查失败时

修改设计源并重新构建。不要通过编辑生成的 `.eprj3` 记录来消除检查结果。规则与
电路板冲突时，更新声明的规则或布局，并在设计审查中记录原因。遇到原生 DRC
问题时，在 EasyEDA Pro 中检查对应项目，重建后再次运行 `just client-check`。
