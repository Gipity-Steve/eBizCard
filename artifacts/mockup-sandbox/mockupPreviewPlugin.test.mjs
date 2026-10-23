import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { mockupPreviewPlugin } from "./mockupPreviewPlugin.ts";

test("discovery preserves nested previews, exclusions, and rescanning", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mockup-discovery-"));
  try {
    const mockups = path.join(root, "src/components/mockups");
    const files = [
      "Card.tsx",
      "nested/Detail.tsx",
      "_Private.tsx",
      "_helpers/Hidden.tsx",
      "nested/_Hidden.tsx",
      ".hidden/Hidden.tsx",
      ".Hidden.tsx",
      "notes.ts",
    ];
    for (const file of files) {
      const target = path.join(mockups, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, "export default function Preview() { return null; }");
    }
    // A directory with a TSX suffix must not become an import.
    await mkdir(path.join(mockups, "NotAFile.tsx"));
    const plugin = mockupPreviewPlugin();
    plugin.configResolved({ root });
    await plugin.buildStart();
    const generated = path.join(root, "src/.generated/mockup-components.ts");
    let source = await readFile(generated, "utf8");
    assert.match(source, /"\.\/components\/mockups\/Card\.tsx"/);
    assert.match(source, /"\.\/components\/mockups\/nested\/Detail\.tsx"/);
    assert.match(source, /import\("\.\.\/components\/mockups\/nested\/Detail\.tsx"\)/);
    assert.equal((source.match(/=> import\(/g) ?? []).length, 2);
    assert.doesNotMatch(source, /Private|Hidden|notes|NotAFile/);

    await rm(path.join(mockups, "Card.tsx"));
    await writeFile(path.join(mockups, "Added.tsx"), "export default () => null;");
    await plugin.buildStart();
    source = await readFile(generated, "utf8");
    assert.doesNotMatch(source, /Card\.tsx/);
    assert.match(source, /Added\.tsx/);
    assert.match(source, /nested\/Detail\.tsx/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
