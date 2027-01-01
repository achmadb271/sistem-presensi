import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  Plus,
  Share2,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StudentDetailModal } from '../components/StudentDetailModal';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { db } from '../db/database';
import { loadDemoData } from '../db/demoData';
import {
  STATUS_META,
  type AppSettings,
  type MonthlyTrendPoint,
  type PageId,
  type SchoolClass,
  type Semester,
  type StudentRecapRow,
} from '../types';
import { exportBackupJson, shareBackupJson } from '../utils/backup';
import { daysSinceIso, formatDateLong, formatMonthLabel, toLocalDateKey } from '../utils/date';
import { calculateSemesterRecap } from '../utils/recap';

interface DistributionSlice {
  code: 'H' | 'S' | 'I' | 'A' | 'T';
  name: string;
  value: number;
  percentage: number;
  color: string;
}

function MonthlyChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: MonthlyTrendPoint }>;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const item = payload[0].payload;
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-md dark:border-zinc-700 dark:bg-zinc-900">
      <div className="font-semibold text-stone-900 dark:text-zinc-100">
        {formatMonthLabel(item.monthKey)}
      </div>
      <div className="mt-1 space-y-0.5 text-stone-600 dark:text-zinc-300">
        <div className="flex items-center justify-between gap-4">
          <span>Kehadiran</span>
          <span className="font-semibold tabular-nums text-teal-700 dark:text-teal-400">
            {item.attendanceRate}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>Hari efektif</span>
          <span className="tabular-nums">{item.effectiveDays} hari</span>
        </div>
        <div className="flex items-center justify-between gap-4 text-[11px] text-stone-500 dark:text-zinc-400">
          <span>H / S / I / A</span>
          <span className="tabular-nums">
            {item.hadir} / {item.sakit} / {item.izin} / {item.alfa}
          </span>
        </div>
      </div>
    </div>
  );
}

function DistributionChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: DistributionSlice }>;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const item = payload[0].payload;
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-md dark:border-zinc-700 dark:bg-zinc-900">
      <div className="flex items-center gap-2 font-semibold text-stone-900 dark:text-zinc-100">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
        <span>{item.name}</span>
      </div>
      <div className="mt-1 tabular-nums text-stone-600 dark:text-zinc-300">
        {item.value} catatan ({item.percentage}%)
      </div>
    </div>
  );
}

