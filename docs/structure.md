# Project structure

> English | [简体中文](structure.zh.md)

| Path | Purpose |
| --- | --- |
| `design.json` | Design source for declarative projects: parts, nets, rules, schematic and PCB coordinates, copper tracks |
| `justfile` | Top-level entry point for validation, builds, adoption, native checks, review, and opening the project |
| `.githooks/pre-commit` | Optional offline hook; `just hooks-install` makes Git run `just check` before commits |
| `hardware/example-env-sensor/`, `hardware/example-env-sensor.lock.json` | Generated `.eprj3` folder project and source lock for the 30-part environmental sensor sample |
| `scripts/project-lock.js` | Hash `design.json` and the generated project, write the sidecar lock, and fail when either changes without a rebuild |
| `scripts/lib/project-build.js` | Run the official build, `padcheck`, and optional strict layout and DRC gates in temporary storage |
| `scripts/build-project.js`, `scripts/lib/project-publish.js` | Run the official build and `padcheck` in temporary storage, generate the project lock, normalize file modes, and publish both after success |
| `scripts/import-project.js`, `scripts/lib/project-model.js` | Inspect, extract, verify, and adopt existing `.eprj3` projects; fail closed when features cannot be represented in `design.json` |
| `scripts/test-import.js` | Offline self-test for sample projection and unsupported-feature rejection |
| `scripts/review.js` | Write the official project report and verified independent netlist audit under `build/` |
| `scripts/project-info.js` | Read `design.json` and print the project name |
| `scripts/easyeda-cli.js` | Translate WSL paths and pass commands to the Windows EasyEDA Pro executable |
| `scripts/lib/client-stage.js`, `scripts/client-project.js` | Find and print a Windows-visible staging location, then copy the project there |
| `scripts/eda-pcb-drc.js`, `scripts/assert-pcb-drc.js` | Run native PCB DRC inside the client and fail on reported errors |
| `scripts/check-docs.js` | Validate English/Chinese documentation structure, links, README index, and recipe references |
| `vendor/easyeda-eprj3-skill/` | Pinned official skill `2.2.13` (MIT); `UPSTREAM.md` records the source |
| `.github/workflows/ci.yml` | Hosted Ubuntu CI for pinned Bun/just and `just check` |
| `.github/workflows/client-check.yml` | Manual self-hosted EasyEDA Pro checks, clean rebuild, and review artifacts |
| `.github/dependabot.yml` | Weekly GitHub Actions update checks |
| `.github/actionlint.yaml` | Declares the custom `easyeda-pro` runner label |
| `docs/` | English source pages and `.zh.md` Simplified Chinese mirrors |
| `README.md` / `README.zh.md` | English and Chinese landing pages |
| `AGENTS.md` | Repository rules for agents and contributors (English only) |
| `.gitattributes`, `.gitignore` | LF handling and ignored local artifacts |
| `build/` | Local build reports, project reports, netlist audits, exported netlists, and import/adoption artifacts (not committed) |
| `.mcp.json` | Optional local bridge configuration and token (ignored) |

See also: [Using this template](using-this-template.md), [Checks](checks.md),
[Adopting existing projects](adopting-projects.md), and
[Design workflow](design-workflow.md).
