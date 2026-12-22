import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const E = require("../../vendor/easyeda-eprj3-skill/scripts/lib/eprj3.js");
const customDir = process.env.EASYEDA_CUSTOM_LIBRARY_DIR;

if (customDir) {
  const original = E.Project.prototype.resolveLibraryFile;
  E.Project.prototype.resolveLibraryFile = function resolveLibraryFile(name) {
    const hit = original.call(this, name);
    if (hit) {
      return hit;
    }
    for (const folder of ["symbol", "footprint"]) {
      const file = join(customDir, folder, `${name}.json`);
      if (existsSync(file)) {
        return { file, src: "embedded" };
      }
    }
    return null;
  };
}
