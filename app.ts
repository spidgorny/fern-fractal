import { TRANSFORMS, createSimulation } from "./fern.js";
import type { Point, Step, Transform } from "./fern.js";
import { fitView, panBy, project, zoomAt } from "./viewport.js";
import type { View } from "./viewport.js";

function getElement<T extends Element>(selector: string, type: { new(): T }): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing or invalid element: ${selector}`);
  return element;
}
const $ = (selector: string): HTMLElement => getElement(selector, HTMLElement);
const canvas = getElement("#fern", HTMLCanvasElement);
const pathCanvas = getElement("#path", HTMLCanvasElement);
const referenceCanvas = getElement("#reference", HTMLCanvasElement);
const contextOrNull = canvas.getContext("2d");
const pathContextOrNull = pathCanvas.getContext("2d");
const referenceContextOrNull = referenceCanvas.getContext("2d");
if (!contextOrNull || !pathContextOrNull || !referenceContextOrNull) throw new Error("Canvas 2D context is unavailable.");
const context = contextOrNull;
const pathContext = pathContextOrNull;
const referenceContext = referenceContextOrNull;
const speed = getElement("#speed", HTMLInputElement);
const seedInput = getElement("#seed", HTMLInputElement);
const batchInput = getElement("#batch", HTMLInputElement);
const showPath = getElement("#show-path", HTMLInputElement);
const showReference = getElement("#show-reference", HTMLInputElement);
const plotRegion = $("#plot");
const MAX_POINTS = 200000;
const PREVIEW_POINTS = 8000;
const PATH_LENGTH = 12;
const MAX_ZOOM = 64;
let seed = 42;
let transforms = copyTransforms();
let simulation: ReturnType<typeof createSimulation>;
let points: Step[] = [];
let lastStep: Step | null = null;
let running = false;
let lastTime: number | null = null;
let remainder = 0;
let frame: number | null = null;
let bounds = originalBounds();
let manualView: View | null = null;
let projection: View = { center: { x: 0, y: 5 }, scale: 1 };
let viewFrame: number | null = null;
let drag: { pointerId: number; x: number; y: number } | null = null;
let gesture: { view: View; anchor: Point } | null = null;

const coefficientLabels = [
  ["x′ from x", "How much x contributes to x′"],
  ["x′ from y", "How much y contributes to x′"],
  ["y′ from x", "How much x contributes to y′"],
  ["y′ from y", "How much y contributes to y′"],
  ["x′ offset", "Moves x′ left or right"],
  ["y′ offset", "Moves y′ up or down"],
];

function copyTransforms(): Transform[] {
  return TRANSFORMS.map<Transform>((rule) => ({ ...rule, coefficients: [...rule.coefficients] }));
}

function originalBounds() {
  return { minX: -3.2, maxX: 3.2, minY: -0.5, maxY: 10.5 };
}

function includePoint(point: Point): boolean {
  let expanded = false;
  if (point.x < bounds.minX) { bounds.minX = point.x - 0.05 * (bounds.maxX - point.x); expanded = true; }
  if (point.x > bounds.maxX) { bounds.maxX = point.x + 0.05 * (point.x - bounds.minX); expanded = true; }
  if (point.y < bounds.minY) { bounds.minY = point.y - 0.05 * (bounds.maxY - point.y); expanded = true; }
  if (point.y > bounds.maxY) { bounds.maxY = point.y + 0.05 * (point.y - bounds.minY); expanded = true; }
  return expanded;
}

function ruleEquation(values: number[], axis: string): string {
  const term = (value: number, variable: string, first: boolean): string => {
    const sign = value < 0 ? "− " : first ? "" : "+ ";
    return `${sign}${Math.abs(value).toFixed(2)}${variable}`;
  };
  return `${axis} = ${term(values[0], "x", true)} ${term(values[1], "y", false)} ${term(values[2], "", false)}`;
}

function totalWeight(): number {
  return transforms.reduce((total, rule) => total + rule.probability, 0);
}

function percentage(rule: Transform): string {
  return `${Number((rule.probability / totalWeight() * 100).toFixed(2))}%`;
}

function interval(index: number): string {
  const total = totalWeight();
  const start = transforms.slice(0, index).reduce((sum, rule) => sum + rule.probability, 0) / total;
  const end = transforms.slice(0, index + 1).reduce((sum, rule) => sum + rule.probability, 0) / total;
  const display = (number: number): string => String(Number(number.toFixed(6)));
  return `${display(start)} ≤ r < ${display(end)}`;
}

function renderRules(): void {
  $("#rules").innerHTML = transforms.map((rule, index) => `
    <div class="rule" id="rule-${rule.id}" style="--rule-color:${rule.color}">
      <div class="rule-head"><span class="rule-dot" aria-hidden="true"></span><span class="rule-index">0${index + 1}</span><span class="rule-name">${rule.name}</span><span class="rule-percent" id="percent-${index}"></span></div>
      <div class="rule-equations" id="equations-${index}"></div>
      <div class="rule-range" id="range-${index}"></div>
      <details class="rule-editor"><summary>Adjust ${rule.name.toLowerCase()}</summary>
        <div class="coefficient-grid">${rule.coefficients.map((value, coefficient) => {
          const delta = coefficient < 4 ? 0.05 : 0.3;
          const [label, explanation] = coefficientLabels[coefficient];
          return `<div class="coefficient"><label for="coefficient-${index}-${coefficient}">${label} <output id="value-${index}-${coefficient}">${value.toFixed(2)}</output></label>
            <input id="coefficient-${index}-${coefficient}" data-rule="${index}" data-coefficient="${coefficient}" type="range" min="${(value - delta).toFixed(2)}" max="${(value + delta).toFixed(2)}" step="0.01" value="${value}" aria-label="${rule.name}: ${label}" aria-describedby="help-${index}-${coefficient}">
            <small id="help-${index}-${coefficient}">${explanation}</small></div>`;
        }).join("")}</div>
        <div class="weight-control"><label for="weight-${index}">Selection weight <output id="weight-value-${index}">${Math.round(rule.probability * 100)}</output></label>
          <input id="weight-${index}" data-weight="${index}" type="range" min="0" max="100" step="1" value="${Math.round(rule.probability * 100)}" aria-label="${rule.name}: selection weight">
          <small>Relative to the other rules; displayed as a percentage above.</small></div>
      </details>
    </div>`).join("");
  refreshRules();
}

function refreshRules(): void {
  transforms.forEach((rule, index) => {
    const [a, b, c, d, e, f] = rule.coefficients;
    $(`#equations-${index}`).innerHTML = `${ruleEquation([a, b, e], "x′")}<br>${ruleEquation([c, d, f], "y′")}`;
    $(`#percent-${index}`).textContent = percentage(rule);
    $(`#range-${index}`).textContent = interval(index);
    rule.coefficients.forEach((value, coefficient) => { $(`#value-${index}-${coefficient}`).textContent = value.toFixed(2); });
    $(`#weight-value-${index}`).textContent = String(Math.round(rule.probability * 100));
  });
}

