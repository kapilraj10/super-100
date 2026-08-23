// Copies static email templates into the compiled output after `tsc`.
// tsc only emits .js files, so .ejs assets must be copied explicitly,
// otherwise production resolves __dirname/../mails to a missing directory.
import { cpSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(rootDir, "mails");
const destDir = path.join(rootDir, "build", "mails");

if (!existsSync(srcDir)) {
  console.error(`copy-assets: source directory not found: ${srcDir}`);
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });
cpSync(srcDir, destDir, { recursive: true });

const copied = readdirSync(destDir);
if (copied.length === 0) {
  console.error("copy-assets: no templates were copied");
  process.exit(1);
}

console.log(
  `copy-assets: copied ${copied.length} file(s) -> ${path.relative(rootDir, destDir)}`,
);
