import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  Image01Icon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TextFontIcon,
  Upload02Icon,
} from "@hugeicons/core-free-icons";
import {
  clampPhraseInput,
  countWords,
  MAX_CUSTOM_CHARS,
  MAX_CUSTOM_WORDS,
  cn,
} from "../lib/utils";
import type { TextAtlasMode } from "../engine/languages";
import type { ImageBuildParams } from "../engine/imageAnalyzer";
import type { ColorStyle } from "../engine/LuminaScene";
import { SAMPLE_PRESETS } from "../engine/sampleImages";
import { Button, Input, SegmentedControl, SliderRow } from "./ui";
import { ScrollArea } from "./ScrollArea";

export interface StudioPanelProps {
  open: boolean;
  onClose: () => void;
  previewUrl: string;
  imageLabel: string;
  imageDimensions: { w: number; h: number } | null;
  activePresetId: string | null;
  onSelectPreset: (presetId: string) => void;
  onUploadFile: (file: File) => void;

  textMode: TextAtlasMode;
  onTextModeChange: (m: TextAtlasMode) => void;
  customText: string;
  onCustomTextChange: (val: string) => void;

  buildParams: ImageBuildParams;
  onBuildParamsChange: (next: ImageBuildParams) => void;

  colorFidelity: number;
  onColorFidelityChange: (v: number) => void;
  bloomStrength: number;
  onBloomStrengthChange: (v: number) => void;
  colorStyle: ColorStyle;
  onColorStyleChange: (style: ColorStyle) => void;

  isBuilding: boolean;
  translateStatus: string | null;
  isDirty: boolean;
  onApplyRebuild: () => Promise<void> | void;
}

const QUICK_PHRASES = ["I love you", "I miss you", "Forever yours", "Always here"];