function format(number: number): string {
  const rounded = Math.abs(number) < 0.00005 ? 0 : number;
  return rounded.toFixed(4);
}

function pair(point: Point): string {
  return `(${format(point.x)}, ${format(point.y)})`;
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  for (const [layer, layerContext] of [[canvas, context], [pathCanvas, pathContext], [referenceCanvas, referenceContext]] as const) {
    layer.width = Math.round(rect.width * ratio);
    layer.height = Math.round(rect.height * ratio);
    layerContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  updateProjection();
  drawReference();
  redraw();
}

function canvasSize() {
  return { width: canvas.clientWidth, height: canvas.clientHeight };
}

function fittedView(): View {
  return fitView(bounds, canvasSize());
}

function updateProjection(): void {
  projection = manualView ?? fittedView();
  $("#zoom-level").textContent = `${Math.round(projection.scale / fittedView().scale * 100)}%`;
}

function scheduleViewRedraw(): void {
  updateProjection();
  if (viewFrame !== null) return;
  viewFrame = requestAnimationFrame(() => {
    viewFrame = null;
    drawReference();
    redraw();
  });
}

function changeZoom(factor: number, anchor: Point, from = projection): void {
  const fitScale = fittedView().scale;
  const scale = Math.min(fitScale * MAX_ZOOM, Math.max(fitScale, from.scale * factor));
  manualView = zoomAt(from, canvasSize(), anchor, scale);
  scheduleViewRedraw();
}

function fitPlot(): void {
  manualView = null;
  scheduleViewRedraw();
}

function centerOfCanvas(): Point {
  const { width, height } = canvasSize();
  return { x: width / 2, y: height / 2 };
}

function localPoint(clientX: number, clientY: number): Point {
  const rect = canvas.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}

function screenPoint(point: Point): Point {
  return project(point, projection, canvasSize());
}

function plot(step: Step, target = context): void {
  const { x, y } = screenPoint(step.point);
  if (x >= -2 && x <= canvas.clientWidth && y >= -2 && y <= canvas.clientHeight) target.fillRect(x, y, 1.3, 1.3);
}

function drawReference(): void {
  referenceContext.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  if (!showReference.checked) return;
  const original = createSimulation(seed);
  referenceContext.fillStyle = "rgba(235, 238, 219, 0.24)";
  for (let i = 0; i < PREVIEW_POINTS; i++) plot(original.next(), referenceContext);
}

function drawPath(): void {
  pathContext.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  if (!showPath.checked || !lastStep) return;
  const recent = points.slice(-PATH_LENGTH);
  recent.forEach((step, index) => {
    const start = screenPoint(step.previous);
    const end = screenPoint(step.point);
    pathContext.strokeStyle = `rgba(255, 246, 202, ${0.12 + 0.68 * (index + 1) / recent.length})`;
    pathContext.lineWidth = 1.3;
    pathContext.beginPath();
    pathContext.moveTo(start.x, start.y);
    pathContext.lineTo(end.x, end.y);
    pathContext.stroke();
  });
  const latest = screenPoint(lastStep.point);
  pathContext.strokeStyle = "#fff4c2";
  pathContext.lineWidth = 2;
  pathContext.beginPath();
  pathContext.arc(latest.x, latest.y, 5, 0, Math.PI * 2);
  pathContext.stroke();
}

function redraw() {
  context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  for (const point of points) {
    context.fillStyle = point.transform.color;
    plot(point);
  }
  drawPath();
}

function updateDisplay() {
  $("#canvas-count").textContent = `${points.length.toLocaleString()} ${points.length === 1 ? "POINT" : "POINTS"}`;
  $("#status").textContent = running ? "PLAYING" : "PAUSED";
  const label = running ? "Pause" : "Play";
  if ($("#play-label").textContent !== label) {
    $("#play-icon").textContent = running ? "❚❚" : "▶";
    $("#play-label").textContent = label;
  }
  document.querySelectorAll(".rule").forEach((element) => element.classList.remove("active"));
  if (!lastStep) {
    $("#trace").innerHTML = '<div class="trace-cell"><div class="trace-label">READY TO BEGIN</div><div class="trace-value">(0.0000, 0.0000)</div><div class="trace-detail">Select Step once to choose the first rule.</div></div>';
    $("#history").textContent = "No turns yet.";
    return;
  }
  const { count, roll, transform, previous, point } = lastStep;
  const [a, b, c, d, e, f] = transform.coefficients;
  const index = transforms.findIndex((rule) => rule.id === transform.id);
  $(`#rule-${transform.id}`).classList.add("active");
  $("#trace").innerHTML = `
    <div class="trace-cell"><div class="trace-label">TURN</div><div class="trace-value">#${count.toLocaleString()}</div><div class="trace-detail">From ${pair(previous)}</div></div>
    <div class="trace-cell"><div class="trace-label">RANDOM PICK</div><div class="trace-value">${roll}</div><div class="trace-detail">${transform.name} (${percentage(transform)})<br>${interval(index)}</div></div>
    <div class="trace-cell"><div class="trace-label">APPLY THE RULE</div><div class="trace-detail">x′ = ${a} × ${format(previous.x)} + ${b} × ${format(previous.y)} + ${e}<br>y′ = ${c} × ${format(previous.x)} + ${d} × ${format(previous.y)} + ${f}</div></div>
    <div class="trace-cell"><div class="trace-label">NEW POINT</div><div class="trace-value">${pair(point)}</div><div class="trace-detail">Plotted with ${transform.name.toLowerCase()} color.</div></div>`;
  $("#history").innerHTML = `<table><thead><tr><th scope="col">Turn</th><th scope="col">Starting point</th><th scope="col">Selected rule</th><th scope="col">New point</th></tr></thead><tbody>${points.slice(-5).map((step) => `<tr><td>${step.count.toLocaleString()}</td><td>${pair(step.previous)}</td><td>${step.transform.name}</td><td>${pair(step.point)}</td></tr>`).join("")}</tbody></table>`;
}

function pause() {
  running = false;
  lastTime = null;
  remainder = 0;
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
}

function addPoints(amount: number): void {
  const available = MAX_POINTS - points.length;
  const count = Math.min(amount, available);
  let expanded = false;
  for (let i = 0; i < count; i++) {
    lastStep = simulation.next();
    points.push(lastStep);
    if (includePoint(lastStep.point)) expanded = true;
    context.fillStyle = lastStep.transform.color;
    plot(lastStep);
  }
  if (expanded) {
    updateProjection();
    drawReference();
    redraw();
  }
  if (count < amount || points.length === MAX_POINTS) {
    pause();
    $("#message").textContent = `Limit reached: ${MAX_POINTS.toLocaleString()} points. Reset to begin again.`;
  } else {
    $("#message").textContent = "";
  }
  drawPath();
  updateDisplay();
}

function tick(time: number): void {
  if (!running) return;
  if (lastTime !== null) {
    remainder += Math.min((time - lastTime) / 1000, 0.25) * Number(speed.value);
    const count = Math.floor(remainder);
    remainder -= count;
    if (count > 0) addPoints(count);
  }
  lastTime = time;
  if (running) frame = requestAnimationFrame(tick);
}

function reset() {
  pause();
  simulation = createSimulation(seed, transforms);
  points = [];
  lastStep = null;
  bounds = originalBounds();
  updateProjection();
  seedInput.value = String(seed);
  $("#message").textContent = "";
  redraw();
  drawReference();
  updateDisplay();
}

function validInteger(input: HTMLInputElement): boolean {
  return input.value !== "" && input.checkValidity() && Number.isSafeInteger(input.valueAsNumber);
}

$("#play").addEventListener("click", () => {
  if (running) {
    pause();
  } else if (points.length < MAX_POINTS) {
    running = true;
    frame = requestAnimationFrame(tick);
  } else {
    $("#message").textContent = `Limit reached: ${MAX_POINTS.toLocaleString()} points. Reset to begin again.`;
  }
  updateDisplay();
});
$("#step").addEventListener("click", () => { pause(); addPoints(1); });
$("#reset").addEventListener("click", reset);
speed.addEventListener("input", () => {
  $("#speed-value").textContent = `${Number(speed.value).toLocaleString()} / sec`;
});
$("#apply-seed").addEventListener("click", () => {
  const input = seedInput;
  if (!validInteger(input)) {
    $("#message").textContent = "Enter a whole-number seed from 0 to 4,294,967,295.";
    input.focus();
    return;
  }
  seed = input.valueAsNumber;
  reset();
});
$("#add").addEventListener("click", () => {
  const input = batchInput;
  if (!validInteger(input)) {
    $("#message").textContent = "Enter a whole number of points from 1 to 100,000.";
    input.focus();
    return;
  }
  pause();
  addPoints(input.valueAsNumber);
});
window.addEventListener("resize", resizeCanvas);
$("#zoom-in").addEventListener("click", () => changeZoom(1.5, centerOfCanvas()));
$("#zoom-out").addEventListener("click", () => changeZoom(1 / 1.5, centerOfCanvas()));
$("#fit-view").addEventListener("click", fitPlot);
plotRegion.addEventListener("wheel", (event) => {
  if (!event.ctrlKey) return;
  event.preventDefault();
  if (gesture) return;
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvas.clientHeight : 1;
  changeZoom(Math.exp(-event.deltaY * unit * 0.01), localPoint(event.clientX, event.clientY));
}, { passive: false });
plotRegion.addEventListener("gesturestart", (event) => {
  event.preventDefault();
  const anchor = "clientX" in event && "clientY" in event && typeof event.clientX === "number" && typeof event.clientY === "number"
    ? localPoint(event.clientX, event.clientY) : centerOfCanvas();
  gesture = { view: projection, anchor };
}, { passive: false });
plotRegion.addEventListener("gesturechange", (event) => {
  event.preventDefault();
  if (gesture && "scale" in event && typeof event.scale === "number" && Number.isFinite(event.scale) && event.scale > 0) {
    changeZoom(event.scale, gesture.anchor, gesture.view);
  }
}, { passive: false });
plotRegion.addEventListener("gestureend", (event) => { event.preventDefault(); gesture = null; }, { passive: false });
plotRegion.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || event.pointerType === "touch") return;
  drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  plotRegion.setPointerCapture(event.pointerId);
  plotRegion.classList.add("dragging");
});
plotRegion.addEventListener("pointermove", (event) => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  manualView = panBy(projection, event.clientX - drag.x, event.clientY - drag.y);
  drag.x = event.clientX;
  drag.y = event.clientY;
  scheduleViewRedraw();
});
function endDrag(event: PointerEvent): void {
  if (!drag || drag.pointerId !== event.pointerId) return;
  drag = null;
  plotRegion.classList.remove("dragging");
  if (plotRegion.hasPointerCapture(event.pointerId)) plotRegion.releasePointerCapture(event.pointerId);
}
plotRegion.addEventListener("pointerup", endDrag);
plotRegion.addEventListener("pointercancel", endDrag);
plotRegion.addEventListener("lostpointercapture", endDrag);
plotRegion.addEventListener("keydown", (event) => {
  if (event.key === "+" || event.key === "=") changeZoom(1.5, centerOfCanvas());
  else if (event.key === "-") changeZoom(1 / 1.5, centerOfCanvas());
  else if (event.key === "0") fitPlot();
  else {
    const directions: Record<string, [number, number]> = { ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] };
    const direction = directions[event.key];
    if (!direction) return;
    manualView = panBy(projection, ...direction);
    scheduleViewRedraw();
  }
  event.preventDefault();
});
showPath.addEventListener("change", drawPath);
showReference.addEventListener("change", drawReference);
$("#rules").addEventListener("input", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (input.dataset.coefficient !== undefined && input.dataset.rule !== undefined) {
    transforms[Number(input.dataset.rule)].coefficients[Number(input.dataset.coefficient)] = input.valueAsNumber;
  } else if (input.dataset.weight !== undefined) {
    const rule = transforms[Number(input.dataset.weight)];
    const previous = rule.probability;
    rule.probability = input.valueAsNumber / 100;
    if (totalWeight() <= 0) {
      rule.probability = previous;
      input.value = String(Math.round(previous * 100));
      $("#rule-message").textContent = "At least one selection weight must be positive.";
      return;
    }
  } else {
    return;
  }
  $("#rule-message").textContent = "";
  refreshRules();
  reset();
  addPoints(PREVIEW_POINTS);
});
$("#restore-rules").addEventListener("click", () => {
  transforms = copyTransforms();
  $("#rule-message").textContent = "";
  renderRules();
  reset();
  addPoints(PREVIEW_POINTS);
});
renderRules();
reset();
resizeCanvas();
addPoints(PREVIEW_POINTS);
