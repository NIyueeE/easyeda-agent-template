# Using this template

> English | [简体中文](using-this-template.zh.md)

After you select `Use this template`, the repository already contains a working
example, offline checks, hosted CI, and a manual client-check workflow. The
checklist below covers the files to change for your own board. To find leftover
references to the template or example project:

```bash
grep -rnE "easyeda-agent-template|example-env-sensor" . --exclude-dir=.git --exclude-dir=vendor
```

## Rename checklist

| # | File | What to change |
| --- | --- | --- |
| 1 | `design.json` | Set `name`; update parts, nets, board outline, schematic and PCB coordinates, tracks, and design rules |
| 2 | `hardware/example-env-sensor/` | Remove it after `just build` creates your own project directory |
| 3 | `README.md` / `README.zh.md` | Title, screenshots, feature list, documentation links, and license text |
| 4 | `.github/workflows/client-check.yml` | Adjust runner labels, the `clean_rebuild` behavior, and `LCEDA_PRO_CLI` for your self-hosted runner |
| 5 | `scripts/easyeda-cli.js` | Adjust Windows executable lookup or WSL path conversion for your host platform |
| 6 | `LICENSE` | Add a root license before publishing your own design or project |
| 7 | `vendor/easyeda-eprj3-skill/UPSTREAM.md` | Update only when you deliberately change the pinned upstream skill revision |

Files that normally need no edit: `justfile`, `scripts/check-docs.js`,
`scripts/build-project.js`, `scripts/capture-screenshots.js`,
`.github/workflows/ci.yml`, and `.gitattributes`. The build scripts derive the
hardware directory from `design.json`.

## After renaming

```bash
just check
just geometry
just build
just client-check
just ci
```

`just check` validates the documentation and the repository project without the
desktop client. `just build` regenerates the project through EasyEDA Pro.
`just client-check` runs the native client checks, and `just ci` performs a clean
rebuild before running `just check` again. See [Checks](checks.md) for every
command and its requirements.

## Daily development

- Edit `design.json`, then run `just plan` and `just build`.
- If you make a change in the EasyEDA Pro GUI, copy the accepted change back into
  `design.json` and rebuild. Do not keep both sides changing independently.
- Run `just check` after every design change. Run `just client-check` when you
  need to exercise the native client path.
- Update both English and Chinese documentation in the same change, then run
  `just docs-check`, which is also part of `just check`.
- Keep generated `.eprj3`, `.esch2`, `.epcb2`, `.ecfg`, and `.evar` files
  line-oriented and LF-only. Rebuild them instead of reformatting them.
- Use `just verify` or `just ci` before handing off a design. `just ci` is the
  widest local check.

## Before publishing a board

Add a root license, review the final schematic and PCB in EasyEDA Pro, and export
the fabrication files you plan to ship. Passing `just check` and
`just client-check` does not cover stackup, impedance, copper-pour fill, 3D
clearance, or manufacturing sign-off.

The sample's `D006` warning is intentional because it routes `GND` as a track tree
on layer four instead of a copper pour. Replace that with a verified ground fill
before treating the board as production-ready.
