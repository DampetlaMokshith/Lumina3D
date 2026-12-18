import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import type { AtlasPhraseSpec, TextAtlasMode } from "./languages";
import {
  createDynamicTextAtlas,
  createSpotlightTexture,
  type TextAtlasResult,
} from "./textAtlas";
import {
  buildImageStructure,
  type ImageBuildParams,
  type ImageStructureData,
} from "./imageAnalyzer";
import { createImageStructureMaterial } from "./imageShaders";
import {
  evaluateTimeline,
  getHeroCameraPose,
  RAPID_SPOT_DUR,
  RAPID_SPOT_END,
  sampleIntroCamera,
  SCULPT_END,
  SPOT_COUNT,
  SPOT_DUR,
  SPOT_END,
  SPOT_START,
  TOTAL_DURATION,
  type PhaseId,
} from "./timeline";

export type ColorStyle = "true" | "rose" | "ink";

export interface SceneTelemetry {
  mode: "intro" | "explore";
  elapsed: number;
  duration: number;
  activePhase: PhaseId;
  wordCount: number;
  totalWords: number;
  quoteOpacity: number;
  isRecording: boolean;
  spot: {
    spec: AtlasPhraseSpec;
    alpha: number;
  } | null;
}

interface SpotlightMesh {
  spec: AtlasPhraseSpec;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  normal: THREE.Vector3;
  frameDist: number;
  startSec: number;
  dur: number;
  dispose: () => void;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

export class LuminaSceneController {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private controls: OrbitControls;
  private rootGroup: THREE.Group;

  private atlas: TextAtlasResult | null = null;
  private structure: ImageStructureData | null = null;
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  private lightBackingMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private introSpots: SpotlightMesh[] = [];
  private exploreFocus: SpotlightMesh | null = null;

  private mode: "intro" | "explore" = "intro";
  private startPerf = performance.now();
  private lastT: number | null = null;
  private prevFrame = performance.now();
  private rafId = 0;
  private quoteFade = 1;

  private desiredPos = new THREE.Vector3();
  private desiredTarget = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private flyPos = new THREE.Vector3();
  private flyTarget = new THREE.Vector3();
  private flying = false;

  private currentAtlasKey = "";
  private colorFidelity = 0.94;
  private bloomStrength = 0.16;
  private colorStyle: ColorStyle = "true";
  private isLightTheme = false;
  private onTelemetry: (t: SceneTelemetry) => void;
  private lastUiEmit = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private pointerDown = { x: 0, y: 0, time: 0 };
  private raycaster = new THREE.Raycaster();
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isRecording = false;

  constructor(
    container: HTMLElement,
    canvas: HTMLCanvasElement,
    onTelemetry: (t: SceneTelemetry) => void
  ) {
    this.container = container;
    this.canvas = canvas;
    this.onTelemetry = onTelemetry;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#050507");

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.02, 80);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.setClearColor(new THREE.Color("#050507"), 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.42, 0.78);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.28;
    this.controls.maxDistance = 24;
    this.controls.enabled = false;

