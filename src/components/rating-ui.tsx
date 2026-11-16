"use client";

import { RATING_COLOR, RATING_LABEL, RATINGS, type Rating } from "@/lib/academics";

/** One emoji face, drawn like the academy's rating chart (red Very Bad … green Excellent). */
export function Face({ rating, size = 28, dim = false }: { rating: Rating; size?: number; dim?: boolean }) {
  const mouth: Record<Rating, React.ReactNode> = {
    1: <path d="M15 33 a9 8 0 0 1 18 0 v1.5 h-18 z" fill="#3b3b3b" />,
    2: <path d="M16.5 33.5 q7.5 -6.5 15 0" stroke="#3b3b3b" strokeWidth="2.6" fill="none" strokeLinecap="round" />,
    3: <path d="M17 31.5 h14" stroke="#3b3b3b" strokeWidth="2.6" strokeLinecap="round" />,
    4: <path d="M16.5 29 q7.5 7 15 0" stroke="#3b3b3b" strokeWidth="2.6" fill="none" strokeLinecap="round" />,
    5: <path d="M15.5 27.5 h17 a8.5 8.5 0 0 1 -17 0 z" fill="#3b3b3b" />,
  };
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-label={RATING_LABEL[rating]} role="img" style={dim ? { opacity: 0.22, filter: "grayscale(1)" } : undefined}>
      <circle cx="24" cy="24" r="22" fill={RATING_COLOR[rating]} />
      <circle cx="17" cy="18.5" r="2.8" fill="#3b3b3b" />
      <circle cx="31" cy="18.5" r="2.8" fill="#3b3b3b" />
      {mouth[rating]}
    </svg>
  );
}

/** The five faces in a row with the chosen one highlighted (read-only, used on reports). */
export function RatingScale({ value, size = 26, labels = true }: { value: Rating | null; size?: number; labels?: boolean | "selected" }) {
  if (labels === "selected") {
    // Compact (reports): the five faces in one row, with the chosen rating written next to them.
    return (
      <div className="inline-flex items-center gap-1">
        {RATINGS.map((r) => (
          <span key={r} className={`rounded-full ${value === r ? "ring-2 ring-offset-1" : ""}`} style={value === r ? { ["--tw-ring-color" as string]: RATING_COLOR[r] } : undefined}>
            <Face rating={r} size={value === r ? size + 4 : size} dim={value !== r} />
          </span>
        ))}
        <span className={`ml-1.5 text-[12px] font-semibold ${value ? "text-emerald-950" : "text-emerald-900/35"}`}>{value ? RATING_LABEL[value] : "Not rated"}</span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-end gap-1.5">
      {RATINGS.map((r) => (
        <div key={r} className="flex flex-col items-center">
          <span className={`rounded-full ${value === r ? "ring-2 ring-offset-1" : ""}`} style={value === r ? { ["--tw-ring-color" as string]: RATING_COLOR[r] } : undefined}>
            {/* Read-only: when nothing is rated yet every face is greyed out, so it can't be mistaken for a rating. */}
            <Face rating={r} size={value === r ? size + 6 : size} dim={value !== r} />
          </span>
          {labels && (
            <span className={`mt-0.5 text-[9px] leading-tight whitespace-nowrap ${value === r ? "font-bold text-emerald-950" : "text-emerald-900/40"}`}>{RATING_LABEL[r]}</span>
          )}
        </div>
      ))}
    </div>
  );
}

/** Pick a rating by clicking a face. Clicking the chosen face again clears it. */
export function RatingPicker({ value, onChange, size = 30 }: { value: Rating | null; onChange: (r: Rating | null) => void; size?: number }) {
  return (
    <div className="inline-flex items-center gap-1" role="radiogroup">
      {RATINGS.map((r) => {
        const on = value === r;
        return (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={on}
            title={RATING_LABEL[r]}
            onClick={() => onChange(on ? null : r)}
            className={`rounded-full p-0.5 transition ${on ? "scale-110 ring-2 ring-offset-1" : "hover:scale-110"}`}
            style={on ? { ["--tw-ring-color" as string]: RATING_COLOR[r] } : undefined}
          >
            <Face rating={r} size={size} dim={value !== null && !on} />
          </button>
        );
      })}
    </div>
  );
}

/** A face with its label, e.g. in summaries. */
export function RatingBadge({ value, size = 20 }: { value: Rating | null; size?: number }) {
  if (!value) return <span className="text-xs text-emerald-900/40">Not rated</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
      <Face rating={value} size={size} /> {RATING_LABEL[value]}
    </span>
  );
}
