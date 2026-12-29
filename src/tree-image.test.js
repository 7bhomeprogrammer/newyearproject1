import assert from "node:assert/strict";
import sharp from "sharp";
import { test } from "node:test";
import { renderTreePng } from "./tree-image.js";

test("tree image renderer returns a PNG with the expected canvas", async () => {
  const png = await renderTreePng([
    { kind: "red-ball", x: 150, y: 180 },
    { kind: "gift", x: 210, y: 265 }
  ]);
  const metadata = await sharp(png).metadata();

  assert.equal(metadata.format, "png");
  assert.equal(metadata.width, 720);
  assert.equal(metadata.height, 900);
});
