# Adopting existing projects

> English | [简体中文](adopting-projects.zh.md)

An existing EasyEDA Pro project can enter the declarative workflow through a
guarded import. The process extracts a declarative source, rebuilds it in
temporary storage, and compares the result with the original `.eprj3` project.
The original project is never modified during inspection, extraction, or
verification.

## Source modes

| Mode | Source of truth | Use |
| --- | --- | --- |
| Declarative | `design.json` | New boards and projects that can be rebuilt from the supported schema |
| Native | `.eprj3` folder project | Existing boards with features that `design.json` cannot represent |

The import flow moves a project from native mode to declarative mode when every
feature in the source can be represented and the rebuilt project is
semantically equivalent.

## Inspect and extract

```bash
just inspect-project path/to/MyBoard
just extract-design path/to/MyBoard
```

`just inspect-project` runs without EasyEDA Pro. It writes a compact project
model to `build/import/<name>/project-model.json` and a readable report to
`build/import/<name>/report.md`. The report lists what was recovered, what was
inferred, and which features are unsupported.

`just extract-design` writes a draft to `build/import/<name>/design.json` only
when the project has no unsupported features. When a feature cannot be
represented, the command fails and leaves the report and project model in place
for review.

## Verify the conversion

```bash
just verify-import path/to/MyBoard
```

This command needs a running EasyEDA Pro client. It rebuilds the extracted
design in Windows temporary storage, runs the official build gates,
`padcheck`, and the stricter layout and DRC score thresholds, then compares the
rebuilt project with the source on:

- sheet names, parts, LCSC identities, and pin-to-net maps;
- schematic placement, wires, power flags, and net ports;
- block titles, frames, and membership;
- board dimensions and copper layer count;
- PCB placement, copper segments, and vias.

The result is written to `build/import/<name>/parity-report.md` and
`build/import/<name>/parity.json`. A mismatch stops the flow.

## Adopt the source

```bash
just adopt-design path/to/MyBoard
```

Adoption runs the same verification first. On success, it backs up the current
`design.json` and matching `hardware/<name>` entries under
`build/import/<name>/backup/`, writes the extracted `design.json`, and publishes
the rebuilt project and its lock. A failed build restores the previous
`design.json` and leaves the previous project and lock intact.

After adoption, run `just check` and review the new source in Git before
continuing.

## Recovered, inferred, and rejected

| Class | Contents |
| --- | --- |
| Recovered | Project and sheet names, system-library devices with LCSC numbers, pin nets, schematic placement, wires, flags, ports, block frames, PCB placement, tracks, vias, rectangular board size, and enabled copper layers |
| Inferred | Power rail directions, block membership, unconnected pins recorded as NC, PCB mode, and DRC rule floors |
| Reported as missing | `description`, `meta`, `expect`, polarity and role markers, and custom schematic value or name overrides |
| Rejected | Copper pours, fills, regions, bottom-side placement, non-rectangular boards, arcs and teardrops, blind or buried vias, custom native rules, reusable CBB hierarchy, panels, multiple schematics or PCBs, custom library parts without LCSC metadata, and unsupported record types |

Rejected features are never dropped or approximated. A project that uses them
keeps its `.eprj3` files as the native source. `just inspect-project` still
provides an agent-readable model for review.

The importer uses the official format, netlist, DRC, and PCB preamble modules
from the vendored skill. It does not define a new record grammar. The offline
self-test runs inside `just check` and checks both sample projection and
fail-closed handling of an unsupported pour record.

See also: [Checks](checks.md) and [Design workflow](design-workflow.md).
