import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowExpandIcon,
  Download02Icon,
  EyeIcon,
  Image01Icon,
  Moon02Icon,
  NextIcon,
  RotateLeft01Icon,
  Search01Icon,
  SlidersHorizontalIcon,
  StopCircleIcon,
  Sun03Icon,
  Upload02Icon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import type { AtlasPhraseSpec, TextAtlasMode } from "./engine/languages";
import type { ImageBuildParams } from "./engine/imageAnalyzer";
import { decodeUploadedImage, isLikelyImageFile } from "./engine/imageLoader";
import { SAMPLE_PRESETS } from "./engine/sampleImages";
import { translateToAll117 } from "./engine/translator";
import {
  LuminaSceneController,
  type ColorStyle,
  type SceneTelemetry,
} from "./engine/LuminaScene";
import { TIMELINE_PHASES, TOTAL_DURATION } from "./engine/timeline";
import {
  clampPhraseInput,
  cn,
  countWords,
  foldText,
  MAX_CUSTOM_CHARS,
  MAX_CUSTOM_WORDS,
} from "./lib/utils";
import { Button, Input, SegmentedControl, Tooltip } from "./components/ui";
import { ScrollArea } from "./components/ScrollArea";
import { StudioPanel } from "./components/StudioPanel";

const DEFAULT_PARAMS: ImageBuildParams = {
  density: 38000,
  depthStrength: 0.72,
  edgeStrength: 0.78,
  textScale: 1.0,
  borderTrim: 0.0,
};

type ThemeMode = "dark" | "light";

const SESSION_ALIVE_KEY = "luminatext_session_alive";
const UPLOAD_STATE_KEY = "luminatext_uploaded_state_v1";

interface PersistedUploadState {
  dataUrl: string;
  label: string;
  width: number;
  height: number;
  presetId: string | null;
  textMode: TextAtlasMode;
  customText: string;
  buildParams: ImageBuildParams;
}

function serializeSourceToDataUrl(
  source: HTMLImageElement | HTMLCanvasElement
): string {
  const srcW =
    source instanceof HTMLImageElement
      ? source.naturalWidth || source.width
      : source.width;
  const srcH =
    source instanceof HTMLImageElement
      ? source.naturalHeight || source.height
      : source.height;
  const maxDim = 1152;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(source, 0, 0, w, h);
  return c.toDataURL("image/jpeg", 0.86);
}

