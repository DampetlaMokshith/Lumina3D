import * as THREE from "three";
import type { PhraseAtlasEntry } from "./textAtlas";

export interface ImageBuildParams {
  /** Target total instanced text quads (20,000 - 50,000) */
  density: number;
  /** 3D depth relief extrusion amplitude (0.0 - 1.5) */
  depthStrength: number;
  /** Contour alignment weight (0.0 - 1.0) */
  edgeStrength: number;
  /** Text quad scale multiplier (0.6 - 1.6) */
  textScale: number;
  /** Optional edge trim fraction (0.0 - 0.14) to crop camcorder/frame borders */
  borderTrim: number;
}

export interface PackedImageBuffers {
  count: number;
  uvRect: Float32Array;          // vec4: u0, v0, u1, v1
  scatterPosScale: Float32Array; // vec4: scatterPos.xyz, quadScale
  sketchPosAspect: Float32Array; // vec4: sketchPos.xyz (flat relief), aspect
  sketchRot: Float32Array;       // vec4: quaternion
  sculptPosLayer: Float32Array;  // vec4: sculptPos.xyz (full 3D relief), importance/tier
  sculptRot: Float32Array;       // vec4: quaternion
  colorMeta: Float32Array;       // vec4: sampledRgb.rgb, isContour (0..1)
  imageUvSeed: Float32Array;     // vec4: imageUv.xy, edgeFactor, seed
  timing: Float32Array;          // vec2: gatherDelay, sculptDelay
}

export interface ImageHotspot {
  worldPos: THREE.Vector3;
  normal: THREE.Vector3;
  color: THREE.Color;
  specIndex: number;
}

export interface ImageStructureData {
  buffers: PackedImageBuffers;
  instanceSpecIndices: Uint16Array;
  imageTexture: THREE.CanvasTexture;
  worldWidth: number;
  worldHeight: number;
  aspect: number;
  hotspots: ImageHotspot[];
  dispose: () => void;
}

function createRng(seed = 1172026) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Fast separable 2-pass box blur (approximates Gaussian cleanly in O(W*H)).
 */
function blurField(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  const r = Math.max(1, Math.round(radius));

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let acc = 0;
    const span = 2 * r + 1;
    for (let k = -r; k <= r; k++) {
      acc += src[row + clamp(k, 0, w - 1)];
    }
    tmp[row] = acc / span;
    for (let x = 1; x < w; x++) {
      const addIdx = clamp(x + r, 0, w - 1);
      const remIdx = clamp(x - r - 1, 0, w - 1);
      acc += src[row + addIdx] - src[row + remIdx];
      tmp[row + x] = acc / span;
    }
  }

  // Vertical pass
  for (let x = 0; x < w; x++) {
    let acc = 0;
    const span = 2 * r + 1;
    for (let k = -r; k <= r; k++) {
      acc += tmp[clamp(k, 0, h - 1) * w + x];
    }
    dst[x] = acc / span;
    for (let y = 1; y < h; y++) {
      const addIdx = clamp(y + r, 0, h - 1);
      const remIdx = clamp(y - r - 1, 0, h - 1);
      acc += tmp[addIdx * w + x] - tmp[remIdx * w + x];
      dst[y * w + x] = acc / span;
    }
  }

  return dst;
}

/**
 * Builds a pixel-faithful 3D text sculpture from any uploaded image.
 * Combines:
 *  1) A zero-gap staggered textile grid covering 100% of image coordinates
 *  2) Edge-aligned contour quads rotated tangent to Sobel gradients
 *  3) Micro-detail / catchlight quads for crisp eyes, highlights, and fine lines
 */
