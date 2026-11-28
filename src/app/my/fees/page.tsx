"use client";

import { ChevronLeft, ChevronRight, ImageDown, Printer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FeeMonths } from "@/components/fee-months";
import { useToast } from "@/components/toast";
import { Alert, Loading, Modal, PageHeader, Spinner } from "@/components/ui";
import { useUser } from "@/components/user-context";
import { ChallanPage, COPY_WIDTH, FitToWidth, VoucherCopy } from "@/components/voucher";
import { api, errorMessage } from "@/lib/client";
import { monthFee } from "@/lib/fees";
import { currentMonth, dueDate, MONTHS, money, todayYmd } from "@/lib/format";
import { isChallanLive, type Settings, type StudentDetail } from "@/lib/types";

/** A student's own fees for the year, with their challan for any month they still owe. */
export default function MyFeesPage() {
  const toast = useToast();
  const { user } = useUser();
  const [now] = useState(currentMonth);
  const [today] = useState(todayYmd);
  const [year, setYear] = useState(now.year);
  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [challanMonth, setChallanMonth] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const copyRef = useRef<HTMLDivElement>(null);
  const id = user?.studentId;

  useEffect(() => {
    if (!id) return;
    Promise.all([api<StudentDetail>(`/api/students/${id}`), api<Settings>("/api/settings")]).then(
      ([s, st]) => {
        setStudent(s);
        setSettings(st);
        // ?challan=2026-12 (from the home page) opens that month's challan straight away, once it is released.
        const m = /^(\d{4})-(\d{2})$/.exec(new URLSearchParams(window.location.search).get("challan") ?? "");
        if (m && isChallanLive(st, Number(m[1]), Number(m[2]), currentMonth())) {
          setYear(Number(m[1]));
          setChallanMonth(Number(m[2]));
        }
      },
      (e) => setError(errorMessage(e)),
    );
  }, [id]);

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!student || !settings) return <Loading />;

  const owed = Array.from({ length: 12 }, (_, i) => monthFee(student, student.payments.find((p) => p.year === year && p.month === i + 1) ?? null, year, i + 1));
  const pendingTotal = owed.reduce((a, f, i) => a + (year * 12 + i + 1 <= now.year * 12 + now.month ? f.pending : 0), 0);

  async function downloadImage() {
    if (!copyRef.current || challanMonth == null) return;
    setExporting(true);
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(copyRef.current, { pixelRatio: 3, backgroundColor: "#ffffff" });
      const a = document.createElement("a");
      a.href = url;
      a.download = `Fee-Challan_${MONTHS[challanMonth - 1]}-${year}.png`;
      a.click();
    } catch (e) {
      toast("error", `Could not create the image: ${errorMessage(e)}`);
    } finally {
      setExporting(false);
    }
  }

  const voucher =
    challanMonth == null
      ? null
      : {
          name: student.name,
          rollNo: student.roll_no,
          className: student.class_name,
          year,
          month: challanMonth,
          issueDate: today,
          dueDate: dueDate(year, challanMonth, settings.dueDay),
        };

  return (
    <div>
      {/* What gets printed: just the challan (the page and dialog are hidden on paper). */}
      {voucher && (
        <div className="hidden print:block">
          <ChallanPage items={[voucher]} perPage={1} settings={settings} />
        </div>
      )}
      <div className="no-print">
        <PageHeader title="My Fees" description="Your monthly fee for the year. Get your challan for any month that is still due." />

        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-emerald-900/65">
              {pendingTotal > 0 ? (
                <>
                  <b className="text-orange-700">{money(pendingTotal)}</b> still due in {year}.
                </>
              ) : (
                <>Nothing due in {year} so far. Thank you!</>
              )}
            </p>
            <div className="inline-flex items-center gap-1 rounded-xl border border-emerald-900/15 bg-white p-1">
              <button className="rounded-lg p-1.5 text-emerald-800 hover:bg-emerald-50" onClick={() => setYear((y) => y - 1)} aria-label="Previous year">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 text-sm font-semibold text-emerald-950 tabular-nums">{year}</span>
              <button className="rounded-lg p-1.5 text-emerald-800 hover:bg-emerald-50" onClick={() => setYear((y) => y + 1)} aria-label="Next year">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mt-4">
            <FeeMonths student={student} payments={student.payments} year={year} settings={settings} today={today} now={now} onChallan={setChallanMonth} challanLive={(m) => isChallanLive(settings, year, m, now)} />
          </div>
        </section>

        <Modal
          open={challanMonth !== null}
          title={challanMonth ? `Fee challan — ${MONTHS[challanMonth - 1]} ${year}` : ""}
          onClose={() => setChallanMonth(null)}
        >
          {voucher && (
            <div>
              <div className="rounded-xl bg-slate-100 p-3">
                <div className="mx-auto" style={{ maxWidth: COPY_WIDTH }}>
                  <FitToWidth width={COPY_WIDTH}>
                    <VoucherCopy ref={copyRef} settings={settings} data={voucher} />
                  </FitToWidth>
                </div>
              </div>
              <p className="mt-3 text-xs text-emerald-900/55">Pay online with the QR code on the challan and share the screenshot on WhatsApp.</p>
              {/* Kept in view at the bottom of the dialog, however tall the challan is. */}
              <div className="sticky bottom-0 -mx-5 -mb-5 mt-3 flex justify-end gap-2 border-t border-emerald-900/10 bg-white px-5 py-3">
                <button className="btn-secondary flex-1 sm:flex-none" onClick={downloadImage} disabled={exporting}>
                  {exporting ? <Spinner className="h-4 w-4" /> : <ImageDown className="h-4 w-4" />} Download image
                </button>
                <button className="btn-primary flex-1 sm:flex-none" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print
                </button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}
