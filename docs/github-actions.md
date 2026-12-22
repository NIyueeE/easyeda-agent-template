# GitHub Actions notes

> English | [简体中文](github-actions.zh.md)

The workflow split was reviewed on 2026-12-23.

## Available actions

GitHub Marketplace has no official EasyEDA Pro action that launches the desktop
client on a hosted runner. GitHub code and Marketplace searches found community
projects that run offline `.eprj3` checks on Ubuntu and keep native client work
local or on self-hosted runners. This template follows the same split.

## Hosted offline CI

[`ci.yml`](../.github/workflows/ci.yml) installs Bun `1.5.0` and `just` `1.59.0`
on Ubuntu, then runs:

```bash
just check
```

`just check` includes Bun's strict JavaScript lint, `just docs-check`, every
offline EasyEDA gate, and the importer self-test. The job does not contact EasyEDA
Pro, download device libraries, or open a desktop session. The lock check confirms
that the committed `.eprj3` project was generated from the current `design.json`.
The job can serve as a required push or pull request check.

After `just check`, the workflow runs `just review` and uploads a `design-review`
artifact containing `build/project-report.md` and `build/netlist-audit.json`. A
final step fails if the checks leave any tracked or untracked change in the
working tree.

The workflow pins each Action to a version and commit:

| Action | Version | Commit |
| --- | --- | --- |
| [`actions/checkout`](https://github.com/actions/checkout/releases/tag/v7.0.1) | `v7.0.1` | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| [`oven-sh/setup-bun`](https://github.com/oven-sh/setup-bun/releases/tag/v2.2.0) | `v2.2.0` | `0c5077e51419868618aeaa5fe8019c62421857d6` |
| [`extractions/setup-just`](https://github.com/extractions/setup-just/releases/tag/v4) | `v4.0.0` | `53165ef7e734c5c07cb06b3c8e7b647c5aa16db3` |
| [`actions/upload-artifact`](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | `v7.0.2` | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |

## Self-hosted client checks

[`client-check.yml`](../.github/workflows/client-check.yml) starts only on manual
dispatch. Its runner labels are:

```yaml
runs-on: [self-hosted, linux, easyeda-pro]
```

The runner needs a Linux or WSL environment with:

- WSL and a checkout workspace configured on a Windows drive under
  `/mnt/<drive>/`;
- a running EasyEDA Pro desktop client `4.1.94+` in Windows with its local CLI
  bridge and MCP server enabled;
- Bun `1.5+` and `just`;
- access to `/mnt/<drive>`, Windows Interop, and the project workspace;
- an optional repository variable `LCEDA_PRO_CLI` that points to the real client
  executable.

The job runs `just client-check`, `just verify`, and `just review`. Each run executes
native client checks, a clean rebuild under `build/.work`, all offline checks
including JavaScript lint, and review generation. It uploads a `client-review`
artifact with the project report and netlist audit. The final step checks that the
workflow left the working tree clean.

The custom `easyeda-pro` label is declared in
[`actionlint.yaml`](../.github/actionlint.yaml). Both workflows pass actionlint
1.7.12 with that explicit configuration.

## Why hosted Windows is not the default

Installing EasyEDA Pro on a hosted Windows runner would still require an installer,
account or license access, system libraries, a GUI session, and an Electron bridge.
That setup is unstable for a public template and can require private credentials.
Keeping native checks on an optional self-hosted runner gives a clearer boundary.