export function buildImageStructure(
  source: HTMLImageElement | HTMLCanvasElement,
  atlasEntries: PhraseAtlasEntry[],
  params: ImageBuildParams,
  renderer: THREE.WebGLRenderer
): ImageStructureData {
  const rand = createRng(918273);
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

  const trim = clamp(params.borderTrim, 0, 0.14);
  const sx = Math.round(srcW * trim);
  const sy = Math.round(srcH * trim);
  const sw = Math.max(16, Math.round(srcW * (1 - 2 * trim)));
  const sh = Math.max(16, Math.round(srcH * (1 - 2 * trim)));
  const aspect = sw / sh;

  // High-resolution display texture so fragment shader resolves every single sub-pixel color
  const texMax = 1536;
  const texScale = Math.min(1, texMax / Math.max(sw, sh));
  const texW = Math.max(32, Math.round(sw * texScale));
  const texH = Math.max(32, Math.round(sh * texScale));
  const texCanvas = document.createElement("canvas");
  texCanvas.width = texW;
  texCanvas.height = texH;
  const texCtx = texCanvas.getContext("2d")!;
  texCtx.drawImage(source, sx, sy, sw, sh, 0, 0, texW, texH);

  const imageTexture = new THREE.CanvasTexture(texCanvas);
  imageTexture.flipY = true;
  imageTexture.colorSpace = THREE.SRGBColorSpace;
  imageTexture.generateMipmaps = true;
  imageTexture.minFilter = THREE.LinearMipmapLinearFilter;
  imageTexture.magFilter = THREE.LinearFilter;
  imageTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  imageTexture.wrapS = THREE.ClampToEdgeWrapping;
  imageTexture.wrapT = THREE.ClampToEdgeWrapping;
  imageTexture.needsUpdate = true;

  // Analysis buffer (e.g. up to 440px) for fast Sobel + multi-scale depth relief
  const anaMax = 440;
  const anaScale = Math.min(1, anaMax / Math.max(sw, sh));
  const W = Math.max(48, Math.round(sw * anaScale));
  const H = Math.max(48, Math.round(sh * anaScale));
  const anaCanvas = document.createElement("canvas");
  anaCanvas.width = W;
  anaCanvas.height = H;
  const anaCtx = anaCanvas.getContext("2d", { willReadFrequently: true })!;
  anaCtx.drawImage(source, sx, sy, sw, sh, 0, 0, W, H);
  const { data: px } = anaCtx.getImageData(0, 0, W, H);

  const totalPx = W * H;
  const lum = new Float32Array(totalPx);
  const rArr = new Float32Array(totalPx);
  const gArr = new Float32Array(totalPx);
  const bArr = new Float32Array(totalPx);

  for (let i = 0; i < totalPx; i++) {
    const r = px[i * 4] / 255;
    const g = px[i * 4 + 1] / 255;
    const b = px[i * 4 + 2] / 255;
    rArr[i] = r;
    gArr[i] = g;
    bArr[i] = b;
    lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // Sobel edge gradient & tangent angles
  const edgeMag = new Float32Array(totalPx);
  const tangentAngle = new Float32Array(totalPx);
  let maxEdge = 1e-5;

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x;
      const tl = lum[(y - 1) * W + (x - 1)];
      const tc = lum[(y - 1) * W + x];
      const tr = lum[(y - 1) * W + (x + 1)];
      const ml = lum[y * W + (x - 1)];
      const mr = lum[y * W + (x + 1)];
      const bl = lum[(y + 1) * W + (x - 1)];
      const bc = lum[(y + 1) * W + x];
      const br = lum[(y + 1) * W + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.hypot(gx, gy);
      edgeMag[idx] = mag;
      if (mag > maxEdge) maxEdge = mag;
      // Rotate angle by +90 deg so text aligns ALONG the contour rather than across it;
      // keep angle in [-PI/2, PI/2] so glyphs never appear upside-down
      let ang = Math.atan2(-gy, gx) + Math.PI * 0.5;
      while (ang > Math.PI * 0.5) ang -= Math.PI;
      while (ang < -Math.PI * 0.5) ang += Math.PI;
      tangentAngle[idx] = ang;
    }
  }
  for (let i = 0; i < totalPx; i++) {
    edgeMag[i] = clamp(edgeMag[i] / (maxEdge * 0.65), 0, 1);
  }

  // Multi-scale relief depth field
  const fineLum = blurField(lum, W, H, Math.max(2, Math.round(Math.min(W, H) * 0.012)));
  const broadLum = blurField(lum, W, H, Math.max(8, Math.round(Math.min(W, H) * 0.075)));
  const edgeSmooth = blurField(edgeMag, W, H, 2);

  const depthField = new Float32Array(totalPx);
  for (let y = 0; y < H; y++) {
    const ny = (y / (H - 1)) * 2 - 1;
    for (let x = 0; x < W; x++) {
      const nx = (x / (W - 1)) * 2 - 1;
      const idx = y * W + x;
      const radialDome = Math.max(0, 1 - (nx * nx * 0.72 + ny * ny * 0.72));
      const detail = fineLum[idx] - broadLum[idx];
      // Broad brightness shapes large anatomical volumes (nose/forehead/cheeks),
      // fine contrast + edge bevel lifts eyelids/brows/contours, dome adds sculpted volume.
      const zNorm =
        0.54 * broadLum[idx] +
        0.26 * clamp(0.5 + detail * 2.2, 0, 1) +
        0.12 * edgeSmooth[idx] +
        0.22 * radialDome -
        0.48;
      depthField[idx] = zNorm * params.depthStrength;
    }
  }

  // World-space physical dimensions (normalized around ~4.0 units height)
  const worldHeight = aspect >= 1.2 ? 3.4 : 4.1;
  const worldWidth = worldHeight * aspect;

  const sampleBilinear = (arr: Float32Array, u: number, vCanvas: number): number => {
    const fx = clamp(u, 0, 1) * (W - 1);
    const fy = clamp(vCanvas, 0, 1) * (H - 1);
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(W - 1, x0 + 1);
    const y1 = Math.min(H - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const a = arr[y0 * W + x0];
    const b = arr[y0 * W + x1];
    const c = arr[y1 * W + x0];
    const d = arr[y1 * W + x1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
  };

  const computeSurfaceAt = (
    u: number,
    vTex: number, // 0=bottom, 1=top
    angleTiltWeight: number,
    normalOffset: number,
    posOut: THREE.Vector3,
    quatOut: THREE.Quaternion
  ) => {
    const vCanvas = 1 - vTex;
    const wx = (u - 0.5) * worldWidth;
    const wy = (vTex - 0.5) * worldHeight;
    const wz = sampleBilinear(depthField, u, vCanvas);

    const eps = 1.5 / Math.max(W, H);
    const zx0 = sampleBilinear(depthField, u - eps, vCanvas);
    const zx1 = sampleBilinear(depthField, u + eps, vCanvas);
    const zy0 = sampleBilinear(depthField, u, 1 - (vTex - eps));
    const zy1 = sampleBilinear(depthField, u, 1 - (vTex + eps));

    const dx = 2 * eps * worldWidth;
    const dy = 2 * eps * worldHeight;

    const txVec = new THREE.Vector3(dx, 0, zx1 - zx0).normalize();
    const tyVec = new THREE.Vector3(0, dy, zy1 - zy0).normalize();
    const normal = new THREE.Vector3().crossVectors(txVec, tyVec).normalize();

    const ix = clamp(Math.round(u * (W - 1)), 0, W - 1);
    const iy = clamp(Math.round(vCanvas * (H - 1)), 0, H - 1);
    const ang = tangentAngle[iy * W + ix] * angleTiltWeight;

    // Rotate tangent basis in the surface plane by contour angle
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const rotX = txVec.clone().multiplyScalar(cosA).addScaledVector(tyVec, sinA).normalize();
    const rotY = new THREE.Vector3().crossVectors(normal, rotX).normalize();

    const mat = new THREE.Matrix4().makeBasis(rotX, rotY, normal);
    quatOut.setFromRotationMatrix(mat);
    posOut.set(wx, wy, wz).addScaledVector(normal, normalOffset);
  };

  // Allocate instance buffers
  const count = Math.max(12000, Math.min(52000, Math.round(params.density)));
  const buffers: PackedImageBuffers = {
    count,
    uvRect: new Float32Array(count * 4),
    scatterPosScale: new Float32Array(count * 4),
    sketchPosAspect: new Float32Array(count * 4),
    sketchRot: new Float32Array(count * 4),
    sculptPosLayer: new Float32Array(count * 4),
    sculptRot: new Float32Array(count * 4),
    colorMeta: new Float32Array(count * 4),
    imageUvSeed: new Float32Array(count * 4),
    timing: new Float32Array(count * 2),
  };
  const instanceSpecIndices = new Uint16Array(count);

  const numEntries = atlasEntries.length;
  const customIndices = atlasEntries
    .map((e, i) => (e.spec.isCustom ? i : -1))
    .filter((i) => i >= 0);
  const langIndices = atlasEntries
    .map((e, i) => (!e.spec.isCustom ? i : -1))
    .filter((i) => i >= 0);

  const pickEntry = (idx: number, preferCustom: boolean): PhraseAtlasEntry => {
    if (preferCustom && customIndices.length > 0) {
      return atlasEntries[customIndices[(idx * 7 + Math.floor(rand() * 3)) % customIndices.length]];
    }
    if (langIndices.length > 0 && (customIndices.length === 0 || rand() > 0.22)) {
      return atlasEntries[langIndices[(idx * 73 + Math.floor(rand() * 19)) % langIndices.length]];
    }
    return atlasEntries[(idx * 37 + Math.floor(rand() * 11)) % numEntries];
  };

  // Build importance CDFs for Tier 2 (Edges) & Tier 3 (Highlights/Detail)
  const edgeCdf = new Float64Array(totalPx);
  const detailCdf = new Float64Array(totalPx);
  let edgeSum = 0;
  let detailSum = 0;
  for (let i = 0; i < totalPx; i++) {
    const ew = Math.pow(edgeMag[i], 1.35) + 0.015;
    const dw = Math.abs(lum[i] - broadLum[i]) * 2.2 + Math.pow(lum[i], 2.2) * 0.45 + 0.01;
    edgeSum += ew;
    detailSum += dw;
    edgeCdf[i] = edgeSum;
    detailCdf[i] = detailSum;
  }

  const sampleCdf = (cdf: Float64Array, total: number): number => {
    const target = rand() * total;
    let lo = 0;
    let hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  // Split budgets: 76% full zero-gap grid, 18% contour trace, remaining 6% micro detail
  const gridBudget = Math.round(count * 0.76);
  const edgeBudget = Math.round(count * 0.18);

  // Grid dimensions matched to image aspect ratio for uniform coverage with zero gaps
  const gridRows = Math.max(40, Math.round(Math.sqrt(gridBudget / aspect)));
  const gridCols = Math.max(40, Math.round(gridBudget / gridRows));

  const tmpPosFlat = new THREE.Vector3();
  const tmpQuatFlat = new THREE.Quaternion();
  const tmpPos3D = new THREE.Vector3();
  const tmpQuat3D = new THREE.Quaternion();

  let ptr = 0;

  const writeQuad = (
    u: number,
    vTex: number,
    entry: PhraseAtlasEntry,
    qScale: number,
    tierType: number, // 0 = grid, 1 = contour, 2 = detail
    gDelay: number,
    sDelay: number
  ) => {
    if (ptr >= count) return;
    const idx = ptr++;

    const vCanvas = 1 - vTex;
    const ix = clamp(Math.round(u * (W - 1)), 0, W - 1);
    const iy = clamp(Math.round(vCanvas * (H - 1)), 0, H - 1);
    const pIdx = iy * W + ix;
    const eMag = edgeMag[pIdx];

    // Flat/sketch position (subtle relief) vs full 3D sculpted position
    const flatTilt = tierType === 1 ? params.edgeStrength : eMag * params.edgeStrength * 0.38;
    const normLift = tierType === 1 ? 0.016 : tierType === 2 ? 0.022 : 0.0;

    // 1) Sketch state (early lock-in with slight z)
    tmpPosFlat.set((u - 0.5) * worldWidth, (vTex - 0.5) * worldHeight, 0.02 * (tierType === 1 ? 1 : 0));
    const ang = tangentAngle[pIdx] * flatTilt;
    tmpQuatFlat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang);

    // 2) Full 3D sculpted state
    computeSurfaceAt(u, vTex, flatTilt, normLift, tmpPos3D, tmpQuat3D);

    // Scatter position: cosmic 3D cloud radiating outward from image bounds
    const radialAngle = Math.atan2(tmpPos3D.y, tmpPos3D.x) + (rand() - 0.5) * 1.4;
    const spread = lerp(3.4, 12.5, Math.pow(rand(), 0.72));
    const scX = Math.cos(radialAngle) * spread * 1.25 + (rand() - 0.5) * 2.2;
    const scY = Math.sin(radialAngle) * spread * 0.95 + (rand() - 0.5) * 2.2;
    const scZ = lerp(-4.5, 6.2, rand());

    buffers.uvRect[idx * 4] = entry.uvRect[0];
    buffers.uvRect[idx * 4 + 1] = entry.uvRect[1];
    buffers.uvRect[idx * 4 + 2] = entry.uvRect[2];
    buffers.uvRect[idx * 4 + 3] = entry.uvRect[3];

    buffers.scatterPosScale[idx * 4] = scX;
    buffers.scatterPosScale[idx * 4 + 1] = scY;
    buffers.scatterPosScale[idx * 4 + 2] = scZ;
    buffers.scatterPosScale[idx * 4 + 3] = qScale;

    buffers.sketchPosAspect[idx * 4] = tmpPosFlat.x;
    buffers.sketchPosAspect[idx * 4 + 1] = tmpPosFlat.y;
    buffers.sketchPosAspect[idx * 4 + 2] = tmpPosFlat.z;
    buffers.sketchPosAspect[idx * 4 + 3] = entry.aspect;

    buffers.sketchRot[idx * 4] = tmpQuatFlat.x;
    buffers.sketchRot[idx * 4 + 1] = tmpQuatFlat.y;
    buffers.sketchRot[idx * 4 + 2] = tmpQuatFlat.z;
    buffers.sketchRot[idx * 4 + 3] = tmpQuatFlat.w;

    buffers.sculptPosLayer[idx * 4] = tmpPos3D.x;
    buffers.sculptPosLayer[idx * 4 + 1] = tmpPos3D.y;
    buffers.sculptPosLayer[idx * 4 + 2] = tmpPos3D.z;
    buffers.sculptPosLayer[idx * 4 + 3] = tierType === 1 ? 1.0 : tierType === 2 ? 0.85 : lum[pIdx];

    buffers.sculptRot[idx * 4] = tmpQuat3D.x;
    buffers.sculptRot[idx * 4 + 1] = tmpQuat3D.y;
    buffers.sculptRot[idx * 4 + 2] = tmpQuat3D.z;
    buffers.sculptRot[idx * 4 + 3] = tmpQuat3D.w;

    buffers.colorMeta[idx * 4] = rArr[pIdx];
    buffers.colorMeta[idx * 4 + 1] = gArr[pIdx];
    buffers.colorMeta[idx * 4 + 2] = bArr[pIdx];
    buffers.colorMeta[idx * 4 + 3] = tierType;

    buffers.imageUvSeed[idx * 4] = u;
    buffers.imageUvSeed[idx * 4 + 1] = vTex;
    buffers.imageUvSeed[idx * 4 + 2] = eMag;
    buffers.imageUvSeed[idx * 4 + 3] = rand();

    buffers.timing[idx * 2] = gDelay;
    buffers.timing[idx * 2 + 1] = sDelay;
    instanceSpecIndices[idx] = entry.index;
  };

  // Tier 1: Full-coverage staggered grid (zero gaps across entire image)
  const cellH = worldHeight / gridRows;
  const baseGridScale = cellH * 1.48 * params.textScale;

  for (let r = 0; r < gridRows && ptr < gridBudget; r++) {
    const vTex = (r + 0.5) / gridRows;
    const rowShift = (r % 2) * 0.5;
    for (let c = 0; c < gridCols && ptr < gridBudget; c++) {
      const uRaw = (c + rowShift + (rand() - 0.5) * 0.34) / gridCols;
      const u = clamp(uRaw, 0.004, 0.996);
      const vJit = clamp(vTex + (rand() - 0.5) * (0.34 / gridRows), 0.004, 0.996);

      const entry = pickEntry(ptr, false);
      // Slight scale variation keeps typography organic while guaranteeing full coverage
      const qScale = baseGridScale * lerp(0.9, 1.24, rand());
      // Inner / brighter regions gather slightly earlier, radial wave outward
      const distCenter = Math.hypot(u - 0.5, vJit - 0.5);
      const gDelay = clamp(0.14 + distCenter * 0.55 + rand() * 0.22, 0.05, 0.88);
      const sDelay = clamp(distCenter * 0.55 + rand() * 0.2, 0, 0.78);
      writeQuad(u, vJit, entry, qScale, 0, gDelay, sDelay);
    }
  }

  // Tier 2: Edge-aligned contour trace quads (eyelids, iris, brows, hair, outlines)
  const contourScaleBase = cellH * 1.05 * params.textScale;
  for (let i = 0; i < edgeBudget && ptr < gridBudget + edgeBudget; i++) {
    const pIdx = sampleCdf(edgeCdf, edgeSum);
    const pxX = pIdx % W;
    const pxY = Math.floor(pIdx / W);
    const u = clamp((pxX + rand() - 0.5) / W, 0.005, 0.995);
    const vTex = clamp(1 - (pxY + rand() - 0.5) / H, 0.005, 0.995);

    const entry = pickEntry(ptr, customIndices.length > 0);
    const qScale = contourScaleBase * lerp(0.76, 1.12, rand());
    // Contours lock in FIRST during Act 1-2!
    const gDelay = clamp(rand() * 0.28, 0.0, 0.35);
    const sDelay = clamp(rand() * 0.26, 0.0, 0.35);
    writeQuad(u, vTex, entry, qScale, 1, gDelay, sDelay);
  }

  // Tier 3: Micro-detail & highlight quads (iris sparkle, fine textures, remaining budget)
  const detailScaleBase = cellH * 0.88 * params.textScale;
  while (ptr < count) {
    const pIdx = sampleCdf(detailCdf, detailSum);
    const pxX = pIdx % W;
    const pxY = Math.floor(pIdx / W);
    const u = clamp((pxX + rand() - 0.5) / W, 0.005, 0.995);
    const vTex = clamp(1 - (pxY + rand() - 0.5) / H, 0.005, 0.995);

    const entry = pickEntry(ptr, customIndices.length > 0 && rand() < 0.45);
    const qScale = detailScaleBase * lerp(0.72, 1.08, rand());
    const gDelay = clamp(0.18 + rand() * 0.55, 0.05, 0.85);
    const sDelay = clamp(0.15 + rand() * 0.45, 0.05, 0.78);
    writeQuad(u, vTex, entry, qScale, 2, gDelay, sDelay);
  }

  // Automatically pick 5 well-separated high-interest macro spotlight hotspots
  const hotspots: ImageHotspot[] = [];
  const candidates: Array<{ u: number; vTex: number; score: number; pIdx: number }> = [];
  const step = Math.max(4, Math.floor(Math.min(W, H) / 48));
  for (let y = Math.round(H * 0.14); y < Math.round(H * 0.86); y += step) {
    for (let x = Math.round(W * 0.14); x < Math.round(W * 0.86); x += step) {
      const pIdx = y * W + x;
      // Prefer areas with both sharp structural edges AND good visibility
      const score = edgeMag[pIdx] * 0.7 + lum[pIdx] * 0.35;
      candidates.push({
        u: x / (W - 1),
        vTex: 1 - y / (H - 1),
        score,
        pIdx,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  // First 5 spotlight IDs (Telugu, Tamil, Hindi, Korean, French) + 5 rapid-burst IDs (Japanese, Arabic, Spanish, Russian, Italian)
  const preferredLangIds = [37, 36, 2, 4, 8, 5, 13, 7, 12, 10];
  const minSep = 0.14;
  for (const cand of candidates) {
    if (hotspots.length >= 10) break;
    if (hotspots.some((h) => {
      const hu = h.worldPos.x / worldWidth + 0.5;
      const hv = h.worldPos.y / worldHeight + 0.5;
      return Math.hypot(hu - cand.u, hv - cand.vTex) < minSep;
    })) {
      continue;
    }
    const wp = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    computeSurfaceAt(cand.u, cand.vTex, 0, 0.04, wp, wq);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(wq).normalize();
    const pIdx = cand.pIdx;
    const col = new THREE.Color(rArr[pIdx], gArr[pIdx], bArr[pIdx]);

    let specIndex = 0;
    if (customIndices.length > 0 && hotspots.length === 0) {
      specIndex = customIndices[0];
    } else if (langIndices.length > 0) {
      const wantId = preferredLangIds[hotspots.length % preferredLangIds.length];
      const found = atlasEntries.findIndex((e) => e.spec.id === wantId);
      specIndex = found >= 0 ? found : langIndices[hotspots.length % langIndices.length];
    } else {
      specIndex = hotspots.length % numEntries;
    }

    hotspots.push({ worldPos: wp, normal, color: col, specIndex });
  }

  return {
    buffers,
    instanceSpecIndices,
    imageTexture,
    worldWidth,
    worldHeight,
    aspect,
    hotspots,
    dispose: () => {
      imageTexture.dispose();
    },
  };
}
