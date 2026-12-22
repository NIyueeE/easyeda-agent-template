# Adopting existing projects

> English | [简体中文](adopting-projects.zh.md)

An existing EasyEDA Pro project can enter the declarative workflow through a
guarded import. The process extracts a declarative source, rebuilds it under
`build/.work` on the Windows drive, and compares the rebuilt result with the
original `.eprj3` project. Inspection, extraction, and verification leave the
source unchanged.

## Source modes

| Mode | Source of truth | Use |
| --- | --- | --- |
| Declarative | `design.json` | New boards and projects rebuilt from system-library or inline parts |
| Declarative with embedded libraries | `design.json` including `libraries` | Imported boards whose embedded symbol and footprint geometry must stay intact |
| Native | `.eprj3` folder project | Existing boards with features that `design.json` cannot represent |

An import moves a project into declarative mode only when every feature is
representable and the rebuilt project passes both project-model parity and
design-projection parity.

## Inspect and extract

```bash
just inspect-project path/to/MyBoard
just extract-design path/to/MyBoard
```

`just inspect-project` runs without EasyEDA Pro. It validates the source with the
official format validator, reads the project and schematic files, and writes:

- `build/import/<name>/project-model.json`, a machine-readable model;
- `build/import/<name>/report.md`, grouped by capability and issue code.

Real client saves keep empty-body records for deleted objects. The importer counts
these tombstones, ignores them, and keeps the full detail in `project-model.json`.
It also resolves a wire's net name from connected power flags, ports, and named
pins when the saved `NET` value is empty. A wire with no recoverable net name
still blocks extraction.

`just extract-design` writes `build/import/<name>/design.json` only when no
unsupported feature remains. The draft stores embedded symbol and footprint
documents under a top-level `libraries` map. Each part references those entries
through `symbol` and `footprint` fields and keeps any available `lcsc`,
`manufacturerPart`, `value`, and display name. When extraction is blocked, the
command removes any stale draft and exits nonzero.

## Verify the conversion

```bash
just verify-import path/to/MyBoard
```

This command requires the WSL Windows-drive host and a running Windows EasyEDA
Pro client with its CLI bridge and MCP server enabled. It rebuilds the extracted
design under `build/.work` on the same Windows drive and runs the official build
gates, `padcheck`, and the stricter layout and DRC score thresholds. The build
wrapper stages `design.json.libraries` for the vendored build script, restores
LCSC, manufacturer, and value attributes, and runs the client's `importChanges`
pass for designs without `ic` parts. The placement pass keeps the authored
positions and preserves existing tracks and vias.

The command then checks equality in both directions:

1. The source project model and the rebuilt project model must match.
2. Re-extracting the rebuilt project must match the extracted design on every
   canonical field compared by the importer.

Project-model parity compares sheet names, part identities, pins, embedded library
fingerprints, schematic placement, wires, flags, ports, block frames, board
dimensions and layers, PCB mode and rules, component placement, tracks, vias, and
power directions. Library fingerprints hash the symbol and footprint records
after the document header, so pin geometry, pad geometry, and silkscreen artwork
are checked together.

Results are written to `build/import/<name>/parity.json` and
`build/import/<name>/parity-report.md`. Any difference stops the flow.

## Adopt the source

```bash
just adopt-design path/to/MyBoard
```

Adoption runs the same verification first. On success, it backs up the current
`design.json` and any matching or previous `hardware/<name>` project and lock
under `build/import/<name>/backup/`. It then writes the extracted `design.json`,
publishes the rebuilt project and lock atomically, and removes the previous
generated project when the project name changes. A failed build restores the
previous `design.json` and leaves the previous project and lock intact.

The backup and replacement facts are recorded in
`build/import/<name>/adoption.json`. After adoption, run `just check`,
`just verify`, `just client-check`, and `just review` before continuing work.

## Recovered, inferred, and rejected

| Class | Contents |
| --- | --- |
| Recovered | Project and sheet names, embedded symbol and footprint documents, system or custom library parts, LCSC and manufacturer metadata, values and display names, 3D model metadata, pin nets, schematic placement, wires, power flags, ports, block frames, PCB placement, tracks, vias, board size, and enabled copper layers |
| Inferred | Power rail directions, block membership, unconnected pins recorded as `NC`, PCB mode, DRC rule floors, and wire nets derived from connectivity |
| Reported as missing | `description`, `meta`, `expect`, polarity and role markers, `autoNC`, `multiUnitBase`, net widths and classes, frame options, `pcb.review`, custom schematic name overrides, power flag and net port artwork, and device metadata outside name, value, LCSC, manufacturer part, and 3D model |
| Rejected | Copper pours, fills, and regions; bottom-side placement; non-rectangular boards or outlines away from `0,0`; blind or buried vias; custom native rules; reusable CBB hierarchy; panels; simulations; multiple boards, schematics, or PCBs; missing embedded symbol or footprint documents; and unsupported record types such as arcs, teardrops, page-level PCB text, or stray pads |

Custom library parts are supported when their symbol and footprint documents are
embedded and complete. LCSC metadata is optional for those parts, because the
embedded documents carry the geometry. New designs should still prefer
system-library devices (`ic` + `lcsc`).

Rejected features are never dropped or approximated. A project that uses them
keeps its `.eprj3` files as the native source, and `just inspect-project` still
produces a readable model. Projects that fail the official format validator are
also refused before extraction.

## Validated external inputs

These public projects were used as local acceptance checks at the listed commits.
They are not vendored fixtures, and the repository does not endorse their designs
for manufacturing.

| Project | Source | Result |
| --- | --- | --- |
| `typec_555_breath_led` | [linxi27667/agent-eda-flow](https://github.com/linxi27667/agent-eda-flow/tree/a7cad6f85288a42f9f742947bf2d7c6166f50125/examples/case1-555-typec-breath-led/board_eprj3) | 10 parts and no tracks; inspect, extract, `verify-import`, and `adopt-design` passed. Native PCB DRC still reports unconnected pads because the source is unrouted. |
| `blink` | [pwdh2026/boardsentinel](https://github.com/pwdh2026/boardsentinel/tree/e65390a4c3703037872322ee76a356c25af9bd30/tests/fixtures/blink-clean) | 3 parts, 9 tracks, and 2 vias; adoption, `verify`, `client-check`, `review`, `plan`, `geometry`, and re-extraction passed, including native PCB DRC. |
| `eprj3-example` | [easyeda/easyeda-eprj3-format](https://github.com/easyeda/easyeda-eprj3-format/tree/211ebee8cb269a7c7b05950e4f9f1d443b293859/example/eprj3-example) | 3 sheets, 12 parts, 2 pours, a panel, and simulation documents; inspection passed and extraction correctly blocked unsupported data. |

The offline self-test inside `just check` covers the repository's active project:
embedded-library preservation, tombstones, wire net inference, unsupported-feature
rejection, and an offline `.eprj3 -> design.json -> .eprj3 -> design.json`
round-trip. Run `just verify-import` on a public or local project when changing
the import code.

See also: [Checks](checks.md) and [Design workflow](design-workflow.md).
