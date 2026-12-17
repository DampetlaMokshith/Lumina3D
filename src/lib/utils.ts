import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const MAX_CUSTOM_WORDS = 5;
export const MAX_CUSTOM_CHARS = 44;

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Enforces the studio word & character limit while preserving natural typing.
 */
export function clampPhraseInput(raw: string): string {
  const clippedChars = raw.slice(0, MAX_CUSTOM_CHARS);
  const words = clippedChars.trimStart().split(/\s+/);
  if (words.length <= MAX_CUSTOM_WORDS) return clippedChars;

  // Keep up to MAX_CUSTOM_WORDS words preserving original spacing between them
  let seen = 0;
  let inWord = false;
  for (let i = 0; i < clippedChars.length; i++) {
    const isSpace = /\s/.test(clippedChars[i]);
    if (!isSpace && !inWord) {
      seen++;
      inWord = true;
      if (seen > MAX_CUSTOM_WORDS) {
        return clippedChars.slice(0, i).trimEnd();
      }
    } else if (isSpace) {
      inWord = false;
    }
  }
  return clippedChars;
}

export function foldText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