export function StudioPanel({
  open,
  onClose,
  previewUrl,
  imageLabel,
  imageDimensions,
  activePresetId,
  onSelectPreset,
  onUploadFile,
  textMode,
  onTextModeChange,
  customText,
  onCustomTextChange,
  buildParams,
  onBuildParamsChange,
  colorFidelity,
  onColorFidelityChange,
  bloomStrength,
  onBloomStrengthChange,
  colorStyle,
  onColorStyleChange,
  isBuilding,
  translateStatus,
  isDirty,
  onApplyRebuild,
}: StudioPanelProps) {
  const fileRef = React.useRef<HTMLInputElement>(null);
  const wordCount = countWords(customText);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = "";
  };

  const handleTextInput = (val: string) => {
    const clamped = clampPhraseInput(val);
    onCustomTextChange(clamped);
  };

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="fixed inset-0 z-20 bg-black/40 dark:bg-black/55 backdrop-blur-[2px] md:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="fixed inset-x-0 bottom-0 z-30 max-h-[80dvh] flex flex-col rounded-t-2xl border-t border-x border-zinc-200 dark:border-white/12 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl shadow-2xl overflow-hidden md:inset-x-auto md:left-4 md:top-16 md:bottom-4 md:w-[340px] md:max-h-none md:rounded-xl md:border">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2 pb-0.5 md:hidden">
          <span className="h-1 w-9 rounded-full bg-zinc-300 dark:bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 md:py-3 border-b border-zinc-200 dark:border-white/10">
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={SlidersHorizontalIcon}
              size={15}
              strokeWidth={1.6}
              className="text-zinc-600 dark:text-zinc-300"
            />
            <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
              Studio Controls
            </span>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close studio">
            <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={1.6} />
          </Button>
        </div>

        {/* Scrollable Body (shadcn ScrollArea) */}
        <ScrollArea className="flex-1 min-h-0">
          <div className="px-4 py-4 space-y-5">
            {/* 1. Image Source */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  <HugeiconsIcon
                    icon={Image01Icon}
                    size={14}
                    strokeWidth={1.6}
                    className="text-zinc-500 dark:text-zinc-400"
                  />
                  Source Image
                </label>
                {imageDimensions && (
                  <span className="text-[11px] font-normal tabular-nums text-zinc-500">
                    {imageDimensions.w} × {imageDimensions.h}
                  </span>
                )}
              </div>

              <input
                ref={fileRef}
                type="file"
                accept="image/*,.heic,.heif,.HEIC,.HEIF,.avif"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="group w-full flex items-center gap-3 rounded-lg border border-dashed border-zinc-300 dark:border-white/15 bg-zinc-50 dark:bg-zinc-900/50 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:border-zinc-400 dark:hover:border-white/30 p-2.5 text-left transition-colors cursor-pointer"
              >
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-zinc-200 dark:border-white/10 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={imageLabel}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <HugeiconsIcon
                      icon={Image01Icon}
                      size={18}
                      strokeWidth={1.5}
                      className="text-zinc-400 dark:text-zinc-500"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white">
                    <HugeiconsIcon icon={Upload02Icon} size={13} strokeWidth={1.6} />
                    <span className="truncate">{imageLabel || "Choose an image"}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-normal text-zinc-500">
                    Click or drop PNG, JPG, WebP, HEIC
                  </p>
                </div>
              </button>

              {SAMPLE_PRESETS.length > 0 && (
                <div
                  className={cn(
                    "grid gap-1.5",
                    SAMPLE_PRESETS.length > 1 ? "grid-cols-2" : "grid-cols-1"
                  )}
                >
                  {SAMPLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer",
                        activePresetId === preset.id
                          ? "border-zinc-400 bg-zinc-100 text-zinc-900 dark:border-white/30 dark:bg-white/10 dark:text-zinc-100"
                          : "border-zinc-200 bg-zinc-50/70 text-zinc-600 hover:text-zinc-900 hover:border-zinc-300 dark:border-white/8 dark:bg-zinc-900/40 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:border-white/15"
                      )}
                    >
                      <div className="text-[11.5px] font-medium truncate">
                        {preset.label}
                      </div>
                      <div className="text-[10px] font-normal text-zinc-500 truncate">
                        {preset.subtitle}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <div className="h-px bg-zinc-200 dark:bg-white/8" />

            {/* 2. Text & 117 Languages */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  <HugeiconsIcon
                    icon={TextFontIcon}
                    size={14}
                    strokeWidth={1.6}
                    className="text-zinc-500 dark:text-zinc-400"
                  />
                  Text Content
                </label>
                <span
                  className={cn(
                    "text-[11px] font-normal tabular-nums",
                    wordCount >= MAX_CUSTOM_WORDS
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-zinc-500"
                  )}
                >
                  {wordCount}/{MAX_CUSTOM_WORDS} words · {customText.length}/{MAX_CUSTOM_CHARS}
                </span>
              </div>

              <SegmentedControl<TextAtlasMode>
                value={textMode}
                onChange={onTextModeChange}
                options={[
                  { value: "hybrid", label: "117 Langs + Text" },
                  { value: "custom", label: "Text Only" },
                ]}
              />

              <Input
                value={customText}
                onChange={(e) => handleTextInput(e.target.value)}
                placeholder="Type any phrase (e.g. I miss you)…"
                maxLength={MAX_CUSTOM_CHARS}
              />

              <div className="flex flex-wrap gap-1.5">
                {QUICK_PHRASES.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => onCustomTextChange(phrase)}
                    className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[11px] font-normal text-zinc-700 hover:bg-zinc-200 hover:text-zinc-950 dark:border-white/10 dark:bg-zinc-900/60 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            </section>

            <div className="h-px bg-zinc-200 dark:bg-white/8" />

            {/* 3. Geometry & Exact Replica Tuning */}
            <section className="space-y-3">
              <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                Visual Style & 3D Structure
              </div>

              <SegmentedControl<ColorStyle>
                value={colorStyle}
                onChange={onColorStyleChange}
                options={[
                  { value: "true", label: "True Photo" },
                  { value: "rose", label: "Velvet Rose" },
                  { value: "ink", label: "Archival Ink" },
                ]}
              />

              <SliderRow
                label="3D Relief Depth"
                valueDisplay={buildParams.depthStrength.toFixed(2)}
                min={0.15}
                max={1.45}
                step={0.05}
                value={buildParams.depthStrength}
                onChange={(v) =>
                  onBuildParamsChange({ ...buildParams, depthStrength: v })
                }
              />

              <SliderRow
                label="Word Density"
                valueDisplay={buildParams.density.toLocaleString("en-US")}
                min={18000}
                max={48000}
                step={2000}
                value={buildParams.density}
                onChange={(v) =>
                  onBuildParamsChange({ ...buildParams, density: v })
                }
              />

              <SliderRow
                label="Contour Edge Trace"
                valueDisplay={`${Math.round(buildParams.edgeStrength * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={buildParams.edgeStrength}
                onChange={(v) =>
                  onBuildParamsChange({ ...buildParams, edgeStrength: v })
                }
              />

              <SliderRow
                label="Text Scale"
                valueDisplay={`${buildParams.textScale.toFixed(2)}×`}
                min={0.7}
                max={1.45}
                step={0.05}
                value={buildParams.textScale}
                onChange={(v) =>
                  onBuildParamsChange({ ...buildParams, textScale: v })
                }
              />

              <SliderRow
                label="Border Crop Trim"
                valueDisplay={`${Math.round(buildParams.borderTrim * 100)}%`}
                min={0}
                max={0.14}
                step={0.01}
                value={buildParams.borderTrim}
                onChange={(v) =>
                  onBuildParamsChange({ ...buildParams, borderTrim: v })
                }
              />

              <div className="h-px bg-zinc-200 dark:bg-white/8 my-1" />

              <SliderRow
                label="Exact Image Color Fidelity"
                valueDisplay={`${Math.round(colorFidelity * 100)}%`}
                min={0.35}
                max={1.0}
                step={0.01}
                value={colorFidelity}
                onChange={onColorFidelityChange}
              />

              <SliderRow
                label="Highlight Bloom"
                valueDisplay={bloomStrength.toFixed(2)}
                min={0}
                max={0.45}
                step={0.02}
                value={bloomStrength}
                onChange={onBloomStrengthChange}
              />
            </section>
          </div>
        </ScrollArea>

        {/* Footer Apply */}
        <div className="p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-zinc-200 dark:border-white/10 bg-white/95 dark:bg-zinc-950/95">
          <Button
            variant="default"
            size="md"
            onClick={async () => {
              await onApplyRebuild();
              onClose();
            }}
            disabled={isBuilding}
            className="w-full h-10 md:h-9"
          >
            <HugeiconsIcon icon={SparklesIcon} size={14} strokeWidth={1.6} />
            {translateStatus
              ? `Translating (${translateStatus})…`
              : isBuilding
                ? "Sculpting 3D Text…"
                : isDirty
                  ? "Rebuild 3D Structure"
                  : "Replay Animation"}
          </Button>
        </div>
      </aside>
    </>
  );
}
