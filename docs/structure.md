# Project structure

> English | [简体中文](structure.zh.md)

| Path | Purpose |
| --- | --- |
| `design.json` | Design source for declarative projects: parts, nets, rules, coordinates, tracks, and optional embedded symbol and footprint documents under `libraries` |
| `justfile` | Top-level entry point for linting, validation, builds, adoption, native checks, review, and opening the project |
| `bunfig.toml` | Bun linter configuration: strict correctness, suspicious, and performance rules, with the pinned `vendor/` snapshot excluded |
| `.githooks/pre-commit` | Optional offline hook; `just hooks-install` makes Git run `just check` before commits |
| `hardware/example-env-sensor/`, `hardware/example-env-sensor.lock.json` | Generated `.eprj3` folder project and source lock for the 30-part environmental sensor sample |
| `scripts/project-lock.js` | Hash `design.json` and the generated project, write the sidecar lock, and fail when either changes without a rebuild |
| `scripts/build-project.js` | Entry point for `--geometry`, `--plan`, guarded builds, and clean rebuild verification |
| `scripts/lib/project-build.js` | Stage embedded libraries, run the official build and metadata pass in `build/.work`, run client `importChanges` for builds without `ic` parts, and apply optional strict gates |
| `scripts/lib/easyeda-library-preload.js`, `scripts/lib/project-metadata.js` | Resolve embedded symbol and footprint documents during the official build, then restore LCSC, manufacturer, and value attributes |
| `scripts/lib/project-publish.js` | Normalize published file modes and replace the project and lock atomically, with rollback on failure |
| `scripts/import-project.js`, `scripts/lib/project-model.js` | Inspect, extract, verify, and adopt existing `.eprj3` projects; compare project-model and design-projection parity and fail closed when features cannot be represented |
| `scripts/test-import.js` | Offline self-test for the active project: embedded libraries, tombstones, wire net inference, unsupported-feature rejection, and `.eprj3 -> design.json -> .eprj3 -> design.json` round-trip |
| `scripts/review.js` | Write the official project report and verified independent netlist audit under `build/` |
| `scripts/project-info.js` | Read `design.json` and print the project name |
| `scripts/check-host.js` | Require WSL, a repository under `/mnt/<drive>/`, Bun `1.5+`, and the Windows EasyEDA Pro executable |
| `scripts/easyeda-cli.js` | Convert `/mnt/<drive>/` paths to Windows paths, reject UNC WSL paths, and call the Windows EasyEDA Pro executable |
| `scripts/lib/client-stage.js`, `scripts/client-project.js` | Require a Windows-drive workspace and copy the project to `build/.work/client-stage` |
| `scripts/eda-pcb-drc.cjs`, `scripts/assert-pcb-drc.js` | Run native PCB DRC inside the client and fail on reported errors; `.cjs` holds the client async command body |
| `scripts/check-docs.js` | Validate English/Chinese documentation structure, links, README index, and recipe references |
| `vendor/easyeda-eprj3-skill/` | Pinned official skill `2.2.13` (MIT); `UPSTREAM.md` records the source |
| `.github/workflows/ci.yml` | Hosted Ubuntu CI for pinned Bun `1.5.0` / `just` `1.59.0` and `just check` |
| `.github/workflows/client-check.yml` | Manual self-hosted EasyEDA Pro checks on a Windows-drive checkout, clean rebuild, and review artifacts |
| `.github/dependabot.yml` | Weekly GitHub Actions update checks |
| `.github/actionlint.yaml` | Declares the custom `easyeda-pro` runner label |
| `docs/` | English source pages and `.zh.md` Simplified Chinese mirrors |
| `README.md` / `README.zh.md` | English and Chinese landing pages |
| `AGENTS.md` | Repository rules for agents and contributors (English only) |
| `.gitattributes`, `.gitignore` | LF handling and ignored local artifacts |
| `build/` | Local work staging under `build/.work`, build reports, project reports, netlist audits, exported netlists, and import/adoption artifacts (not committed) |
| `.mcp.json` | Optional local MCP or bridge configuration and token (ignored) |

See also: [Using this template](using-this-template.md), [Checks](checks.md),
[Adopting existing projects](adopting-projects.md), and
[Design workflow](design-workflow.md).
