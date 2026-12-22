# easyeda-agent-template

> An EasyEDA Pro hardware template with a declarative design source, guarded import, official checks, reproducible `.eprj3` generation, and a 30-part sample board.

[![Offline CI](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml/badge.svg)](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml)

[English](README.md) | [简体中文](README.zh.md)

This template keeps a circuit definition in `design.json`, builds a Git-friendly
`.eprj3` folder project with the vendored official `easyeda-eprj3-skill`, and runs
project JavaScript through Bun. The root `justfile` handles validation, script
linting, review reports, client checks, and opening the project.

The supported EDA host is a Windows local repository opened from WSL. Windows runs
EasyEDA Pro with its CLI bridge and MCP server; WSL provides Bun and drives all
project commands.

Existing `.eprj3` projects can enter the declarative workflow through a guarded
import. The importer preserves embedded symbol and footprint documents, rebuilds
the project, and requires project-model and design-projection parity before
adoption.

The included `example-env-sensor` project is a USB-C powered ESP32-C3 board with
two schematic sheets, four PCB layers, an AMS1117-3.3 regulator, an SHT31 I2C
sensor, native USB, reset/boot/user controls, a status LED, and UART and OLED
headers.

| Power and USB schematic | MCU and sensor schematic |
| --- | --- |
| ![Power and USB schematic](docs/images/schematic-power.png) | ![MCU and sensor schematic](docs/images/schematic-mcu.png) |

![Env Sensor PCB](docs/images/pcb.png)

## Features

- `design.json` defines the circuit, constraints, placement, and copper tracks.
  Imported or custom parts use embedded `symbolDoc` and `footprintDoc` entries
  under `design.json.libraries`. Generated files live under
  `hardware/<design.name>/`.
- The sample project has 30 parts, two schematic sheets, 315 copper segments,
  70 vias, and a 2600 × 1600 mil four-layer outline.
- The official `easyeda-eprj3-skill` `2.2.13` is pinned under `vendor/`.
- Bun's built-in linter checks every project-maintained JavaScript file with
  zero warnings allowed. `just check` runs it as `just lint-js`.
- Offline gates cover format, design-to-project lock integrity, intent, ERC,
  schematic layout, copper DRC, netlists, pad geometry, and importer round-trip
  checks.
- EasyEDA Pro commands cover native schematic DRC, PCB DRC, netlist export,
  clean rebuild verification, and interactive opening.
- Existing `.eprj3` projects can be inspected and, when fully representable,
  extracted and adopted into `design.json` after a semantic rebuild check.
  The importer ignores empty client tombstones, recovers wire nets from
  connectivity when the saved `NET` value is empty, and blocks unsupported
  features instead of dropping them.
- `just review` writes the official project report and independent netlist audit
  package under `build/`. A successful client build publishes the new project
  and its source lock after every build check passes.
- Hosted Ubuntu CI runs the offline gates and uploads review artifacts. A manual
  workflow targets a self-hosted runner for native client checks, a clean
  rebuild, and review artifacts.
- `just hooks-install` enables the offline pre-commit hook for local changes.
- Project JavaScript runs through Bun, and `justfile` is the single entry point.

## Requirements

- Windows local repository accessed from WSL at `/mnt/<drive>/...`, for example
  `C:\work\easyeda-agent-template` and `/mnt/c/work/easyeda-agent-template`
- Bun `1.5+` in WSL (CI pins `1.5.0`)
- `just` `1.59+` (CI pins `1.59.0`)
- Git
- EasyEDA Pro `4.1.94+` running in Windows with its local CLI bridge and MCP
  server enabled for native checks (verified with `4.1.128`)

## Quick start

1. Select `Use this template` on GitHub, or clone into a local Windows folder such
   as `C:\work\easyeda-agent-template`, then open `/mnt/c/work/easyeda-agent-template`
   from WSL.
2. Run `just hooks-install` to enable the offline pre-commit check.
3. Edit `name`, parts, nets, board outline, coordinates, and tracks in `design.json`.
4. Run `just geometry` to read the real symbol pins and footprint pads.
5. Run `just plan`, then `just build`, to regenerate `hardware/<design.name>`.
6. Run `just check`. With EasyEDA Pro running, run `just client-check`; use
   `just verify` for every offline check plus a clean rebuild.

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

