# EasyEDA Agent Template

[English](README.md) | [简体中文](README.zh.md)

[![Offline CI](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml/badge.svg)](https://github.com/NIYueeE/easyeda-agent-template/actions/workflows/ci.yml)

This repository keeps a circuit definition in `design.json`, builds a Git-friendly
`.eprj3` folder project with the vendored official `easyeda-eprj3-skill`, and runs
host-side JavaScript through Bun. The root `justfile` provides the entry points for
offline validation, EasyEDA Pro client checks, screenshots, and opening the project.

## Default project

The generated example is a routed 5 V LED indicator:

- 2-pin, 2.54 mm through-hole power input `J1`
- 330 Ω, 0603 current-limiting resistor `R1`
- Red 0603 LED `D1`
- Two-layer board, 1150 × 500 mil (29.21 × 12.70 mm)
- 20 mil top-layer tracks for `+5V`, `LED_A`, and `GND`
- Schematic, PCB, official library parts, and netlists ready to open in EasyEDA Pro

| Schematic | PCB |
| --- | --- |
| ![Schematic](docs/images/schematic.png) | ![PCB](docs/images/pcb.png) |

## Included workflow

- `design.json` defines the circuit, constraints, placement, and copper tracks.
- `hardware/example-led/` holds the generated `.eprj3` project.
- The official `easyeda-eprj3-skill` `2.2.13` is pinned in `vendor/`.
- Offline checks cover format, intent, ERC, schematic layout, copper DRC, netlists,
  and pad geometry.
- EasyEDA Pro commands cover client-side schematic DRC, PCB DRC, netlist export,
  screenshots, and interactive opening.
- `scripts/easyeda-cli.js` translates WSL paths for the Windows client, and the
  build scripts stage client work on a Windows-visible drive.
- GitHub Actions run offline checks on hosted Ubuntu runners and provide an optional
  manual workflow for a self-hosted EasyEDA Pro runner.

## Requirements

- Bun `1.3+` (CI pins `1.3.14`)
- `just` `1.59+` (CI pins `1.59.0`)
- Git
- EasyEDA Pro desktop client `4.1.94+` (verified with `4.1.128`)

`just check` runs without EasyEDA Pro. `just build`, `just verify`, and
`just client-*` need a running desktop client with access to the system library.

The current setup was verified in WSL with Windows EasyEDA Pro. Offline checks work
on other platforms. Client commands may need changes to the path handling in
`scripts/easyeda-cli.js` on native Linux, macOS, or Windows.

## Start a project

1. Select `Use this template` on GitHub, or clone the repository directly.
2. Change `name`, parts, coordinates, and tracks in [`design.json`](design.json).
3. Run `just geometry` to read the real symbol pins and footprint pads.
4. Run `just plan` to check the declarations and connectivity before writing files.
5. Run `just build` to regenerate `hardware/<design.name>` through EasyEDA Pro.
6. Run `just check`. With a desktop client available, also run `just client-check`.
7. Run `just verify` or `just ci` when you need a clean rebuild and every gate.

Changing `name` in `design.json` updates `hardware/<name>` automatically. Remove
`hardware/example-led` after your own project has been generated.

## Common commands

| Command | Purpose | Needs client |
| --- | --- | --- |
| `just` / `just check` | Run all offline gates; default entry point | No |
| `just geometry` | Print symbol pins, footprint pads, and absolute coordinates | Yes |
| `just plan` | Validate the design without writing generated files | Yes |
| `just build` | Rebuild `.eprj3` from `design.json` and copy it into the repository | Yes |
| `just validate` | Check format, structure, and references | No |
| `just intent` | Check polarity, resistor range, and declared design intent | No |
| `just erc` | Run pin-level ERC against `design.json` | No |
| `just lint` | Check schematic layout and readability | No |
| `just drc` | Run the offline copper, clearance, connectivity, and outline DRC | No |
| `just netcheck` | Compare schematic and PCB netlists pin by pin | No |
| `just padcheck` | Check pad, hole, solder-mask, and board-edge geometry | No |
| `just verify` | Clean rebuild and full gates in temporary storage | Yes |
| `just ci` | `verify` plus `check` on the repository project | Yes |
| `just client-doctor` | Check the desktop client version and bridge | Yes |
| `just client-check` | Run native schematic DRC, PCB DRC, and netlist export | Yes |
| `just client-screenshots` | Write schematic and PCB PNGs to `build/screenshots` | Yes |
| `just open` | Open the generated project in the EasyEDA Pro GUI | Yes |

For example:

```bash
just check
just geometry | head
just build
just client-check
just ci
```

## Design rules

- Keep `design.json` as the only design source. `.esch2`, `.epcb2`, and `.eprj3`
  files are generated output.
- Define system-library parts with `ic` and `lcsc` so EasyEDA Pro resolves the real
  symbol and footprint.
- Regenerate with `just build`. Avoid editing the generated project in the GUI at
  the same time.
- End schematic wires at exact pin connection points. Use `just geometry` instead
  of estimating positions from a symbol drawing.
- End PCB tracks at real pad centers. A few mils can leave a track disconnected.
- Keep `.eprj3`, `.esch2`, and `.epcb2` files as one record per line with LF line
  endings. Prettier and generic JSON formatters break this format.
- Let EasyEDA Pro import the schematic into the PCB. Offline preset generation can
  produce matching pin-level netlists while the client still shows
  `Import Changes: Netlist Error`. The library and import path in this template
  avoids that stale badge.
- The example omits a ground pour on purpose, so offline DRC reports `D006` as a
  warning. Larger boards should plan and fill pours in EasyEDA Pro, then run the
  native checks again.

## Check layers

```text
edit design.json
  └─ just plan / just geometry
       └─ just build              (official skill + EasyEDA Pro import)
            ├─ just check         (offline, fast, CI-safe)
            └─ just client-check  (native EasyEDA Pro DRC and netlist)
```

Offline gates run on a hosted Ubuntu runner without a GUI. Native gates need the
desktop client, a user session, and the system library. Both layers matter: offline
DRC does not replace client DRC, stackup review, or manufacturing rules.

## GitHub Actions

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) installs pinned versions of
  Bun and `just` on `ubuntu-latest`, then runs `just check`.
