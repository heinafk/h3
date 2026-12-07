import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeTest from "node:test";
import * as NodeZlib from "node:zlib";

const SCRIPT = NodePath.join(import.meta.dirname, "generate.ts");

function pngSize(bytes: Buffer): [number, number] {
  NodeAssert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

function pixel(bytes: Buffer, x: number, y: number): number[] {
  // Decodes the generator's own output: 8-bit RGBA, filter 0 on every row, one IDAT chunk.
  const width = bytes.readUInt32BE(16);
  const idatLength = bytes.readUInt32BE(33);
  const raw = NodeZlib.inflateSync(bytes.subarray(41, 41 + idatLength));
  const offset = y * (width * 4 + 1) + 1 + x * 4;
  return [...raw.subarray(offset, offset + 4)];
}

NodeTest.describe("placeholder icon generator", () => {
  NodeTest.it("writes every size and format the assets need", (t) => {
    const out = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "h3-icons-"));
    t.after(() => NodeFS.rmSync(out, { recursive: true, force: true }));

    const result = NodeChildProcess.spawnSync(process.execPath, [SCRIPT, out], {
      encoding: "utf8",
    });

    NodeAssert.equal(result.status, 0, result.stderr);
    for (const size of [16, 32, 180, 192, 512, 1024]) {
      const png = NodeFS.readFileSync(NodePath.join(out, `h3-${size}.png`));
      NodeAssert.deepEqual(pngSize(png), [size, size]);
    }
    const macos = NodeFS.readFileSync(NodePath.join(out, "h3-macos-1024.png"));
    NodeAssert.deepEqual(pngSize(macos), [1024, 1024]);
    NodeAssert.equal(pixel(macos, 50, 50)[3], 0, "macOS icon has a transparent margin");
    NodeAssert.equal(pixel(macos, 200, 200)[3], 255, "macOS icon body is opaque");

    const ico = NodeFS.readFileSync(NodePath.join(out, "h3.ico"));
    NodeAssert.equal(ico.readUInt16LE(2), 1, "ICO type");
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + i * 16] || 256);
    NodeAssert.deepEqual(sizes, [16, 24, 32, 48, 64, 128, 256]);

    const iconJson = JSON.parse(NodeFS.readFileSync(NodePath.join(out, "icon.json"), "utf8"));
    NodeAssert.equal(iconJson.groups[0].layers[0]["image-name"], "text.svg");
    NodeAssert.match(NodeFS.readFileSync(NodePath.join(out, "text.svg"), "utf8"), /<svg /);
  });

  NodeTest.it("writes the same bytes every run", (t) => {
    const first = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "h3-icons-"));
    const second = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "h3-icons-"));
    t.after(() => {
      NodeFS.rmSync(first, { recursive: true, force: true });
      NodeFS.rmSync(second, { recursive: true, force: true });
    });

    NodeChildProcess.spawnSync(process.execPath, [SCRIPT, first]);
    NodeChildProcess.spawnSync(process.execPath, [SCRIPT, second]);

    for (const name of NodeFS.readdirSync(first)) {
      NodeAssert.ok(
        NodeFS.readFileSync(NodePath.join(first, name)).equals(
          NodeFS.readFileSync(NodePath.join(second, name)),
        ),
        name,
      );
    }
  });
});
