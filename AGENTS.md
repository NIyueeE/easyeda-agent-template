# Agent Instructions

This repository is a Git-friendly EasyEDA Pro hardware project.

## Source of truth

- Edit `design.json` for declarative projects; treat `hardware/<design.name>`
  as generated output. If a project uses features that the importer cannot
  represent, keep its `.eprj3` folder as the native source.
- Use the official scripts under `vendor/easyeda-eprj3-skill` as the authority for
  format, ERC, layout, DRC, netlist, and application APIs.
- When changing a design, run `just plan`, then `just build`, then `just check`.
- When EasyEDA Pro is available, run `just client-check`; for a full clean
  rebuild gate, run `just verify`.
- Use `just inspect-project`, `just extract-design`, `just verify-import`, and
  `just adopt-design` to move an existing `.eprj3` project into declarative
  mode. Never hand-convert unsupported records or adopt a project after a parity
  failure.
- `just check` includes `just sync-check`, which verifies a SHA-256 lock over
  `design.json` and every generated project file. Any edit to either side without
  a rebuild fails even when the old project would still pass ERC and DRC.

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

- Minimum handoff: `just check` passes, including documentation and every offline
  design gate.
- Design/source change: `just verify` passes when the desktop client is available.
- Existing project adoption: `just verify-import` must pass before
  `just adopt-design`; unsupported features block adoption and keep `.eprj3`
  as the source of truth.
- Review handoff: `just review` writes `build/project-report.md` and
  `build/netlist-audit.json`; the review script fails when `mechanical.ok` is
  false.
- Do not claim manufacturing readiness from local checks alone. Native client
  DRC, stackup, copper pours, assembly space, and Gerber review remain separate
  sign-off steps.
- The build writes to temporary storage and replaces `hardware/<design.name>`
  and its sidecar lock only after the official build checks and `padcheck` pass.
  Keep that publish boundary when changing build scripts.
- A `D006` warning can be intentional when the design explains why it uses routed
  returns instead of a pour; record the reason or add a verified copper pour
  before claiming a zero-warning DRC.

## Documentation

- Treat `README.md` and every `docs/*.md` page without a `.zh` suffix as English
  source documents.
- Keep `README.zh.md` and every `docs/*.zh.md` page aligned with its English
  counterpart. Heading levels, code-block structure, and normalized link targets
  must match.
- Human-facing pages under `docs/` are bilingual. Repository meta files such as
  `AGENTS.md` and vendored upstream docs remain English-only.
- Use the template language switchers: README files use
  `[English](README.md) | [简体中文](README.zh.md)`, English docs use
  `> English | [简体中文](page.zh.md)`, and Chinese docs use
  `> [English](page.md) | 简体中文`.
- Keep commands, paths, URLs, code blocks, and identifiers unchanged when
  translating. Update both languages in the same commit, and correct stale prose
  in the same change as the behavior it describes.
- Run `just docs-check` after documentation changes. `just check` includes it.
- Keep vendored snapshot provenance in
  `vendor/easyeda-eprj3-skill/UPSTREAM.md`. Do not edit files under `vendor/`
  except when intentionally updating the upstream snapshot.
