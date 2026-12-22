# Design workflow notes

> English | [简体中文](design-workflow.zh.md)

EasyEDA Pro `.eprj3` projects store source data as a directory of line-oriented
text files. The workflow below was verified with EasyEDA Pro 4.1.128 and focuses on
repeatable generation and checks that catch real connectivity errors.

## Example project

The included `example-env-sensor` project is a 30-part environmental sensor node:

- Two schematic sheets, `Power_USB` and `MCU_Sensor`
- USB-C input with 5.1 kΩ CC resistors, an AMS1117-3.3 regulator, and decoupling
- ESP32-C3-WROOM-02-N4 with native USB, UART and OLED headers, reset/boot/user
  buttons, and a status LED
- SHT31-DIS-B2.5kS I2C temperature and humidity sensor with pull-up resistors
- Four-layer PCB, 2600 × 1600 mil, with 315 routed copper segments and 70 vias
- 6 mil minimum track width for fine-pitch fanouts and 10 mil copper clearance

The schematic, PCB, official library parts, and netlists open in EasyEDA Pro.

## Use the folder format

The `.eprj3` format maps each source type to its own file:

- `*.eprj3`: project index and metadata
- `sch/<schematic>/<page>.esch2`: schematic page and embedded documents
- `pcb/<pcb>.epcb2`: PCB, footprint, and device documents
- `*.ecfg` and `*.evar`: configuration and assembly variants

Legacy `.eprj` and `.eprj2` projects use a single SQLite database and are hard to
review in Git. Use `.eprj3` for new projects.

Each record occupies one line:

```text
{"type":"...","ticket":N,"id":"..."}||{...}|
```

Prettier and generic JSON formatters break this layout. Keep one record per line
and use LF line endings.

## Keep `design.json` as the source

The repeatable workflow starts with a declarative design file:

1. Put parts, nets, board dimensions, schematic coordinates, PCB coordinates, and
   copper tracks in `design.json`.
2. Run `just geometry` to read real symbol pins and footprint pads from the official
   library.
3. Run `just plan` to check declarations, geometry, and connectivity before any file
   is written.
4. Run `just build` to create `hardware/<design.name>`.
5. Run `just check` for the offline gates. With EasyEDA Pro running, run
   `just client-check`; for a clean rebuild followed by the offline gates, run
   `just ci`.

Do not edit the generated project in the GUI while also changing `design.json`.
Choose which side is the source. If a GUI edit needs to persist, move that change
back into `design.json` and rebuild.

`just sync-check` compares the design file with the generated project for part
placement, schematic wires, board outline, copper layer count, PCB placement,
tracks, and vias. It runs inside `just check`, so an older committed project fails
even when that project would pass its own ERC and DRC. Rebuild after a layout,
copper, or naming change.

Optional `meta` fields such as `function`, `input`, `mcu`, `layers`, `package`, and
`interfaces` feed the official project report. Keep `meta.layers` equal to
`board.layers`; `just sync-check` verifies that pair.

## Resolve parts through the official library

The example uses official system-library devices:

| Part | LCSC |
| --- | --- |
| `J1` USB-C receptacle, `TYPE-C-USB-5-s` | `C9900006502` |
| `U1` AMS1117-3.3 regulator | `C6186` |
| `U2` ESP32-C3-WROOM-02-N4 module | `C2934560` |
| `U3` SHT31-DIS-B2.5kS sensor | `C80862` |
| `H1`, `H2` 4-pin 2.54 mm headers | `C124378` |

During a build, `build.js` uses the EasyEDA Pro CLI to resolve each device, places
the official symbol, runs the client's `importChanges` operation to create PCB
footprints and pad nets, then applies the coordinates and tracks from
`design.json`.

Declare system-library devices in `design.json` with their `ic` and `lcsc` fields
so EasyEDA Pro resolves the real symbol and footprint.

Offline preset generation can produce a matching pin-level netlist while the
EasyEDA Pro client still displays `Import Changes: Netlist Error`. The system
library plus client import path avoids that stale badge.

## Take coordinates from the geometry API

- Schematic wires must end on pin connection points. A wire that passes through the
  middle of a pin does not connect.
- PCB tracks must end on real pad centers. A difference of a few mils can leave a
  track floating.
- `just geometry` reports absolute pin coordinates, footprint pad coordinates,
  rotation, and dimensions.
- Power and ground flags need a short wire or must sit on a wire endpoint. ERC
  reports a supply net without a flag when the flag is not connected.

## Bridge WSL projects to the Windows client

The workspace can live under WSL `/home/...` while EasyEDA Pro runs as a Windows
application. The official CLI passes paths to the Windows process, so the project
adds a small path bridge:

- `/mnt/c/...` paths become `C:\...`.
- WSL paths use `wslpath -w` to produce a Windows-visible path.
- Client build and check work runs in a Windows local temporary directory.
  Electron handles local drives more reliably than UNC paths in headless sessions.
- A build writes into temporary storage, runs the build gates, project report, and
  netlist audit, then replaces `hardware/<design.name>` only after every step
  passes. Published files are normalized to mode `0644` so WSL copies do not add
  executable-bit churn to Git.
- Project host scripts still run through Bun.

## Know what offline checks cover

Offline gates support CI and fast iteration. They check:

- format, structure, and references;
- source-to-project placement, wire, board, layer, track, and via parity;
- declared design intent and polarity;
- schematic ERC and layout;
- the schematic and PCB netlists;
- copper connectivity, clearances, board edges, drills, and true pad polygons.

Native verification remains necessary for:

- EasyEDA Pro client DRC;
- the native safe-spacing, via, and track rule set stored in the client project;
- stackup, impedance, and differential constraints;
- actual copper-pour fill, islands, and return paths;
- 3D assembly, silkscreen, and production checks;
- Gerber, BOM, and pick-and-place review.

The sample routes `GND` as a copper tree on layer four and leaves out a ground
pour. Offline DRC therefore reports one `D006` warning and no errors. Add a ground
pour only after EasyEDA Pro has generated and verified the fill.

## Keep generated data and secrets out of Git

- `.mcp.json` can contain a local bridge bearer token. Keep it ignored.
- Do not commit `build/`, temporary staging directories, or `*.tmp`.
- Keep EDA source files on LF and declare that in `.gitattributes`.
- Choose a root license before publishing your own design. The third-party skill
  keeps its MIT license under `vendor/`.
