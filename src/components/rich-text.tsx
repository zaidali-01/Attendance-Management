"use client";

import { Bold, Italic, List, ListOrdered, Underline } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { COMMENT_MAX, richToText, sanitizeRich } from "@/lib/rich-text";

const TOOLS = [
  { cmd: "bold", icon: Bold, label: "Bold (Ctrl+B)" },
  { cmd: "italic", icon: Italic, label: "Italic (Ctrl+I)" },
  { cmd: "underline", icon: Underline, label: "Underline (Ctrl+U)" },
  { cmd: "insertUnorderedList", icon: List, label: "Bullet list" },
  { cmd: "insertOrderedList", icon: ListOrdered, label: "Numbered list" },
] as const;

/**
 * A comment box with formatting: bold, italic, underline, bullet and numbered lists. The value is
 * cleaned HTML (see lib/rich-text.ts); an empty box gives "".
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder,
  label,
  size = "md",
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  /** Accessible name of the box. */
  label: string;
  size?: "sm" | "md";
}) {
  const box = useRef<HTMLDivElement>(null);
  // The last value this editor produced, so outside changes (another student, a reload) are shown
  // without resetting the caret while typing.
  const last = useRef<string | null>(null);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [focused, setFocused] = useState(false);
  const length = richToText(value).length;

  useEffect(() => {
    const el = box.current;
    if (!el || value === last.current) return;
    el.innerHTML = sanitizeRich(value);
    last.current = value;
  }, [value]);

  const refreshTools = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const t of TOOLS) {
      try {
        next[t.cmd] = document.queryCommandState(t.cmd);
      } catch {
        next[t.cmd] = false;
      }
    }
    setActive(next);
  }, []);

  useEffect(() => {
    if (!focused) return;
    document.addEventListener("selectionchange", refreshTools);
    return () => document.removeEventListener("selectionchange", refreshTools);
  }, [focused, refreshTools]);

  const emit = () => {
    const el = box.current;
    if (!el) return;
    const text = richToText(sanitizeRich(el.innerHTML));
    const html = text.trim() ? sanitizeRich(el.innerHTML) : "";
    last.current = html;
    onChange(html);
  };

  const run = (cmd: string) => {
    box.current?.focus();
    document.execCommand(cmd);
    emit();
    refreshTools();
  };

  const empty = !richToText(value).trim();
  const minH = size === "sm" ? "min-h-[2.5rem]" : "min-h-[4.5rem]";

  return (
    <div
      className={`rounded-xl border bg-white shadow-xs transition ${
        focused ? "border-emerald-500 ring-3 ring-emerald-500/20" : "border-emerald-900/15"
      }`}
    >
      <div className="flex items-center gap-0.5 border-b border-emerald-900/10 px-1.5 py-1" role="toolbar" aria-label={`Formatting for ${label}`}>
        {TOOLS.map(({ cmd, icon: Icon, label: title }) => (
          <button
            key={cmd}
            type="button"
            title={title}
            aria-label={title}
            aria-pressed={!!active[cmd]}
            // Keep the text selection: act on mouse down, before the box loses focus.
            onMouseDown={(e) => {
              e.preventDefault();
              run(cmd);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                run(cmd);
              }
            }}
            className={`rounded-md p-1.5 transition-colors ${
              active[cmd] && focused ? "bg-emerald-100 text-emerald-900" : "text-emerald-900/55 hover:bg-emerald-50 hover:text-emerald-900"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        ))}
        {length > COMMENT_MAX * 0.8 && (
          <span className={`ml-auto pr-1 text-[11px] tabular-nums ${length > COMMENT_MAX ? "font-semibold text-red-600" : "text-emerald-900/45"}`}>
            {length}/{COMMENT_MAX}
          </span>
        )}
      </div>
      <div className="relative">
        {empty && placeholder && (
          <div className="pointer-events-none absolute inset-x-3 top-2 truncate text-sm text-emerald-900/35" aria-hidden="true">
            {placeholder}
          </div>
        )}
        <div
          ref={box}
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          contentEditable
          suppressContentEditableWarning
          className={`rich-text ${minH} max-h-60 overflow-y-auto px-3 py-2 text-sm text-emerald-950 outline-none`}
          onInput={emit}
          onFocus={() => {
            setFocused(true);
            refreshTools();
          }}
          onBlur={() => setFocused(false)}
          onPaste={(e) => {
            // Paste as plain text so no outside styles come along.
            e.preventDefault();
            document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
          }}
        />
      </div>
    </div>
  );
}

/** Shows a formatted comment. */
export function RichText({ html, className = "" }: { html: string | null | undefined; className?: string }) {
  return <div className={`rich-text ${className}`} dangerouslySetInnerHTML={{ __html: sanitizeRich(html) }} />;
}
