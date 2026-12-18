import * as THREE from "three";

export type PhaseId = "trace" | "weave" | "sculpt" | "read" | "reveal";

export interface PhaseStep {
  id: PhaseId;
  label: string;
  startSec: number;
}

export const TIMELINE_PHASES: PhaseStep[] = [
  { id: "trace", label: "trace", startSec: 0.0 },
  { id: "weave", label: "weave", startSec: 2.2 },
  { id: "sculpt", label: "sculpt", startSec: 5.5 },
  { id: "read", label: "read", startSec: 11.2 },
  { id: "reveal", label: "reveal", startSec: 22.0 },
];

export const SPOT_START = 11.4;
export const SPOT_DUR = 1.7;
export const SPOT_COUNT = 5;
export const SPOT_END = SPOT_START + SPOT_COUNT * SPOT_DUR; // 19.9
export const RAPID_SPOT_COUNT = 5;
export const RAPID_SPOT_DUR = 0.4;
export const RAPID_SPOT_END = SPOT_END + RAPID_SPOT_COUNT * RAPID_SPOT_DUR; // 21.9
export const SCULPT_END = 11.2;
export const TOTAL_DURATION = 25.5;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function quintic(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export interface TimelineSnapshot {
  elapsed: number;
  progress: number;
  activePhase: PhaseId;
  gatherProgress: number;
  sculptProgress: number;
  macroDim: number;
  wordCount: number;
  quoteOpacity: number;
}

export function evaluateTimeline(
  elapsedRaw: number,
  totalWords: number
): TimelineSnapshot {
  const elapsed = clamp(elapsedRaw, 0, TOTAL_DURATION);
  const progress = elapsed / TOTAL_DURATION;

  let activePhase: PhaseId = "trace";
  if (elapsed >= 22.0) activePhase = "reveal";
  else if (elapsed >= 11.2) activePhase = "read";
  else if (elapsed >= 5.5) activePhase = "sculpt";
  else if (elapsed >= 2.2) activePhase = "weave";

  // 0 -> 5.8s: contour outlines + full image weave gather from cosmic cloud
  const gatherProgress = 0.08 + 0.92 * quintic(elapsed / 5.8);

  // 4.2 -> 9.8s: flat sketch extrudes smoothly into 3D sculpted depth relief
  const sculptProgress = quintic((elapsed - 4.2) / 5.6);

  // Subtle macro depth falloff during read pass (including 2s rapid burst)
  const macroIn = smoothstep(10.8, 11.8, elapsed);
  const macroOut = 1.0 - smoothstep(21.3, 22.4, elapsed);
  const macroDim = macroIn * macroOut;

  let wordCount = 0;
  if (elapsed <= 5.8) {
    wordCount = Math.round(totalWords * Math.pow(smoothstep(0.0, 5.8, elapsed), 0.85));
  } else {
    wordCount = totalWords;
  }

  const quoteOpacity = smoothstep(20.6, 22.2, elapsed);

  return {
    elapsed,
    progress,
    activePhase,
    gatherProgress,
    sculptProgress,
    macroDim,
    wordCount,
    quoteOpacity,
  };
}

function computeFitZ(
  worldWidth: number,
  worldHeight: number,
  viewportAspect: number
): number {
  const safeAspect = Math.max(0.38, viewportAspect);
  const pad = safeAspect < 0.75 ? 0.74 : 0.62;
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(21));
  return Math.max(
    (worldHeight * pad) / tanHalfFov,
    (worldWidth * pad) / (tanHalfFov * safeAspect)
  );
}

/**
 * Computes responsive camera position & look-at target for the intro sequence
 * scaled cleanly to any uploaded image aspect ratio and screen orientation.
 */
export function sampleIntroCamera(
  elapsed: number,
  worldWidth: number,
  worldHeight: number,
  viewportAspect: number,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3
): void {
  const fitZ = computeFitZ(worldWidth, worldHeight, viewportAspect);

  const keyframes = [
    { t: 0.0, pos: new THREE.Vector3(0.0, 0.15, fitZ * 1.18), tgt: new THREE.Vector3(0, 0, 0) },
    { t: 3.2, pos: new THREE.Vector3(-worldWidth * 0.14, 0.1, fitZ * 0.94), tgt: new THREE.Vector3(0, 0, 0.1) },
    { t: 6.2, pos: new THREE.Vector3(worldWidth * 0.34, worldHeight * 0.16, fitZ * 0.88), tgt: new THREE.Vector3(0, 0, 0.15) },
    { t: 8.8, pos: new THREE.Vector3(-worldWidth * 0.38, -worldHeight * 0.12, fitZ * 0.82), tgt: new THREE.Vector3(0, 0, 0.18) },
    { t: 11.2, pos: new THREE.Vector3(0.08, 0.06, fitZ * 0.78), tgt: new THREE.Vector3(0, 0, 0.15) },
  ];

  const t = clamp(elapsed, 0, SCULPT_END);
  const posCurve = new THREE.CatmullRomCurve3(
    keyframes.map((k) => k.pos),
    false,
    "catmullrom",
    0.45
  );
  const tgtCurve = new THREE.CatmullRomCurve3(
    keyframes.map((k) => k.tgt),
    false,
    "catmullrom",
    0.45
  );

  const n = keyframes.length;
  let u = 1.0;
  for (let i = 0; i < n - 1; i++) {
    if (t <= keyframes[i + 1].t) {
      const local = (t - keyframes[i].t) / Math.max(0.001, keyframes[i + 1].t - keyframes[i].t);
      u = (i + local) / (n - 1);
      break;
    }
  }
  posCurve.getPointAt(clamp(u, 0, 1), outPos);
  tgtCurve.getPointAt(clamp(u, 0, 1), outTarget);
}

export function getHeroCameraPose(
  worldWidth: number,
  worldHeight: number,
  viewportAspect: number,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3
): void {
  const fitZ = computeFitZ(worldWidth, worldHeight, viewportAspect);
  outPos.set(0.0, 0.04, fitZ * 1.04);
  outTarget.set(0, 0, 0.12);
}
