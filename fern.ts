export interface Point {
  x: number;
  y: number;
}

export interface Transform {
  id: string;
  name: string;
  probability: number;
  coefficients: [number, number, number, number, number, number];
  color: string;
}

export interface Step {
  count: number;
  roll: number;
  transform: Transform;
  previous: Point;
  point: Point;
}

export const TRANSFORMS: Transform[] = [
  { id: "stem", name: "Stem", probability: 0.01, coefficients: [0, 0, 0, 0.16, 0, 0], color: "#e5bd63" },
  { id: "main", name: "Main growth", probability: 0.85, coefficients: [0.85, 0.04, -0.04, 0.85, 0, 1.6], color: "#91d7a4" },
  { id: "left", name: "Left leaflet", probability: 0.07, coefficients: [0.2, -0.26, 0.23, 0.22, 0, 1.6], color: "#83c9e8" },
  { id: "right", name: "Right leaflet", probability: 0.07, coefficients: [-0.15, 0.28, 0.26, 0.24, 0, 0.44], color: "#e69c91" },
];

export function transformPoint(point: Point, transform: Transform): Point {
  const [a, b, c, d, e, f] = transform.coefficients;
  return { x: a * point.x + b * point.y + e, y: c * point.x + d * point.y + f };
}

export function selectTransform(random: number): Transform {
  if (!Number.isFinite(random) || random < 0 || random >= 1) {
    throw new RangeError("Random value must be in [0, 1).");
  }
  if (random < 0.01) return TRANSFORMS[0];
  if (random < 0.86) return TRANSFORMS[1];
  if (random < 0.93) return TRANSFORMS[2];
  return TRANSFORMS[3];
}

export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSimulation(seed = 42): { next(): Step } {
  let point = { x: 0, y: 0 };
  let count = 0;
  const random = createRandom(seed);
  return {
    next() {
      const roll = random();
      const transform = selectTransform(roll);
      const previous = point;
      point = transformPoint(previous, transform);
      count += 1;
      return { count, roll, transform, previous, point };
    },
  };
}
