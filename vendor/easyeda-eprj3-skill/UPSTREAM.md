# Vendored upstream

This directory contains an unmodified, pinned snapshot of the runtime files
from the official EasyEDA Pro eprj3 skill:

- Repository: <https://github.com/easyeda/easyeda-eprj3-skill>
- Version: `2.2.13`
- Commit: `93c2598e19ca433f833a32ad727aaaf3543c37ac`
- Commit date: `2026-12-16T19:40:06+08:00`
- License: MIT (see `LICENSE`)

Vendored paths:

- `scripts/`
- `templates/`
- `docs/ai-layout.md`
- `docs/build.md`
- `docs/checks.md`
- `docs/cli.md`
- `package.json`
- `README.md`
- `SKILL.md`

The project-level `justfile` invokes these files with Bun. The snapshot keeps
the checks reproducible without network access and makes the upstream revision
reviewable in Git.