    window.addEventListener("resize", this.handleResize);
    window.addEventListener("orientationchange", this.handleResize);
    canvas.addEventListener("pointerdown", this.handlePointerDown);
    canvas.addEventListener("pointerup", this.handlePointerUp);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(container);
    }
    this.rafId = requestAnimationFrame(this.loop);
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDown = { x: e.clientX, y: e.clientY, time: performance.now() };
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.mode !== "explore" || !this.structure || !this.atlas) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const dist = Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y);
    if (dist > 6 || performance.now() - this.pointerDown.time > 400) return;

    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const planeHit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(hitPlane, planeHit)) return;

    const halfW = this.structure.worldWidth * 0.56;
    const halfH = this.structure.worldHeight * 0.56;
    if (Math.abs(planeHit.x) > halfW || Math.abs(planeHit.y) > halfH) {
      if (this.exploreFocus) this.overview();
      return;
    }

    const posArr = this.structure.buffers.sculptPosLayer;
    const count = this.structure.buffers.count;
    const pt = new THREE.Vector3();
    let bestIdx = -1;
    let bestDistSq = 0.04;

    for (let i = 0; i < count; i++) {
      pt.set(posArr[i * 4], posArr[i * 4 + 1], posArr[i * 4 + 2]);
      const dSq = this.raycaster.ray.distanceSqToPoint(pt);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    if (bestIdx < 0) return;
    const specIdx = this.structure.instanceSpecIndices[bestIdx];
    const entry = this.atlas.entries[specIdx];
    if (!entry) return;

    const quatArr = this.structure.buffers.sculptRot;
    const colArr = this.structure.buffers.colorMeta;
    const worldPos = new THREE.Vector3(
      posArr[bestIdx * 4],
      posArr[bestIdx * 4 + 1],
      posArr[bestIdx * 4 + 2]
    );
    const q = new THREE.Quaternion(
      quatArr[bestIdx * 4],
      quatArr[bestIdx * 4 + 1],
      quatArr[bestIdx * 4 + 2],
      quatArr[bestIdx * 4 + 3]
    );
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
    const col = new THREE.Color(
      colArr[bestIdx * 4],
      colArr[bestIdx * 4 + 1],
      colArr[bestIdx * 4 + 2]
    );

    this.clearExploreFocus();
    this.exploreFocus = this.createSpotMesh(entry.spec, worldPos, normal, col);
    this.exploreFocus.mesh.visible = true;
    this.exploreFocus.mesh.material.opacity = 0;

    const wp = new THREE.Vector3();
    const wn = new THREE.Vector3();
    this.rootGroup.updateMatrixWorld(true);
    this.exploreFocus.mesh.getWorldPosition(wp);
    wn.copy(this.exploreFocus.normal).transformDirection(this.rootGroup.matrixWorld);

    const aspectScale = Math.max(1.0, 0.92 / Math.max(0.4, this.camera.aspect));
    this.flyTo(
      wp.clone().addScaledVector(wn, this.exploreFocus.frameDist * 1.05 * aspectScale),
      wp.clone()
    );
  };

  private handleResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  };

  public setColorStyle(style: ColorStyle) {
    this.colorStyle = style;
    if (this.material) {
      this.material.uniforms.uColorStyle.value =
        style === "rose" ? 1 : style === "ink" ? 2 : 0;
    }
  }

  public setBloomStrength(strength: number) {
    this.bloomStrength = strength;
    this.bloomPass.strength = this.isLightTheme ? 0 : strength;
  }

  public setColorFidelity(fidelity: number) {
    this.colorFidelity = fidelity;
    if (this.material) {
      this.material.uniforms.uColorFidelity.value = fidelity;
    }
  }

  public setTheme(theme: "dark" | "light") {
    this.isLightTheme = theme === "light";
    const bgHex = this.isLightTheme ? "#eaecef" : "#050507";
    const col = new THREE.Color(bgHex);
    this.scene.background = col;
    this.renderer.setClearColor(col, 1);
    // Disable bloom haze on light background so colors stay crisp and vivid
    this.bloomPass.strength = this.isLightTheme ? 0 : this.bloomStrength;
    if (this.material) {
      this.material.uniforms.uIsLightTheme.value = this.isLightTheme ? 1 : 0;
    }
    if (this.lightBackingMesh) {
      this.lightBackingMesh.visible = this.isLightTheme;
    }
    if (this.exploreFocus && this.structure) {
      const spec = this.exploreFocus.spec;
      this.focusPhrase(spec);
    }
  }

  public async rebuild(
    source: HTMLImageElement | HTMLCanvasElement,
    mode: TextAtlasMode,
    customText: string,
    params: ImageBuildParams,
    playIntro = true,
    translatedPhrases?: Record<number, string>
  ): Promise<AtlasPhraseSpec[]> {
    const transKey = translatedPhrases ? Object.keys(translatedPhrases).length : 0;
    const atlasKey = `${mode}::${customText.trim()}::${transKey}`;
    if (!this.atlas || this.currentAtlasKey !== atlasKey) {
      const nextAtlas = await createDynamicTextAtlas(
        this.renderer,
        mode,
        customText,
        translatedPhrases
      );
      if (this.disposed) {
        nextAtlas.dispose();
        return [];
      }
      this.atlas?.dispose();
      this.atlas = nextAtlas;
      this.currentAtlasKey = atlasKey;
    }

    const nextStructure = buildImageStructure(
      source,
      this.atlas.entries,
      params,
      this.renderer
    );
    if (this.disposed) {
      nextStructure.dispose();
      return [];
    }

    this.disposeGeometryAndSpots();
    this.structure?.dispose();
    this.structure = nextStructure;

    const plane = new THREE.PlaneGeometry(1, 1);
    const geom = new THREE.InstancedBufferGeometry();
    geom.index = plane.index;
    geom.setAttribute("position", plane.getAttribute("position"));
    geom.setAttribute("uv", plane.getAttribute("uv"));
    geom.instanceCount = nextStructure.buffers.count;

    const setAttr = (name: string, arr: Float32Array, itemSize: number) => {
      geom.setAttribute(name, new THREE.InstancedBufferAttribute(arr, itemSize));
    };
    const b = nextStructure.buffers;
    setAttr("aUvRect", b.uvRect, 4);
    setAttr("aScatterPosScale", b.scatterPosScale, 4);
    setAttr("aSketchPosAspect", b.sketchPosAspect, 4);
    setAttr("aSketchRot", b.sketchRot, 4);
    setAttr("aSculptPosLayer", b.sculptPosLayer, 4);
    setAttr("aSculptRot", b.sculptRot, 4);
    setAttr("aColorMeta", b.colorMeta, 4);
    setAttr("aImageUvSeed", b.imageUvSeed, 4);
    setAttr("aTiming", b.timing, 2);
    plane.dispose();

    this.material = createImageStructureMaterial(
      this.atlas.texture,
      nextStructure.imageTexture,
      nextStructure.worldWidth,
      nextStructure.worldHeight
    );
    this.material.uniforms.uColorFidelity.value = this.colorFidelity;
    this.material.uniforms.uIsLightTheme.value = this.isLightTheme ? 1 : 0;
    this.material.uniforms.uColorStyle.value =
      this.colorStyle === "rose" ? 1 : this.colorStyle === "ink" ? 2 : 0;

    this.mesh = new THREE.Mesh(geom, this.material);
    this.mesh.frustumCulled = false;
    this.rootGroup.add(this.mesh);

    // Subtle tonal underlay for Light Mode so gaps between text glyphs don't wash out into white
    const backGeom = new THREE.PlaneGeometry(
      nextStructure.worldWidth,
      nextStructure.worldHeight
    );
    const backMat = new THREE.MeshBasicMaterial({
      map: nextStructure.imageTexture,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      color: new THREE.Color("#d4d4d8"),
    });
    this.lightBackingMesh = new THREE.Mesh(backGeom, backMat);
    this.lightBackingMesh.position.z = -0.32;
    this.lightBackingMesh.visible = this.isLightTheme;
    this.lightBackingMesh.renderOrder = -1;
    this.rootGroup.add(this.lightBackingMesh);

    // Build macro spotlight overlays: first 5 (1.7s each) + 5 rapid-burst (0.4s each over 2s)
    this.introSpots = nextStructure.hotspots.map((hs, i) => {
      const entry = this.atlas!.entries[hs.specIndex] ?? this.atlas!.entries[0];
      const spot = this.createSpotMesh(
        entry.spec,
        hs.worldPos,
        hs.normal,
        hs.color
      );
      if (i < SPOT_COUNT) {
        spot.startSec = SPOT_START + i * SPOT_DUR;
        spot.dur = SPOT_DUR;
      } else {
        spot.startSec = SPOT_END + (i - SPOT_COUNT) * RAPID_SPOT_DUR;
        spot.dur = RAPID_SPOT_DUR;
      }
      return spot;
    });

    if (playIntro) {
      this.replay();
    } else {
      this.enterExploreImmediate();
    }

    return this.atlas.entries.map((e) => e.spec);
  }

  private createSpotMesh(
    spec: AtlasPhraseSpec,
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    tint: THREE.Color
  ): SpotlightMesh {
    const glowHex = `rgba(${Math.round(Math.min(255, tint.r * 255 + 80))}, ${Math.round(
      Math.min(255, tint.g * 255 + 70)
    )}, ${Math.round(Math.min(255, tint.b * 255 + 80))}, 0.9)`;
    const tex = createSpotlightTexture(spec, glowHex, this.isLightTheme);

    let tw = 0.38;
    const th = (tw / tex.textFrac / tex.aspect) * tex.textH;
    if (th > 0.12) tw *= 0.12 / th;
    const w = tw / tex.textFrac;
    const h = w / tex.aspect;
    const frameDist = tw / 0.44;

    const geom = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      map: tex.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      color: new THREE.Color("#ffffff"),
      opacity: 0,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(pos).addScaledVector(normal, 0.04);
    mesh.lookAt(mesh.position.clone().add(normal));
    mesh.renderOrder = 10;
    mesh.visible = false;
    this.rootGroup.add(mesh);

    return {
      spec,
      mesh,
      normal: normal.clone(),
      frameDist,
      startSec: 0,
      dur: SPOT_DUR,
      dispose: () => {
        this.rootGroup.remove(mesh);
        geom.dispose();
        mat.dispose();
        tex.texture.dispose();
      },
    };
  }

  public replay() {
    this.clearExploreFocus();
    this.mode = "intro";
    this.flying = false;
    this.controls.enabled = false;
    this.startPerf = performance.now();
    this.lastT = null;
    this.quoteFade = 1;
    this.renderAt(0);
  }

  public skipIntro() {
    if (this.mode === "explore") return;
    const p0 = this.camera.position.clone();
    const l0 = this.lookAt.clone();
    this.enterExploreImmediate();
    this.camera.position.copy(p0);
    this.controls.target.copy(l0);
    this.camera.lookAt(l0);
    if (this.structure) {
      getHeroCameraPose(
        this.structure.worldWidth,
        this.structure.worldHeight,
        this.camera.aspect,
        this.desiredPos,
        this.desiredTarget
      );
      this.flyTo(this.desiredPos, this.desiredTarget);
    }
  }

  private enterExploreImmediate() {
    this.mode = "explore";
    if (this.isRecording) {
      this.stopReelRecording();
    }
    this.clearExploreFocus();
    for (const s of this.introSpots) s.mesh.visible = false;
    if (this.structure && this.material) {
      const snap = evaluateTimeline(TOTAL_DURATION, this.structure.buffers.count);
      this.material.uniforms.uGatherProgress.value = snap.gatherProgress;
      this.material.uniforms.uSculptProgress.value = snap.sculptProgress;
      this.material.uniforms.uMacroDim.value = 0;
      this.rootGroup.rotation.y = 0;
      getHeroCameraPose(
        this.structure.worldWidth,
        this.structure.worldHeight,
        this.camera.aspect,
        this.desiredPos,
        this.desiredTarget
      );
      this.camera.position.copy(this.desiredPos);
      this.controls.target.copy(this.desiredTarget);
      this.camera.lookAt(this.desiredTarget);
      this.controls.enabled = true;
    }
    this.emitTelemetry(true);
  }

  public overview() {
    if (!this.structure) return;
    if (this.mode !== "explore") this.skipIntro();
    this.clearExploreFocus();
    getHeroCameraPose(
      this.structure.worldWidth,
      this.structure.worldHeight,
      this.camera.aspect,
      this.desiredPos,
      this.desiredTarget
    );
    this.flyTo(this.desiredPos, this.desiredTarget);
  }

  public focusPhrase(spec: AtlasPhraseSpec) {
    if (!this.structure || !this.atlas) return;
    if (this.mode !== "explore") this.enterExploreImmediate();
    this.clearExploreFocus();

    const idx = this.atlas.entries.findIndex((e) => e.spec.id === spec.id);
    const hotspot =
      this.structure.hotspots[Math.max(0, idx) % this.structure.hotspots.length];
    if (!hotspot) return;

    this.exploreFocus = this.createSpotMesh(
      spec,
      hotspot.worldPos,
      hotspot.normal,
      hotspot.color
    );
    this.exploreFocus.mesh.visible = true;
    this.exploreFocus.mesh.material.opacity = 0;

    const wp = new THREE.Vector3();
    const wn = new THREE.Vector3();
    this.rootGroup.updateMatrixWorld(true);
    this.exploreFocus.mesh.getWorldPosition(wp);
    wn.copy(this.exploreFocus.normal).transformDirection(this.rootGroup.matrixWorld);

    const aspectScale = Math.max(1.0, 0.92 / Math.max(0.4, this.camera.aspect));
    this.flyTo(
      wp.clone().addScaledVector(wn, this.exploreFocus.frameDist * 1.05 * aspectScale),
      wp.clone()
    );
  }

  public exportPng(filename = "luminatext-3d.png") {
    this.composer.render();
    const url = this.canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  }

  public startReelRecording(): boolean {
    if (this.isRecording) {
      this.stopReelRecording();
      return false;
    }
    if (typeof MediaRecorder === "undefined" || typeof this.canvas.captureStream !== "function") {
      return false;
    }

    // Record at native viewport resolution, 30fps, 6 Mbps WebM
    const stream = this.canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

    this.recordedChunks = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.recordedChunks.push(e.data);
    };
    recorder.onstop = () => {
      this.isRecording = false;
      this.mediaRecorder = null;
      if (this.recordedChunks.length > 0) {
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "luminatext-3d-reel.webm";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      this.emitTelemetry(true);
    };

    this.mediaRecorder = recorder;
    this.isRecording = true;
    recorder.start(250);
    this.replay();
    return true;
  }

  public stopReelRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      this.mediaRecorder.stop();
    } else {
      this.isRecording = false;
    }
  }

  private flyTo(pos: THREE.Vector3, target: THREE.Vector3) {
    this.flyPos.copy(pos);
    this.flyTarget.copy(target);
    this.flying = true;
    this.controls.enabled = false;
  }

  private clearExploreFocus() {
    if (this.exploreFocus) {
      this.exploreFocus.dispose();
      this.exploreFocus = null;
    }
  }

  private renderAt(t: number) {
    if (!this.structure || !this.material) return;
    const totalWords = this.structure.buffers.count;
    const snap = evaluateTimeline(Math.min(t, TOTAL_DURATION), totalWords);

    const u = this.material.uniforms;
    u.uTime.value = t;
    u.uGatherProgress.value = snap.gatherProgress;
    u.uSculptProgress.value = snap.sculptProgress;
    u.uMacroDim.value = snap.macroDim;

    // Gentle parallax breathing rotation on rootGroup during intro
    this.rootGroup.rotation.y =
      t < SCULPT_END
        ? Math.sin(t * 0.35) * 0.04
        : t < RAPID_SPOT_END
          ? 0.03 * Math.cos((t - SCULPT_END) * 0.4)
          : 0.0;
    this.rootGroup.updateMatrixWorld(true);

    let follow = 5.5;
    let spotInfo: { spec: AtlasPhraseSpec; alpha: number } | null = null;

    if (t < SCULPT_END) {
      sampleIntroCamera(
        t,
        this.structure.worldWidth,
        this.structure.worldHeight,
        this.camera.aspect,
        this.desiredPos,
        this.desiredTarget
      );
    } else if (t < SPOT_END && this.introSpots.length > 0) {
      const idx = Math.min(
        Math.min(SPOT_COUNT, this.introSpots.length) - 1,
        Math.max(0, Math.floor((t - SPOT_START) / SPOT_DUR))
      );
      const s = this.introSpots[idx];
      const local = clamp01((t - s.startSec) / s.dur);
      const wp = new THREE.Vector3();
      const wn = new THREE.Vector3();
      s.mesh.getWorldPosition(wp);
      wn.copy(s.normal).transformDirection(this.rootGroup.matrixWorld);
      const aspectScale = Math.max(1.0, 0.92 / Math.max(0.4, this.camera.aspect));
      const dist = s.frameDist * aspectScale * (1.1 - 0.18 * smooth(0, 1, local));
      this.desiredPos.copy(wp).addScaledVector(wn, dist);
      this.desiredTarget.copy(wp);
      follow = 3.8;
    } else if (t < RAPID_SPOT_END && this.introSpots.length > SPOT_COUNT) {
      const rapidIdx = Math.min(
        this.introSpots.length - 1,
        SPOT_COUNT + Math.max(0, Math.floor((t - SPOT_END) / RAPID_SPOT_DUR))
      );
      const s = this.introSpots[rapidIdx];
      const local = clamp01((t - s.startSec) / s.dur);
      const wp = new THREE.Vector3();
      const wn = new THREE.Vector3();
      s.mesh.getWorldPosition(wp);
      wn.copy(s.normal).transformDirection(this.rootGroup.matrixWorld);
      const aspectScale = Math.max(1.0, 0.92 / Math.max(0.4, this.camera.aspect));
      const dist = s.frameDist * aspectScale * (1.15 - 0.22 * smooth(0, 1, local));
      this.desiredPos.copy(wp).addScaledVector(wn, dist);
      this.desiredTarget.copy(wp);
      follow = 9.5;
    } else {
      getHeroCameraPose(
        this.structure.worldWidth,
        this.structure.worldHeight,
        this.camera.aspect,
        this.desiredPos,
        this.desiredTarget
      );
      follow = 2.0;
    }

    for (const s of this.introSpots) {
      const fadeIn = Math.min(0.35, s.dur * 0.22);
      const fadeOut = Math.min(0.32, s.dur * 0.22);
      const a =
        smooth(s.startSec - fadeIn * 0.35, s.startSec + fadeIn, t) *
        (1 - smooth(s.startSec + s.dur - fadeOut, s.startSec + s.dur + 0.04, t));
      s.mesh.visible = a > 0.002;
      s.mesh.material.opacity = a;
      s.mesh.scale.setScalar(0.88 + 0.12 * a);
      if (a > 0.002 && (!spotInfo || a > spotInfo.alpha)) {
        spotInfo = { spec: s.spec, alpha: a };
      }
    }

    const dt = this.lastT === null ? -1 : t - this.lastT;
    if (dt <= 0 || dt > 0.25) {
      this.camera.position.copy(this.desiredPos);
      this.lookAt.copy(this.desiredTarget);
    } else {
      const k = 1.0 - Math.exp(-dt * follow);
      this.camera.position.lerp(this.desiredPos, k);
      this.lookAt.lerp(this.desiredTarget, k);
    }
    this.lastT = t;
    this.camera.lookAt(this.lookAt);

    this.composer.render();
    this.emitTelemetry(false, {
      mode: "intro",
      elapsed: t,
      duration: TOTAL_DURATION,
      activePhase: snap.activePhase,
      wordCount: snap.wordCount,
      totalWords,
      quoteOpacity: snap.quoteOpacity,
      isRecording: this.isRecording,
      spot: spotInfo,
    });
  }

  private emitTelemetry(force: boolean, payload?: SceneTelemetry) {
    const now = performance.now();
    if (!force && now - this.lastUiEmit < 33) return;
    this.lastUiEmit = now;

    if (payload) {
      this.onTelemetry(payload);
      return;
    }
    const totalWords = this.structure?.buffers.count ?? 0;
    this.onTelemetry({
      mode: "explore",
      elapsed: TOTAL_DURATION,
      duration: TOTAL_DURATION,
      activePhase: "reveal",
      wordCount: totalWords,
      totalWords,
      quoteOpacity: this.exploreFocus ? 0 : this.quoteFade,
      isRecording: this.isRecording,
      spot: this.exploreFocus
        ? {
            spec: this.exploreFocus.spec,
            alpha: this.exploreFocus.mesh.material.opacity,
          }
        : null,
    });
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, (now - this.prevFrame) / 1000);
    this.prevFrame = now;

    if (this.structure && this.material) {
      if (this.mode === "intro") {
        const t = (now - this.startPerf) / 1000;
        if (t >= TOTAL_DURATION) {
          this.enterExploreImmediate();
        } else {
          this.renderAt(t);
        }
      } else {
        const t = TOTAL_DURATION + (now - this.startPerf) / 1000;
        this.material.uniforms.uTime.value = t;
        this.rootGroup.rotation.y = 0;

        if (this.flying) {
          const k = 1 - Math.exp(-dt * 3.4);
          this.camera.position.lerp(this.flyPos, k);
          this.controls.target.lerp(this.flyTarget, k);
          this.camera.lookAt(this.controls.target);
          if (
            this.camera.position.distanceTo(this.flyPos) < 0.01 &&
            this.controls.target.distanceTo(this.flyTarget) < 0.01
          ) {
            this.flying = false;
            this.controls.enabled = true;
          }
        } else {
          this.controls.update();
        }

        if (this.exploreFocus) {
          this.exploreFocus.mesh.material.opacity = Math.min(
            1,
            this.exploreFocus.mesh.material.opacity + dt * 2.5
          );
        }
        this.quoteFade = Math.max(0, this.quoteFade - dt * 0.75);
        this.composer.render();
        this.emitTelemetry(false);
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private disposeGeometryAndSpots() {
    if (this.mesh) {
      this.rootGroup.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    if (this.lightBackingMesh) {
      this.rootGroup.remove(this.lightBackingMesh);
      this.lightBackingMesh.geometry.dispose();
      this.lightBackingMesh.material.dispose();
      this.lightBackingMesh = null;
    }
    if (this.material) {
      this.material.dispose();
      this.material = null;
    }
    for (const s of this.introSpots) s.dispose();
    this.introSpots = [];
    this.clearExploreFocus();
  }

  public dispose() {
    this.disposed = true;
    this.stopReelRecording();
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("orientationchange", this.handleResize);
    this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
    this.canvas.removeEventListener("pointerup", this.handlePointerUp);
    this.resizeObserver?.disconnect();
    this.disposeGeometryAndSpots();
    this.structure?.dispose();
    this.atlas?.dispose();
    this.controls.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
