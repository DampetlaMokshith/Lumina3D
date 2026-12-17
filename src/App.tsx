import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowExpandIcon,
  Download02Icon,
  EyeIcon,
  Image01Icon,
  NextIcon,
  RotateLeft01Icon,
  Search01Icon,
  SlidersHorizontalIcon,
  Upload02Icon,
} from "@hugeicons/core-free-icons";
import type { AtlasPhraseSpec, TextAtlasMode } from "./engine/languages";
import type { ImageBuildParams } from "./engine/imageAnalyzer";
import { decodeUploadedImage, isLikelyImageFile } from "./engine/imageLoader";
import { SAMPLE_PRESETS } from "./engine/sampleImages";
import {
  LuminaSceneController,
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
import { Button, Input, SegmentedControl } from "./components/ui";
import { StudioPanel } from "./components/StudioPanel";

const DEFAULT_PARAMS: ImageBuildParams = {
  density: 38000,
  depthStrength: 0.72,
  edgeStrength: 0.78,
  textScale: 1.0,
  borderTrim: 0.0,
};

export default function App() {
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const controllerRef = React.useRef<LuminaSceneController | null>(null);
  const sourceRef = React.useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);

  const [studioOpen, setStudioOpen] = React.useState(false);
  const [hasImage, setHasImage] = React.useState(false);
  const [draggingFile, setDraggingFile] = React.useState(false);
  const [isBuilding, setIsBuilding] = React.useState(false);
  const [isDirty, setIsDirty] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  const [activePresetId, setActivePresetId] = React.useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState("");
  const [imageLabel, setImageLabel] = React.useState("");
  const [imageDims, setImageDims] = React.useState<{ w: number; h: number } | null>(null);

  const [textMode, setTextMode] = React.useState<TextAtlasMode>("117-languages");
  const [customText, setCustomText] = React.useState("I Love You");
  const [buildParams, setBuildParams] = React.useState<ImageBuildParams>(DEFAULT_PARAMS);
  const [colorFidelity, setColorFidelity] = React.useState(0.94);
  const [bloomStrength, setBloomStrength] = React.useState(0.16);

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
    spot: null,
  });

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
        const specs = await ctrl.rebuild(src, mode, phrase, params, playIntro);
        setAvailableSpecs(specs);
        setIsDirty(false);
      } finally {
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
    controllerRef.current = ctrl;

    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      ctrl.dispose();
      controllerRef.current = null;
    };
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
    setHasImage(true);
    setActivePresetId(preset.id);
    setImageLabel(preset.label);
    setPreviewUrl(loaded.previewUrl);
    setImageDims({ w: loaded.width, h: loaded.height });
    await runRebuild(loaded.source, textMode, customText, buildParams, true);
  };

  const handleFileUpload = async (file: File) => {
    if (!isLikelyImageFile(file)) {
      setUploadError("Please select an image file (PNG, JPG, WebP, or HEIC).");
      return;
    }
    setUploadError(null);
    setIsBuilding(true);
    try {
      const decoded = await decodeUploadedImage(file);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = decoded.objectUrl;
      sourceRef.current = decoded.source;
      setHasImage(true);
      setActivePresetId(null);
      setImageLabel(file.name);
      setPreviewUrl(decoded.previewUrl);
      setImageDims({ w: decoded.width, h: decoded.height });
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
        (s) => foldText(s.name).includes(q) || foldText(s.phrase).includes(q)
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
      className="relative w-full h-[100dvh] overflow-hidden bg-[#050507] text-zinc-100 select-none"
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
        <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 w-[min(92vw,420px)] rounded-xl border border-red-500/30 bg-zinc-950/95 px-3.5 py-2.5 text-xs font-normal text-red-200 backdrop-blur-xl shadow-2xl flex items-center justify-between gap-3">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-zinc-400 hover:text-white text-[11px] font-medium shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {draggingFile && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-zinc-950/80 backdrop-blur-md border-2 border-dashed border-white/30 m-4 rounded-2xl pointer-events-none">
          <div className="flex flex-col items-center gap-2 text-center">
            <HugeiconsIcon icon={Upload02Icon} size={28} strokeWidth={1.5} className="text-zinc-200" />
            <p className="text-sm font-medium text-zinc-100">
              Drop image to sculpt in 3D text
            </p>
            <p className="text-xs font-normal text-zinc-400">
              Exact colors & structural contours preserved
            </p>
          </div>
        </div>
      )}

      {!hasImage && (
        <main className="absolute inset-0 z-20 flex items-center justify-center px-4 py-6">
          <div className="w-full max-w-[420px] rounded-2xl border border-white/10 bg-zinc-950/88 p-5 sm:p-6 backdrop-blur-xl shadow-2xl space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-200">
                <HugeiconsIcon icon={Image01Icon} size={18} strokeWidth={1.6} />
              </div>
              <h1 className="pt-1 text-lg sm:text-xl font-medium tracking-tight text-zinc-100">
                Sculpt any image in 3D text
              </h1>
              <p className="text-xs sm:text-[13px] font-normal leading-relaxed text-zinc-400">
                Upload a photo to weave its exact colors and contours across 117 languages or your own phrase.
              </p>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="group w-full flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-zinc-900/45 hover:bg-zinc-900/80 hover:border-white/35 px-4 py-7 text-center transition-colors cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 transition-transform group-hover:scale-105">
                <HugeiconsIcon icon={Upload02Icon} size={18} strokeWidth={1.7} />
              </div>
              <div className="space-y-0.5">
                <p className="text-[13px] font-medium text-zinc-100">
                  {isBuilding ? "Decoding & sculpting…" : "Choose or drop an image"}
                </p>
                <p className="text-[11px] font-normal text-zinc-500">
                  PNG, JPG, WebP, or Apple HEIC · processed locally
                </p>
              </div>
            </button>

            <div className="space-y-2.5 pt-1 border-t border-white/8">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-medium text-zinc-300">Text mode</span>
                <span className="font-normal tabular-nums text-zinc-500">
                  {countWords(customText)}/{MAX_CUSTOM_WORDS} words
                </span>
              </div>

              <SegmentedControl<TextAtlasMode>
                value={textMode}
                onChange={setTextMode}
                options={[
                  { value: "117-languages", label: "117 Langs" },
                  { value: "hybrid", label: "Text + 117" },
                  { value: "custom", label: "Your Text" },
                ]}
              />

              <Input
                value={customText}
                onChange={(e) => {
                  const clamped = clampPhraseInput(e.target.value);
                  setCustomText(clamped);
                  if (
                    textMode === "117-languages" &&
                    clamped.trim().length > 0 &&
                    clamped.trim().toLowerCase() !== "i love you"
                  ) {
                    setTextMode("hybrid");
                  }
                }}
                placeholder="Type phrase (e.g. I miss you)…"
                maxLength={MAX_CUSTOM_CHARS}
                disabled={textMode === "117-languages"}
              />
            </div>

            {SAMPLE_PRESETS.length > 0 && (
              <div className="flex items-center justify-center pt-0.5">
                <button
                  type="button"
                  onClick={() => handleSelectPreset(SAMPLE_PRESETS[0].id)}
                  className="text-[11.5px] font-normal text-zinc-400 hover:text-zinc-200 underline underline-offset-4 decoration-white/20 transition-colors cursor-pointer"
                >
                  Or preview {SAMPLE_PRESETS[0].label} sample
                </button>
              </div>
            )}
          </div>
        </main>
      )}

      {hasImage && (
      <header className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-20 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 pointer-events-none">
        <div className="pointer-events-auto flex items-center w-full sm:w-auto">
          {telemetry.mode === "intro" ? (
            <div className="flex w-full sm:w-auto items-center justify-between sm:justify-start gap-0.5 sm:gap-1 rounded-lg border border-white/10 bg-zinc-950/70 p-1 backdrop-blur-md">
              {TIMELINE_PHASES.map((phase, idx) => {
                const isCurrent = idx === curPhaseIndex;
                const isPast = idx < curPhaseIndex;
                return (
                  <span
                    key={phase.id}
                    className={cn(
                      "flex-1 sm:flex-none text-center px-1.5 sm:px-2.5 py-1 rounded-md text-[10.5px] sm:text-[11px] font-medium transition-colors capitalize",
                      isCurrent
                        ? "bg-zinc-100 text-zinc-950"
                        : isPast
                          ? "text-zinc-200"
                          : "text-zinc-500"
                    )}
                  >
                    {phase.label}
                  </span>
                );
              })}
            </div>
          ) : (
            <div className="relative w-full sm:w-72 md:w-80">
              <div className="relative">
                <HugeiconsIcon
                  icon={Search01Icon}
                  size={14}
                  strokeWidth={1.6}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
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
                  className="h-9 sm:h-8 w-full rounded-lg border border-white/10 bg-zinc-950/75 pl-8 pr-3 text-xs font-normal text-zinc-100 placeholder:text-zinc-500 backdrop-blur-md focus:outline-none focus:border-white/30"
                />
              </div>

              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="mt-1.5 rounded-lg border border-white/10 bg-zinc-950/95 p-1 backdrop-blur-xl shadow-xl max-h-56 overflow-y-auto">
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
                            ? "bg-white/12 text-white"
                            : "text-zinc-300 hover:bg-white/6"
                        )}
                      >
                        <span className="font-normal truncate">{hit.name}</span>
                        <span
                          className="font-medium text-zinc-400 truncate max-w-[55%]"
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
              )}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 justify-between sm:justify-end">
          <div className="flex items-center gap-1.5">
            <Button
              variant="default"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <HugeiconsIcon icon={Upload02Icon} size={14} strokeWidth={1.6} />
              <span>Upload</span>
              <span className="hidden sm:inline">Image</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setStudioOpen((v) => !v)}
              className={cn(studioOpen && "border-white/30 bg-zinc-900 text-white")}
            >
              <HugeiconsIcon icon={SlidersHorizontalIcon} size={14} strokeWidth={1.6} />
              <span>Studio</span>
              {isDirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            {telemetry.mode === "intro" ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => controllerRef.current?.skipIntro()}
              >
                <HugeiconsIcon icon={NextIcon} size={14} strokeWidth={1.6} />
                <span>Skip</span>
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => controllerRef.current?.overview()}
              >
                <HugeiconsIcon icon={EyeIcon} size={14} strokeWidth={1.6} />
                <span className="hidden xs:inline sm:inline">Overview</span>
              </Button>
            )}

            <Button
              variant="secondary"
              size="icon"
              onClick={() => controllerRef.current?.replay()}
              title="Replay intro (Space)"
              aria-label="Replay intro"
            >
              <HugeiconsIcon icon={RotateLeft01Icon} size={14} strokeWidth={1.6} />
            </Button>

            <Button
              variant="secondary"
              size="icon"
              onClick={() => controllerRef.current?.exportPng()}
              title="Save PNG snapshot"
              aria-label="Save PNG snapshot"
            >
              <HugeiconsIcon icon={Download02Icon} size={14} strokeWidth={1.6} />
            </Button>

            <Button
              variant="secondary"
              size="icon"
              onClick={() => {
                if (document.fullscreenElement) document.exitFullscreen();
                else document.documentElement.requestFullscreen();
              }}
              title="Toggle fullscreen (F)"
              aria-label="Toggle fullscreen"
              className="hidden sm:inline-flex"
            >
              <HugeiconsIcon icon={ArrowExpandIcon} size={14} strokeWidth={1.6} />
            </Button>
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
        isBuilding={isBuilding}
        isDirty={isDirty}
        onApplyRebuild={() => {
          if (!sourceRef.current) return;
          runRebuild(sourceRef.current, textMode, customText, buildParams, true);
        }}
      />

      {hasImage && (
      <>
      <div className="absolute left-3.5 sm:left-5 bottom-[max(1.9rem,calc(env(safe-area-inset-bottom)+1.5rem))] z-10 pointer-events-none flex items-end gap-4 sm:gap-6">
        <div>
          <div className="text-xl sm:text-[28px] font-medium tracking-tight tabular-nums leading-none text-zinc-100">
            {telemetry.wordCount.toLocaleString("en-US")}
          </div>
          <div className="mt-1 sm:mt-1.5 text-[10px] sm:text-[11px] font-normal text-zinc-400">
            phrases woven
          </div>
        </div>
        <div>
          <div className="text-base sm:text-xl font-medium tracking-tight tabular-nums leading-none text-zinc-200">
            {textMode === "custom" ? "1" : "117"}
          </div>
          <div className="mt-1 sm:mt-1.5 text-[10px] sm:text-[11px] font-normal text-zinc-400">
            {textMode === "custom" ? "custom phrase" : "languages"}
          </div>
        </div>
      </div>

      <div
        className="absolute right-3.5 sm:right-5 bottom-[max(1.9rem,calc(env(safe-area-inset-bottom)+1.5rem))] z-10 max-w-[178px] sm:max-w-xs rounded-xl border border-white/12 bg-zinc-950/80 px-3 py-2 sm:px-4 sm:py-3 text-right backdrop-blur-md pointer-events-none transition-transform duration-150"
        style={{
          opacity: telemetry.spot ? telemetry.spot.alpha : 0,
          transform: `translateY(${telemetry.spot ? (1 - telemetry.spot.alpha) * 10 : 10}px)`,
        }}
      >
        <div className="text-[9px] sm:text-[10px] font-medium uppercase tracking-widest text-zinc-400">
          now reading
        </div>
        <div className="mt-0.5 sm:mt-1 text-sm sm:text-lg font-medium tracking-tight text-zinc-100 truncate">
          {telemetry.spot?.spec.name ?? ""}
        </div>
        <div
          className="mt-0.5 text-xs sm:text-base font-normal text-zinc-300 truncate"
          style={{ fontFamily: telemetry.spot?.spec.fontFamily }}
          dir={telemetry.spot?.spec.rtl ? "rtl" : "ltr"}
        >
          {telemetry.spot?.spec.phrase ?? ""}
        </div>
      </div>

      <div
        className="absolute left-4 right-4 bottom-24 sm:bottom-20 z-10 text-center pointer-events-none"
        style={{
          opacity: telemetry.quoteOpacity,
          transform: `translateY(${(1 - telemetry.quoteOpacity) * 8}px)`,
        }}
      >
        <p
          className="text-lg sm:text-2xl italic font-normal text-zinc-100/90"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Every contour holds a thousand words.
        </p>
      </div>

      {telemetry.mode === "intro" ? (
        <div className="absolute left-3.5 right-3.5 sm:left-5 sm:right-5 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-10 flex items-center gap-3 pointer-events-none">
          <div className="h-[2px] flex-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-zinc-200 transition-[width] duration-75"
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
            <span className="sm:hidden">Drag to orbit · Pinch to zoom</span>
            <span className="hidden sm:inline">
              Drag to orbit · Scroll to zoom · Drop any image to transform · Esc overview
            </span>
          </span>
        </div>
      )}
      </>
      )}
    </div>
  );
}
