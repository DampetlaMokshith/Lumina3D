export interface DecodedImageResult {
  source: HTMLImageElement | HTMLCanvasElement;
  previewUrl: string;
  objectUrl: string | null;
  width: number;
  height: number;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg|avif|heic|heif|jfif|tiff?)$/i;
const HEIC_EXT_RE = /\.(heic|heif)$/i;

export function isLikelyImageFile(file: File): boolean {
  if (file.type && file.type.startsWith("image/")) return true;
  if (IMAGE_EXT_RE.test(file.name)) return true;
  // Some mobile pickers provide empty MIME & extensionless temp names; let decoder inspect bytes.
  return !file.type;
}

function loadImgElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("FileReader produced non-string result"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}

async function decodeWithHeic(file: Blob): Promise<DecodedImageResult> {
  const { heicTo } = await import("heic-to/csp");
  const jpegBlob = await heicTo({
    blob: file,
    type: "image/jpeg",
    quality: 0.94,
  });
  const url = URL.createObjectURL(jpegBlob);
  try {
    const img = await loadImgElement(url);
    return {
      source: img,
      previewUrl: url,
      objectUrl: url,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function decodeWithBitmap(file: Blob): Promise<DecodedImageResult> {
  if (typeof createImageBitmap !== "function") {
    throw new Error("createImageBitmap unavailable");
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await createImageBitmap(file);
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable");
    ctx.drawImage(bitmap, 0, 0);
    const previewUrl = canvas.toDataURL("image/jpeg", 0.9);
    return {
      source: canvas,
      previewUrl,
      objectUrl: null,
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    bitmap.close();
  }
}

/**
 * Resiliently decodes user-uploaded images across desktop and Apple devices:
 * 1) Detects HEIC/HEIF by MIME, extension, OR magic bytes (even when saved as .jpg)
 * 2) Tries native Image + object URL
 * 3) Falls back to createImageBitmap, FileReader data URL, and forced HEIC decode
 */
export async function decodeUploadedImage(file: File): Promise<DecodedImageResult> {
  const mimeLower = (file.type || "").toLowerCase();
  const isHeicHint =
    mimeLower === "image/heic" ||
    mimeLower === "image/heif" ||
    HEIC_EXT_RE.test(file.name);

  if (isHeicHint) {
    return decodeWithHeic(file);
  }

  // Check magic bytes for HEIC/HEIF disguised with .jpg/.jpeg or empty MIME
  try {
    const { isHeic } = await import("heic-to/csp");
    if (await isHeic(file)) {
      return await decodeWithHeic(file);
    }
  } catch {
    // Ignore magic-byte check failure and proceed with standard decoders
  }

  // Primary path: standard <img> via object URL
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImgElement(url);
    return {
      source: img,
      previewUrl: url,
      objectUrl: url,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch {
    URL.revokeObjectURL(url);
  }

  // Fallback 1: createImageBitmap (handles certain color profiles / orientations)
  try {
    return await decodeWithBitmap(file);
  } catch {
    // Continue to next fallback
  }

  // Fallback 2: Data URL via FileReader
  try {
    const dataUrl = await readAsDataUrl(file);
    const img = await loadImgElement(dataUrl);
    return {
      source: img,
      previewUrl: dataUrl,
      objectUrl: null,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch {
    // Continue to final fallback
  }

  // Fallback 3: Attempt libheif decode directly in case file is non-standard HEIF
  return decodeWithHeic(file);
}
