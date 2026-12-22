# Design workflow notes

> English | [简体中文](design-workflow.zh.md)

EasyEDA Pro `.eprj3` projects store source data as a directory of line-oriented
text files. The workflow below was verified with EasyEDA Pro 4.1.128 and focuses on
repeatable generation and checks that catch real connectivity errors.

`design.json` is the declarative source. `just build` generates the `.eprj3` folder
from it, and the importer converts a representable `.eprj3` folder back into
`design.json`.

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
4. Run `just build` to create `hardware/<design.name>` and its source lock.
5. Run `just check` for the offline gates. With EasyEDA Pro running, run
   `just client-check`; run `just verify` for all offline checks plus a clean
   rebuild.

This is the `design.json -> hardware/<design.name>` direction. The build stages
embedded libraries, applies authored placement and copper data, and runs the same
client import path used by new system-library projects.

Do not edit the generated project in the GUI while also changing `design.json`.
Choose which side is the source. If a GUI edit needs to persist, move that change
back into `design.json` and rebuild.

`just sync-check` verifies a SHA-256 lock over `design.json` and every generated
project file. It runs inside `just check`, so any source or generated-file edit
without a rebuild fails even when the old project would pass its own ERC and DRC.
The lock is stored at `hardware/<design.name>.lock.json`.

Optional `meta` fields such as `function`, `input`, `mcu`, `layers`, `package`, and
`interfaces` feed the official project report. Keep `meta.layers` equal to
`board.layers`; `just sync-check` verifies that pair.

## Run project scripts with Bun

Every project-maintained JavaScript file runs through Bun `1.5+`. `just lint-js`
invokes `bun lint --max-warnings 0` with the strict categories and rules in
`bunfig.toml`. The pinned upstream snapshot under `vendor/` is excluded.
`just check` includes the lint pass.

## Adopt an existing project

This is the reverse direction, `.eprj3 -> design.json`. An existing project can
enter the declarative workflow without editing record files by hand. The source
project stays unchanged until a temporary rebuild matches it semantically.

1. Run `just inspect-project <project>` to validate the source and write a semantic
   model plus a capability report under `build/import/<name>/`. Embedded symbol and
   footprint documents are preserved, empty client tombstones are ignored, and wire
   nets are recovered from connected flags, ports, and named pins when the saved
   `NET` value is empty.
2. Run `just extract-design <project>` to write a draft `design.json` when every
   feature is representable. Imported parts reference the embedded documents through
   `design.json.libraries`.
3. Run `just verify-import <project>` to rebuild the draft with EasyEDA Pro and
   compare the source project model with the rebuilt model. The check also
   re-extracts the rebuilt project and compares that design projection with the
   draft, covering placement, wiring, nets, blocks, libraries, tracks, vias, and
   board structure.
4. Run `just adopt-design <project>` to back up the current source and generated
   project, write `design.json`, and publish its generated project and lock.

Projects with copper pours, bottom-side placement, non-rectangular outlines,
custom native rules, or other unsupported features keep `.eprj3` as their
native source. See [Adopting existing projects](adopting-projects.md).

## Resolve parts through the official library

The example uses official system-library devices:

| Part | LCSC |
| --- | --- |
| `J1` USB-C receptacle, `TYPE-C-USB-5-s` | `C9900006502` |
| `U1` AMS1117-3.3 regulator | `C6186` |
| `U2` ESP32-C3-WROOM-02-N4 module | `C2934560` |
| `U3` SHT31-DIS-B2.5kS sensor | `C80862` |
| `H1`, `H2` 4-pin 2.54 mm headers | `C124378` |

For system-library parts, the build uses the EasyEDA Pro CLI to resolve each `ic`
device, places the official symbol, and runs the client's `importChanges` operation
to create PCB footprints and pad nets. It then applies the coordinates and tracks
from `design.json`.

Declare system-library devices in `design.json` with their `ic` and `lcsc` fields
so EasyEDA Pro resolves the real symbol and footprint.

Imported or custom parts keep complete `symbolDoc` and `footprintDoc` records in
`design.json.libraries`. `scripts/lib/project-build.js` stages those records for the
official builder. When a design has no `ic` parts, the wrapper runs the same client
`importChanges` pass after offline emission, restores the authored placements, and
keeps existing tracks and vias. This avoids the stale `Import Changes: Netlist
Error` badge that can appear when only offline preset files are written.

## Take coordinates from the geometry API

- Schematic wires must end on pin connection points. A wire that passes through the
  middle of a pin does not connect.
- PCB tracks must end on real pad centers. A difference of a few mils can leave a
  track floating.
- `just geometry` reports absolute pin coordinates, footprint pad coordinates,
  rotation, and dimensions.
- Power and ground flags need a short wire or must sit on a wire endpoint. ERC
  reports a supply net without a flag when the flag is not connected.

## Use the fixed WSL host layout

The supported EDA host is fixed:

- Keep the repository on a Windows local drive, for example
  `C:\work\easyeda-agent-template`, and open it from WSL at
  `/mnt/c/work/easyeda-agent-template`.
- Run EasyEDA Pro `4.1.94+` in Windows with its local CLI bridge and MCP server
  enabled. `just` targets use the CLI bridge against the same client; agent
  sessions use the MCP server.
- Run Bun `1.5+` and `just` inside WSL. Client commands fail when the repository
  is outside `/mnt/<drive>/`.

The path bridge accepts Windows drive paths only:

- `/mnt/<drive>/...` paths become `C:\...` before they reach the Windows client.
- UNC WSL paths are rejected, so EasyEDA Pro does not receive
  `\\wsl.localhost\...` paths for EDA files.
- Client builds, client-check copies, and plan/geometry scratch stay in
  `build/.work` on the same Windows drive, keeping every EDA file inside the
  Windows workspace.
- A build writes into `build/.work`, runs the official build gates and `padcheck`,
  writes the source lock, then replaces `hardware/<design.name>` and its lock only
  after every step passes. Published files are normalized to mode `0644` so WSL
  does not add executable-bit churn to Git.
- Project host scripts run through Bun in WSL.

## Know what offline checks cover

Offline gates support CI and fast iteration. They check:

- Bun's strict JavaScript lint rules and English/Chinese documentation parity;
- format, structure, and references;
- the SHA-256 source lock for `design.json` and the generated project;
- declared design intent and polarity;
- schematic ERC and layout;
- the schematic and PCB netlists;
- copper connectivity, clearances, board edges, drills, and true pad polygons;
- the offline `.eprj3 -> design.json -> .eprj3 -> design.json` importer round-trip.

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

- `.mcp.json` can contain a local MCP or bridge bearer token. Keep it ignored.
- Do not commit `build/`, temporary staging directories, or `*.tmp`.
- Keep EDA source files on LF and declare that in `.gitattributes`.
- Choose a root license before publishing your own design. The third-party skill
  keeps its MIT license under `vendor/`.
