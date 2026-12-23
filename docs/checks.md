# Checks

> English | [简体中文](checks.zh.md)

Offline checks run in hosted CI. Native checks need a running EasyEDA Pro desktop
client. Running `just` with no arguments invokes `just check`, which is the default
offline gate. `just verify` is the widest local check when a client is available.
Project JavaScript runs through Bun `1.5+`. `just lint-js` runs Bun's strict
linter over every maintained script; the pinned `vendor/` snapshot is excluded.

## Requirements

- WSL with the repository on a Windows drive at `/mnt/<drive>/...` for native
  client commands
- Bun `1.5+` in WSL (CI pins `1.5.0`)
- `just` `1.59+` (CI pins `1.59.0`)
- Git
- EasyEDA Pro `4.1.94+` running in Windows with its local CLI bridge and MCP
  server enabled (verified with `4.1.128`)
- An optional `LCEDA_PRO_CLI` variable that points to the Windows executable as a
  `/mnt/<drive>/...` path

## Offline checks

`just check` runs `just lint-js`, `just docs-check`, and every design gate below.
None of these commands start EasyEDA Pro. Offline checks also run on hosted Linux
CI, which does not need to satisfy the Windows-drive client host layout.

| Command | What it checks |
| --- | --- |
| `just lint-js` | Bun's strict lint rules from `bunfig.toml` across every project-maintained JavaScript file |
| `just docs-check` | English/Chinese page parity, heading and code-block structure, link targets, README documentation index, and `just` recipe references |
| `just validate` | Format, record structure, JSON payload, document headers, required fields, cross-record references, and grouping |
| `just sync-check` | SHA-256 lock covering `design.json` and every file in the generated project |
| `just intent` | Polarity, resistor values, and rules declared in `design.json` |
| `just erc` | Pin-level electrical rule checks against `design.json` |
| `just lint` | Schematic placement, wiring geometry, and readability (minimum score 90) |
| `just drc` | Offline copper connectivity, clearances, board-edge checks, and score using rules and NC pins from `design.json` (minimum 90) |
| `just netcheck` | Pin-by-pin comparison of schematic and PCB netlists |
| `just padcheck` | Real pad polygons, holes, solder mask, and board-edge geometry |
| `just check` | `just lint-js`, `just docs-check`, `just sync-check`, every design gate above, and the offline importer self-test |

`just check` stops at the first failing recipe. `just drc` passes `design.json` to
the official DRC, which applies the declared minimum track width, clearance, and
NC pin list. The sample routes `GND` as a track tree on layer four and omits a
ground pour, so it reports one `D006` warning and no errors.

`just hooks-install` sets `core.hooksPath` to `.githooks`. The pre-commit hook
runs `just check` before each commit.

## Existing project adoption

`just build` generates an `.eprj3` project from `design.json`. The commands below
convert in the other direction, from an existing `.eprj3` project to a guarded
`design.json`. `just inspect-project` and `just extract-design` run offline.
`just verify-import` and `just adopt-design` require the WSL Windows-drive host
and a running EasyEDA Pro client. See
[Adopting existing projects](adopting-projects.md) for the full contract.

| Command | What it does |
| --- | --- |
| `just inspect-project <project>` | Write `build/import/<name>/project-model.json` and `report.md` without modifying the source |
| `just extract-design <project>` | Write a draft `design.json` only when every feature is representable |
| `just verify-import <project>` | Rebuild under `build/.work` on the Windows drive, run strict gates, and compare semantics with the source |
| `just adopt-design <project>` | Verify, back up current files, write `design.json`, and publish the project and lock |

For projects with unsupported features, keep the `.eprj3` project as the native
source. `just inspect-project` still produces a readable model.

## Review artifacts

`just review` reads the generated project without starting EasyEDA Pro:

| Command | Output |
| --- | --- |
| `just review` | Writes `build/project-report.md` and `build/netlist-audit.json`; fails when the audit's `mechanical.ok` is false |

When `build/build-report.json` exists from a recent `just build` or `just verify`,
`just review` uses it to fill in the gate results.

## Native EasyEDA Pro checks

These commands need the desktop client and the local bridge.

| Command | What it does |
| --- | --- |
| `just geometry` | Print symbol pins, footprint pads, rotation, dimensions, and absolute coordinates from the official library |
| `just plan` | Validate the declared design and print the build plan without writing files |
| `just build` | Rebuild under `build/.work`, stage embedded libraries, run the official build gates, `padcheck`, and the client import pass, then publish `hardware/<design.name>` and its lock |
| `just verify` | Run `just check`, then rebuild from `design.json` under `build/.work` and verify without publishing |
| `just client-doctor` | Check the WSL host layout, Windows executable, EasyEDA Pro version, and bridge connectivity |
| `just client-check` | Run `just client-doctor`, native schematic DRC, netlist export, and native PCB DRC |
| `just open` | Open the generated `.eprj3` project in the visible EasyEDA Pro GUI |

`just geometry` writes its JSON document to stdout and sends host diagnostics to
stderr, so redirected output remains valid JSON.

Client commands require WSL, a repository under `/mnt/<drive>/`, Bun `1.5+`, and
the Windows EasyEDA Pro executable. `just client-doctor` verifies the version and
local CLI bridge against the running Windows client; MCP sessions use the same
EasyEDA Pro instance. The build stages work under `build/.work` on the Windows
drive, checks the temporary project, then replaces the last good project and
source lock under `hardware/`. The client build resolves system-library `ic`
parts, places symbols, and runs the client's `importChanges` operation. For builds
without `ic` parts, it runs the same import pass after offline emission, restores
the authored placements, and keeps existing tracks and vias.

`design.json` supplies the rules used by the build and offline DRC. The EasyEDA
Pro project keeps its own native safe-spacing, via, and track rules. The build
enables the declared copper layers but does not rewrite that complete native rule
set, so inspect it in the client before sign-off.

## How the layers fit

```text
edit design.json
  ├─ just sync-check (fails until the project is rebuilt)
  ├─ just geometry / just plan
  └─ just build
       ├─ just check
       ├─ just review
       └─ just client-check
```

Offline checks are fast, repeatable, and safe on hosted runners. Native checks
exercise the EasyEDA Pro client and its real library data. Passing both still does
not replace stackup review, copper-pour review, 3D clearance checks, or
fabrication output review.

## CI

[`ci.yml`](../.github/workflows/ci.yml) installs pinned versions of Bun and `just`
on `ubuntu-latest`, runs `just check` and `just review`, uploads the review files,
and confirms the working tree stays clean. `just check` includes Bun lint and the
importer self-test. The job does not contact EasyEDA Pro.
[`client-check.yml`](../.github/workflows/client-check.yml) runs only on manual
dispatch and expects a self-hosted `easyeda-pro` runner whose checkout workspace is
configured on a Windows drive under `/mnt/<drive>/`. Each run executes native
client checks, a clean rebuild, all offline checks, and review generation, then
uploads the report and audit. See
[GitHub Actions](github-actions.md) for the runner setup.

## When a check fails

Change the design source and rebuild. A sync failure means `design.json` or the
generated project changed after the last build, so run `just build` before treating
the finding as a layout problem. When a rule conflicts with the board, update the
declared rule or the layout and leave a note in the design review. For a native DRC
finding, inspect the reported item in EasyEDA Pro and rerun `just client-check`
after rebuilding.

If `just client-doctor` reports `CLI_NOT_CONNECTED`, launch EasyEDA Pro in Windows
or run `easyeda-pro activate`, then retry. The MCP HTTP endpoint and desktop CLI
bridge start separately; a successful MCP request does not show that the bridge is
connected.
