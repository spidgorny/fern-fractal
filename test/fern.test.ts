import test from "node:test";
import assert from "node:assert/strict";
import { TRANSFORMS, transformPoint, selectTransform, createSimulation } from "../fern.js";

const close = (actual: number, expected: number): void => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

test("the four affine transforms use the standard Barnsley coefficients", () => {
  const expected = [[0, 0.32], [1.78, 3.22], [-0.12, 2.5], [0.26, 1.44]];
  TRANSFORMS.forEach((transform, index) => {
    const point = transformPoint({ x: 2, y: 2 }, transform);
    close(point.x, expected[index][0]);
    close(point.y, expected[index][1]);
  });
});

test("weighted selection respects all half-open boundaries", () => {
  const cases: [number, string][] = [[0, "stem"], [0.009999, "stem"], [0.01, "main"], [0.859999, "main"], [0.86, "left"], [0.929999, "left"], [0.93, "right"], [0.999999, "right"]];
  for (const [roll, id] of cases) assert.equal(selectTransform(roll).id, id);
  for (const invalid of [-1, 1, NaN, Infinity]) assert.throws(() => selectTransform(invalid), RangeError);
});

test("a seeded trace is reproducible and links each point to the next", () => {
  const first = createSimulation(42);
  const second = createSimulation(42);
  const trace = Array.from({ length: 10 }, () => first.next());
  assert.deepEqual(trace, Array.from({ length: 10 }, () => second.next()));
  assert.deepEqual(trace[0].previous, { x: 0, y: 0 });
  assert.equal(trace[0].transform.id, "main");
  assert.deepEqual(trace[0].point, { x: 0, y: 1.6 });
  for (let i = 1; i < trace.length; i++) {
    assert.deepEqual(trace[i].previous, trace[i - 1].point);
    assert.deepEqual(trace[i].point, transformPoint(trace[i].previous, trace[i].transform));
    assert.equal(trace[i].count, i + 1);
  }
  const different = createSimulation(43);
  assert.notDeepEqual(trace, Array.from({ length: 10 }, () => different.next()));
});
