# Design workflow notes

本项目是从一次真实 EasyEDA Pro 4.1.128 项目搭建中提炼出的模板。下面记录最容易
踩坑、也最有复用价值的经验。

## 1. 用文件夹格式，不用旧数据库工程

`.eprj3` 是目录 + 逐行 JSON/文本工程，适合 Git：

- `*.eprj3`：工程索引和元数据
- `sch/<schematic>/<page>.esch2`：原理图页和嵌入文档
- `pcb/<pcb>.epcb2`：PCB、封装和设备文档
- `*.ecfg` / `*.evar`：配置与装配变量

旧 `.eprj` / `.eprj2` 是单文件 SQLite 数据库，不适合审查 diff。新项目应始终
使用 `.eprj3`。

每行记录形如：

```text
{"type":"...","ticket":N,"id":"..."}||{...}|
```

因此不要用 Prettier 或普通 JSON 美化器处理这些文件；换行应保持 LF。

## 2. `design.json` 是唯一设计源

推荐流程：

1. 写 `design.json`：器件、网络、板框、原理图坐标、PCB 坐标和显式走线。
2. `just geometry`：从官方库读取真实符号引脚与封装焊盘。
3. `just plan`：在写盘前检查声明、几何和连通。
4. `just build`：生成 `hardware/<design.name>`。
5. `just check` / `just verify` / `just client-check`：分别跑离线与原生门禁。

不要让 GUI 编辑和生成器同时修改同一个生成目录。若要保留 GUI 手工修改，先明确
哪一边是源，再决定是否反向迁移到 `design.json`。

## 3. 真实库器件与客户端导入

本模板的示例使用官方系统库器件，而不是手写符号：

| 器件 | LCSC |
| --- | --- |
| 2 针 2.54 mm 排针 | `C124375` |
| 330 Ω 0603 电阻 | `C23138` |
| 红色 0603 LED | `C2286` |

重建时，`build.js` 会：

- 通过 EasyEDA Pro CLI 解析器件；
- 放置官方符号；
- 让客户端执行 `importChanges`，从原理图生成 PCB 封装和焊盘网络；
- 再用 `design.json` 中声明的坐标和走线覆盖布局/铜线。

只做离线预设器件生成时，原理图与 PCB 逐脚网表可以一致，但 EasyEDA Pro 的
`Import Changes` 检查仍可能显示 `Netlist Error` 徽标。这是本模板最终改用
系统库 + 客户端导入路径的原因。

## 4. 坐标来自几何 API，不来自截图

- 原理图导线端点必须精确落在引脚连接点；导线穿过引脚中段不会连通。
- PCB 走线端点必须落在真实焊盘中心；差几个 mil 就会形成悬空。
- `just geometry` 会给出引脚绝对坐标、封装焊盘绝对坐标、旋转和尺寸。
- 电源/地 flag 也必须有短引线或落在导线端点，否则 ERC 会报电源网络没有 flag。

## 5. WSL 与 Windows 客户端

工作区在 WSL `/home/...`，EasyEDA Pro 是 Windows 应用。官方 CLI 脚本会把路径
原样传给 Windows 进程，因此需要桥接：

- `/mnt/c/...` 转成 `C:\...`；
- WSL 路径用 `wslpath -w` 转成 Windows 可见路径；
- 客户端构建/检查项目先复制到 C 盘临时目录，因为 Electron 对 UNC 路径和
  headless 会话的支持不如本地盘稳定；
- 所有项目宿主侧 JavaScript 仍由 Bun 启动。

## 6. 离线 DRC 与原生 DRC 的边界

离线门禁适合 CI 和快速迭代：

- 格式、结构、引用；
- 设计意图与极性；
- 原理图 ERC 和版面；
- 原理图 ↔ PCB 网表；
- 铜线连通、间距、板边、钻孔和真实焊盘多边形。

它不能替代：

- 原生客户端 DRC；
- 叠层、阻抗和差分约束；
- 铺铜实际填充、孤岛与回流；
- 3D 装配、丝印和生产资料检查；
- Gerber / BOM / 坐标文件复核。

本示例故意没有 GND 铺铜，以保持一个短距离点到点 LED 回流路径，并使模板保持
极小；因此离线 DRC 保留一个 `D006` 提示，但没有 error。

## 7. 秘密与 Git

- `.mcp.json` 可能含本地桥接 bearer token，必须忽略。
- `build/`、临时 staging、`*.tmp` 不提交。
- 生成物源文件保持 LF，`.gitattributes` 已显式声明。
- 发布设计前自行选择并补充根目录许可证；第三方 skill 的 MIT 许可已随源码保留。
