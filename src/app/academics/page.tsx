"use client";

import { ClipboardCheck, FileText, NotebookPen, UsersRound } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ProgressTab } from "@/components/academics/progress-tab";
import { ReportsTab } from "@/components/academics/reports-tab";
import { SubjectsTab } from "@/components/academics/subjects-tab";
import { TestsTab } from "@/components/academics/tests-tab";
import { Loading, MonthPicker, PageHeader, Segmented } from "@/components/ui";
import { currentMonth, parseMonthKey } from "@/lib/format";
import { CLASSES, type ClassName } from "@/lib/types";

type Tab = "progress" | "tests" | "reports" | "subjects";

export default function AcademicsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AcademicsView />
    </Suspense>
  );
}

function AcademicsView() {
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const t = params.get("tab");
    return t === "tests" || t === "reports" || t === "subjects" ? t : "progress";
  });
  const [cls, setCls] = useState<ClassName>(() => {
    const c = params.get("class");
    return (CLASSES as readonly string[]).includes(c ?? "") ? (c as ClassName) : "9";
  });
  const [{ year, month }, setMonth] = useState(() => parseMonthKey(params.get("month")) ?? currentMonth());
  const [focusStudent, setFocusStudent] = useState<number | null>(null);

  return (
    <div>
      <PageHeader title="Academics" description="Subject teachers, monthly performance, tests and the monthly report — class by class. Teachers fill in their own subjects from the Employee Attendance Portal." />

      <div className="card mb-5 space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              {
                value: "progress",
                label: (
                  <span className="flex items-center gap-1.5">
                    <NotebookPen className="h-4 w-4" /> Monthly progress
                  </span>
                ),
              },
              {
                value: "tests",
                label: (
                  <span className="flex items-center gap-1.5">
                    <ClipboardCheck className="h-4 w-4" /> Tests
                  </span>
                ),
              },
              {
                value: "reports",
                label: (
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-4 w-4" /> Reports
                  </span>
                ),
              },
              {
                value: "subjects",
                label: (
                  <span className="flex items-center gap-1.5">
                    <UsersRound className="h-4 w-4" /> Subjects &amp; teachers
                  </span>
                ),
              },
            ]}
          />
          {tab !== "subjects" && <MonthPicker year={year} month={month} onChange={(y, m) => setMonth({ year: y, month: m })} />}
        </div>
        <Segmented size="sm" value={cls} onChange={setCls} options={CLASSES.map((c) => ({ value: c, label: c === "other" ? "Other" : `Class ${c}` }))} />
      </div>

      {tab === "progress" && <ProgressTab key={`${cls}-${year}-${month}-${focusStudent}`} cls={cls} year={year} month={month} initialStudentId={focusStudent} />}
      {tab === "tests" && <TestsTab key={`${cls}-${year}-${month}`} cls={cls} year={year} month={month} />}
      {tab === "reports" && (
        <ReportsTab
          key={`${cls}-${year}-${month}`}
          cls={cls}
          year={year}
          month={month}
          onEdit={(id) => {
            setFocusStudent(id);
            setTab("progress");
          }}
        />
      )}
      {tab === "subjects" && <SubjectsTab key={cls} cls={cls} />}
    </div>
  );
}
