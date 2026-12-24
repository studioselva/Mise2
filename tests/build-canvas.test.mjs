import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildCanvas, stripCanvasModuleSyntax } from "../scripts/build-canvas.mjs";

test("Canvas build strips multiline module imports and named exports", () => {
  const source = `import React, { useState } from "react";\nimport {\n  alpha,\n  beta,\n} from "./model.js";\nexport const value = alpha + beta;\nexport function read() { return value; }\n`;
  const stripped = stripCanvasModuleSyntax(source, "example.js");
  assert.equal(stripped.includes("import "), false);
  assert.equal(stripped.includes("export "), false);
  assert.ok(stripped.includes("const value = alpha + beta;"));
  assert.ok(stripped.includes("function read()"));
});

test("generated Canvas is self-contained with one default App export", async () => {
  const { markdown, body } = await buildCanvas();
  assert.ok(markdown.startsWith("---\nname: \"bloklayout\"\ntitle: \"Bloklayout: NL Housing Block Generator\"\ntype: \"react\"\n---\n"));
  assert.equal((body.match(/^export\s+default\s+/gm) || []).length, 1);
  assert.equal(/^import\s+.*from\s+["']\.?\//m.test(body), false);
  assert.ok(body.includes("function fitStackDepths"));
  assert.ok(body.includes("function analyzeLayoutFlexibility"));
  assert.ok(body.includes("function FlexibleDepthStudy"));
  assert.ok(body.includes("Numerical facade round-off tolerance"));
  assert.ok(body.includes("Vertical stack study: Data also provides an opt-in, read-only analysis"));
  assert.ok(body.includes("export default function App"));
  const declarations = [...body.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)].map((match) => match[1]);
  const duplicates = [...new Set(declarations.filter((name, index) => declarations.indexOf(name) !== index))];
  assert.deepEqual(duplicates, [], "Single-file Canvas top-level declarations must not collide.");
  const generated = await readFile(new URL("../generated/CANVAS.md", import.meta.url), "utf8");
  assert.equal(generated, markdown);
});
