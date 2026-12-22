set shell := ["bash", "-euo", "pipefail", "-c"]
set dotenv-load := false

bun_bin := env_var_or_default("BUN", "bun")
skill_dir := "vendor/easyeda-eprj3-skill"
design := "design.json"
project_name := `"${BUN:-bun}" scripts/project-info.js name`
project_dir := "hardware/" + project_name
build_dir := "build"
client_cli := env_var_or_default("LCEDA_PRO_CLI", "/mnt/c/Program Files/easyeda-pro/easyeda-pro.exe")
client_project_dir := `"${BUN:-bun}" scripts/client-stage-path.js`
client_wrapper := justfile_directory() + "/scripts/easyeda-cli.js"

default: check

_require-bun:
    @command -v "{{bun_bin}}" >/dev/null || { echo "bun is required (set BUN to override)" >&2; exit 1; }

# Print resolved symbol pin and footprint pad geometry.
geometry: _require-bun
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/build.js --design {{design}} --dir {{project_dir}} --geometry

# Validate the design without writing generated files.
plan: _require-bun
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/build.js --design {{design}} --dir {{project_dir}} --plan

# Rebuild in temporary storage and publish hardware/<design.name> after every gate passes.
build: _require-bun
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/build-project.js --build

# Run the official eprj3 format and reference validator.
validate: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/validate.js --dir {{project_dir}} --json

# Compare design.json with the generated schematic and PCB geometry.
sync-check: _require-bun
    @{{bun_bin}} scripts/check-design-sync.js

# Check polarity, value ranges, and other declared design intent.
intent: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/intent.js --design {{design}} --json --strict

# Run pin-level ERC against design.json.
erc: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/erc.js --dir {{project_dir}} --design {{design}} --json --strict

# Check schematic geometry and readability.
lint: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/lint-layout.js --dir {{project_dir}} --json --strict --min-score 90

# Run the offline copper DRC precheck.
drc: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/drc.js --dir {{project_dir}} --design {{design}} --json --min-score 90

# Compare schematic and PCB netlists pin by pin.
netcheck: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/netcheck.js --dir {{project_dir}} --design {{design}} --json

# Run the real-polygon pad, hole, mask, and board-edge checks.
padcheck: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/padcheck.js --dir {{project_dir}} --json --strict

# Validate English/Chinese docs, README links, and referenced just recipes.
docs-check: _require-bun
    @{{bun_bin}} scripts/check-docs.js

# Run documentation and every offline design gate. This is the default and CI entry point.
check: docs-check validate sync-check intent erc lint drc netcheck padcheck
    @echo "Local checks passed."

# Write a human-readable project report under build/.
report: _require-bun
    @{{bun_bin}} scripts/report-project.js

# Write and verify the independent netlist audit package under build/.
audit: _require-bun
    @{{bun_bin}} scripts/audit-netlist.js

# Generate both review artifacts.
review: report audit
    @echo "Review artifacts are in build/."

# Install the optional offline pre-commit hook.
hooks-install:
    @git config core.hooksPath .githooks
    @echo "Installed Git hooks from .githooks."

# Clean rebuild from design.json in temporary storage, with review artifacts.
verify: _require-bun
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/build-project.js --verify

# Full local verification: clean EasyEDA Pro build plus offline project checks.
ci: verify check
    @echo "CI checks passed."

# Verify the desktop bridge and minimum supported EasyEDA Pro version.
client-doctor: _require-bun
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/eda.js doctor

# Copy the generated project to a Windows-visible staging directory on WSL.
client-sync: _require-bun sync-check
    @{{bun_bin}} scripts/stage-client-project.js

# Run EasyEDA Pro's native schematic DRC.
client-sch-drc: client-sync
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/eda.js sch-drc --dir {{client_project_dir}}

# Export and simplify the EasyEDA Pro schematic netlist.
client-netlist: client-sync
    @mkdir -p {{build_dir}}/client
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/eda.js netlist --dir {{client_project_dir}} --out {{build_dir}}/client/netlist.json

# Run EasyEDA Pro's native PCB DRC.
client-pcb-drc: client-sync
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/eda.js run --dir {{client_project_dir}} --file scripts/eda-pcb-drc.js --pcb | {{bun_bin}} scripts/assert-pcb-drc.js

# Export schematic and PCB screenshots to build/screenshots.
client-screenshots: client-sync
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} scripts/capture-screenshots.js

# Run all native EasyEDA Pro checks.
client-check: client-doctor client-sch-drc client-netlist client-pcb-drc
    @echo "EasyEDA Pro client checks passed."

# Open the project in the visible EasyEDA Pro GUI.
open: _require-bun sync-check
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" "{{client_wrapper}}" open --path '{{project_dir}}/{{project_name}}.eprj3' --headless false
