# LuminaText 3D

**Turn any image into an interactive 3D text sculpture in 117 languages or your own custom phrase.**

> Built with **React**, **TypeScript**, **Vite**, **Tailwind CSS v4**, and **Three.js** — rendering up to 48,000 instanced text quads with exact pixel color fidelity, Sobel contour tracing, and multi-scale 3D relief depth.

- **Repository:** https://github.com/DampetlaMokshith/Lumina3D
- **Live Site (GitHub Pages):** https://dampetlamokshith.github.io/Lumina3D/

---

## Features

- **Any Image → 3D Text Replica**
  - Drag and drop any image (`PNG`, `JPG`, `WebP`) onto the viewport or use the **Upload Image** button.
  - **Zero-Gap Three-Tier Instancing** (`18,000`–`48,000` quads, default `38,000`):
    - **76% Full-Coverage Staggered Grid** — covers 100% of the image area with overlapping aspect-matched quads.
    - **18% Sobel Contour Trace** — aligns text quads tangent to structural edges, outlines, and fine features.
    - **6% Micro-Detail & Highlights** — emphasizes high-frequency textures and bright catchlights.
  - **Sub-Pixel Color Projection** — custom GLSL shaders project each rotated text quad's vertices into image UV space (`uImageTex`) so every letter stroke carries exact pixel-by-pixel color and shading.
  - **Multi-Scale 3D Relief** — computes smoothed luminance relief and 3D surface normals (`dz/dx`, `dz/dy`) entirely in the browser with zero external model downloads.

- **117 Languages + Custom Text (Word-Limited)**
  - Includes all **117 authentic "I Love You" phrases** rendered with Google Noto fonts into a dynamic **4096×4096** `CanvasTexture` glyph atlas.
  - Switch between three text modes in the **Studio** drawer:
    - **117 Langs** — weaves all 117 languages across the sculpture.
    - **Text + 117** — features your custom phrase on contours and spotlights alongside all 117 languages.
    - **Your Text** — builds the entire sculpture from your custom phrase (up to **5 words / 44 characters**).

- **Cinematic Intro & Interactive Explore Mode**
  - **5-Phase Timeline (`23.5s`):** `trace` → `weave` → `sculpt` → `read` (5 automatic macro zoom-ins onto high-contrast hotspots) → `reveal`.
  - **Explore Mode:** Orbit, zoom, search any of the 117 languages or custom phrases to fly the camera directly to it, tune sculpture sliders live, and export a **PNG** snapshot.

---

## Controls & Shortcuts

| Action | Control / Key |
| --- | --- |
| Upload or swap image | **Upload Image** button or drag & drop anywhere |
| Open tuning & text controls | **Studio** button |
| Orbit / zoom | Drag / scroll wheel |
| Search language or phrase | Search bar (Explore mode) |
| Fly back to full view | **Overview** / `Esc` |
| Replay intro animation | **Replay** / `Space` |
| Toggle fullscreen | **Fullscreen** / `F` |
| Save high-res snapshot | **Download PNG** button |

---

## Studio Controls

- **Source Image:** Upload custom images, switch between built-in presets (`Default Portrait`, `Velvet Rose`), and trim outer borders (`0%`–`14%`).
- **Text Content:** Choose `117 Langs`, `Text + 117`, or `Your Text`, with a live word/character counter (`5` words / `44` chars max).
- **3D Structure & Color:** Adjust `3D Relief Depth`, `Word Density`, `Contour Edge Trace`, `Text Scale`, `Border Crop Trim`, `Exact Image Color Fidelity`, and `Highlight Bloom`.

---

## Local Development

Requires **Node.js 20+** and an internet connection for Google Noto web fonts.

```bash
git clone https://github.com/DampetlaMokshith/Lumina3D.git
cd Lumina3D
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

---

## Project Structure

```text
├── .github/workflows/deploy.yml   # GitHub Pages build & deploy workflow
├── public/default-portrait.jpg    # Built-in default portrait image
├── index.html                     # App shell & Google Noto / Inter fonts
└── src/
    ├── App.tsx                    # Main viewport, HUD, search, shortcuts & drag-drop
    ├── main.tsx                   # Entry point & Inter (400/500) font imports
    ├── index.css                  # Tailwind CSS v4 & studio slider styles
    ├── lib/utils.ts               # Class merging & word/character limit helpers
    ├── components/
    │   ├── ui.tsx                 # Studio Button, Input, SliderRow, SegmentedControl
    │   └── StudioPanel.tsx        # Slide-over Studio configuration drawer
    └── engine/
        ├── languages.ts           # 117-language dataset & atlas phrase builder
        ├── textAtlas.ts           # Dynamic 4096x4096 glyph atlas & spotlight textures
        ├── imageAnalyzer.ts       # Sobel edge, multi-scale depth & 3-tier quad packer
        ├── imageShaders.ts        # Custom GLSL vertex/fragment shaders
        ├── timeline.ts            # 5-phase timeline & responsive camera curve
        ├── sampleImages.ts        # Preset source loaders
        └── LuminaScene.ts         # Three.js renderer, composer, bloom & OrbitControls
```

---

## Deploy on GitHub Pages

This repository includes `.github/workflows/deploy.yml`:

1. Go to **Settings → Pages** in your GitHub repository.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Every push to `main` builds and publishes `dist/` automatically.

---

## Credits

Inspired by [RohitN22595/rose-of-117-languages](https://github.com/RohitN22595/rose-of-117-languages) (MIT License) for the 117-language `"I love you"` dataset and instanced glyph-atlas rendering concept.
