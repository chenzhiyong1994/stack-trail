const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const MAX_STEM_LENGTH = 80;

export function safeDownloadStem(value: string, fallback = "stack-trail"): string {
  const sanitized = value
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .replace(/^[-. ]+|[-. ]+$/g, "")
    .trim();
  const limited = Array.from(sanitized).slice(0, MAX_STEM_LENGTH).join("").replace(/^[-. ]+|[-. ]+$/g, "");
  const usable = limited || fallback;
  return WINDOWS_RESERVED_NAME.test(usable) ? `_${usable}` : usable;
}

export function downloadTextFile(
  contents: string,
  filename: string,
  mimeType = "text/plain;charset=utf-8",
): void {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.hidden = true;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