`just check` needs no desktop client and covers script lint, documentation,
every offline EasyEDA gate, and the importer round-trip self-test. It also runs in
hosted Linux CI.

The `geometry`, `plan`, `build`, `verify`, `client-*`, `open`, `verify-import`,
and `adopt-design` recipes require the fixed WSL host layout. They fail when the
repository is outside `/mnt/<drive>/`, then use `just client-doctor` to verify the
Windows executable and local bridge. Client staging stays under `build/.work` on
the same Windows drive. Builds without `ic` parts run a client `importChanges`
pass after offline emission, then restore authored placements and keep existing
tracks and vias.

To bring an existing EasyEDA project into this workflow, start with
`just inspect-project <path>` and follow the [adoption guide](docs/adopting-projects.md).

## Design rules

- In declarative mode, keep `design.json` as the design source. `.esch2`,
  `.epcb2`, and `.eprj3` files are generated output. For new boards, prefer
  `ic` + `lcsc` so EasyEDA Pro resolves the official library device. Imported
  projects keep embedded `symbolDoc` and `footprintDoc` records under
  `design.json.libraries`; resolving those parts by LCSC alone can change pin
  geometry when the system library changes.
- End schematic wires at exact pin connection points and PCB tracks at real pad
  centers. `just geometry` reports both.
- Run `just sync-check` after editing `design.json`. It verifies a SHA-256 lock
  over `design.json` and every file in the generated project. `just build`
  updates the lock after a successful build, and `just check` includes the lock
  check.
- Keep the repository on a Windows drive and do not move client staging into
  `AppData\Local\Temp`. `build/.work` provides the same rollback boundary without
  crossing filesystems.
- Keep `.eprj3`, `.esch2`, and `.epcb2` files as one record per line with LF
  endings. Prettier and generic JSON formatters break this layout.
- Let EasyEDA Pro import the schematic into the PCB. System-library builds do this
  for `ic` parts, and offline-emitted builds run the same import pass when no `ic`
  parts are present. Skipping it can leave `Import Changes: Netlist Error` in
  native DRC even when the netlists match.
- `just drc` passes `design.json` to the official DRC so declared track widths,
  clearance, and NC pins are used instead of the tool's fallback defaults.
- The sample routes `GND` as a track tree on layer four and leaves out a copper
  pour, so offline DRC reports one `D006` warning. Add and verify a ground pour
  before treating the board as production-ready.

## Documentation

| Document | Content |
| --- | --- |
| [docs/using-this-template.md](docs/using-this-template.md) | rename checklist, first build, daily changes |
| [docs/checks.md](docs/checks.md) | offline gates, native client checks, CI boundaries |
| [docs/adopting-projects.md](docs/adopting-projects.md) | inspect, extract, verify, and adopt an existing `.eprj3` project |
| [docs/design-workflow.md](docs/design-workflow.md) | design source, official library parts, coordinates, WSL bridge |
| [docs/github-actions.md](docs/github-actions.md) | hosted CI, self-hosted runner, available Actions |
| [docs/structure.md](docs/structure.md) | what each file and directory is for |
| [AGENTS.md](AGENTS.md) | repository rules for AI coding agents (English only) |
| [Official checks](vendor/easyeda-eprj3-skill/docs/checks.md) | upstream reference for the vendored skill |
| [Client CLI](vendor/easyeda-eprj3-skill/docs/cli.md) | upstream EasyEDA Pro CLI and API guide |

Every page under `docs/` has a `*.zh.md` Simplified Chinese counterpart, and
`README.zh.md` mirrors this file. `AGENTS.md` and the vendored upstream docs are
English-only.

## License

The vendored `easyeda-eprj3-skill` uses the MIT license; see
[`vendor/easyeda-eprj3-skill/LICENSE`](vendor/easyeda-eprj3-skill/LICENSE). Add a
root license before distributing your own design or project.
