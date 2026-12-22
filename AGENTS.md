# Agent Instructions

This repository is a Git-friendly EasyEDA Pro hardware project.

## Source of truth

- Edit `design.json`; treat `hardware/<design.name>` as generated output.
- Use the official scripts under `vendor/easyeda-eprj3-skill` as the authority for
  format, ERC, layout, DRC, netlist, and application APIs.
- When changing a design, run `just plan`, then `just build`, then `just check`.
- When EasyEDA Pro is available, run `just client-check`; for a full clean
  rebuild gate, run `just ci`.

## Runtime

- Run every project-maintained JavaScript file with Bun. Do not add Node/npm
  based commands or replace the `justfile` entry points with shell-only flows.
- Keep JavaScript entry points executable via `bun` and keep paths portable
  through `scripts/project-info.js` and `scripts/lib/client-stage.js`.

## EasyEDA Pro

- Prefer official system-library devices (`ic` + `lcsc`) over hand-written
  symbols and footprints.
- Use `just geometry` to obtain exact pin and pad coordinates; never estimate
  connection points from screenshots.
- For a system-library build, the client must place the symbols and run its
  schematic-to-PCB import. This avoids the known `Import Changes: Netlist Error`
  badge that can remain on offline-generated preset boards.
- Never close or abort a user-owned EasyEDA Pro session. CLI-created sessions
  are headless and must be closed by the script that opened them.

## File hygiene

- Do not run Prettier or a generic JSON formatter on `.eprj3`, `.esch2`,
  `.epcb2`, `.epan2`, `.ecfg`, or `.evar` files. They are line-oriented source
  records and must stay LF-only.
- Do not commit `build/`, `.tmp/`, `vendor/easyeda-eprj3-skill/tmp/`, or local
  EasyEDA client configuration.
- Do not commit `.mcp.json`; it can contain a local bridge token.
- Keep `design.json` and generated project data in sync by rebuilding, never by
  editing both sides independently.

## Verification expectations

- Minimum handoff: `just check` passes.
- Design/source change: `just verify` or `just ci` passes when the desktop
  client is available.
- Do not claim manufacturing readiness from local checks alone. Native client
  DRC, stackup, copper pours, assembly space, and Gerber review remain separate
  sign-off steps.
- A `D006` warning can be intentional on a small point-to-point board; record
  the reason or add a verified copper pour before claiming a zero-warning DRC.

## Documentation

- Treat `README.md`, `docs/design-workflow.md`, and `docs/github-actions.md` as
  the English source documents.
- Keep `README.zh.md`, `docs/design-workflow.zh.md`, and
  `docs/github-actions.zh.md` structurally aligned with their English sources.
- Keep the vendored skill snapshot provenance in
  `vendor/easyeda-eprj3-skill/UPSTREAM.md`.
