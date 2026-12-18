import * as THREE from "three";
import {
  buildPhraseSpecs,
  type AtlasPhraseSpec,
  type TextAtlasMode,
} from "./languages";

export interface PhraseAtlasEntry {
  index: number;
  spec: AtlasPhraseSpec;
  /** Normalized UV bounds in the atlas: [u0, v0, u1, v1] (Three.js bottom-left V origin) */
  uvRect: [number, number, number, number];
  /** Physical width / height ratio of the phrase quad */
  aspect: number;
}

export interface TextAtlasResult {
  texture: THREE.CanvasTexture;
  entries: PhraseAtlasEntry[];
  dispose: () => void;
}

let fontsWarmPromise: Promise<void> | null = null;

export function ensureFontsLoaded(specs: AtlasPhraseSpec[]): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) {
    return Promise.resolve();
  }
  if (fontsWarmPromise) return fontsWarmPromise;

  const loadPromises: Promise<unknown>[] = [];
  const seen = new Set<string>();

  for (const item of specs) {
    const primary = item.fontFamily.split(",")[0].trim();
    const key = `${primary}|${item.phrase.slice(0, 4)}`;
    if (!seen.has(key)) {
      seen.add(key);
      loadPromises.push(
        document.fonts
          .load(`500 48px ${primary}`, item.phrase)
          .catch(() => undefined)
      );
    }
  }

  loadPromises.push(
    document.fonts
      .load('400 16px "Inter"', "0123456789 abcdefghijklmnopqrstuvwxyz")
      .catch(() => undefined),
    document.fonts
      .load('500 16px "Inter"', "0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ")
      .catch(() => undefined),
    document.fonts
      .load('italic 400 32px "Cormorant Garamond"', "Love has no language")
      .catch(() => undefined)
  );

  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 4000));
  fontsWarmPromise = Promise.race([
    Promise.allSettled(loadPromises).then(() => document.fonts.ready.then(() => undefined)),
    timeout,
  ]);
  return fontsWarmPromise;
}

