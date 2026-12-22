# Agent Instructions

This repository is a Git-friendly EasyEDA Pro hardware project.

## Host layout

- Keep the repository on a Windows local drive, for example
  `C:\work\easyeda-agent-template`, and work on it from WSL at
  `/mnt/c/work/easyeda-agent-template`. Client commands fail when the repository
  is outside `/mnt/<drive>/`.
- Windows must run EasyEDA Pro `4.1.94+` with its local CLI bridge and MCP server
  enabled. Project commands use the official CLI bridge against the same desktop
  client; agent sessions use the MCP server.
- WSL must provide Bun `1.5+` and `just`. Every project-maintained JavaScript file
  runs through Bun.
- Offline checks may run on Linux CI with `clientImport` disabled. Do not add a
  WSL `/home` or `AppData/Local/Temp` staging fallback for EasyEDA client
  commands.

## Source of truth

- Edit `design.json` for declarative projects; treat `hardware/<design.name>`
  as generated output. If a project uses features that the importer cannot
  represent, keep its `.eprj3` folder as the native source.
- Imported projects may carry a top-level `libraries` map with embedded
  `symbolDoc` and `footprintDoc` records. Keep those records inside
  `design.json` and preserve their geometry through a round-trip. System-library
  revisions can change pin and pad geometry even when the LCSC number is the
  same.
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
- Bun `1.5+` is required for the built-in linter. `just lint-js` runs `bun lint
  --max-warnings 0` over every project-maintained JavaScript file; the pinned
  `vendor/` snapshot is excluded from that lint target.
- Keep JavaScript entry points executable via `bun`. Use
  `scripts/project-info.js` and `scripts/lib/client-stage.js` for project paths
  and Windows-drive staging.

## EasyEDA Pro

- Run `just client-doctor` to verify the WSL host layout, Windows EasyEDA Pro
  executable, local bridge, and supported client version. `just build`,
  `verify`, `plan`, `geometry`, `client-*`, `open`, and import verification all
  require this same host layout.
- Prefer official system-library devices (`ic` + `lcsc`) over hand-written
  symbols and footprints when creating a new design. For imported projects,
  preserve the embedded symbol and footprint documents instead of resolving by
  LCSC alone.
- Use `just geometry` to obtain exact pin and pad coordinates; never estimate
  connection points from screenshots.
- For a system-library build, the client must place the symbols and run its
  schematic-to-PCB import. This avoids the known `Import Changes: Netlist Error`
  badge that can remain on offline-generated preset boards.
- For a build without `ic` parts, `scripts/lib/project-build.js` runs a client
  `importChanges` pass after offline project emission, restores the authored
  placements, and keeps existing tracks and vias. Do not remove this pass; it
  gives imported embedded-library projects the same native import state as
  system-library builds.
- `scripts/eda-pcb-drc.cjs` is the body of an EasyEDA Pro async client command,
  not a standalone CommonJS module. Keep it as `.cjs` and keep its top-level
  `return` so it stays compatible with both the client and Bun lint.
- Never close or abort a user-owned EasyEDA Pro session. CLI-created sessions
  are headless and must be closed by the script that opened them.
- Stage client builds and client-check copies under `build/.work` on the same
  Windows drive as the repository. Do not restore `AppData/Local/Temp` or Linux
  `/tmp` staging for EasyEDA project files.

## File hygiene

- Do not run Prettier or a generic JSON formatter on `.eprj3`, `.esch2`,
  `.epcb2`, `.epan2`, `.ecfg`, or `.evar` files. They are line-oriented source
  records and must stay LF-only.
- Do not commit `build/`, `.tmp/`, `vendor/easyeda-eprj3-skill/tmp/`, or local
  EasyEDA client configuration.
- Do not commit `.mcp.json`; it can contain a local MCP or bridge token.
- Keep `design.json` and generated project data in sync by rebuilding, never by
  editing both sides independently.

## Verification expectations

- Minimum handoff: `just check` passes, including documentation and every offline
  design gate. `just check` also runs the importer self-test for the active
  project: extraction, embedded-library preservation, tombstone handling, wire
  net inference, unsupported-feature rejection, and an offline rebuild.
- Design/source change: `just verify` passes when the desktop client is available.
- Existing project adoption: `just verify-import` must pass before
  `just adopt-design`; unsupported features block adoption and keep `.eprj3`
  as the source of truth. Adoption backs up the previous `design.json`, project,
  and lock, then removes an old generated project when the design name changes.
- When changing import or export behavior, validate against at least one real
  external `.eprj3` project in addition to the repository self-test.
- Review handoff: `just review` writes `build/project-report.md` and
  `build/netlist-audit.json`; the review script fails when `mechanical.ok` is
  false.
- Do not claim manufacturing readiness from local checks alone. Native client
  DRC, stackup, copper pours, assembly space, and Gerber review remain separate
  sign-off steps.
- The build writes to `build/.work` on the Windows drive and replaces
  `hardware/<design.name>` and its sidecar lock only after the official build
  checks and `padcheck` pass.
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
