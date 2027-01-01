import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Info,
  MessageSquareText,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import {
  STATUS_META,
  type AppSettings,
  type AttendanceRecord,
  type AttendanceStatus,
  type PageId,
  type SchoolClass,
  type Semester,
  type Student,
} from '../types';
import {
  addDays,
  formatDateLong,
  formatDateMedium,
  formatMonthLabel,
  getMonthCalendarGrid,
  parseDateKey,
  toLocalDateKey,
} from '../utils/date';
import { buildAttendanceId, formatWhatsAppDailyReport } from '../utils/recap';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const QUICK_NOTE_CHIPS: { label: string; suggestedStatus: AttendanceStatus }[] = [
  { label: 'Demam', suggestedStatus: 'S' },
  { label: 'Surat dokter', suggestedStatus: 'S' },
  { label: 'Acara keluarga', suggestedStatus: 'I' },
  { label: 'Izin orang tua', suggestedStatus: 'I' },
  { label: 'Tanpa keterangan', suggestedStatus: 'A' },
];

const HIGH_CONTRAST_STATUS_IDLE: Record<AttendanceStatus, string> = {
  H: 'bg-white text-stone-800 border-stone-300 hover:border-teal-600 hover:bg-teal-50/70 hover:text-teal-900 dark:bg-zinc-900 dark:text-zinc-100 dark:border-zinc-600 dark:hover:border-teal-500 dark:hover:bg-teal-950/40 dark:hover:text-teal-200',
  S: 'bg-white text-stone-800 border-stone-300 hover:border-amber-600 hover:bg-amber-50/70 hover:text-amber-900 dark:bg-zinc-900 dark:text-zinc-100 dark:border-zinc-600 dark:hover:border-amber-500 dark:hover:bg-amber-950/40 dark:hover:text-amber-200',
  I: 'bg-white text-stone-800 border-stone-300 hover:border-blue-600 hover:bg-blue-50/70 hover:text-blue-900 dark:bg-zinc-900 dark:text-zinc-100 dark:border-zinc-600 dark:hover:border-blue-500 dark:hover:bg-blue-950/40 dark:hover:text-blue-200',
  A: 'bg-white text-stone-800 border-stone-300 hover:border-red-600 hover:bg-red-50/70 hover:text-red-800 dark:bg-zinc-900 dark:text-zinc-100 dark:border-zinc-600 dark:hover:border-red-500 dark:hover:bg-red-950/40 dark:hover:text-red-200',
  T: 'bg-white text-stone-800 border-stone-300 hover:border-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:bg-zinc-900 dark:text-zinc-100 dark:border-zinc-600 dark:hover:border-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100',
};

function formatCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function sortStudents(students: Student[]): Student[] {
  return [...students].sort((a, b) => {
    const numA = a.studentNumber.trim();
    const numB = b.studentNumber.trim();
    if (numA && numB) {
      const cmp = numA.localeCompare(numB, 'id', { numeric: true });
      if (cmp !== 0) return cmp;
    }
    return a.name.localeCompare(b.name, 'id');
  });
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export function AttendancePage({
  activeClass,
  activeSemester,
  settings,
  selectedDate,
  onSelectDate,
  onNavigate,
}: {
  activeClass: SchoolClass | null;
  activeSemester: Semester | null;
  settings: AppSettings;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onNavigate: (page: PageId) => void;
}) {
  const { showToast } = useToast();
  const todayKey = toLocalDateKey();

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const parsed = parseDateKey(selectedDate);
    return { year: parsed.getFullYear(), monthIndex: parsed.getMonth() };
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [showQuickTip, setShowQuickTip] = useState(true);

  const [noteModalStudent, setNoteModalStudent] = useState<Student | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteStatusDraft, setNoteStatusDraft] = useState<AttendanceStatus>('I');
  const [isSavingNote, setIsSavingNote] = useState(false);

  useEffect(() => {
    const parsed = parseDateKey(selectedDate);
    setCalendarMonth({ year: parsed.getFullYear(), monthIndex: parsed.getMonth() });
  }, [selectedDate]);

  useEffect(() => {
    setSearchQuery('');
    setNoteModalStudent(null);
  }, [activeClass?.id]);

  useEffect(() => {
    setLastSavedTime(null);
  }, [activeClass?.id, selectedDate]);

  const classId = activeClass?.id ?? null;

  const classStudents = useLiveQuery(
    async () => {
      if (!classId) return [] as Student[];
      return db.students.where('classId').equals(classId).toArray();
    },
    [classId]
  );

  const dayRecords = useLiveQuery(
    async () => {
      if (!classId) return [] as AttendanceRecord[];
      return db.attendance.where('[classId+date]').equals([classId, selectedDate]).toArray();
    },
    [classId, selectedDate]
  );

  const monthKey = `${calendarMonth.year}-${String(calendarMonth.monthIndex + 1).padStart(2, '0')}`;

  const monthRecords = useLiveQuery(
    async () => {
      if (!classId) return [] as AttendanceRecord[];
      return db.attendance
        .where('[classId+date]')
        .between([classId, `${monthKey}-01`], [classId, `${monthKey}-31`], true, true)
        .toArray();
    },
    [classId, monthKey]
  );

  const recordedDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const rec of monthRecords ?? []) {
      set.add(rec.date);
    }
    return set;
  }, [monthRecords]);

  const recordsByStudentId = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of dayRecords ?? []) {
      map.set(rec.studentId, rec);
    }
    return map;
  }, [dayRecords]);

  const activeStudents = useMemo(
    () => sortStudents((classStudents ?? []).filter((s) => s.isActive)),
    [classStudents]
  );

  const displayStudents = useMemo(() => {
    const visible = (classStudents ?? []).filter(
      (s) => s.isActive || recordsByStudentId.has(s.id)
    );
    return sortStudents(visible);
  }, [classStudents, recordsByStudentId]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return displayStudents;
    return displayStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.studentNumber.toLowerCase().includes(q)
    );
  }, [displayStudents, searchQuery]);

  const availableStatuses = useMemo<AttendanceStatus[]>(() => {
    return settings.enableLateStatus ? ['H', 'S', 'I', 'A', 'T'] : ['H', 'S', 'I', 'A'];
  }, [settings.enableLateStatus]);

  const summary = useMemo(() => {
    let H = 0;
    let S = 0;
    let I = 0;
    let A = 0;
    let T = 0;
    let recordedActive = 0;

    for (const student of displayStudents) {
      const rec = recordsByStudentId.get(student.id);
      if (!rec) continue;
      if (student.isActive) recordedActive += 1;
      if (rec.status === 'H') H += 1;
      else if (rec.status === 'S') S += 1;
      else if (rec.status === 'I') I += 1;
      else if (rec.status === 'A') A += 1;
      else if (rec.status === 'T') T += 1;
    }

    const total = displayStudents.length;
    const recorded = H + S + I + A + T;
    const unmarkedActive = activeStudents.filter((s) => !recordsByStudentId.has(s.id));
    const hasNonPresentActive = activeStudents.some((s) => {
      const rec = recordsByStudentId.get(s.id);
      return rec !== undefined && rec.status !== 'H';
    });

    return {
      H,
      S,
      I,
      A,
      T,
      total,
      recorded,
      recordedActive,
      unmarkedActive,
      hasNonPresentActive,
      progressPct: total > 0 ? Math.round((recorded / total) * 100) : 0,
    };
  }, [activeStudents, displayStudents, recordsByStudentId]);

  const isOutsideSemester = Boolean(
    activeSemester &&
      (selectedDate < activeSemester.startDate || selectedDate > activeSemester.endDate)
  );

  const calendarCells = useMemo(
    () => getMonthCalendarGrid(calendarMonth.year, calendarMonth.monthIndex),
    [calendarMonth.year, calendarMonth.monthIndex]
  );

  const isLoading = classId !== null && (classStudents === undefined || dayRecords === undefined);

  async function handleSetStatus(student: Student, status: AttendanceStatus) {
    if (!activeClass) return;
    const existing = recordsByStudentId.get(student.id);
    const record: AttendanceRecord = {
      id: buildAttendanceId(activeClass.id, student.id, selectedDate),
      classId: activeClass.id,
      studentId: student.id,
      date: selectedDate,
      status,
      note: existing?.note ?? '',
      updatedAt: new Date().toISOString(),
    };
    await db.attendance.put(record);
    setLastSavedTime(formatCurrentTimeHHMM());
  }

  async function handleMarkStudentsPresent(targets: Student[], overwriteLabel: boolean) {
    if (!activeClass || targets.length === 0) return;
    setIsBulkSaving(true);
    try {
      const now = new Date().toISOString();
      const records: AttendanceRecord[] = targets.map((student) => {
        const existing = recordsByStudentId.get(student.id);
        return {
          id: buildAttendanceId(activeClass.id, student.id, selectedDate),
          classId: activeClass.id,
          studentId: student.id,
          date: selectedDate,
          status: 'H',
          note: overwriteLabel ? '' : (existing?.note ?? ''),
          updatedAt: now,
        };
      });
      await db.attendance.bulkPut(records);
      setLastSavedTime(formatCurrentTimeHHMM());
      showToast(
        overwriteLabel
          ? `Seluruh ${records.length} siswa aktif diatur menjadi Hadir.`
          : `${records.length} siswa ditandai Hadir.`
      );
    } finally {
      setIsBulkSaving(false);
    }
  }

  async function handleCopyWhatsApp() {
    if (!activeClass) return;
    if (summary.recorded === 0) {
      showToast('Belum ada presensi yang diisi untuk tanggal ini.', 'info');
      return;
    }
    const text = formatWhatsAppDailyReport({
      schoolClass: activeClass,
      date: selectedDate,
      students: displayStudents,
      recordsByStudentId,
      settings,
    });
    const ok = await copyTextToClipboard(text);
    if (ok) {
      showToast('Laporan harian disalin, siap tempel di WhatsApp!');
    } else {
      showToast('Gagal menyalin otomatis. Silakan coba lagi.', 'error');
    }
  }

  function openNoteModal(student: Student) {
    const existing = recordsByStudentId.get(student.id);
    setNoteModalStudent(student);
    setNoteDraft(existing?.note ?? '');
    setNoteStatusDraft(existing?.status ?? 'I');
  }

  async function handleSaveNote() {
    if (!activeClass || !noteModalStudent) return;
    setIsSavingNote(true);
    try {
      const record: AttendanceRecord = {
        id: buildAttendanceId(activeClass.id, noteModalStudent.id, selectedDate),
        classId: activeClass.id,
        studentId: noteModalStudent.id,
        date: selectedDate,
        status: noteStatusDraft,
        note: noteDraft.trim(),
        updatedAt: new Date().toISOString(),
      };
      await db.attendance.put(record);
      setLastSavedTime(formatCurrentTimeHHMM());
      setNoteModalStudent(null);
      showToast(`Catatan ${noteModalStudent.name} disimpan.`);
    } finally {
      setIsSavingNote(false);
    }
  }

  async function handleDeleteRecordForNoteStudent() {
    if (!activeClass || !noteModalStudent) return;
    const id = buildAttendanceId(activeClass.id, noteModalStudent.id, selectedDate);
    await db.attendance.delete(id);
    setLastSavedTime(formatCurrentTimeHHMM());
    setNoteModalStudent(null);
    showToast(`Presensi ${noteModalStudent.name} pada tanggal ini dihapus.`, 'info');
  }

  function shiftCalendarMonth(delta: number) {
    setCalendarMonth((prev) => {
      const d = new Date(prev.year, prev.monthIndex + delta, 1);
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    });
  }

  if (!activeClass) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="Belum Ada Kelas Aktif"
          description="Buat kelas terlebih dahulu dan tambahkan daftar siswa agar Anda bisa mulai mencatat presensi harian."
          action={
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="btn-primary"
            >
              Kelola Kelas & Siswa
            </button>
          }
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="surface-card h-28 animate-pulse" />
        <div className="surface-card h-20 animate-pulse" />
        <div className="surface-card h-64 animate-pulse" />
      </div>
    );
  }

  if (activeStudents.length === 0 && displayStudents.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={`Kelas ${activeClass.name} Belum Memiliki Siswa Aktif`}
          description="Tambahkan siswa secara manual atau unggah dari file Excel untuk mulai mengisi presensi harian."
          action={
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="btn-primary"
            >
              Tambah Siswa Sekarang
            </button>
          }
        />
      </div>
    );
  }

  const noteModalExistingRecord = noteModalStudent
    ? recordsByStudentId.get(noteModalStudent.id)
    : undefined;

  const noteQuickChips = settings.enableLateStatus
    ? [...QUICK_NOTE_CHIPS, { label: 'Terlambat masuk', suggestedStatus: 'T' as AttendanceStatus }]
    : QUICK_NOTE_CHIPS;

  return (
    <div className="space-y-4">
      {/* Header Tanggal & Kalender Mini */}
      <section className="surface-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, -1))}
              aria-label="Hari sebelumnya"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 transition-colors hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="min-w-0 flex-1 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-base font-semibold tracking-tight text-stone-900 sm:text-lg dark:text-zinc-100">
                  {formatDateLong(selectedDate)}
                </h1>
                {selectedDate === todayKey && (
                  <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
                    Hari ini
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                Kelas {activeClass.name}
                {activeClass.homeroomTeacher ? ` · Wali: ${activeClass.homeroomTeacher}` : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, 1))}
              aria-label="Hari berikutnya"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 transition-colors hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              disabled={selectedDate === todayKey}
              className="btn-secondary min-h-[44px] flex-1 sm:flex-none"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setCalendarOpen((prev) => !prev)}
              aria-expanded={calendarOpen}
              className={`min-h-[44px] flex-1 sm:flex-none ${
                calendarOpen ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              <Calendar className="h-4 w-4" />
              <span>{calendarOpen ? 'Tutup Kalender' : 'Pilih Tanggal'}</span>
            </button>
          </div>
        </div>

        {/* Kalender Mini Bulanan */}
        {calendarOpen && (
          <div className="mt-4 border-t border-stone-200/80 pt-4 dark:border-zinc-800">
            <div className="mx-auto max-w-md">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => shiftCalendarMonth(-1)}
                  aria-label="Bulan sebelumnya"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                  {formatMonthLabel(monthKey)}
                </div>
                <button
                  type="button"
                  onClick={() => shiftCalendarMonth(1)}
                  aria-label="Bulan berikutnya"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-stone-500 dark:text-zinc-400">
                {WEEKDAY_HEADERS.map((day) => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1">
                {calendarCells.map((dateKey, idx) => {
                  if (!dateKey) {
                    return <div key={`empty-${idx}`} className="h-10" />;
                  }
                  const dayNum = Number(dateKey.slice(8, 10));
                  const isSelected = dateKey === selectedDate;
                  const isToday = dateKey === todayKey;
                  const hasData = recordedDateSet.has(dateKey);

                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => {
                        onSelectDate(dateKey);
                        setCalendarOpen(false);
                      }}
                      className={`relative flex h-10 flex-col items-center justify-center rounded-lg text-sm tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-teal-700 font-semibold text-white dark:bg-teal-600'
                          : isToday
                            ? 'border border-teal-500/70 bg-teal-50/70 font-semibold text-teal-900 hover:bg-teal-100/70 dark:border-teal-600/70 dark:bg-teal-950/40 dark:text-teal-200'
                            : 'text-stone-700 hover:bg-stone-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span>{dayNum}</span>
                      {hasData && (
                        <span
                          aria-label="Sudah ada presensi"
                          className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                            isSelected ? 'bg-white' : 'bg-teal-600 dark:bg-teal-400'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-stone-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-teal-600 dark:bg-teal-400" />
                  Tanggal sudah terisi presensi
                </span>
                <span className="tabular-nums">{recordedDateSet.size} hari terisi bulan ini</span>
              </div>
            </div>
          </div>
        )}

        {/* Peringatan lembut di luar rentang semester */}
        {isOutsideSemester && activeSemester && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              Tanggal ini berada di luar rentang <strong>{activeSemester.name}</strong> (
              {formatDateMedium(activeSemester.startDate)} –{' '}
              {formatDateMedium(activeSemester.endDate)}). Data tetap tersimpan, namun tidak
              dihitung pada rekap semester aktif.
            </p>
          </div>
        )}
      </section>

      {/* Ringkasan Hari Ini */}
      <section className="surface-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-stone-600 dark:text-zinc-300">
            <span>Progres Presensi</span>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 font-semibold text-stone-800 tabular-nums dark:bg-zinc-800 dark:text-zinc-100">
              {summary.recorded} / {summary.total} siswa
            </span>
          </div>
          <span className="text-xs font-medium text-stone-500 tabular-nums dark:text-zinc-400">
            {summary.progressPct}% terisi
          </span>
        </div>

        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-teal-700 transition-all duration-300 dark:bg-teal-500"
            style={{ width: `${summary.progressPct}%` }}
          />
        </div>

        <div
          className={`mt-3 grid gap-2 ${
            settings.enableLateStatus || summary.T > 0
              ? 'grid-cols-5'
              : 'grid-cols-4'
          }`}
        >
          {(
            [
              { code: 'H' as const, count: summary.H },
              { code: 'S' as const, count: summary.S },
              { code: 'I' as const, count: summary.I },
              { code: 'A' as const, count: summary.A },
              ...(settings.enableLateStatus || summary.T > 0
                ? [{ code: 'T' as const, count: summary.T }]
                : []),
            ] as const
          ).map(({ code, count }) => {
            const meta = STATUS_META[code];
            return (
              <div
                key={code}
                className={`flex flex-col items-center justify-center rounded-lg border px-2 py-2 text-center ${meta.badgeClass}`}
              >
                <span className="text-base font-bold leading-tight tabular-nums sm:text-lg">
                  {count}
                </span>
                <span className="mt-0.5 text-[11px] font-medium leading-none">
                  {meta.shortLabel}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bar Aksi Cepat & Pencarian */}
      <section className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {summary.recordedActive === 0 ? (
            <button
              type="button"
              disabled={isBulkSaving || activeStudents.length === 0}
              onClick={() => handleMarkStudentsPresent(activeStudents, false)}
              className="btn-primary min-h-[44px]"
            >
              <CheckCheck className="h-4 w-4" />
              <span>Tandai Semua Hadir</span>
            </button>
          ) : summary.unmarkedActive.length > 0 ? (
            <>
              <button
                type="button"
                disabled={isBulkSaving}
                onClick={() => handleMarkStudentsPresent(summary.unmarkedActive, false)}
                className="btn-primary min-h-[44px]"
              >
                <CheckCheck className="h-4 w-4" />
                <span>Tandai Sisa Hadir ({summary.unmarkedActive.length})</span>
              </button>
              {summary.hasNonPresentActive && (
                <button
                  type="button"
                  disabled={isBulkSaving}
                  onClick={() => setConfirmOverwriteOpen(true)}
                  className="btn-secondary min-h-[44px]"
                >
                  <span>Reset Semua Hadir</span>
                </button>
              )}
            </>
          ) : summary.hasNonPresentActive ? (
            <button
              type="button"
              disabled={isBulkSaving}
              onClick={() => setConfirmOverwriteOpen(true)}
              className="btn-secondary min-h-[44px]"
            >
              <CheckCheck className="h-4 w-4" />
              <span>Ubah Semua Jadi Hadir</span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="btn-secondary min-h-[44px]"
            >
              <Check className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>Semua Hadir</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="btn-secondary min-h-[44px]"
          >
            <Copy className="h-4 w-4" />
            <span>Salin untuk WhatsApp</span>
          </button>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Cari nama atau ${settings.studentIdLabel}...`}
            aria-label="Cari siswa"
            className="input-field min-h-[44px] pr-9 pl-9"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-700 dark:text-zinc-500 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </section>

      {/* Banner Tips Cepat (bisa ditutup) */}
      {showQuickTip && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-teal-200/80 bg-teal-50/70 px-3.5 py-2.5 text-xs text-teal-950 sm:text-sm dark:border-teal-800/60 dark:bg-teal-950/35 dark:text-teal-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
            <p className="leading-snug">
              <span className="font-semibold">Cara cepat:</span> Tekan tombol{' '}
              <span className="font-semibold">&lsquo;Tandai Semua Hadir&rsquo;</span>, lalu cukup
              ubah siswa yang Sakit, Izin, atau Alfa saja.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowQuickTip(false)}
            aria-label="Tutup panduan cepat"
            title="Tutup panduan"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-teal-700 transition-colors hover:bg-teal-100/80 hover:text-teal-950 dark:text-teal-300 dark:hover:bg-teal-900/60 dark:hover:text-teal-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Daftar Siswa */}
      <section className="surface-card overflow-hidden">
        {/* Bar atas daftar absen: jumlah siswa + indikator otomatis tersimpan */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 bg-stone-50/70 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <span className="text-xs font-semibold text-stone-700 dark:text-zinc-200">
            Daftar Siswa ({filteredStudents.length})
          </span>
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
            <span className="tabular-nums">
              {lastSavedTime ? `Tersimpan pukul ${lastSavedTime}` : 'Otomatis tersimpan'}
            </span>
          </span>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-medium text-stone-700 dark:text-zinc-200">
              Siswa tidak ditemukan
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              Tidak ada siswa yang cocok dengan kata kunci &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="btn-secondary mt-3"
            >
              Tampilkan Semua Siswa
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-stone-200/80 dark:divide-zinc-800">
            {filteredStudents.map((student, index) => {
              const record = recordsByStudentId.get(student.id);
              const currentStatus = record?.status;
              const hasNote = Boolean(record?.note.trim());

              return (
                <li
                  key={student.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-stone-50/70 lg:flex-row lg:items-center lg:justify-between dark:hover:bg-zinc-900/40"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 inline-flex h-6 w-7 shrink-0 items-center justify-center rounded-md bg-stone-100 text-xs font-medium text-stone-600 tabular-nums dark:bg-zinc-800 dark:text-zinc-300">
                      {index + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-stone-900 sm:text-base dark:text-zinc-100">
                          {student.name}
                        </span>
                        {!student.isActive && (
                          <span className="rounded bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium text-stone-600 dark:bg-zinc-800 dark:text-zinc-400">
                            Nonaktif
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 dark:text-zinc-400">
                        <span className="tabular-nums">
                          {settings.studentIdLabel}: {student.studentNumber || '-'}
                        </span>
                        {student.gender && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{student.gender}</span>
                          </>
                        )}
                      </div>

                      {hasNote && (
                        <button
                          type="button"
                          onClick={() => openNoteModal(student)}
                          className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border border-teal-200/90 bg-teal-50/60 px-2.5 py-1 text-left text-xs text-teal-900 hover:border-teal-300 dark:border-teal-800/70 dark:bg-teal-950/40 dark:text-teal-200"
                        >
                          <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                          <span className="truncate">{record?.note}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Tombol Status & Catatan */}
                  <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                    <div
                      className={`grid gap-1.5 sm:flex sm:items-center ${
                        availableStatuses.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
                      }`}
                      role="group"
                      aria-label={`Status kehadiran ${student.name}`}
                    >
                      {availableStatuses.map((code) => {
                        const meta = STATUS_META[code];
                        const isActive = currentStatus === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => handleSetStatus(student, code)}
                            aria-pressed={isActive}
                            aria-label={`${meta.label} untuk ${student.name}`}
                            title={meta.label}
                            className={`flex min-h-[52px] flex-col items-center justify-center rounded-lg border px-2.5 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:min-w-[64px] ${
                              isActive ? meta.pillActive : HIGH_CONTRAST_STATUS_IDLE[code]
                            }`}
                          >
                            <span className="text-base font-bold leading-none">{code}</span>
                            <span
                              className={`mt-1 text-[11px] font-medium leading-none ${
                                isActive ? 'opacity-95' : 'text-stone-600 dark:text-zinc-300'
                              }`}
                            >
                              {meta.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => openNoteModal(student)}
                      aria-label={
                        hasNote
                          ? `Ubah catatan untuk ${student.name}`
                          : `Tambah catatan untuk ${student.name}`
                      }
                      title={hasNote ? `Catatan: ${record?.note}` : 'Tulis alasan sakit, izin, atau keterangan lain'}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:min-h-[52px] ${
                        hasNote
                          ? 'border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-950'
                          : 'border-stone-300 bg-white text-stone-700 hover:border-stone-400 hover:bg-stone-50 hover:text-stone-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-500 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <MessageSquareText className="h-4 w-4 shrink-0" />
                      <span>{hasNote ? 'Ada Catatan' : 'Catatan'}</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Konfirmasi Reset Semua Jadi Hadir */}
      <ConfirmDialog
        open={confirmOverwriteOpen}
        title="Ubah Semua Siswa Jadi Hadir?"
        description="Beberapa siswa pada tanggal ini sudah ditandai Sakit, Izin, Alfa, atau Terlambat. Jika dilanjutkan, status seluruh siswa aktif pada tanggal ini akan diubah menjadi Hadir dan catatan hari ini akan dikosongkan."
        confirmLabel="Ya, Ubah Semua Hadir"
        onCancel={() => setConfirmOverwriteOpen(false)}
        onConfirm={async () => {
          setConfirmOverwriteOpen(false);
          await handleMarkStudentsPresent(activeStudents, true);
        }}
      />

      {/* Modal Catatan Siswa */}
      <Modal
        open={Boolean(noteModalStudent)}
        onClose={() => setNoteModalStudent(null)}
        title={noteModalStudent ? `Catatan · ${noteModalStudent.name}` : 'Catatan Presensi'}
        description={formatDateLong(selectedDate)}
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              {noteModalExistingRecord && (
                <button
                  type="button"
                  onClick={handleDeleteRecordForNoteStudent}
                  className="btn-danger px-3 py-2 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Tanda</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNoteModalStudent(null)}
                className="btn-secondary"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingNote}
                onClick={handleSaveNote}
                className="btn-primary"
              >
                Simpan Catatan
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-zinc-300">
              Status Kehadiran
            </label>
            <div className="flex flex-wrap gap-1.5">
              {availableStatuses.map((code) => {
                const meta = STATUS_META[code];
                const isSelected = noteStatusDraft === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setNoteStatusDraft(code)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      isSelected ? meta.pillActive : meta.pillIdle
                    }`}
                  >
                    <span>{code}</span>
                    <span className="font-medium opacity-90">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="attendance-note-input"
              className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-zinc-300"
            >
              Keterangan / Alasan
            </label>
            <textarea
              id="attendance-note-input"
              rows={3}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Contoh: Demam, surat dokter dari orang tua, acara keluarga..."
              className="input-field resize-none"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-stone-500 dark:text-zinc-400">
              Pilihan Cepat
            </p>
            <div className="flex flex-wrap gap-1.5">
              {noteQuickChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setNoteDraft(chip.label);
                    if (!noteModalExistingRecord) {
                      setNoteStatusDraft(chip.suggestedStatus);
                    }
                  }}
                  className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
