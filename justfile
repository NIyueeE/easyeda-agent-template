set shell := ["bash", "-euo", "pipefail", "-c"]
set dotenv-load := false

bun_bin := env_var_or_default("BUN", "bun")
skill_dir := "vendor/easyeda-eprj3-skill"
design := "design.json"
project_name := `"${BUN:-bun}" scripts/project-info.js`
project_dir := "hardware/" + project_name
build_dir := "build"
client_cli := env_var_or_default("LCEDA_PRO_CLI", "/mnt/c/Program Files/easyeda-pro/easyeda-pro.exe")
client_project_dir := `"${BUN:-bun}" scripts/client-project.js --print`
client_wrapper := justfile_directory() + "/scripts/easyeda-cli.js"

default: check

_require-bun:
    @command -v "{{bun_bin}}" >/dev/null || { echo "bun is required (set BUN to override)" >&2; exit 1; }

# Require WSL, a Windows-drive repository, Bun 1.5+, and the Windows EasyEDA Pro executable.
_require-host: _require-bun
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/check-host.js

# Print resolved symbol pin and footprint pad geometry.
geometry: _require-host
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/build-project.js --geometry

# Validate the design without writing generated files.
plan: _require-host
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/build-project.js --plan

# Rebuild under build/.work, then publish the project and lock after the official gates and padcheck pass.
build: _require-host
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/build-project.js --build

# Run the official eprj3 format and reference validator.
validate: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/validate.js --dir {{project_dir}} --json

# Verify the checked-in lock for design.json and the generated project.
sync-check: _require-bun
    @{{bun_bin}} scripts/project-lock.js

# Check polarity, value ranges, and other declared design intent.
intent: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/intent.js --design {{design}} --json --strict

# Run pin-level ERC against design.json.
erc: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/erc.js --dir {{project_dir}} --design {{design}} --json --strict

# Check schematic geometry and readability.
lint: _require-bun
    @{{bun_bin}} {{skill_dir}}/scripts/lint-layout.js --dir {{project_dir}} --json --strict --min-score 90

# Run Bun's built-in linter over every project-maintained JavaScript file.
lint-js: _require-bun
    @{{bun_bin}} lint --max-warnings 0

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

# Project the committed sample into a design draft and verify fail-closed behavior.
_import-self-test: _require-bun
    @{{bun_bin}} scripts/test-import.js

# Run documentation, the source lock, and every offline design gate. This is the default and CI entry point.
check: lint-js docs-check validate sync-check intent erc lint drc netcheck padcheck _import-self-test
    @echo "Local checks passed."

# Write the official project report and verified netlist audit under build/.
review: _require-bun
    @{{bun_bin}} scripts/review.js

# Install the optional offline pre-commit hook.
hooks-install:
    @git config core.hooksPath .githooks
    @echo "Installed Git hooks from .githooks."

# Run every offline check, then rebuild from design.json under build/.work without publishing.
verify: _require-host check
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/build-project.js --verify

# Inspect an existing .eprj3 project and write its semantic model under build/import/.
inspect-project project: _require-bun
    @{{bun_bin}} scripts/import-project.js inspect "{{project}}"

# Extract a representable .eprj3 project to build/import/<name>/design.json without modifying the source.
extract-design project: _require-bun
    @{{bun_bin}} scripts/import-project.js extract "{{project}}"

# Rebuild an extracted design under build/.work and compare it with the source .eprj3 project.
verify-import project: _require-host
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/import-project.js verify "{{project}}"

# Verify and atomically adopt an .eprj3 project as design.json and hardware/<name>.
adopt-design project: _require-host
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" {{bun_bin}} scripts/import-project.js adopt "{{project}}"

# Verify the desktop bridge and minimum supported EasyEDA Pro version.
client-doctor: _require-host
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/eda.js doctor

# Copy the generated project to the Windows-drive staging directory under build/.work.
_client-sync: _require-host sync-check
    @{{bun_bin}} scripts/client-project.js

# Run EasyEDA Pro's native schematic DRC.
client-sch-drc: _client-sync
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/eda.js sch-drc --dir {{client_project_dir}}

# Export and simplify the EasyEDA Pro schematic netlist.
client-netlist: _client-sync
    @mkdir -p {{build_dir}}/client
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/eda.js netlist --dir {{client_project_dir}} --out {{build_dir}}/client/netlist.json

# Run EasyEDA Pro's native PCB DRC.
client-pcb-drc: _client-sync
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" LCEDA_PRO_CLI="{{client_wrapper}}" {{bun_bin}} {{skill_dir}}/scripts/eda.js run --dir {{client_project_dir}} --file scripts/eda-pcb-drc.cjs --pcb | {{bun_bin}} scripts/assert-pcb-drc.js

# Run all native EasyEDA Pro checks.
client-check: client-doctor client-sch-drc client-netlist client-pcb-drc
    @echo "EasyEDA Pro client checks passed."

# Open the project in the visible EasyEDA Pro GUI.
open: _require-host sync-check
    @LCEDA_PRO_REAL_CLI="{{client_cli}}" "{{client_wrapper}}" open --path '{{project_dir}}/{{project_name}}.eprj3' --headless false