export async function createDynamicTextAtlas(
  renderer: THREE.WebGLRenderer,
  mode: TextAtlasMode,
  customText: string,
  translatedPhrases?: Record<number, string>
): Promise<TextAtlasResult> {
  const specs = buildPhraseSpecs(mode, customText, translatedPhrases);
  await ensureFontsLoaded(specs);

  const maxTex = renderer.capabilities.maxTextureSize || 4096;
  const atlasSize = Math.min(4096, maxTex);
  const scale = atlasSize / 4096;

  const canvas = document.createElement("canvas");
  canvas.width = atlasSize;
  canvas.height = atlasSize;

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    throw new Error("Could not initialize 2D context for text atlas");
  }
  ctx.clearRect(0, 0, atlasSize, atlasSize);

  // Larger glyphs when there are fewer specs (e.g. custom mode) for ultra-crisp macro reads
  const isCompactSet = specs.length <= 12;
  const fontSize = Math.round((isCompactSet ? 136 : 78) * scale);
  const padX = Math.round((isCompactSet ? 34 : 22) * scale);
  const padY = Math.round((isCompactSet ? 38 : 26) * scale);
  const cellGap = Math.round(16 * scale);
  const rowHeight = Math.round((isCompactSet ? 236 : 142) * scale);

  interface MeasuredItem {
    index: number;
    spec: AtlasPhraseSpec;
    cellWidth: number;
    cellHeight: number;
  }

  const measured: MeasuredItem[] = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const fStyle = spec.fontStyle ?? "normal";
    const fWeight = spec.fontWeight ?? 500;
    ctx.font = `${fStyle} ${fWeight} ${fontSize}px ${spec.fontFamily}`;
    const metrics = ctx.measureText(spec.phrase);
    const leftB = metrics.actualBoundingBoxLeft ?? 0;
    const rightB = metrics.actualBoundingBoxRight ?? metrics.width;
    const textWidth = Math.max(metrics.width, leftB + rightB);

    measured.push({
      index: i,
      spec,
      cellWidth: Math.ceil(textWidth + padX * 2),
      cellHeight: rowHeight,
    });
  }

  let cursorX = cellGap;
  let cursorY = cellGap;
  const entries: PhraseAtlasEntry[] = [];

  for (const item of measured) {
    if (cursorX + item.cellWidth + cellGap > atlasSize) {
      cursorX = cellGap;
      cursorY += rowHeight + cellGap;
    }
    if (cursorY + item.cellHeight + cellGap > atlasSize) {
      console.warn("Text atlas overflow at item", item.index);
      break;
    }

    const x0 = cursorX;
    const y0 = cursorY;
    const w = item.cellWidth;
    const h = item.cellHeight;

    ctx.save();
    const fStyle = item.spec.fontStyle ?? "normal";
    const fWeight = item.spec.fontWeight ?? 500;
    ctx.font = `${fStyle} ${fWeight} ${fontSize}px ${item.spec.fontFamily}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.direction = item.spec.rtl ? "rtl" : "ltr";

    const centerX = x0 + w * 0.5;
    const centerY = y0 + h * 0.52;

    // Subtle stroke reinforcement keeps thin diacritics legible at macro & micro distances
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.strokeText(item.spec.phrase, centerX, centerY);

    ctx.fillStyle = "#ffffff";
    ctx.fillText(item.spec.phrase, centerX, centerY);
    ctx.restore();

    const insetX = padX * 0.42;
    const insetY = padY * 0.32;
    const u0 = (x0 + insetX) / atlasSize;
    const u1 = (x0 + w - insetX) / atlasSize;
    const vTop = 1.0 - (y0 + insetY) / atlasSize;
    const vBottom = 1.0 - (y0 + h - insetY) / atlasSize;

    const effectiveW = w - insetX * 2;
    const effectiveH = h - insetY * 2;
    const aspect = Math.max(0.85, effectiveW / effectiveH);

    entries.push({
      index: item.index,
      spec: item.spec,
      uvRect: [u0, vBottom, u1, vTop],
      aspect,
    });

    cursorX += w + cellGap;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = true;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  return {
    texture,
    entries,
    dispose: () => {
      texture.dispose();
    },
  };
}

export interface SpotlightTextureResult {
  texture: THREE.CanvasTexture;
  aspect: number;
  textFrac: number;
  textH: number;
}

export function createSpotlightTexture(
  spec: AtlasPhraseSpec,
  glowColor = "rgba(255, 255, 255, 0.85)",
  isLightTheme = false
): SpotlightTextureResult {
  const fs = 144;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const fStyle = spec.fontStyle ?? "normal";
  const fWeight = spec.fontWeight ?? 500;
  ctx.font = `${fStyle} ${fWeight} ${fs}px ${spec.fontFamily}`;
  const textW = Math.max(80, Math.ceil(ctx.measureText(spec.phrase).width));
  const padX = 240;
  const H = Math.round(fs * 2.9);
  c.width = textW + padX * 2;
  c.height = H;

  // Soft halo backing so macro spotlight text stays crisp over bright/dark areas
  ctx.filter = "blur(42px)";
  ctx.fillStyle = isLightTheme ? "rgba(244, 244, 246, 0.92)" : "rgba(5, 5, 7, 0.88)";
  ctx.fillRect(padX * 0.55, H * 0.2, c.width - padX * 1.1, H * 0.6);
  ctx.filter = "none";

  ctx.font = `${fStyle} ${fWeight} ${fs}px ${spec.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = spec.rtl ? "rtl" : "ltr";

  ctx.shadowColor = isLightTheme ? "rgba(255, 255, 255, 0.9)" : glowColor;
  ctx.shadowBlur = isLightTheme ? 16 : 26;
  ctx.fillStyle = isLightTheme ? "#18181b" : "#ffffff";
  ctx.fillText(spec.phrase, c.width / 2, H * 0.52);
  ctx.shadowBlur = 0;
  ctx.fillText(spec.phrase, c.width / 2, H * 0.52);

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  return {
    texture,
    aspect: c.width / H,
    textFrac: textW / c.width,
    textH: (fs * 1.25) / H,
  };
}
