import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  FileSpreadsheet,
  FileText,
  Info,
  Plus,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import { StudentDetailModal } from '../components/StudentDetailModal';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { db } from '../db/database';
import {
  STATUS_META,
  type AppSettings,
  type PageId,
  type SchoolClass,
  type Semester,
  type StudentRecapRow,
} from '../types';
import {
  formatDateFormal,
  formatDateLong,
  formatMonthLabel,
  getMonthsBetween,
  toLocalDateKey,
} from '../utils/date';
import { exportSemesterRecapToExcel } from '../utils/exportExcel';
import { exportSemesterRecapToPdf } from '../utils/exportPdf';
import { calculateSemesterRecap } from '../utils/recap';

type RecapTab = 'students' | 'daily';

export function RecapPage({
  activeClass,
  activeSemester,
  settings,
  onNavigate,
  onJumpToAttendanceDate,
}: {
  activeClass: SchoolClass | null;
  activeSemester: Semester | null;
  settings: AppSettings;
  onNavigate: (page: PageId) => void;
  onJumpToAttendanceDate: (date: string) => void;
}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<RecapTab>('students');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [selectedStudentRow, setSelectedStudentRow] = useState<StudentRecapRow | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    setMonthFilter('ALL');
  }, [activeSemester?.id]);

  const students = useLiveQuery(
    async () => {
      if (!activeClass) return [];
      return db.students.where('classId').equals(activeClass.id).toArray();
    },
    [activeClass?.id]
  );

  const records = useLiveQuery(
    async () => {
      if (!activeClass) return [];
      return db.attendance.where('classId').equals(activeClass.id).toArray();
    },
    [activeClass?.id]
  );

  const semesterMonths = useMemo(() => {
    if (!activeSemester) return [];
    return getMonthsBetween(activeSemester.startDate, activeSemester.endDate);
  }, [activeSemester]);

  const inactiveCount = useMemo(
    () => (students ?? []).filter((s) => !s.isActive).length,
    [students]
  );

  const scopedStudents = useMemo(() => {
    const all = students ?? [];
    if (showInactive) return all;
    return all.filter((s) => s.isActive);
  }, [students, showInactive]);

  const summary = useMemo(
    () =>
      calculateSemesterRecap({
        students: scopedStudents,
        records: records ?? [],
        semester: activeSemester,
        settings,
        monthFilter,
      }),
    [scopedStudents, records, activeSemester, settings, monthFilter]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return summary.rows;
    return summary.rows.filter(
      (row) =>
        row.student.name.toLowerCase().includes(q) ||
        row.student.studentNumber.toLowerCase().includes(q)
    );
  }, [summary.rows, searchQuery]);

  const showLateColumn = settings.enableLateStatus || summary.totals.terlambat > 0;

  const periodLabel = useMemo(() => {
    if (monthFilter !== 'ALL') {
      return formatMonthLabel(monthFilter);
    }
    return activeSemester?.name ?? 'Seluruh Semester';
  }, [monthFilter, activeSemester]);

  const handleExportExcel = async () => {
    if (!activeClass || !activeSemester || exportingExcel) return;
    setExportingExcel(true);
    try {
      await exportSemesterRecapToExcel({
        summary,
        schoolClass: activeClass,
        semester: activeSemester,
        settings,
        periodLabel,
      });
      showToast('File Excel berhasil diunduh.', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal mengunduh file Excel.',
        'error'
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeClass || !activeSemester || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportSemesterRecapToPdf({
        summary,
        schoolClass: activeClass,
        semester: activeSemester,
        settings,
        periodLabel,
      });
      showToast('File PDF siap cetak berhasil dibuat.', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal membuat file PDF.',
        'error'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (!activeClass) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="Belum Ada Kelas Aktif"
        description="Buat atau pilih kelas terlebih dahulu untuk melihat rekap kehadiran semester."
        action={
          <button type="button" onClick={() => onNavigate('students')} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>Kelola Kelas & Siswa</span>
          </button>
        }
      />
    );
  }

  if (students === undefined || records === undefined) {
    return (
      <div className="space-y-4">
        <div className="surface-card h-24 animate-pulse" />
        <div className="surface-card h-72 animate-pulse" />
      </div>
    );
  }

  if (students.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title={`Belum Ada Siswa di Kelas ${activeClass.name}`}
        description="Tambahkan daftar siswa terlebih dahulu agar rekap kehadiran semester dapat dihitung."
        action={
          <button type="button" onClick={() => onNavigate('students')} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>Tambah Siswa</span>
          </button>
        }
      />
    );
  }

  const idLabel = settings.studentIdLabel.trim() || 'No. Absen';
  const semesterPeriodDisplay =
    activeSemester && periodLabel.trim() && periodLabel.trim() !== activeSemester.name.trim()
      ? `${activeSemester.name} (${periodLabel.trim()})`
      : activeSemester?.name ?? periodLabel;
  const printDateLabel = formatDateFormal(toLocalDateKey());

  return (
    <div>
      <div className="no-print space-y-5">
      {/* Header & Export Bar */}
      <section className="surface-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-zinc-100">
              Rekap Semester • Kelas {activeClass.name}
            </h1>
            <p className="mt-0.5 text-xs text-stone-500 sm:text-sm dark:text-zinc-400">
              Periode: <span className="font-medium text-stone-700 dark:text-zinc-200">{periodLabel}</span>
              {' • '}
              <span className="tabular-nums">{summary.effectiveDays} hari efektif</span>
              {' • '}
              <span className="tabular-nums">Rata-rata hadir {summary.averageAttendanceRate}%</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!activeSemester || summary.rows.length === 0 || exportingExcel}
              className="btn-secondary"
            >
              <FileSpreadsheet className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>{exportingExcel ? 'Menyiapkan Excel...' : 'Unduh Excel'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!activeSemester || summary.rows.length === 0 || exportingPdf}
              className="btn-primary"
            >
              <FileText className="h-4 w-4" />
              <span>{exportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF Siap Cetak'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!activeSemester || summary.rows.length === 0}
              className="btn-secondary"
            >
              <Printer className="h-4 w-4 text-stone-700 dark:text-zinc-300" />
              <span>Cetak Langsung</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 grid gap-3 border-t border-stone-200/80 pt-4 sm:grid-cols-12 sm:items-center dark:border-zinc-800">
          <div className="sm:col-span-4">
            <label htmlFor="recap-period-select" className="sr-only">
              Pilih Periode Rekap
            </label>
            <select
              id="recap-period-select"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="input-field"
            >
              <option value="ALL">
                Seluruh Semester ({activeSemester?.name ?? 'Aktif'})
              </option>
              {semesterMonths.map((month) => (
                <option key={month.key} value={month.key}>
                  Bulan {month.label}
                </option>
              ))}
            </select>
          </div>

          <div className="relative sm:col-span-5">
            <label htmlFor="recap-search-student" className="sr-only">
              Cari Siswa
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-zinc-500" />
            <input
              id="recap-search-student"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Cari nama atau ${idLabel}...`}
              className="input-field pl-9"
            />
          </div>

          <div className="sm:col-span-3 sm:flex sm:justify-end">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700 select-none dark:text-zinc-300">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-teal-700 focus:ring-teal-600 dark:border-zinc-600 dark:bg-zinc-900"
              />
              <span>
                Tampilkan siswa nonaktif{inactiveCount > 0 ? ` (${inactiveCount})` : ''}
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* Quick Totals Strip */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Hadir (H)</div>
          <div className="mt-0.5 text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
            {summary.totals.hadir}
          </div>
        </div>
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Sakit (S)</div>
          <div className="mt-0.5 text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
            {summary.totals.sakit}
          </div>
        </div>
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Izin (I)</div>
          <div className="mt-0.5 text-lg font-semibold tabular-nums text-blue-700 dark:text-blue-400">
            {summary.totals.izin}
          </div>
        </div>
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Alfa (A)</div>
          <div className="mt-0.5 text-lg font-semibold tabular-nums text-red-700 dark:text-red-400">
            {summary.totals.alfa}
          </div>
        </div>
        <div className="surface-card col-span-2 px-4 py-3 sm:col-span-1">
          <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">
            Rata-rata Hadir
          </div>
          <div className="mt-0.5 text-lg font-semibold tabular-nums text-stone-900 dark:text-zinc-100">
            {summary.averageAttendanceRate}%
          </div>
        </div>
      </section>

      {/* Tabs Container */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 px-4 py-3 sm:px-5 dark:border-zinc-800">
          <div
            role="tablist"
            aria-label="Tampilan Rekap"
            className="inline-flex rounded-lg border border-stone-200 bg-stone-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'students'}
              onClick={() => setActiveTab('students')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'students'
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Ringkasan Siswa ({summary.rows.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'daily'}
              onClick={() => setActiveTab('daily')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'daily'
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Riwayat Harian ({summary.dailySummaries.length})</span>
            </button>
          </div>
        </div>

        {/* 1-line helper hint above student recap table */}
        {activeTab === 'students' && filteredRows.length > 0 && (
          <div className="flex items-center gap-2 border-b border-stone-200/80 bg-stone-50/70 px-4 py-2.5 text-xs text-stone-700 sm:px-5 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-300">
            <Info className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
            <p>
              Petunjuk: Ketuk/klik nama siswa pada tabel untuk melihat rincian tanggal Sakit, Izin,
              atau Alfa beserta catatannya.
            </p>
          </div>
        )}

        {/* Tab 1: Student Recap Table */}
        {activeTab === 'students' ? (
          filteredRows.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-stone-500 dark:text-zinc-400">
              {searchQuery.trim()
                ? `Tidak ada siswa yang cocok dengan "${searchQuery.trim()}".`
                : 'Belum ada siswa aktif untuk ditampilkan.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200/80 bg-stone-50/90 text-xs font-semibold text-stone-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
                    <th className="w-12 px-4 py-3 text-center">No</th>
                    <th className="w-28 px-3 py-3">{idLabel}</th>
                    <th className="px-3 py-3">Nama Siswa</th>
                    <th className="w-14 px-2 py-3 text-center">L/P</th>
                    <th className="w-14 px-2 py-3 text-center text-teal-700 dark:text-teal-400">
                      H
                    </th>
                    <th className="w-14 px-2 py-3 text-center text-amber-700 dark:text-amber-400">
                      S
                    </th>
                    <th className="w-14 px-2 py-3 text-center text-blue-700 dark:text-blue-400">
                      I
                    </th>
                    <th className="w-14 px-2 py-3 text-center text-red-700 dark:text-red-400">
                      A
                    </th>
                    {showLateColumn && (
                      <th className="w-14 px-2 py-3 text-center text-slate-600 dark:text-slate-300">
                        T
                      </th>
                    )}
                    <th className="w-24 px-4 py-3 text-right">% Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/70 dark:divide-zinc-800/80">
                  {filteredRows.map((row, idx) => (
                    <tr
                      key={row.student.id}
                      onClick={() => setSelectedStudentRow(row)}
                      className={`cursor-pointer transition-colors ${
                        row.isAlfaWarning
                          ? 'bg-red-50/55 hover:bg-red-50 dark:bg-red-950/20 dark:hover:bg-red-950/35'
                          : 'hover:bg-stone-50/90 dark:hover:bg-zinc-900/50'
                      }`}
                    >
                      <td className="px-4 py-3 text-center text-xs tabular-nums text-stone-500 dark:text-zinc-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3 text-xs tabular-nums text-stone-600 dark:text-zinc-300">
                        {row.student.studentNumber || '-'}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedStudentRow(row);
                            }}
                            className="text-left font-medium text-stone-900 hover:text-teal-700 hover:underline dark:text-zinc-100 dark:hover:text-teal-400"
                          >
                            {row.student.name}
                          </button>
                          {row.isAlfaWarning && (
                            <span
                              title={`Alfa mencapai ${row.alfa} hari`}
                              className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              Perhatian
                            </span>
                          )}
                          {!row.student.isActive && (
                            <span className="rounded border border-stone-200 bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                              Nonaktif
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-3 text-center text-xs text-stone-500 dark:text-zinc-400">
                        {row.student.gender || '-'}
                      </td>
                      <td className="px-2 py-3 text-center font-medium tabular-nums text-stone-800 dark:text-zinc-200">
                        {row.hadir}
                      </td>
                      <td className="px-2 py-3 text-center tabular-nums text-stone-700 dark:text-zinc-300">
                        {row.sakit}
                      </td>
                      <td className="px-2 py-3 text-center tabular-nums text-stone-700 dark:text-zinc-300">
                        {row.izin}
                      </td>
                      <td
                        className={`px-2 py-3 text-center tabular-nums ${
                          row.alfa > 0
                            ? 'font-semibold text-red-700 dark:text-red-400'
                            : 'text-stone-500 dark:text-zinc-400'
                        }`}
                      >
                        {row.alfa}
                      </td>
                      {showLateColumn && (
                        <td className="px-2 py-3 text-center tabular-nums text-stone-700 dark:text-zinc-300">
                          {row.terlambat}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-stone-900 dark:text-zinc-100">
                        {row.recordedDays > 0 ? `${row.attendanceRate}%` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-stone-200 bg-stone-50/90 text-xs font-semibold text-stone-900 dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-100">
                    <td colSpan={4} className="px-4 py-3">
                      Total / Rata-rata Kelas
                      {searchQuery.trim() ? ' (Seluruh periode terpilih)' : ''}
                    </td>
                    <td className="px-2 py-3 text-center tabular-nums text-teal-700 dark:text-teal-400">
                      {summary.totals.hadir}
                    </td>
                    <td className="px-2 py-3 text-center tabular-nums text-amber-700 dark:text-amber-400">
                      {summary.totals.sakit}
                    </td>
                    <td className="px-2 py-3 text-center tabular-nums text-blue-700 dark:text-blue-400">
                      {summary.totals.izin}
                    </td>
                    <td className="px-2 py-3 text-center tabular-nums text-red-700 dark:text-red-400">
                      {summary.totals.alfa}
                    </td>
                    {showLateColumn && (
                      <td className="px-2 py-3 text-center tabular-nums text-slate-700 dark:text-slate-300">
                        {summary.totals.terlambat}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right tabular-nums">
                      {summary.averageAttendanceRate}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )
        ) : /* Tab 2: Daily History */
        summary.dailySummaries.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Calendar className="mb-2.5 h-7 w-7 text-stone-400 dark:text-zinc-600" />
            <p className="text-sm font-medium text-stone-800 dark:text-zinc-200">
              Belum ada riwayat absensi pada periode ini
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              Mulai catat presensi harian agar riwayat muncul di sini.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="btn-primary mt-4"
            >
              Ke Halaman Absen Harian
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-stone-200/80 dark:divide-zinc-800">
            {summary.dailySummaries.map((day) => (
              <li
                key={day.date}
                className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-stone-50/80 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-zinc-900/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 shrink-0 text-stone-400 dark:text-zinc-500" />
                    <span className="font-medium text-stone-900 dark:text-zinc-100">
                      {formatDateLong(day.date)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                    <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.H.badgeClass}`}>
                      H {day.hadir}
                    </span>
                    <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.S.badgeClass}`}>
                      S {day.sakit}
                    </span>
                    <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.I.badgeClass}`}>
                      I {day.izin}
                    </span>
                    <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.A.badgeClass}`}>
                      A {day.alfa}
                    </span>
                    {(showLateColumn || day.terlambat > 0) && (
                      <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.T.badgeClass}`}>
                        T {day.terlambat}
                      </span>
                    )}
                    <span className="ml-1 text-stone-500 dark:text-zinc-400">
                      ({day.total} tercatat)
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end">
                  <button
                    type="button"
                    onClick={() => onJumpToAttendanceDate(day.date)}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Buka / Ubah
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <StudentDetailModal
        row={selectedStudentRow}
        schoolClass={activeClass}
        settings={settings}
        semesterName={periodLabel}
        onClose={() => setSelectedStudentRow(null)}
        onJumpToDate={onJumpToAttendanceDate}
      />
      </div>

      {/* Tampilan Cetak Langsung A4 Formal */}
      <div className="print-only bg-white text-slate-900">
        {/* Kop Sekolah */}
        <header className="text-center">
          <h1 className="text-lg font-bold uppercase tracking-wide text-slate-900">
            {settings.schoolName.trim() || 'PresensiKu'}
          </h1>
          {settings.schoolSubtitle.trim() && (
            <p className="mt-0.5 whitespace-pre-line text-xs text-slate-600">
              {settings.schoolSubtitle.trim()}
            </p>
          )}
          <div className="mt-2.5 border-b-[2.5px] border-slate-900 pb-[2px]">
            <div className="border-b border-slate-900" />
          </div>
        </header>

        {/* Judul */}
        <h2 className="mt-4 text-center text-sm font-bold tracking-wide text-slate-900">
          REKAPITULASI PRESENSI SISWA
        </h2>

        {/* Informasi Kelas & Periode */}
        <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-1 text-xs">
          <div className="space-y-1">
            <div className="grid grid-cols-[110px_10px_1fr]">
              <span className="font-semibold text-slate-700">Kelas</span>
              <span>:</span>
              <span className="text-slate-900">{activeClass.name}</span>
            </div>
            <div className="grid grid-cols-[110px_10px_1fr]">
              <span className="font-semibold text-slate-700">Semester / Periode</span>
              <span>:</span>
              <span className="text-slate-900">{semesterPeriodDisplay}</span>
            </div>
            <div className="grid grid-cols-[110px_10px_1fr]">
              <span className="font-semibold text-slate-700">Wali Kelas</span>
              <span>:</span>
              <span className="text-slate-900">
                {activeClass.homeroomTeacher.trim() || '-'}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="grid grid-cols-[110px_10px_1fr]">
              <span className="font-semibold text-slate-700">Tahun Ajaran</span>
              <span>:</span>
              <span className="tabular-nums text-slate-900">
                {activeSemester?.academicYear || activeClass.academicYear || '-'}
              </span>
            </div>
            <div className="grid grid-cols-[110px_10px_1fr]">
              <span className="font-semibold text-slate-700">Hari Efektif</span>
              <span>:</span>
              <span className="tabular-nums text-slate-900">{summary.effectiveDays} hari</span>
            </div>
            <div className="grid grid-cols-[110px_10px_1fr]">
              <span className="font-semibold text-slate-700">Jumlah Siswa</span>
              <span>:</span>
              <span className="tabular-nums text-slate-900">{summary.rows.length} siswa</span>
            </div>
          </div>
        </div>

        {/* Tabel Rekap Lengkap */}
        <table className="mt-4 w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-900">
              <th className="w-8 border border-slate-400 px-1.5 py-1.5 text-center font-bold">
                No
              </th>
              <th className="w-24 border border-slate-400 px-2 py-1.5 text-left font-bold">
                {idLabel}
              </th>
              <th className="border border-slate-400 px-2 py-1.5 text-left font-bold">
                Nama Siswa
              </th>
              <th className="w-10 border border-slate-400 px-1 py-1.5 text-center font-bold">
                L/P
              </th>
              <th className="w-10 border border-slate-400 px-1 py-1.5 text-center font-bold">H</th>
              <th className="w-10 border border-slate-400 px-1 py-1.5 text-center font-bold">S</th>
              <th className="w-10 border border-slate-400 px-1 py-1.5 text-center font-bold">I</th>
              <th className="w-10 border border-slate-400 px-1 py-1.5 text-center font-bold">A</th>
              {showLateColumn && (
                <th className="w-10 border border-slate-400 px-1 py-1.5 text-center font-bold">
                  T
                </th>
              )}
              <th className="w-16 border border-slate-400 px-2 py-1.5 text-right font-bold">
                % Hadir
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row, idx) => (
              <tr key={row.student.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                <td className="border border-slate-400 px-1.5 py-1 text-center tabular-nums">
                  {idx + 1}
                </td>
                <td className="border border-slate-400 px-2 py-1 tabular-nums">
                  {row.student.studentNumber.trim() || '-'}
                </td>
                <td className="border border-slate-400 px-2 py-1">{row.student.name}</td>
                <td className="border border-slate-400 px-1 py-1 text-center">
                  {row.student.gender || '-'}
                </td>
                <td className="border border-slate-400 px-1 py-1 text-center tabular-nums">
                  {row.hadir}
                </td>
                <td className="border border-slate-400 px-1 py-1 text-center tabular-nums">
                  {row.sakit}
                </td>
                <td className="border border-slate-400 px-1 py-1 text-center tabular-nums">
                  {row.izin}
                </td>
                <td className="border border-slate-400 px-1 py-1 text-center tabular-nums">
                  {row.alfa}
                </td>
                {showLateColumn && (
                  <td className="border border-slate-400 px-1 py-1 text-center tabular-nums">
                    {row.terlambat}
                  </td>
                )}
                <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">
                  {row.recordedDays > 0 ? `${row.attendanceRate}%` : '-'}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold">
              <td colSpan={4} className="border border-slate-400 px-2 py-1.5 text-right">
                Total
              </td>
              <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums">
                {summary.totals.hadir}
              </td>
              <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums">
                {summary.totals.sakit}
              </td>
              <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums">
                {summary.totals.izin}
              </td>
              <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums">
                {summary.totals.alfa}
              </td>
              {showLateColumn && (
                <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums">
                  {summary.totals.terlambat}
                </td>
              )}
              <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums">
                {summary.averageAttendanceRate}%
              </td>
            </tr>
            <tr className="bg-slate-50 font-bold">
              <td
                colSpan={showLateColumn ? 9 : 8}
                className="border border-slate-400 px-2 py-1.5 text-right"
              >
                Rata-rata Kehadiran Kelas
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums">
                {summary.averageAttendanceRate}%
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Keterangan */}
        <p className="mt-2 text-[10px] italic text-slate-600">
          Keterangan: H = Hadir, S = Sakit, I = Izin, A = Alfa
          {showLateColumn ? ', T = Terlambat' : ''}
        </p>

        {/* Blok Tanda Tangan */}
        <div className="print-avoid-break mt-8 grid grid-cols-2 gap-8 text-center text-xs text-slate-900">
          <div className="flex flex-col items-center">
            <div className="flex min-h-[3rem] flex-col justify-end whitespace-pre-line leading-snug">
              {settings.leftSignerTitle.trim() || 'Mengetahui,\nKepala Sekolah'}
            </div>
            <div className="mt-16 font-bold">
              {settings.leftSignerName.trim() || '........................................'}
            </div>
            {settings.leftSignerNip.trim() && (
              <div className="mt-0.5 text-[11px] text-slate-700">
                NIP. {settings.leftSignerNip.trim()}
              </div>
            )}
          </div>

          <div className="flex flex-col items-center">
            <div className="flex min-h-[3rem] flex-col justify-end leading-snug">
              <div>
                {settings.city.trim() || '..........'}, {printDateLabel}
              </div>
              <div className="whitespace-pre-line">
                {settings.rightSignerTitle.trim() || 'Wali Kelas'}
              </div>
            </div>
            <div className="mt-16 font-bold">
              {settings.rightSignerName.trim() ||
                activeClass.homeroomTeacher.trim() ||
                '........................................'}
            </div>
            {settings.rightSignerNip.trim() && (
              <div className="mt-0.5 text-[11px] text-slate-700">
                NIP. {settings.rightSignerNip.trim()}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
