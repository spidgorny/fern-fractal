import type { Point } from "./fern.js";

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface View {
  center: Point;
  scale: number;
}

export interface Size {
  width: number;
  height: number;
}

export function fitView(bounds: Bounds, size: Size): View {
  return {
    center: { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 },
    scale: Math.min(size.width / (bounds.maxX - bounds.minX), (size.height - 46) / (bounds.maxY - bounds.minY)),
  };
}

export function project(point: Point, view: View, size: Size): Point {
  return {
    x: size.width / 2 + (point.x - view.center.x) * view.scale,
    y: size.height / 2 + (view.center.y - point.y) * view.scale,
  };
}

export function zoomAt(view: View, size: Size, anchor: Point, scale: number): View {
  const worldX = view.center.x + (anchor.x - size.width / 2) / view.scale;
  const worldY = view.center.y - (anchor.y - size.height / 2) / view.scale;
  return {
    center: {
      x: worldX - (anchor.x - size.width / 2) / scale,
      y: worldY + (anchor.y - size.height / 2) / scale,
    },
    scale,
  };
}

export function panBy(view: View, dx: number, dy: number): View {
  return {
    center: { x: view.center.x - dx / view.scale, y: view.center.y + dy / view.scale },
    scale: view.scale,
  };
}
