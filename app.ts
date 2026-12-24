import { TRANSFORMS, createSimulation } from "./fern.js";
import type { Point, Step } from "./fern.js";

function getElement<T extends Element>(selector: string, type: { new(): T }): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing or invalid element: ${selector}`);
  return element;
}
const $ = (selector: string): HTMLElement => getElement(selector, HTMLElement);
const canvas = getElement("#fern", HTMLCanvasElement);
const contextOrNull = canvas.getContext("2d");
if (!contextOrNull) throw new Error("Canvas 2D context is unavailable.");
const context = contextOrNull;
const speed = getElement("#speed", HTMLInputElement);
const seedInput = getElement("#seed", HTMLInputElement);
const batchInput = getElement("#batch", HTMLInputElement);
const MAX_POINTS = 200000;
let seed = 42;
let simulation: ReturnType<typeof createSimulation>;
let points: Step[] = [];
let lastStep: Step | null = null;
let running = false;
let lastTime: number | null = null;
let remainder = 0;
let frame: number | null = null;

const formulas = [
  ["x′ = 0", "y′ = 0.16y", "0 ≤ r < 0.01"],
  ["x′ = 0.85x + 0.04y", "y′ = −0.04x + 0.85y + 1.6", "0.01 ≤ r < 0.86"],
  ["x′ = 0.20x − 0.26y", "y′ = 0.23x + 0.22y + 1.6", "0.86 ≤ r < 0.93"],
  ["x′ = −0.15x + 0.28y", "y′ = 0.26x + 0.24y + 0.44", "0.93 ≤ r < 1"],
];

$("#rules").innerHTML = TRANSFORMS.map((rule, index) => `
  <div class="rule" id="rule-${rule.id}" style="--rule-color:${rule.color}">
    <div class="rule-head"><span class="rule-dot" aria-hidden="true"></span><span class="rule-index">0${index + 1}</span><span class="rule-name">${rule.name}</span><span class="rule-percent">${Math.round(rule.probability * 100)}%</span></div>
    <div class="rule-equations">${formulas[index][0]}<br>${formulas[index][1]}</div>
    <div class="rule-range">${formulas[index][2]}</div>
  </div>`).join("");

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
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  redraw();
}

function plot(step: Step): void {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = Math.min(width / 6.4, (height - 46) / 11);
  const x = width / 2 + step.point.x * scale;
  const y = height / 2 + (5 - step.point.y) * scale;
  context.fillStyle = step.transform.color;
  context.fillRect(x, y, 1.3, 1.3);
}

function redraw() {
  context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  for (const point of points) plot(point);
}

function updateDisplay() {
  $("#canvas-count").textContent = `${points.length.toLocaleString()} ${points.length === 1 ? "POINT" : "POINTS"}`;
  $("#status").textContent = running ? "PLAYING" : "PAUSED";
  $("#play").innerHTML = running ? '<span aria-hidden="true">❚❚</span> Pause' : '<span aria-hidden="true">▶</span> Play';
  document.querySelectorAll(".rule").forEach((element) => element.classList.remove("active"));
  if (!lastStep) {
    $("#trace").innerHTML = '<div class="trace-cell"><div class="trace-label">READY TO BEGIN</div><div class="trace-value">(0.0000, 0.0000)</div><div class="trace-detail">Select Step once to choose the first rule.</div></div>';
    $("#history").textContent = "No turns yet.";
    return;
  }
  const { count, roll, transform, previous, point } = lastStep;
  const [a, b, c, d, e, f] = transform.coefficients;
  const index = TRANSFORMS.indexOf(transform);
  $(`#rule-${transform.id}`).classList.add("active");
  $("#trace").innerHTML = `
    <div class="trace-cell"><div class="trace-label">TURN</div><div class="trace-value">#${count.toLocaleString()}</div><div class="trace-detail">From ${pair(previous)}</div></div>
    <div class="trace-cell"><div class="trace-label">RANDOM PICK</div><div class="trace-value">${roll}</div><div class="trace-detail">${transform.name} (${Math.round(transform.probability * 100)}%)<br>${formulas[index][2]}</div></div>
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
  for (let i = 0; i < count; i++) {
    lastStep = simulation.next();
    points.push(lastStep);
    plot(lastStep);
  }
  if (count < amount || points.length === MAX_POINTS) {
    pause();
    $("#message").textContent = `Limit reached: ${MAX_POINTS.toLocaleString()} points. Reset to begin again.`;
  } else {
    $("#message").textContent = "";
  }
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
  simulation = createSimulation(seed);
  points = [];
  lastStep = null;
  seedInput.value = String(seed);
  $("#message").textContent = "";
  redraw();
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
reset();
resizeCanvas();
addPoints(8000);
