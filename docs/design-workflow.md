# Design workflow notes

> English | [简体中文](design-workflow.zh.md)

EasyEDA Pro `.eprj3` projects store source data as a directory of line-oriented
text files. The workflow below was verified with EasyEDA Pro 4.1.128 and focuses on
repeatable generation and checks that catch real connectivity errors.

## Example project

The included project is a routed 5 V LED indicator:

- 2-pin, 2.54 mm through-hole power input `J1`
- 330 Ω, 0603 current-limiting resistor `R1`
- Red 0603 LED `D1`
- Two-layer board, 1150 × 500 mil (29.21 × 12.70 mm)
- 20 mil top-layer tracks for `+5V`, `LED_A`, and `GND`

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

## Resolve parts through the official library

The example uses official system-library devices:

| Part | LCSC |
| --- | --- |
| 2-pin, 2.54 mm header | `C124375` |
| 330 Ω, 0603 resistor | `C23138` |
| Red 0603 LED | `C2286` |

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
- Client build and check work is copied to a Windows local temporary directory.
  Electron handles local drives more reliably than UNC paths in headless sessions.
- Project host scripts still run through Bun.

## Know what offline checks cover

Offline gates support CI and fast iteration. They check:

- format, structure, and references;
- declared design intent and polarity;
- schematic ERC and layout;
- the schematic and PCB netlists;
- copper connectivity, clearances, board edges, drills, and true pad polygons.

Native verification remains necessary for:

- EasyEDA Pro client DRC;
- stackup, impedance, and differential constraints;
- actual copper-pour fill, islands, and return paths;
- 3D assembly, silkscreen, and production checks;
- Gerber, BOM, and pick-and-place review.

The example omits a GND pour to keep a short point-to-point return path and a small
template. Offline DRC therefore reports one `D006` warning and no errors.

## Keep generated data and secrets out of Git

- `.mcp.json` can contain a local bridge bearer token. Keep it ignored.
- Do not commit `build/`, temporary staging directories, or `*.tmp`.
- Keep EDA source files on LF and declare that in `.gitattributes`.
- Choose a root license before publishing your own design. The third-party skill
  keeps its MIT license under `vendor/`.