export function DashboardPage({
  activeClass,
  activeSemester,
  settings,
  onNavigate,
  onJumpToAttendanceDate,
  onAfterDemoLoaded,
  onOpenGuide,
}: {
  activeClass: SchoolClass | null;
  activeSemester: Semester | null;
  settings: AppSettings;
  onNavigate: (page: PageId) => void;
  onJumpToAttendanceDate: (date: string) => void;
  onAfterDemoLoaded: (ids: { classId: string; semesterId: string }) => void;
  onOpenGuide?: () => void;
}) {
  const { showToast } = useToast();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [sharingBackup, setSharingBackup] = useState(false);
  const [selectedStudentRow, setSelectedStudentRow] = useState<StudentRecapRow | null>(null);
  const [hideQuickStart, setHideQuickStart] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('presensiku_hide_quickstart') === '1';
    } catch {
      return false;
    }
  });

  const handleHideQuickStart = () => {
    setHideQuickStart(true);
    try {
      window.localStorage.setItem('presensiku_hide_quickstart', '1');
    } catch {
      // Abaikan bila penyimpanan browser dibatasi
    }
  };

  const todayKey = toLocalDateKey();

  const totalClasses = useLiveQuery(() => db.classes.count(), []);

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

  const activeStudents = useMemo(
    () => (students ?? []).filter((s) => s.isActive),
    [students]
  );

  const semesterStudents = useMemo(() => {
    const allStudents = students ?? [];
    const allRecords = records ?? [];
    const recordedStudentIds = new Set<string>();
    for (const rec of allRecords) {
      if (
        !activeSemester ||
        (rec.date >= activeSemester.startDate && rec.date <= activeSemester.endDate)
      ) {
        recordedStudentIds.add(rec.studentId);
      }
    }
    return allStudents.filter((s) => s.isActive || recordedStudentIds.has(s.id));
  }, [students, records, activeSemester]);

  const summary = useMemo(
    () =>
      calculateSemesterRecap({
        students: semesterStudents,
        records: records ?? [],
        semester: activeSemester,
        settings,
      }),
    [semesterStudents, records, activeSemester, settings]
  );

  const todayStatus = useMemo(() => {
    const allRecords = records ?? [];
    const todayRecs = allRecords.filter((r) => r.date === todayKey);
    const counts = { H: 0, S: 0, I: 0, A: 0, T: 0 };
    for (const rec of todayRecs) {
      counts[rec.status] += 1;
    }
    const targetCount = Math.max(activeStudents.length, todayRecs.length);
    const recordedCount = todayRecs.length;
    const isComplete = targetCount > 0 && recordedCount >= activeStudents.length && activeStudents.length > 0;
    const isPartial = recordedCount > 0 && !isComplete;
    const progressPct = targetCount > 0 ? Math.min(100, Math.round((recordedCount / targetCount) * 100)) : 0;

    return {
      counts,
      targetCount,
      recordedCount,
      isComplete,
      isPartial,
      progressPct,
    };
  }, [records, todayKey, activeStudents.length]);

  const showLate = settings.enableLateStatus || summary.totals.terlambat > 0;

  const distributionData = useMemo<DistributionSlice[]>(() => {
    const total = summary.totals.totalRecords;
    const items: Array<{ code: 'H' | 'S' | 'I' | 'A' | 'T'; value: number; color: string }> = [
      { code: 'H', value: summary.totals.hadir, color: STATUS_META.H.colorHex },
      { code: 'S', value: summary.totals.sakit, color: STATUS_META.S.colorHex },
      { code: 'I', value: summary.totals.izin, color: STATUS_META.I.colorHex },
      { code: 'A', value: summary.totals.alfa, color: STATUS_META.A.colorHex },
    ];
    if (showLate) {
      items.push({ code: 'T', value: summary.totals.terlambat, color: '#475569' });
    }
    return items.map((item) => ({
      code: item.code,
      name: STATUS_META[item.code].label,
      value: item.value,
      percentage: total > 0 ? Math.round((item.value / total) * 1000) / 10 : 0,
      color: item.color,
    }));
  }, [summary.totals, showLate]);

  const nonZeroDistribution = useMemo(
    () => distributionData.filter((item) => item.value > 0),
    [distributionData]
  );

  const daysSinceBackup = daysSinceIso(settings.lastBackupAt);
  const shouldRemindBackup = useMemo(() => {
    if (summary.totals.totalRecords === 0 && (records?.length ?? 0) === 0) return false;
    if (!settings.lastBackupAt) {
      return summary.effectiveDays >= 5;
    }
    return daysSinceBackup !== null && daysSinceBackup >= 14;
  }, [summary.totals.totalRecords, summary.effectiveDays, records?.length, settings.lastBackupAt, daysSinceBackup]);

  const handleLoadDemo = async () => {
    if (loadingDemo) return;
    setLoadingDemo(true);
    try {
      const ids = await loadDemoData();
      showToast('Data contoh berhasil dimuat. Selamat mencoba PresensiKu!', 'success');
      onAfterDemoLoaded(ids);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal memuat data contoh.',
        'error'
      );
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleQuickBackup = async () => {
    if (backingUp || sharingBackup) return;
    setBackingUp(true);
    try {
      await exportBackupJson();
      showToast('File cadangan data berhasil disimpan ke perangkat Anda.', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal membuat file cadangan data.',
        'error'
      );
    } finally {
      setBackingUp(false);
    }
  };

  const handleQuickShareBackup = async () => {
    if (sharingBackup || backingUp) return;
    setSharingBackup(true);
    try {
      const { mode } = await shareBackupJson();
      if (mode === 'shared') {
        showToast('Cadangan data berhasil dibagikan!', 'success');
      } else if (mode === 'downloaded') {
        showToast(
          'File cadangan diunduh. Bapak/Ibu bisa kirim file tersebut ke WhatsApp sendiri atau Google Drive.',
          'info'
        );
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal membagikan file cadangan data.',
        'error'
      );
    } finally {
      setSharingBackup(false);
    }
  };

  if (totalClasses === undefined) {
    return (
      <div className="space-y-4">
        <div className="surface-card h-36 animate-pulse" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="surface-card h-28 animate-pulse" />
          <div className="surface-card h-28 animate-pulse" />
          <div className="surface-card h-28 animate-pulse" />
          <div className="surface-card h-28 animate-pulse" />
        </div>
      </div>
    );
  }

  if (totalClasses === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <section className="surface-card overflow-hidden p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>Presensi Harian Offline untuk Guru</span>
          </div>

          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl dark:text-zinc-100">
            Selamat datang di PresensiKu
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-600 dark:text-zinc-400">
            Catat kehadiran siswa harian dengan cepat tanpa internet, pantau siswa yang sering
            alfa, dan buat rekap semester siap cetak ke Excel maupun PDF dalam hitungan detik.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Kelas Pertama</span>
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={loadingDemo}
              className="btn-secondary"
            >
              <Sparkles className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>{loadingDemo ? 'Memuat Data Contoh...' : 'Coba Data Contoh'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenGuide?.()}
              className="btn-secondary"
            >
              <BookOpen className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>Lihat Panduan Dulu</span>
            </button>
          </div>

          <div className="mt-8 grid gap-3 border-t border-stone-200/80 pt-6 sm:grid-cols-3 dark:border-zinc-800">
            <div className="surface-subtle p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800 dark:text-zinc-200">
                <Users className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span>1. Kelas & Daftar Siswa</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                Ketik nama siswa satu per satu atau salin langsung dari daftar Excel yang sudah ada.
              </p>
            </div>
            <div className="surface-subtle p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800 dark:text-zinc-200">
                <CalendarCheck2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span>2. Absen Harian Cepat</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                Tandai semua hadir sekaligus, ubah yang sakit/izin/alfa, lalu salin laporan WA.
              </p>
            </div>
            <div className="surface-subtle p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800 dark:text-zinc-200">
                <FileSpreadsheet className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span>3. Rekap & Cetak Rapor</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                Rekap otomatis per bulan atau per semester, siap diunduh ke Excel dan dicetak ke PDF.
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (!activeClass) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="Belum Ada Kelas Aktif"
        description="Pilih kelas aktif pada pemilih kelas di atas atau buat kelas baru untuk mulai memantau kehadiran."
        action={
          <button type="button" onClick={() => onNavigate('students')} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>Kelola Kelas & Siswa</span>
          </button>
        }
      />
    );
  }

  const showQuickStart =
    !hideQuickStart && (todayStatus.recordedCount === 0 || summary.effectiveDays < 3);
  const step1Done = activeStudents.length > 0;
  const step2Done = todayStatus.isComplete;

  return (
    <div className="space-y-5">
      {/* Backup Reminder Banner */}
      {shouldRemindBackup && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex items-start gap-3">
            <HardDriveDownload className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
            <div className="text-sm">
              <p className="font-medium text-amber-950 dark:text-amber-200">
                {settings.lastBackupAt
                  ? `Cadangan data terakhir ${daysSinceBackup} hari yang lalu`
                  : 'Saatnya menyimpan cadangan data absensi'}
              </p>
              <p className="mt-0.5 text-xs text-amber-800/90 dark:text-amber-300/80">
                Data tersimpan di perangkat ini. Simpan file cadangan secara berkala agar data tetap
                aman saat ganti HP/laptop atau membersihkan memori browser.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleQuickBackup}
              disabled={backingUp || sharingBackup}
              className="btn-secondary py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{backingUp ? 'Menyimpan...' : 'Simpan Cadangan Data'}</span>
            </button>
            <button
              type="button"
              onClick={handleQuickShareBackup}
              disabled={sharingBackup || backingUp}
              className="btn-secondary py-2 text-xs"
            >
              <Share2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              <span>{sharingBackup ? 'Menyiapkan...' : 'Bagikan ke WA / Drive'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="rounded-lg px-2.5 py-2 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/40"
            >
              Pengaturan
            </button>
          </div>
        </div>
      )}

      {/* Quick Start Card (3 Steps) */}
      {showQuickStart && (
        <section className="surface-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Langkah Mulai Cepat (3 Langkah)
              </h2>
              <p className="mt-0.5 text-xs text-stone-600 sm:text-sm dark:text-zinc-400">
                Baru menggunakan PresensiKu? Ikuti tiga langkah sederhana berikut untuk mulai
                mencatat absen.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenGuide?.()}
                className="btn-secondary px-3 py-2 text-xs"
              >
                <BookOpen className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                <span>Buka Panduan Cara Pakai</span>
              </button>
              <button
                type="button"
                onClick={handleHideQuickStart}
                aria-label="Sembunyikan Langkah Mulai Cepat"
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
                <span>Sembunyikan</span>
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {/* Step 1 */}
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                step1Done
                  ? 'border-teal-200 bg-teal-50/50 hover:border-teal-300 dark:border-teal-900/60 dark:bg-teal-950/25 dark:hover:border-teal-800'
                  : 'border-stone-200 bg-stone-50/70 hover:border-teal-300 hover:bg-teal-50/30 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-teal-800'
              }`}
            >
              <div className="flex items-start gap-3">
                {step1Done ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-700 dark:text-teal-400" />
                ) : (
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white text-xs font-semibold tabular-nums text-stone-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                    1
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                    Siapkan kelas & nama siswa
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                    {step1Done
                      ? `Sudah siap: ${activeStudents.length} siswa aktif di Kelas ${activeClass.name}.`
                      : `Tambahkan daftar nama siswa untuk Kelas ${activeClass.name}.`}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1 text-xs font-medium text-teal-700 group-hover:underline dark:text-teal-400">
                <span>{step1Done ? 'Lihat daftar siswa' : 'Tambah siswa sekarang'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>

            {/* Step 2 */}
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                step2Done
                  ? 'border-teal-200 bg-teal-50/50 hover:border-teal-300 dark:border-teal-900/60 dark:bg-teal-950/25 dark:hover:border-teal-800'
                  : 'border-stone-200 bg-stone-50/70 hover:border-teal-300 hover:bg-teal-50/30 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-teal-800'
              }`}
            >
              <div className="flex items-start gap-3">
                {step2Done ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-700 dark:text-teal-400" />
                ) : (
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white text-xs font-semibold tabular-nums text-stone-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                    2
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                    Isi absen hari ini
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                    {step2Done
                      ? 'Absensi hari ini sudah lengkap tercatat.'
                      : todayStatus.isPartial
                        ? `Baru terisi ${todayStatus.recordedCount} dari ${todayStatus.targetCount} siswa.`
                        : 'Cukup 1 ketukan untuk tandai hadir, lalu ubah siswa yang tidak masuk.'}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1 text-xs font-medium text-teal-700 group-hover:underline dark:text-teal-400">
                <span>{step2Done ? 'Lihat absen hari ini' : 'Mulai isi absen'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>

            {/* Step 3 */}
            <button
              type="button"
              onClick={() => onNavigate('recap')}
              className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-left transition-colors hover:border-teal-300 hover:bg-teal-50/30 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-teal-800"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white text-xs font-semibold tabular-nums text-stone-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                  3
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                    Lihat rekap semester & cetak PDF/Excel
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                    Pantau persentase kehadiran per bulan atau semester, lalu unduh laporan siap
                    cetak.
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1 text-xs font-medium text-teal-700 group-hover:underline dark:text-teal-400">
                <span>Buka halaman rekap</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>
          </div>
        </section>
      )}

      {/* Today Status Hero Card */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                {formatDateLong(todayKey)}
              </span>
              <span className="text-stone-300 dark:text-zinc-700">•</span>
              {todayStatus.isComplete ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Sudah Diabsen
                </span>
              ) : todayStatus.isPartial ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  Sebagian Diabsen
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Belum Diabsen Hari Ini
                </span>
              )}
            </div>

            <div>
              <h1 className="text-xl font-semibold tracking-tight text-stone-900 sm:text-2xl dark:text-zinc-100">
                Kelas {activeClass.name}
              </h1>
              <p className="mt-0.5 text-xs text-stone-500 sm:text-sm dark:text-zinc-400">
                {activeSemester ? activeSemester.name : 'Semester belum dipilih'}
                {activeClass.homeroomTeacher ? ` • Wali Kelas: ${activeClass.homeroomTeacher}` : ''}
              </p>
            </div>

            <div className="max-w-md pt-1">
              <div className="flex items-center justify-between text-xs text-stone-600 dark:text-zinc-300">
                <span>Catatan Absen Hari Ini</span>
                <span className="font-semibold tabular-nums">
                  {todayStatus.recordedCount} / {todayStatus.targetCount} siswa
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-teal-700 transition-all duration-300 dark:bg-teal-500"
                  style={{ width: `${todayStatus.progressPct}%` }}
                />
              </div>

              {todayStatus.recordedCount > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                  <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.H.badgeClass}`}>
                    H {todayStatus.counts.H}
                  </span>
                  <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.S.badgeClass}`}>
                    S {todayStatus.counts.S}
                  </span>
                  <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.I.badgeClass}`}>
                    I {todayStatus.counts.I}
                  </span>
                  <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.A.badgeClass}`}>
                    A {todayStatus.counts.A}
                  </span>
                  {(settings.enableLateStatus || todayStatus.counts.T > 0) && (
                    <span className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_META.T.badgeClass}`}>
                      T {todayStatus.counts.T}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeStudents.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Siswa Dulu</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onJumpToAttendanceDate(todayKey)}
                className="btn-primary"
              >
                <CalendarCheck2 className="h-4 w-4" />
                <span>
                  {todayStatus.recordedCount === 0
                    ? 'Mulai Absen Hari Ini'
                    : 'Lanjutkan / Lihat Absen'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('recap')}
              className="btn-secondary"
            >
              <span>Lihat Rekap</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4 Ringkasan Kehadiran */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
              Rata-rata Kehadiran
            </span>
            <BarChart3 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-stone-900 sm:text-3xl dark:text-zinc-100">
            {summary.averageAttendanceRate}%
          </div>
          <p className="mt-1 text-xs tabular-nums text-stone-500 dark:text-zinc-400">
            {summary.effectiveDays} hari efektif tercatat
          </p>
        </div>

        <div className="surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
              Total Hadir (H)
            </span>
            <UserCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-teal-700 sm:text-3xl dark:text-teal-400">
            {summary.totals.hadir}
          </div>
          <p className="mt-1 text-xs tabular-nums text-stone-500 dark:text-zinc-400">
            {showLate
              ? `Terlambat: ${summary.totals.terlambat} kali`
              : `Dari ${summary.totals.totalRecords} total catatan`}
          </p>
        </div>

        <div className="surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
              Sakit & Izin (S / I)
            </span>
            <ClipboardCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-stone-900 sm:text-3xl dark:text-zinc-100">
            {summary.totals.sakit + summary.totals.izin}
          </div>
          <p className="mt-1 text-xs tabular-nums text-stone-500 dark:text-zinc-400">
            Sakit {summary.totals.sakit} • Izin {summary.totals.izin}
          </p>
        </div>

        <div className="surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
              Total Alfa (A)
            </span>
            <AlertTriangle
              className={`h-4 w-4 ${
                summary.alfaWarnings.length > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-stone-400 dark:text-zinc-500'
              }`}
            />
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-red-700 sm:text-3xl dark:text-red-400">
            {summary.totals.alfa}
          </div>
          <div className="mt-1">
            {summary.alfaWarnings.length > 0 ? (
              <span className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
                {summary.alfaWarnings.length} siswa perlu perhatian
              </span>
            ) : (
              <span className="text-xs text-stone-500 dark:text-zinc-400">
                Belum ada peringatan alfa
              </span>
            )}
          </div>
        </div>
      </section>

      {/* 2 Responsive Charts */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Monthly Attendance Trend */}
        <div className="surface-card flex flex-col p-5 lg:col-span-7">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Grafik Kehadiran per Bulan
              </h2>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                Persentase kehadiran rata-rata tiap bulan pada semester aktif
              </p>
            </div>
            {summary.monthlyTrend.length > 0 && (
              <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-stone-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                {summary.monthlyTrend.length} bulan
              </span>
            )}
          </div>

          {summary.monthlyTrend.length === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 px-4 text-center text-xs text-stone-500 dark:border-zinc-800 dark:text-zinc-400">
              <BarChart3 className="mb-2 h-6 w-6 text-stone-400 dark:text-zinc-600" />
              <p>Grafik tren bulanan akan muncul setelah ada absensi pada semester ini.</p>
            </div>
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.monthlyTrend}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="currentColor"
                    className="text-stone-200 dark:text-zinc-800"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: 'currentColor' }}
                    className="text-stone-500 dark:text-zinc-400"
                  />
                  <YAxis
                    domain={[0, 100]}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `${v}%`}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-stone-500 dark:text-zinc-400"
                  />
                  <Tooltip
                    content={<MonthlyChartTooltip />}
                    cursor={{ fill: 'currentColor', opacity: 0.06 }}
                  />
                  <Bar
                    dataKey="attendanceRate"
                    name="Kehadiran"
                    fill="#0f766e"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Status Distribution */}
        <div className="surface-card flex flex-col p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Ringkasan Kehadiran Semester
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
              Perbandingan jumlah Hadir, Sakit, Izin, dan Alfa sepanjang semester
            </p>
          </div>

          {summary.totals.totalRecords === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 px-4 text-center text-xs text-stone-500 dark:border-zinc-800 dark:text-zinc-400">
              <ClipboardCheck className="mb-2 h-6 w-6 text-stone-400 dark:text-zinc-600" />
              <p>Belum ada catatan presensi pada semester ini.</p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-4 sm:flex-row sm:items-center lg:flex-col xl:flex-row">
              <div className="relative h-48 w-full min-w-0 sm:w-48 lg:w-full xl:w-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={nonZeroDistribution.length > 1 ? 2 : 0}
                      stroke="none"
                    >
                      {nonZeroDistribution.map((slice) => (
                        <Cell key={slice.code} fill={slice.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<DistributionChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-semibold tabular-nums text-stone-900 dark:text-zinc-100">
                    {summary.totals.totalRecords}
                  </span>
                  <span className="text-[11px] text-stone-500 dark:text-zinc-400">catatan</span>
                </div>
              </div>

              <ul className="flex-1 space-y-2">
                {distributionData.map((item) => (
                  <li
                    key={item.code}
                    className="flex items-center justify-between gap-3 rounded-lg bg-stone-50/80 px-3 py-2 text-xs dark:bg-zinc-900/60"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-medium text-stone-700 dark:text-zinc-200">
                        {item.name} ({item.code})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="font-semibold text-stone-900 dark:text-zinc-100">
                        {item.value}
                      </span>
                      <span className="w-11 text-right text-stone-500 dark:text-zinc-400">
                        {item.percentage}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Frequent Alfa Warning Panel */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 px-5 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                summary.alfaWarnings.length > 0
                  ? 'border-red-200 bg-red-50 text-red-600 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-400'
                  : 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-900/70 dark:bg-teal-950/50 dark:text-teal-400'
              }`}
            >
              {summary.alfaWarnings.length > 0 ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Peringatan Siswa Sering Alfa
              </h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                Menampilkan siswa dengan jumlah Alfa ≥ {settings.alfaWarningThreshold} hari pada
                semester aktif
              </p>
            </div>
          </div>

          {summary.alfaWarnings.length > 0 && (
            <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
              {summary.alfaWarnings.length} siswa
            </span>
          )}
        </div>

        {summary.alfaWarnings.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-stone-500 dark:text-zinc-400">
            Tidak ada siswa yang mencapai batas peringatan Alfa ({settings.alfaWarningThreshold}{' '}
            hari) pada semester ini.
          </div>
        ) : (
          <ul className="divide-y divide-stone-200/80 dark:divide-zinc-800">
            {summary.alfaWarnings.map((row) => (
              <li
                key={row.student.id}
                className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-stone-50/80 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-zinc-900/50"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-stone-900 dark:text-zinc-100">
                      {row.student.name}
                    </span>
                    {!row.student.isActive && (
                      <span className="rounded border border-stone-200 bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                        Nonaktif
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                    <span className="tabular-nums">
                      {settings.studentIdLabel || 'No. Absen'}: {row.student.studentNumber || '-'}
                    </span>
                    <span>•</span>
                    <span className="tabular-nums">Kehadiran {row.attendanceRate}%</span>
                    <span>•</span>
                    <span className="tabular-nums">
                      Sakit {row.sakit}, Izin {row.izin}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                  <span className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
                    {row.alfa} Alfa
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedStudentRow(row)}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Lihat Tanggal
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
        semesterName={activeSemester?.name ?? 'Semua Periode'}
        onClose={() => setSelectedStudentRow(null)}
        onJumpToDate={onJumpToAttendanceDate}
      />
    </div>
  );
}
