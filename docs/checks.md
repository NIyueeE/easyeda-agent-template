# Checks

> English | [简体中文](checks.zh.md)

Offline checks run in hosted CI. Native checks need a running EasyEDA Pro desktop
client. Running `just` with no arguments invokes `just check`, which is the default
offline gate. `just ci` is the widest local check when a client is available.

## Requirements

- Bun `1.3+` (CI pins `1.3.14`)
- `just` `1.59+` (CI pins `1.59.0`)
- Git
- For native checks: EasyEDA Pro `4.1.94+` (verified with `4.1.128`), a running
  desktop session, and a connected local bridge with external interaction enabled
- For WSL: access to `/mnt/c`, Windows Interop, and an optional `LCEDA_PRO_CLI`
  variable that points to the client executable

## Offline checks

`just check` runs `just docs-check` and every design gate below. None of these
commands start EasyEDA Pro.

| Command | What it checks |
| --- | --- |
| `just docs-check` | English/Chinese page parity, heading and code-block structure, link targets, README documentation index, and `just` recipe references |
| `just validate` | Format, record structure, JSON payload, document headers, required fields, cross-record references, and grouping |
| `just intent` | Polarity, resistor values, and rules declared in `design.json` |
| `just erc` | Pin-level electrical rule checks against `design.json` |
| `just lint` | Schematic placement, wiring geometry, and readability (minimum score 90) |
| `just drc` | Offline copper connectivity, clearances, board-edge checks, and score using rules and NC pins from `design.json` (minimum 90) |
| `just netcheck` | Pin-by-pin comparison of schematic and PCB netlists |
| `just padcheck` | Real pad polygons, holes, solder mask, and board-edge geometry |
| `just check` | `just docs-check` plus every offline gate above |

`just check` stops at the first failing recipe. `just drc` passes `design.json` to
the official DRC, which applies the declared minimum track width, clearance, and
NC pin list. The sample routes `GND` as a track tree on layer four and omits a
ground pour, so it reports one `D006` warning and no errors.

## Native EasyEDA Pro checks

These commands need the desktop client and the local bridge.

| Command | What it does |
| --- | --- |
| `just geometry` | Print symbol pins, footprint pads, rotation, dimensions, and absolute coordinates from the official library |
| `just plan` | Validate the declared design and print the build plan without writing files |
| `just build` | Regenerate `hardware/<design.name>` through EasyEDA Pro |
| `just verify` | Run a clean client build in temporary storage, the build's design gates, and `padcheck` |
| `just ci` | Run `just verify`, then `just check` against the repository project |
| `just client-doctor` | Check the EasyEDA Pro version and bridge connectivity |
| `just client-check` | Run `just client-doctor`, native schematic DRC, netlist export, and native PCB DRC |
| `just client-screenshots` | Export every schematic page and the PCB as PNG files in `build/screenshots` |
| `just open` | Open the generated `.eprj3` project in the visible EasyEDA Pro GUI |

On WSL, the build stages client work on a Windows-visible local drive and copies
the finished project back into the repository. The client build resolves official
library parts, places symbols, runs the client's `importChanges` operation, and
uses the result for later checks.

EasyEDA Pro returns a multi-page schematic export as a ZIP archive. The screenshot
recipe runs `scripts/capture-screenshots.js`, which extracts the PNG entries and
names each page from `design.sheetNames`.

## How the layers fit

```text
edit design.json
  ├─ just geometry / just plan
  └─ just build
       ├─ just check
       └─ just client-check
```

Offline checks are fast, repeatable, and safe on hosted runners. Native checks
exercise the EasyEDA Pro client and its real library data. Passing both still does
not replace stackup review, copper-pour review, 3D clearance checks, or
fabrication output review.

## CI

[`ci.yml`](../.github/workflows/ci.yml) installs pinned versions of Bun and `just`
on `ubuntu-latest`, then runs `just check`. The job does not contact EasyEDA Pro.
[`client-check.yml`](../.github/workflows/client-check.yml) runs only on manual
dispatch and expects a self-hosted `easyeda-pro` runner. See
[GitHub Actions](github-actions.md) for the runner setup.

## When a check fails

Change the design source and rebuild. Do not edit generated `.eprj3` records to
clear a finding. When a rule conflicts with the board, update the declared rule or
the layout and leave a note in the design review. For a native DRC finding, inspect
the reported item in EasyEDA Pro and rerun `just client-check` after rebuilding.
