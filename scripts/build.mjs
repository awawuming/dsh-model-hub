// Build lib/client.js from src/client.main.js + src/classify.mjs.
//
// The browser half is a hand-written ModuleLoader bundle: no bundler, no
// dependency beyond the shell platform modules (react / react-dom). The only
// generated part is the classifier, which is inlined at the @MH_CLASSIFY@
// marker so the shipped bundle stays a single self-contained file.
import fs from "node:fs"
import path from "node:path"
import vm from "node:vm"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const MARKER = "    /*@MH_CLASSIFY@*/"

const mainSrc = fs.readFileSync(path.join(root, "src/client.main.js"), "utf8")
const classifySrc = fs.readFileSync(path.join(root, "src/classify.mjs"), "utf8")

// classify.inline.js = classify.mjs with the ESM "export " prefixes stripped.
const inline = classifySrc.replace(/^export /gm, "")
if (/(^|\n)[ \t]*(import|export|require)\b/.test(inline)) {
  throw new Error("classifier must not contain module syntax after stripping export")
}
fs.writeFileSync(path.join(root, "src/classify.inline.js"), inline)

if (!mainSrc.includes(MARKER)) throw new Error("marker not found in src/client.main.js")
const preferencesSrc = fs.readFileSync(path.join(root, "src/preferences.mjs"), "utf8").replace(/^export /gm, "")
if (!mainSrc.includes("/*@MH_PREFERENCES@*/")) throw new Error("preferences marker missing")
const out = mainSrc.replace(MARKER, inline.trim()).replace("/*@MH_PREFERENCES@*/", preferencesSrc.trim())

// Syntax gate: a broken bundle would only surface as a blank composer control.
new vm.Script(out)

fs.mkdirSync(path.join(root, "lib"), { recursive: true })
fs.writeFileSync(path.join(root, "lib/client.js"), out)
console.log("built lib/client.js (" + Buffer.byteLength(out) + " bytes)")

