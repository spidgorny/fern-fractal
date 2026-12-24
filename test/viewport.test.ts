import test from "node:test";
import assert from "node:assert/strict";
import { fitView, panBy, project, zoomAt } from "../viewport.js";

const size = { width: 800, height: 600 };
const close = (actual: number, expected: number): void => assert.ok(Math.abs(actual - expected) < 1e-10);

test("zoom keeps the point under an off-center cursor fixed", () => {
  const view = fitView({ minX: -3.2, maxX: 3.2, minY: -0.5, maxY: 10.5 }, size);
  const point = { x: 1.2, y: 7 };
  const anchor = project(point, view, size);
  const zoomed = zoomAt(view, size, anchor, view.scale * 4);
  const projected = project(point, zoomed, size);
  close(projected.x, anchor.x);
  close(projected.y, anchor.y);
  assert.equal(zoomed.scale, view.scale * 4);
});

test("panning moves the image by the requested pixels", () => {
  const view = fitView({ minX: -3, maxX: 3, minY: 0, maxY: 10 }, size);
  const point = { x: 1, y: 6 };
  const before = project(point, view, size);
  const after = project(point, panBy(view, 32, -18), size);
  close(after.x, before.x + 32);
  close(after.y, before.y - 18);
});
