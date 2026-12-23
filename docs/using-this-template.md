# Using this template

> English | [简体中文](using-this-template.zh.md)

After you select `Use this template`, the repository already contains a working
example, offline checks, hosted CI, and a manual client-check workflow. The
checklist below covers the files to change for your own board. To find leftover
references to the template or example project:

```bash
grep -rnE "easyeda-agent-template|example-env-sensor" . --exclude-dir=.git --exclude-dir=vendor
```

## Host layout

Client commands assume one host layout:

- the repository sits on a Windows local drive and is opened from WSL under
  `/mnt/<drive>/...`;
- EasyEDA Pro `4.1.94+` runs in Windows with its local CLI bridge and MCP server
  enabled;
- Bun `1.5+` and `just` are available in WSL.

`just client-doctor` checks the WSL layout, Windows executable, and CLI bridge
before native work. EasyEDA Pro must already be running with MCP enabled for
agent access. Offline checks such as `just check` and `just review` can still run
in hosted Linux CI.

To provide an MCP endpoint, start the HTTP server in Windows:

```bash
easyeda-pro --mcp http --port 3030 --token <token> --host 127.0.0.1 --cors http://localhost
```

An MCP client that reads a project-local `.mcp.json` can use:

```json
{
  "mcpServers": {
    "easyeda-pro": {
      "type": "http",
      "url": "http://127.0.0.1:3030/mcp",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```

Save this as `.mcp.json` in the repository root. Git ignores the file because it
contains the bearer token. A successful HTTP MCP request only shows that the MCP
server is reachable. `just client-doctor` checks the desktop CLI bridge. If it
reports `CLI_NOT_CONNECTED`, launch EasyEDA Pro or run `easyeda-pro activate` in
Windows, then retry.

If the WSL `bun` is older than 1.5, install a supported version or point the
recipes at another binary with `BUN`, for example
`BUN=/path/to/bun just check`.

## Rename checklist

| # | File | What to change |
| --- | --- | --- |
| 1 | `design.json` | Set `name`; update parts, nets, board outline, schematic and PCB coordinates, tracks, and design rules |
| 2 | `hardware/example-env-sensor/` | Remove the sample project and its `.lock.json` file after `just build` creates your own project |
| 3 | `README.md` / `README.zh.md` | Title, screenshots, feature list, documentation links, and license text |
| 4 | `.github/workflows/client-check.yml` | Adjust runner labels and `LCEDA_PRO_CLI` for your self-hosted runner |
| 5 | `scripts/easyeda-cli.js` | Leave unchanged; set `LCEDA_PRO_CLI` if EasyEDA Pro is installed outside the default Windows path |
| 6 | `LICENSE` | Add a root license before publishing your own design or project |
| 7 | `vendor/easyeda-eprj3-skill/UPSTREAM.md` | Update only when you deliberately change the pinned upstream skill revision |

Files that normally need no edit: `justfile`, `bunfig.toml`,
`scripts/check-docs.js`, `scripts/project-lock.js`,
`scripts/lib/project-build.js`, `scripts/lib/easyeda-library-preload.js`,
`scripts/lib/project-metadata.js`, `scripts/build-project.js`,
`scripts/import-project.js`, `scripts/lib/project-model.js`,
`scripts/test-import.js`, `scripts/review.js`, `scripts/client-project.js`,
`scripts/check-host.js`, `.githooks/pre-commit`,
`.github/workflows/ci.yml`, and `.gitattributes`. The build scripts derive the
hardware directory from `design.json`.

## Starting from an existing project

If you already have an `.eprj3` project, inspect it before copying data by hand:

```bash
just inspect-project path/to/MyBoard
just extract-design path/to/MyBoard
just verify-import path/to/MyBoard
just adopt-design path/to/MyBoard
```

These commands convert an `.eprj3` project into `design.json`; `just build`
generates an `.eprj3` project from `design.json` in the other direction. Inspection
writes a semantic model and a capability report. Extraction creates a draft with
embedded symbol and footprint records under `design.json.libraries` only when
every feature is representable. Verification rebuilds the draft with EasyEDA Pro,
compares the project models, and re-extracts the rebuilt project to compare its
design projection. Adoption writes the source and generated project only after
verification passes. Projects with unsupported features keep `.eprj3` as their
native source. See [Adopting existing projects](adopting-projects.md).

Inspection and extraction run offline. Verification and adoption require the
Windows-drive WSL host described above.

## After renaming

```bash
just hooks-install
just lint-js
just geometry
just plan
just build
just check
just review
just client-check
just verify
```

`just check` runs the Bun lint pass, documentation checks, the source lock, every
offline gate, and the importer self-test without the desktop client. `just build`
runs the official build and `padcheck` in `build/.work` on the Windows drive,
stages embedded libraries, restores metadata, and runs the client `importChanges`
pass for designs without `ic` parts. It replaces `hardware/<design.name>` and its
lock only after every check passes. `just review` writes an official project
report and netlist audit package under `build/`. `just client-check` runs the
native client checks, and `just verify` runs every offline check plus a clean
client build in `build/.work`. See [Checks](checks.md) for every command and its
requirements.

## Daily development

- Edit `design.json`, then run `just plan` and `just build`.
- Run `just sync-check` to check the source lock. Any edit to `design.json` or the
  generated project after the last build makes it fail; run `just build`.
- If you make a change in the EasyEDA Pro GUI, copy the accepted change back into
  `design.json` and rebuild. Do not keep both sides changing independently.
- Run `just lint-js` when you edit scripts. It runs Bun `1.5+` strict lint with
  `bunfig.toml` and excludes the pinned `vendor/` snapshot; `just check` includes
  it.
- Run `just check` after every design change. Run `just client-check` when you
  need to exercise the native client path.
- Run `just client-doctor` after starting EasyEDA Pro with MCP and its local
  bridge enabled, or whenever the Windows executable path changes.
- Update both English and Chinese documentation in the same change, then run
  `just docs-check`, which is also part of `just check`.
- Keep generated `.eprj3`, `.esch2`, `.epcb2`, `.ecfg`, and `.evar` files
  line-oriented and LF-only. Rebuild them instead of reformatting them.
- Use `just verify` before handing off a design. It runs every offline check and a
  clean client build without publishing.
- Run `just hooks-install` once per clone if you want `just check` to run before
  every commit.

## Before publishing a board

Add a root license, review the final schematic and PCB in EasyEDA Pro, and export
the fabrication files you plan to ship. Passing `just check` and
`just client-check` does not cover stackup, impedance, copper-pour fill, 3D
clearance, or manufacturing sign-off. The files under `build/` are review aids
and do not replace fabrication outputs or client sign-off.

The sample's `D006` warning is intentional because it routes `GND` as a track tree
on layer four instead of a copper pour. Replace that with a verified ground fill
before treating the board as production-ready.
