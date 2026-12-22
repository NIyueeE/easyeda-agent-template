const input = await Bun.stdin.text();

let envelope;
try {
  envelope = JSON.parse(input);
} catch (error) {
  console.error(`Unable to parse EasyEDA CLI output: ${error.message}`);
  process.exit(1);
}

if (!envelope.ok) {
  console.error(
    envelope.error?.message ?? "EasyEDA PCB DRC invocation failed.",
  );
  process.exit(1);
}

const result = envelope.value;
if (result?.state !== "passed") {
  console.error(
    `EasyEDA PCB DRC failed with ${result?.totalCount ?? "unknown"} violation(s).`,
  );
  for (const violation of result?.violations ?? []) {
    console.error(
      `- ${violation.ruleName ?? "Rule"}: ${violation.errorType ?? "Violation"}`,
    );
  }
  process.exit(1);
}

console.log(
  `EasyEDA PCB DRC passed (${result.checkedAt ? new Date(result.checkedAt).toISOString() : "checked"}).`,
);
