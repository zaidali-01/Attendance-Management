"use client";

import { ImageDown, Printer } from "lucide-react";
import { useRef, useState } from "react";
import type { MonthlyReport } from "@/lib/academics";
import { errorMessage } from "@/lib/client";
import { MONTHS, todayYmd } from "@/lib/format";
import { ReportSheet } from "./report-sheet";
import { useToast } from "./toast";
import { FitToWidth } from "./voucher";
import { Spinner, Toggle } from "./ui";

/** Toolbar (include tests, print, image) above one or more report sheets. */
export function ReportViewer({ reports, defaultTests = true, extra }: { reports: MonthlyReport[]; defaultTests?: boolean; extra?: React.ReactNode }) {
  const toast = useToast();
  const [includeTests, setIncludeTests] = useState(defaultTests);
  const [exporting, setExporting] = useState(false);
  const [today] = useState(todayYmd);
  const first = useRef<HTMLDivElement>(null);
  const hasTests = reports.some((r) => r.subjects.some((s) => s.tests.length > 0));

  async function downloadImage() {
    const r = reports[0];
    if (!first.current || !r) return;
    setExporting(true);
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(first.current, { pixelRatio: 2, backgroundColor: "#ffffff" });
      const a = document.createElement("a");
      a.href = url;
      a.download = `Report_${r.student.name.replace(/[^\w]+/g, "-")}_${MONTHS[r.month - 1]}-${r.year}.png`;
      a.click();
    } catch (e) {
      toast("error", `Could not create the image: ${errorMessage(e)}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      <div className="no-print card mb-5 flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-4">
          {extra}
          {hasTests && <Toggle checked={includeTests} onChange={setIncludeTests} label="Include test marks" />}
        </div>
        <div className="flex gap-2">
          <button className="btn-primary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print{reports.length > 1 ? ` all ${reports.length}` : ""}
          </button>
          {reports.length === 1 && (
            <button className="btn-secondary" disabled={exporting} onClick={downloadImage}>
              {exporting ? <Spinner className="h-4 w-4" /> : <ImageDown className="h-4 w-4" />} Image
            </button>
          )}
        </div>
      </div>
      <div className="space-y-8 print:space-y-0">
        {reports.map((r, i) => (
          <div key={r.student.id} className="report-page rounded-2xl bg-slate-100 p-2 sm:p-5 print:rounded-none print:bg-white print:p-0">
            {/* Shrinks the A4 sheet to fit phones; printing always uses the full size. */}
            <div className="mx-auto max-w-[794px] print:max-w-none">
              <FitToWidth width={794}>
                <ReportSheet ref={i === 0 ? first : undefined} report={r} includeTests={includeTests} issuedOn={today} />
              </FitToWidth>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
