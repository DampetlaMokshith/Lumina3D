export interface SamplePreset {
  id: string;
  label: string;
  subtitle: string;
  previewSrc?: string;
  loadSource: () => Promise<{
    source: HTMLImageElement | HTMLCanvasElement;
    previewUrl: string;
    width: number;
    height: number;
  }>;
}

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "portrait",
    label: "Default Portrait",
    subtitle: "3D sculpted replica",
    previewSrc: "./default-portrait.jpg",
    loadSource: async () => {
      const url = "./default-portrait.jpg";
      const img = await loadImageFromUrl(url);
      return {
        source: img,
        previewUrl: url,
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
    },
  },
  {
    id: "bloom",
    label: "Velvet Rose",
    subtitle: "Botanical palette",
    loadSource: async () => {
      const w = 768;
      const h = 768;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d")!;

      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, w * 0.6);
      bg.addColorStop(0, "#3a0e22");
      bg.addColorStop(0.55, "#190812");
      bg.addColorStop(1, "#07050a");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 18;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.48);
      ctx.quadraticCurveTo(w * 0.47, h * 0.72, w * 0.52, h * 0.94);
      ctx.stroke();

      const drawLeaf = (x: number, y: number, ang: number, scale: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        const g = ctx.createLinearGradient(0, 0, 120 * scale, 0);
        g.addColorStop(0, "#065f46");
        g.addColorStop(0.6, "#10b981");
        g.addColorStop(1, "#6ee7b7");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(60 * scale, -44 * scale, 130 * scale, 0);
        ctx.quadraticCurveTo(60 * scale, 44 * scale, 0, 0);
        ctx.fill();
        ctx.restore();
      };
      drawLeaf(w * 0.49, h * 0.68, -0.45, 1.05);
      drawLeaf(w * 0.5, h * 0.78, Math.PI + 0.42, 0.95);

      const golden = 137.507764 * (Math.PI / 180);
      const count = 42;
      for (let i = count - 1; i >= 0; i--) {
        const t = i / (count - 1);
        const ang = i * golden;
        const dist = 14 + t * 145;
        const px = w * 0.5 + Math.cos(ang) * dist * 0.65;
        const py = h * 0.42 + Math.sin(ang) * dist * 0.58;
        const rad = 36 + t * 72;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang + Math.PI * 0.5);
        const pg = ctx.createRadialGradient(0, -rad * 0.25, rad * 0.1, 0, 0, rad);
        if (t < 0.35) {
          pg.addColorStop(0, "#ff85b3");
          pg.addColorStop(0.55, "#b52154");
          pg.addColorStop(1, "#590924");
        } else {
          pg.addColorStop(0, "#ffe4ef");
          pg.addColorStop(0.45, "#e85d92");
          pg.addColorStop(1, "#7a1037");
        }
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * 0.86, rad, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 228, 240, 0.45)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      return {
        source: c,
        previewUrl: c.toDataURL("image/png"),
        width: w,
        height: h,
      };
    },
  },
];
