# easyeda-agent-template

> An EasyEDA Pro hardware template with a declarative design source, official offline checks, and reproducible `.eprj3` generation.

[![Offline CI](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml/badge.svg)](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml)

[English](README.md) | [简体中文](README.zh.md)

This template keeps a circuit definition in `design.json`, builds a Git-friendly
`.eprj3` folder project with the vendored official `easyeda-eprj3-skill`, and runs
project JavaScript through Bun. The root `justfile` is the entry point for
validation, client checks, screenshots, and opening the project.

| Schematic | PCB |
| --- | --- |
| ![Schematic](docs/images/schematic.png) | ![PCB](docs/images/pcb.png) |

## Features

- `design.json` defines the circuit, constraints, placement, and copper tracks.
  Generated files live under `hardware/<design.name>/`.
- The official `easyeda-eprj3-skill` `2.2.13` is pinned under `vendor/`.
- Offline gates cover format, intent, ERC, schematic layout, copper DRC, netlists,
  and pad geometry.
- EasyEDA Pro commands cover native schematic DRC, PCB DRC, netlist export,
  screenshots, clean rebuild verification, and interactive opening.
- Hosted Ubuntu CI runs the offline gates. A manual workflow targets a self-hosted
  runner for native client checks.
- Project JavaScript runs through Bun, and `justfile` is the single entry point.

## Requirements

- Bun `1.3+` (CI pins `1.3.14`)
- `just` `1.59+` (CI pins `1.59.0`)
- Git
- EasyEDA Pro desktop client `4.1.94+` for native checks (verified with `4.1.128`)

## Quick start

1. Select `Use this template` on GitHub, or clone the repository.
2. Edit `name`, parts, nets, board outline, coordinates, and tracks in `design.json`.
3. Run `just geometry` to read the real symbol pins and footprint pads.
4. Run `just plan`, then `just build`, to regenerate `hardware/<design.name>`.
5. Run `just check`. With EasyEDA Pro running, run `just client-check` as well.

```bash
just check
just geometry
just build
just client-check
just ci
```

`just check` needs no desktop client and covers documentation plus every offline
EasyEDA gate. The `build`, `verify`, and `client-*` recipes need a running EasyEDA
Pro client and access to the system library. The current bridge was verified in WSL
with Windows EasyEDA Pro. Native Linux, macOS, or Windows setups may need changes
in `scripts/easyeda-cli.js`.

## Design rules

- Keep `design.json` as the only design source. `.esch2`, `.epcb2`, and `.eprj3`
  files are generated output.
- End schematic wires at exact pin connection points and PCB tracks at real pad
  centers. `just geometry` reports both.
- Keep `.eprj3`, `.esch2`, and `.epcb2` files as one record per line with LF
  endings. Prettier and generic JSON formatters break this layout.
- Let EasyEDA Pro import the schematic into the PCB. Offline preset generation can
  match the netlist while the client still shows `Import Changes: Netlist Error`.
- The example omits a ground pour on purpose, so offline DRC reports one `D006`
  warning. Larger boards should plan and fill pours in EasyEDA Pro, then rerun the
  native checks.

## Documentation

| Document | Content |
| --- | --- |
| [docs/using-this-template.md](docs/using-this-template.md) | rename checklist, first build, daily changes |
| [docs/checks.md](docs/checks.md) | offline gates, native client checks, CI boundaries |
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