function saveSessionUpload(state: PersistedUploadState) {
  try {
    sessionStorage.setItem(SESSION_ALIVE_KEY, "1");
    localStorage.setItem(UPLOAD_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors on very large environments
  }
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem("luminatext-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore
  }
  return "dark";
}

export default function App() {
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const controllerRef = React.useRef<LuminaSceneController | null>(null);
  const sourceRef = React.useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);

  const [theme, setTheme] = React.useState<ThemeMode>(getInitialTheme);
  const [studioOpen, setStudioOpen] = React.useState(false);
  const [hasImage, setHasImage] = React.useState(false);
  const [draggingFile, setDraggingFile] = React.useState(false);
  const [isBuilding, setIsBuilding] = React.useState(false);
  const [translateStatus, setTranslateStatus] = React.useState<string | null>(null);
  const [isDirty, setIsDirty] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  const [activePresetId, setActivePresetId] = React.useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState("");
  const [imageLabel, setImageLabel] = React.useState("");
  const [imageDims, setImageDims] = React.useState<{ w: number; h: number } | null>(null);

  const [textMode, setTextMode] = React.useState<TextAtlasMode>("hybrid");
  const [customText, setCustomText] = React.useState("I Love You");
  const [buildParams, setBuildParams] = React.useState<ImageBuildParams>(DEFAULT_PARAMS);
  const [colorFidelity, setColorFidelity] = React.useState(0.94);
  const [bloomStrength, setBloomStrength] = React.useState(0.16);
  const [colorStyle, setColorStyle] = React.useState<ColorStyle>("true");

  const [availableSpecs, setAvailableSpecs] = React.useState<AtlasPhraseSpec[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [activeHit, setActiveHit] = React.useState(0);
  const [searchFocused, setSearchFocused] = React.useState(false);

  const [telemetry, setTelemetry] = React.useState<SceneTelemetry>({
    mode: "intro",
    elapsed: 0,
    duration: TOTAL_DURATION,
    activePhase: "trace",
    wordCount: 0,
    totalWords: DEFAULT_PARAMS.density,
    quoteOpacity: 0,
    isRecording: false,
    spot: null,
  });

  // Sync theme class on <html> and Three.js scene
  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("luminatext-theme", theme);
    } catch {
      // ignore
    }
    controllerRef.current?.setTheme(theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  // Close Studio sidebar automatically whenever the intro animation is playing
  React.useEffect(() => {
    if (hasImage && telemetry.mode === "intro") {
      setStudioOpen(false);
    }
  }, [hasImage, telemetry.mode]);

  const runRebuild = React.useCallback(
    async (
      src: HTMLImageElement | HTMLCanvasElement,
      mode: TextAtlasMode,
      phrase: string,
      params: ImageBuildParams,
      playIntro = true
    ) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      setIsBuilding(true);
      try {
        let translatedPhrases: Record<number, string> | undefined;
        if (mode === "hybrid") {
          translatedPhrases = await translateToAll117(phrase, (done, total) => {
            if (done < total) setTranslateStatus(`${done}/${total}`);
            else setTranslateStatus(null);
          });
        }
        setTranslateStatus(null);
        const specs = await ctrl.rebuild(
          src,
          mode,
          phrase,
          params,
          playIntro,
          translatedPhrases
        );
        setAvailableSpecs(specs);
        setIsDirty(false);
      } finally {
        setTranslateStatus(null);
        setIsBuilding(false);
      }
    },
    []
  );

  React.useEffect(() => {
    if (!viewportRef.current || !canvasRef.current) return;
    const ctrl = new LuminaSceneController(
      viewportRef.current,
      canvasRef.current,
      (t) => setTelemetry(t)
    );
    ctrl.setTheme(theme);
    controllerRef.current = ctrl;

    let cancelled = false;
    let sessionAlive = false;
    try {
      sessionAlive = sessionStorage.getItem(SESSION_ALIVE_KEY) === "1";
      sessionStorage.setItem(SESSION_ALIVE_KEY, "1");
      if (!sessionAlive) {
        localStorage.removeItem(UPLOAD_STATE_KEY);
      } else {
        const raw = localStorage.getItem(UPLOAD_STATE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as PersistedUploadState;
          if (saved?.dataUrl) {
            const img = new Image();
            img.onload = () => {
              if (cancelled) return;
              sourceRef.current = img;
              setHasImage(true);
              setActivePresetId(saved.presetId ?? null);
              setImageLabel(saved.label);
              setPreviewUrl(saved.dataUrl);
              setImageDims({ w: saved.width, h: saved.height });
              setTextMode(saved.textMode);
              setCustomText(saved.customText);
              setBuildParams(saved.buildParams);
              runRebuild(
                img,
                saved.textMode,
                saved.customText,
                saved.buildParams,
                false
              );
            };
            img.src = saved.dataUrl;
          }
        }
      }
    } catch {
      // Ignore storage errors
    }

    return () => {
      cancelled = true;
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      ctrl.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPreset = async (presetId: string) => {
    const preset = SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const loaded = await preset.loadSource();
    sourceRef.current = loaded.source;
    setActivePresetId(preset.id);
    setImageLabel(preset.label);
    setPreviewUrl(loaded.previewUrl);
    setImageDims({ w: loaded.width, h: loaded.height });
    if (studioOpen && hasImage) {
      setIsDirty(true);
      return;
    }
    setHasImage(true);
    const dataUrl = serializeSourceToDataUrl(loaded.source);
    if (dataUrl) {
      saveSessionUpload({
        dataUrl,
        label: preset.label,
        width: loaded.width,
        height: loaded.height,
        presetId: preset.id,
        textMode,
        customText,
        buildParams,
      });
    }
    await runRebuild(loaded.source, textMode, customText, buildParams, true);
  };

  const handleFileUpload = async (file: File) => {
    if (!isLikelyImageFile(file)) {
      setUploadError("Please select an image file (PNG, JPG, WebP, or HEIC).");
      return;
    }
    setUploadError(null);
    const shouldStageInStudio = studioOpen && hasImage;
    if (!shouldStageInStudio) setIsBuilding(true);
    try {
      const decoded = await decodeUploadedImage(file);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = decoded.objectUrl;
      sourceRef.current = decoded.source;
      setActivePresetId(null);
      setImageLabel(file.name);
      setPreviewUrl(decoded.previewUrl);
      setImageDims({ w: decoded.width, h: decoded.height });
      if (shouldStageInStudio) {
        setIsDirty(true);
        return;
      }
      setHasImage(true);
      const dataUrl = serializeSourceToDataUrl(decoded.source);
      if (dataUrl) {
        saveSessionUpload({
          dataUrl,
          label: file.name,
          width: decoded.width,
          height: decoded.height,
          presetId: null,
          textMode,
          customText,
          buildParams,
        });
      }
      await runRebuild(decoded.source, textMode, customText, buildParams, true);
    } catch (err) {
      console.error("Failed to load uploaded image", err);
      setUploadError(
        "Could not decode this image format. Try exporting as JPG/PNG or standard HEIC."
      );
      setIsBuilding(false);
    }
  };

  const searchHits = React.useMemo(() => {
    const q = foldText(searchQuery.trim());
    if (!q) return [];
    return availableSpecs
      .filter(
        (s) =>
          !s.name.startsWith("Custom ·") &&
          !s.name.startsWith("Word ·") &&
          (foldText(s.name).includes(q) || foldText(s.phrase).includes(q))
      )
      .sort((a, b) => foldText(a.name).indexOf(q) - foldText(b.name).indexOf(q))
      .slice(0, 7);
  }, [availableSpecs, searchQuery]);

  const handleFocusHit = (spec: AtlasPhraseSpec) => {
    controllerRef.current?.focusPhrase(spec);
    setSearchQuery(spec.name);
    setSearchFocused(false);
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        controllerRef.current?.replay();
      } else if (e.key === "Escape") {
        controllerRef.current?.overview();
      } else if (e.key === "f" || e.key === "F") {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const secondsStr = `00:${String(
    Math.floor(Math.min(telemetry.elapsed, telemetry.duration))
  ).padStart(2, "0")}`;
  const progressPct = Math.min(
    100,
    (telemetry.elapsed / Math.max(0.1, telemetry.duration)) * 100
  );

  const curPhaseIndex = TIMELINE_PHASES.findIndex(
    (p) => p.id === telemetry.activePhase
  );

  return (
    <div
      ref={viewportRef}
      className="relative w-full h-[100dvh] overflow-hidden bg-[#eaecef] text-zinc-900 dark:bg-[#050507] dark:text-zinc-100 select-none transition-colors duration-200"
      onDragOver={(e) => {
        e.preventDefault();
        setDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFileUpload(file);
      }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block touch-none" />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif,.HEIC,.HEIF,.avif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileUpload(f);
          e.target.value = "";
        }}
      />

      {uploadError && (
        <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 w-[min(92vw,420px)] rounded-xl border border-red-500/30 bg-white/95 dark:bg-zinc-950/95 px-3.5 py-2.5 text-xs font-normal text-red-700 dark:text-red-200 backdrop-blur-xl shadow-2xl flex items-center justify-between gap-3">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white text-[11px] font-medium shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {draggingFile && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md border-2 border-dashed border-zinc-400 dark:border-white/30 m-4 rounded-2xl pointer-events-none">
          <div className="flex flex-col items-center gap-2 text-center">
            <HugeiconsIcon
              icon={Upload02Icon}
              size={28}
              strokeWidth={1.5}
              className="text-zinc-700 dark:text-zinc-200"
            />
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Drop image to sculpt in 3D text
            </p>
            <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
              Exact colors & structural contours preserved
            </p>
          </div>
        </div>
      )}

      {!hasImage && (
        <main className="absolute inset-0 z-20 flex items-center justify-center px-4 py-6">
          <ScrollArea className="w-full max-w-[420px] max-h-[92dvh] rounded-2xl border border-zinc-200 dark:border-white/10 bg-white/90 dark:bg-zinc-950/88 backdrop-blur-xl shadow-2xl">
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 text-zinc-800 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200">
                  <HugeiconsIcon icon={Image01Icon} size={18} strokeWidth={1.6} />
                </div>
                <Tooltip
                  label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                  align="end"
                >
                  <Button
                    variant="secondary"
                    size="icon"
                    onClick={toggleTheme}
                    aria-label="Toggle theme"
                  >
                    <HugeiconsIcon
                      icon={theme === "dark" ? Sun03Icon : Moon02Icon}
                      size={15}
                      strokeWidth={1.6}
                    />
                  </Button>
                </Tooltip>
              </div>

              <div className="space-y-1.5">
                <h1 className="text-lg sm:text-xl font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
                  Sculpt any image in 3D text
                </h1>
                <p className="text-xs sm:text-[13px] font-normal leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Upload a photo to weave its exact colors and contours across 117 languages or your own phrase.
                </p>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="group w-full flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 dark:border-white/20 bg-zinc-50 dark:bg-zinc-900/45 hover:bg-zinc-100 dark:hover:bg-zinc-900/80 hover:border-zinc-400 dark:hover:border-white/35 px-4 py-7 text-center transition-colors cursor-pointer"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 transition-transform group-hover:scale-105">
                  <HugeiconsIcon icon={Upload02Icon} size={18} strokeWidth={1.7} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                    {translateStatus
                      ? `Translating (${translateStatus})…`
                      : isBuilding
                        ? "Decoding & sculpting…"
                        : "Choose or drop an image"}
                  </p>
                  <p className="text-[11px] font-normal text-zinc-500">
                    PNG, JPG, WebP, or Apple HEIC · processed locally
                  </p>
                </div>
              </button>

              <div className="space-y-2.5 pt-1 border-t border-zinc-200 dark:border-white/8">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Text mode
                  </span>
                  <span className="font-normal tabular-nums text-zinc-500">
                    {countWords(customText)}/{MAX_CUSTOM_WORDS} words
                  </span>
                </div>

                <SegmentedControl<TextAtlasMode>
                  value={textMode}
                  onChange={setTextMode}
                  options={[
                    { value: "hybrid", label: "117 Langs + Text" },
                    { value: "custom", label: "Text Only" },
                  ]}
                />

                <Input
                  value={customText}
                  onChange={(e) => setCustomText(clampPhraseInput(e.target.value))}
                  placeholder="Type phrase (e.g. I miss you)…"
                  maxLength={MAX_CUSTOM_CHARS}
                />
              </div>

              {SAMPLE_PRESETS.length > 0 && (
                <div className="flex items-center justify-center pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleSelectPreset(SAMPLE_PRESETS[0].id)}
                    className="text-[11.5px] font-normal text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200 underline underline-offset-4 decoration-zinc-300 dark:decoration-white/20 transition-colors cursor-pointer"
                  >
                    Or preview {SAMPLE_PRESETS[0].label} sample
                  </button>
                </div>
              )}
            </div>
          </ScrollArea>
        </main>
      )}

      {hasImage && (
        <header className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-20 flex flex-col-reverse gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3 pointer-events-none">
          <div className="pointer-events-auto flex items-center w-full sm:w-auto">
            {telemetry.mode === "intro" ? (
              <div className="flex w-full sm:w-auto items-center justify-between sm:justify-start gap-0.5 sm:gap-1 rounded-lg border border-zinc-200 dark:border-white/10 bg-white/80 dark:bg-zinc-950/70 p-1 backdrop-blur-md">
                {TIMELINE_PHASES.map((phase, idx) => {
                  const isCurrent = idx === curPhaseIndex;
                  const isPast = idx < curPhaseIndex;
                  return (
                    <span
                      key={phase.id}
                      className={cn(
                        "flex-1 sm:flex-none text-center px-1.5 sm:px-2.5 py-1 rounded-md text-[10.5px] sm:text-[11px] font-medium transition-colors capitalize",
                        isCurrent
                          ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                          : isPast
                            ? "text-zinc-800 dark:text-zinc-200"
                            : "text-zinc-400 dark:text-zinc-500"
                      )}
                    >
                      {phase.label}
                    </span>
                  );
                })}
              </div>
            ) : textMode !== "custom" ? (
              <div className="relative w-full sm:w-72 md:w-80">
                <div className="relative">
                  <HugeiconsIcon
                    icon={Search01Icon}
                    size={14}
                    strokeWidth={1.6}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-zinc-400 pointer-events-none"
                  />
                  <input
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setTimeout(() => setSearchFocused(false), 140)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setActiveHit(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        setActiveHit((i) => Math.min(searchHits.length - 1, i + 1));
                        e.preventDefault();
                      } else if (e.key === "ArrowUp") {
                        setActiveHit((i) => Math.max(0, i - 1));
                        e.preventDefault();
                      } else if (e.key === "Enter" && searchHits[activeHit]) {
                        handleFocusHit(searchHits[activeHit]);
                      } else if (e.key === "Escape") {
                        setSearchQuery("");
                        setSearchFocused(false);
                        controllerRef.current?.overview();
                      }
                    }}
                    placeholder="Find language or phrase…"
                    className="h-9 sm:h-8 w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-white/85 dark:bg-zinc-950/75 pl-8 pr-3 text-xs font-normal text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 backdrop-blur-md focus:outline-none focus:border-zinc-400 dark:focus:border-white/30"
                  />
                </div>

                {searchFocused && searchQuery.trim().length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-lg border border-zinc-200 dark:border-white/10 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl shadow-2xl overflow-hidden">
                    <ScrollArea className="max-h-56">
                      <div className="p-1">
                        {searchHits.length > 0 ? (
                          searchHits.map((hit, idx) => (
                            <button
                              key={hit.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleFocusHit(hit);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between gap-3 rounded-md px-2.5 py-2 sm:py-1.5 text-left text-xs transition-colors cursor-pointer",
                                idx === activeHit
                                  ? "bg-zinc-900/10 text-zinc-950 dark:bg-white/12 dark:text-white"
                                  : "text-zinc-700 hover:bg-zinc-900/5 dark:text-zinc-300 dark:hover:bg-white/6"
                              )}
                            >
                              <span className="font-normal truncate">{hit.name}</span>
                              <span
                                className="font-medium text-zinc-500 dark:text-zinc-400 truncate max-w-[55%]"
                                style={{ fontFamily: hit.fontFamily }}
                                dir={hit.rtl ? "rtl" : "ltr"}
                              >
                                {hit.phrase}
                              </span>
                            </button>
                          ))
                        ) : (
                          <div className="px-2.5 py-2 text-xs font-normal text-zinc-500">
                            No matching language or phrase
                          </div>
                        )}
                      </div>
                    </ScrollArea>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 justify-between sm:justify-end">
            <div className="flex items-center gap-1.5">
              <Tooltip label="Open Studio controls">
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => setStudioOpen((v) => !v)}
                  className={cn(
                    studioOpen && "ring-2 ring-zinc-400/50 dark:ring-white/40"
                  )}
                >
                  <HugeiconsIcon icon={SlidersHorizontalIcon} size={14} strokeWidth={1.6} />
                  <span>Studio</span>
                  {isDirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                </Button>
              </Tooltip>
            </div>

            <div className="flex items-center gap-1.5">
              {telemetry.mode === "intro" ? (
                <Tooltip label="Skip intro animation">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => controllerRef.current?.skipIntro()}
                  >
                    <HugeiconsIcon icon={NextIcon} size={14} strokeWidth={1.6} />
                    <span>Skip</span>
                  </Button>
                </Tooltip>
              ) : (
                <Tooltip label="Reset camera to full view (Esc)">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => controllerRef.current?.overview()}
                  >
                    <HugeiconsIcon icon={EyeIcon} size={14} strokeWidth={1.6} />
                    <span className="hidden sm:inline">Overview</span>
                  </Button>
                </Tooltip>
              )}

              <Tooltip label="Replay intro (Space)">
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={() => controllerRef.current?.replay()}
                  aria-label="Replay intro"
                >
                  <HugeiconsIcon icon={RotateLeft01Icon} size={14} strokeWidth={1.6} />
                </Button>
              </Tooltip>

              <Tooltip label="Save PNG snapshot">
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={() => controllerRef.current?.exportPng()}
                  aria-label="Save PNG snapshot"
                >
                  <HugeiconsIcon icon={Download02Icon} size={14} strokeWidth={1.6} />
                </Button>
              </Tooltip>

              <Tooltip
                label={
                  telemetry.isRecording
                    ? "Stop & save video reel"
                    : "Record 23s WebM video reel"
                }
              >
                <Button
                  variant="secondary"
                  size={telemetry.isRecording ? "sm" : "icon"}
                  onClick={() => controllerRef.current?.startReelRecording()}
                  aria-label="Record video reel"
                  className={cn(
                    telemetry.isRecording &&
                      "!border-red-500/50 !bg-red-500/15 !text-red-500 dark:!text-red-300"
                  )}
                >
                  <HugeiconsIcon
                    icon={telemetry.isRecording ? StopCircleIcon : Video01Icon}
                    size={14}
                    strokeWidth={1.6}
                  />
                  {telemetry.isRecording && (
                    <span className="text-[11px] font-medium tabular-nums">REC</span>
                  )}
                </Button>
              </Tooltip>

              <Tooltip
                label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                align="end"
              >
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={toggleTheme}
                  aria-label="Toggle theme"
                >
                  <HugeiconsIcon
                    icon={theme === "dark" ? Sun03Icon : Moon02Icon}
                    size={14}
                    strokeWidth={1.6}
                  />
                </Button>
              </Tooltip>

              <Tooltip label="Toggle fullscreen (F)" align="end">
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={() => {
                    if (document.fullscreenElement) document.exitFullscreen();
                    else document.documentElement.requestFullscreen();
                  }}
                  aria-label="Toggle fullscreen"
                  className="hidden sm:inline-flex"
                >
                  <HugeiconsIcon icon={ArrowExpandIcon} size={14} strokeWidth={1.6} />
                </Button>
              </Tooltip>
            </div>
          </div>
        </header>
      )}

      <StudioPanel
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
        previewUrl={previewUrl}
        imageLabel={imageLabel}
        imageDimensions={imageDims}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        onUploadFile={handleFileUpload}
        textMode={textMode}
        onTextModeChange={(m) => {
          setTextMode(m);
          setIsDirty(true);
        }}
        customText={customText}
        onCustomTextChange={(val) => {
          setCustomText(val);
          setIsDirty(true);
        }}
        buildParams={buildParams}
        onBuildParamsChange={(next) => {
          setBuildParams(next);
          setIsDirty(true);
        }}
        colorFidelity={colorFidelity}
        onColorFidelityChange={(v) => {
          setColorFidelity(v);
          controllerRef.current?.setColorFidelity(v);
        }}
        bloomStrength={bloomStrength}
        onBloomStrengthChange={(v) => {
          setBloomStrength(v);
          controllerRef.current?.setBloomStrength(v);
        }}
        colorStyle={colorStyle}
        onColorStyleChange={(s) => {
          setColorStyle(s);
          controllerRef.current?.setColorStyle(s);
        }}
        isBuilding={isBuilding}
        translateStatus={translateStatus}
        isDirty={isDirty}
        onApplyRebuild={async () => {
          if (!sourceRef.current) return;
          const dataUrl = serializeSourceToDataUrl(sourceRef.current);
          if (dataUrl && imageDims) {
            saveSessionUpload({
              dataUrl,
              label: imageLabel,
              width: imageDims.w,
              height: imageDims.h,
              presetId: activePresetId,
              textMode,
              customText,
              buildParams,
            });
          }
          await runRebuild(sourceRef.current, textMode, customText, buildParams, true);
        }}
      />

      {hasImage && (
        <>
          <div className="absolute left-3.5 sm:left-5 bottom-[max(1.9rem,calc(env(safe-area-inset-bottom)+1.5rem))] z-10 pointer-events-none flex items-end gap-4 sm:gap-6">
            <div>
              <div className="text-xl sm:text-[28px] font-medium tracking-tight tabular-nums leading-none text-zinc-900 dark:text-zinc-100">
                {telemetry.wordCount.toLocaleString("en-US")}
              </div>
              <div className="mt-1 sm:mt-1.5 text-[10px] sm:text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                phrases woven
              </div>
            </div>
            <div>
              <div className="text-base sm:text-xl font-medium tracking-tight tabular-nums leading-none text-zinc-800 dark:text-zinc-200">
                {textMode === "custom" ? "1" : "117"}
              </div>
              <div className="mt-1 sm:mt-1.5 text-[10px] sm:text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                {textMode === "custom" ? "custom phrase" : "languages"}
              </div>
            </div>
          </div>

          <div
            className="absolute right-3.5 sm:right-5 bottom-[max(1.9rem,calc(env(safe-area-inset-bottom)+1.5rem))] z-10 max-w-[178px] sm:max-w-xs rounded-xl border border-zinc-200 dark:border-white/12 bg-white/85 dark:bg-zinc-950/80 px-3 py-2 sm:px-4 sm:py-3 text-right backdrop-blur-md pointer-events-none transition-transform duration-150"
            style={{
              opacity: telemetry.spot ? telemetry.spot.alpha : 0,
              transform: `translateY(${telemetry.spot ? (1 - telemetry.spot.alpha) * 10 : 10}px)`,
            }}
          >
            <div className="text-[9px] sm:text-[10px] font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              now reading
            </div>
            <div className="mt-0.5 sm:mt-1 text-sm sm:text-lg font-medium tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              {telemetry.spot?.spec.name ?? ""}
            </div>
            <div
              className="mt-0.5 text-xs sm:text-base font-normal text-zinc-700 dark:text-zinc-300 truncate"
              style={{ fontFamily: telemetry.spot?.spec.fontFamily }}
              dir={telemetry.spot?.spec.rtl ? "rtl" : "ltr"}
            >
              {telemetry.spot?.spec.phrase ?? ""}
            </div>
          </div>

          {telemetry.mode === "intro" ? (
            <div className="absolute left-3.5 right-3.5 sm:left-5 sm:right-5 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-10 flex items-center gap-3 pointer-events-none">
              <div className="h-[2px] flex-1 rounded-full bg-zinc-900/15 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-zinc-800 dark:bg-zinc-200 transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-[10.5px] sm:text-[11px] font-normal tabular-nums text-zinc-500">
                {secondsStr}
              </span>
            </div>
          ) : (
            <div className="absolute left-0 right-0 bottom-[max(0.45rem,env(safe-area-inset-bottom))] z-10 text-center pointer-events-none">
              <span className="text-[10px] sm:text-[11px] font-normal text-zinc-500">
                <span className="sm:hidden">Drag to orbit · Tap word to zoom</span>
                <span className="hidden sm:inline">
                  Drag to orbit · Scroll to zoom · Click any word to inspect · Esc overview
                </span>
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