- [`.github/workflows/client-check.yml`](.github/workflows/client-check.yml) runs
  only when started manually on a self-hosted runner with the `easyeda-pro` label.
- [`.github/dependabot.yml`](.github/dependabot.yml) checks for updates to the
  SHA-pinned Actions every week.

As of 2026-12-22, no official EasyEDA Pro Marketplace Action was found that could
start the desktop client reliably on a hosted runner. Community projects keep
offline `.eprj3` checks on hosted runners and run native client checks locally or on
a self-hosted runner. This template follows the same split. See the
[English notes](docs/github-actions.md) or
[Chinese notes](docs/github-actions.zh.md) for details.

## Repository layout

```text
.
├── design.json
├── justfile
├── AGENTS.md
├── scripts/
│   ├── build-project.js
│   ├── easyeda-cli.js
│   ├── stage-client-project.js
│   └── eda-pcb-drc.js
├── vendor/easyeda-eprj3-skill/
├── hardware/example-led/
├── .github/workflows/
└── docs/
```

Reports, exported netlists, screenshots, and temporary folders under `build/` are
local artifacts and remain untracked. `.mcp.json` can contain a local bridge token
and is ignored by default.

## Documentation

| Topic | English | 中文 |
| --- | --- | --- |
| Design workflow | [design-workflow.md](docs/design-workflow.md) | [design-workflow.zh.md](docs/design-workflow.zh.md) |
| GitHub Actions | [github-actions.md](docs/github-actions.md) | [github-actions.zh.md](docs/github-actions.zh.md) |
| Agent rules | [AGENTS.md](AGENTS.md) | English only |
| Official checks | [checks.md](vendor/easyeda-eprj3-skill/docs/checks.md) | Upstream only |
| Client CLI | [cli.md](vendor/easyeda-eprj3-skill/docs/cli.md) | Upstream only |

## Git hygiene

- `.gitattributes` keeps EDA source files and project scripts on LF line endings.
- `build/`, `.tmp/`, and `vendor/easyeda-eprj3-skill/tmp/` stay out of Git.
- `.mcp.json` and local client configuration stay out of Git.
- Update generated files by running `just build`; do not edit both `design.json` and
  the generated project at the same time.

## License

The vendored `easyeda-eprj3-skill` files use the MIT license. The license text is at
[`vendor/easyeda-eprj3-skill/LICENSE`](vendor/easyeda-eprj3-skill/LICENSE). Add a
root license before distributing your own design or project.
