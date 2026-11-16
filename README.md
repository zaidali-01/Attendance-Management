# Al-Ismat Academy · Student Portal

Students, monthly fees, fee challans and weekly attendance for Al-Ismat Academy.
Next.js (App Router) + Postgres, deployed on Vercel. Same stack as the Employee Attendance Portal.

## Features
- **Roles**: Admin and Manager 1 (everything), Manager 2 (everything except Settings and users), Student (only their own data). All logins are created by an admin in Settings → Users (for a student: choose Student, pick the student, enter username and password) or from the student's profile → Login. Deleting a student deletes their login.
- **Students**: name, class (9, 10, 11, 12, Other), roll #, monthly fee, subjects and admission form.
- **Academics** (staff):
  - *Subjects & teachers*: pick the teacher of each subject of a class from the employees of the Employee Attendance Portal.
  - *Monthly progress*: by subject (the same sheet teachers use) or by student, with the coordinator's behaviour rating. Punctuality and regularity are worked out automatically from the attendance percentages.
  - *Tests*: tests per class and subject, with marks or Absent.
  - *Reports*: the monthly Student Performance Report (academics with teacher names, a separate tests section that can be switched off, punctuality & regularity, behaviour, the coordinator's signature and the letterhead at the bottom). One A4 page per student; print or save as an image.
- **Teachers** (in the Employee Attendance Portal → My Classes): each teacher adds tests and marks, and gives monthly ratings and comments for the subjects assigned to them. The Student Portal staff can still edit everything.
- **Student portal**: My Home, My Progress, My Attendance, My Fees.
- **Fees**: monthly view (collection progress, due fee, paid, pending, partly paid / adjusted payments) and Recent payments.
- **Challans**, **Attendance** (calendar marking, weekly view, reports).

## Connection with the Employee Attendance Portal
The two apps are separate (own databases) and need no key: the Student Portal reads the employee directory (names only) from `TEACHER_PORTAL_URL/api/link/employees`, and teachers are recognised by their own signed-in session in the Employee Attendance Portal, which the Student Portal checks with it. `TEACHER_PORTAL_URL` defaults to https://academy-teacher-attendance.vercel.app.

## Local setup
```bash
npm install
cp .env.example .env.local   # set DATABASE_URL
npm run dev
```
Tables are created automatically on first use. Students and attendance from the first (Prisma) version — the `"Student"` and `"WeeklyAttendance"` tables — are copied over once, keeping their ids; the old tables are left untouched.

The first login reuses `ADMIN_USERNAME` / `ADMIN_PASSWORD_HASH` from the first version, so the password stays the same; otherwise it is **admin / admin123** — change it under the user menu → Change password.

## Deploy
Push to GitHub; Vercel builds with `next build`. Only `DATABASE_URL` is required (`NEXTAUTH_*` are no longer used).
