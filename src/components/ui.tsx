import * as React from "react";
import { cn } from "../lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "secondary" | "ghost";
  size?: "sm" | "md" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "secondary", size = "sm", ...props }, ref) => {
    const variants = {
      default:
        "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white border border-transparent",
      secondary:
        "bg-white/85 text-zinc-800 hover:bg-white hover:text-zinc-950 border border-zinc-200 dark:bg-zinc-950/75 dark:text-zinc-200 dark:hover:bg-zinc-900/90 dark:hover:text-white dark:border-white/10 backdrop-blur-md",
      ghost:
        "bg-transparent text-zinc-600 hover:text-zinc-950 hover:bg-zinc-900/5 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-white/5 border border-transparent",
    };
    const sizes = {
      sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
      md: "h-9 px-3.5 text-[13px] gap-2 rounded-lg",
      icon: "h-8 w-8 rounded-lg justify-center",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 dark:focus-visible:ring-white/40 disabled:opacity-45 disabled:pointer-events-none cursor-pointer select-none",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-9 w-full rounded-lg border border-zinc-200 bg-white/90 px-3 text-[13px] font-normal text-zinc-900 placeholder:text-zinc-400 dark:border-white/10 dark:bg-zinc-950/80 dark:text-zinc-100 dark:placeholder:text-zinc-500 backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:border-zinc-400 dark:focus-visible:border-white/30 focus-visible:ring-1 focus-visible:ring-zinc-400/30 dark:focus-visible:ring-white/20",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export interface SliderRowProps {
  label: string;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

export function SliderRow({
  label,
  valueDisplay,
  min,
  max,
  step,
  value,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-normal text-zinc-600 dark:text-zinc-400">{label}</span>
        <span className="font-medium tabular-nums text-zinc-900 dark:text-zinc-200">
          {valueDisplay}
        </span>
      </div>
      <input
        type="range"
        className="studio-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid grid-flow-col auto-cols-fr gap-1 rounded-lg border border-zinc-200 bg-zinc-100/90 dark:border-white/10 dark:bg-zinc-950/90 p-1">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "h-7 rounded-md px-2 text-xs font-medium transition-colors cursor-pointer",
              active
                ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function Tooltip({
  label,
  align = "center",
  children,
}: {
  label: string;
  align?: "center" | "end";
  children: React.ReactNode;
}) {
  return (
    <div className="relative inline-flex group/tip">
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute top-full mt-2 z-50 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium shadow-lg opacity-0 scale-95 transition-all duration-150 group-hover/tip:opacity-100 group-hover/tip:scale-100 hidden sm:block",
          "bg-zinc-900 text-zinc-50 border border-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-200",
          align === "end" ? "right-0" : "left-1/2 -translate-x-1/2"
        )}
      >
        {label}
      </span>
    </div>
  );
}
