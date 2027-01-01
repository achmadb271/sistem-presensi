import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  CalendarRange,
  Check,
  Database,
  Download,
  HardDrive,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Save,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';
import {
  createId,
  db,
  getStorageEstimate,
  requestPersistentStorage,
  resetAllData,
  updateSettings,
} from '../db/database';
import { loadDemoData } from '../db/demoData';
import type {
  AppSettings,
  BackupPayload,
  Semester,
  SemesterType,
  ThemePreference,
} from '../types';
import {
  exportBackupJson,
  parseAndValidateBackupFile,
  restoreBackupPayload,
  shareBackupJson,
} from '../utils/backup';
import { daysSinceIso, formatDateMedium, getDefaultSemesterPreset } from '../utils/date';

const STUDENT_ID_PRESETS = ['No. Absen', 'NIS', 'NISN'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatIsoDateTime(iso: string | null): string {
  if (!iso) return 'Belum pernah dicadangkan';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Belum pernah dicadangkan';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

interface SemesterFormState {
  id: string | null;
  name: string;
  academicYear: string;
  type: SemesterType;
  startDate: string;
  endDate: string;
}

export function SettingsPage({
  settings,
  semesters,
  activeSemesterId,
  onSelectSemester,
  themePreference,
  onChangeTheme,
  isDark,
  onAfterDataResetOrRestore,
  fontSize = 'normal',
  onChangeFontSize,
  onOpenGuide,
  onOpenInstallGuide,
}: {
  settings: AppSettings;
  semesters: Semester[];
  activeSemesterId: string | null;
  onSelectSemester: (id: string) => void;
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  isDark: boolean;
  onAfterDataResetOrRestore: () => void;
  fontSize?: 'normal' | 'large';
  onChangeFontSize?: (size: 'normal' | 'large') => void;
  onOpenGuide?: () => void;
  onOpenInstallGuide?: () => void;
}) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // System dark mode detection for accurate "Sistem (Saat ini Gelap/Terang)" label
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return isDark;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Form state for rules + school profile + signatures
  const [studentIdLabel, setStudentIdLabel] = useState(settings.studentIdLabel);
  const [alfaWarningThreshold, setAlfaWarningThreshold] = useState(
    String(settings.alfaWarningThreshold)
  );
  const [enableLateStatus, setEnableLateStatus] = useState(settings.enableLateStatus);
  const [lateCountsAsPresent, setLateCountsAsPresent] = useState(settings.lateCountsAsPresent);

  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [schoolSubtitle, setSchoolSubtitle] = useState(settings.schoolSubtitle);
  const [city, setCity] = useState(settings.city);
  const [leftSignerTitle, setLeftSignerTitle] = useState(settings.leftSignerTitle);
  const [leftSignerName, setLeftSignerName] = useState(settings.leftSignerName);
  const [leftSignerNip, setLeftSignerNip] = useState(settings.leftSignerNip);
  const [rightSignerTitle, setRightSignerTitle] = useState(settings.rightSignerTitle);
  const [rightSignerName, setRightSignerName] = useState(settings.rightSignerName);
  const [rightSignerNip, setRightSignerNip] = useState(settings.rightSignerNip);

  const [savingSettings, setSavingSettings] = useState(false);

  // Sync local form state whenever settings from IndexedDB updates (e.g. after restore/reset)
  useEffect(() => {
    setStudentIdLabel(settings.studentIdLabel);
    setAlfaWarningThreshold(String(settings.alfaWarningThreshold));
    setEnableLateStatus(settings.enableLateStatus);
    setLateCountsAsPresent(settings.lateCountsAsPresent);
    setSchoolName(settings.schoolName);
    setSchoolSubtitle(settings.schoolSubtitle);
    setCity(settings.city);
    setLeftSignerTitle(settings.leftSignerTitle);
    setLeftSignerName(settings.leftSignerName);
    setLeftSignerNip(settings.leftSignerNip);
    setRightSignerTitle(settings.rightSignerTitle);
    setRightSignerName(settings.rightSignerName);
    setRightSignerNip(settings.rightSignerNip);
  }, [settings]);

  // Storage info state
  const [storageSupported, setStorageSupported] = useState<boolean>(true);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [storageEstimate, setStorageEstimate] = useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);
  const [requestingPersist, setRequestingPersist] = useState(false);

  const refreshStorageStatus = async () => {
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      try {
        const persisted = await navigator.storage.persisted();
        setStorageSupported(true);
        setStoragePersisted(persisted);
      } catch {
        setStorageSupported(false);
        setStoragePersisted(false);
      }
    } else {
      setStorageSupported(false);
      setStoragePersisted(false);
    }
    const est = await getStorageEstimate();
    setStorageEstimate(est);
  };

  useEffect(() => {
    void refreshStorageStatus();
  }, []);

  // Semester management modal & confirm delete
  const [semesterModalOpen, setSemesterModalOpen] = useState(false);
  const [semesterForm, setSemesterForm] = useState<SemesterFormState>(() => {
    const preset = getDefaultSemesterPreset();
    return {
      id: null,
      ...preset,
    };
  });
  const [semesterFormError, setSemesterFormError] = useState('');
  const [savingSemester, setSavingSemester] = useState(false);
  const [deletingSemester, setDeletingSemester] = useState<Semester | null>(null);

  // Backup / Restore / Demo / Reset states
  const [backingUp, setBackingUp] = useState(false);
  const [sharingBackup, setSharingBackup] = useState(false);
  const [pendingRestorePayload, setPendingRestorePayload] = useState<BackupPayload | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const sortedSemesters = useMemo(
    () => [...semesters].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [semesters]
  );

  const hasUnsavedChanges = useMemo(() => {
    const parsedThreshold = Math.max(1, parseInt(alfaWarningThreshold, 10) || 1);
    return (
      studentIdLabel !== settings.studentIdLabel ||
      parsedThreshold !== settings.alfaWarningThreshold ||
      enableLateStatus !== settings.enableLateStatus ||
      lateCountsAsPresent !== settings.lateCountsAsPresent ||
      schoolName !== settings.schoolName ||
      schoolSubtitle !== settings.schoolSubtitle ||
      city !== settings.city ||
      leftSignerTitle !== settings.leftSignerTitle ||
      leftSignerName !== settings.leftSignerName ||
      leftSignerNip !== settings.leftSignerNip ||
      rightSignerTitle !== settings.rightSignerTitle ||
      rightSignerName !== settings.rightSignerName ||
      rightSignerNip !== settings.rightSignerNip
    );
  }, [
    studentIdLabel,
    alfaWarningThreshold,
    enableLateStatus,
    lateCountsAsPresent,
    schoolName,
    schoolSubtitle,
    city,
    leftSignerTitle,
    leftSignerName,
    leftSignerNip,
    rightSignerTitle,
    rightSignerName,
    rightSignerNip,
    settings,
  ]);

  const handleSaveSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanedThreshold = Math.max(1, Math.floor(Number(alfaWarningThreshold) || 1));
    const cleanedLabel = studentIdLabel.trim() || 'No. Absen';

    setSavingSettings(true);
    try {
      await updateSettings({
        studentIdLabel: cleanedLabel,
        alfaWarningThreshold: cleanedThreshold,
        enableLateStatus,
        lateCountsAsPresent,
        schoolName: schoolName.trim(),
        schoolSubtitle: schoolSubtitle.trim(),
        city: city.trim(),
        leftSignerTitle: leftSignerTitle.trim(),
        leftSignerName: leftSignerName.trim(),
        leftSignerNip: leftSignerNip.trim(),
        rightSignerTitle: rightSignerTitle.trim(),
        rightSignerName: rightSignerName.trim(),
        rightSignerNip: rightSignerNip.trim(),
      });
      setAlfaWarningThreshold(String(cleanedThreshold));
      setStudentIdLabel(cleanedLabel);
      showToast('Pengaturan berhasil disimpan.', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal menyimpan pengaturan.',
        'error'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const openAddSemesterModal = () => {
    const preset = getDefaultSemesterPreset();
    setSemesterForm({
      id: null,
      name: preset.name,
      academicYear: preset.academicYear,
      type: preset.type,
      startDate: preset.startDate,
      endDate: preset.endDate,
    });
    setSemesterFormError('');
    setSemesterModalOpen(true);
  };

  const openEditSemesterModal = (sem: Semester) => {
    setSemesterForm({
      id: sem.id,
      name: sem.name,
      academicYear: sem.academicYear,
      type: sem.type,
      startDate: sem.startDate,
      endDate: sem.endDate,
    });
    setSemesterFormError('');
    setSemesterModalOpen(true);
  };

  const handleSaveSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = semesterForm.name.trim();
    const academicYear = semesterForm.academicYear.trim();

    if (!name) {
      setSemesterFormError('Nama semester wajib diisi.');
      return;
    }
    if (!academicYear) {
      setSemesterFormError('Tahun ajaran wajib diisi (contoh: 2025/2026).');
      return;
    }
    if (!semesterForm.startDate || !semesterForm.endDate) {
      setSemesterFormError('Tanggal mulai dan selesai wajib diisi.');
      return;
    }
    if (semesterForm.startDate > semesterForm.endDate) {
      setSemesterFormError('Tanggal mulai tidak boleh lebih besar dari tanggal selesai.');
      return;
    }

    setSavingSemester(true);
    try {
      if (semesterForm.id) {
        await db.semesters.update(semesterForm.id, {
          name,
          academicYear,
          type: semesterForm.type,
          startDate: semesterForm.startDate,
          endDate: semesterForm.endDate,
        });
        showToast('Semester berhasil diperbarui.', 'success');
      } else {
        const newId = createId('sem');
        await db.semesters.put({
          id: newId,
          name,
          academicYear,
          type: semesterForm.type,
          startDate: semesterForm.startDate,
          endDate: semesterForm.endDate,
          createdAt: new Date().toISOString(),
        });
        onSelectSemester(newId);
        showToast('Semester baru ditambahkan dan diaktifkan.', 'success');
      }
      setSemesterModalOpen(false);
    } catch (error) {
      setSemesterFormError(
        error instanceof Error ? error.message : 'Gagal menyimpan data semester.'
      );
    } finally {
      setSavingSemester(false);
    }
  };

  const handleConfirmDeleteSemester = async () => {
    if (!deletingSemester) return;
    if (semesters.length <= 1) {
      showToast('Minimal harus ada 1 semester aktif.', 'error');
      setDeletingSemester(null);
      return;
    }

    const target = deletingSemester;
    setDeletingSemester(null);

    try {
      await db.semesters.delete(target.id);
      if (activeSemesterId === target.id) {
        const fallback = sortedSemesters.find((s) => s.id !== target.id);
        if (fallback) {
          onSelectSemester(fallback.id);
        }
      }
      showToast(`Semester "${target.name}" berhasil dihapus.`, 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal menghapus semester.',
        'error'
      );
    }
  };

  const handleRequestPersist = async () => {
    setRequestingPersist(true);
    try {
      const res = await requestPersistentStorage();
      setStorageSupported(res.supported);
      setStoragePersisted(res.persisted);
      if (res.persisted) {
        showToast('Perlindungan penyimpanan perangkat sudah aktif.', 'success');
      } else {
        showToast(
          'Browser belum mengizinkan perlindungan otomatis. Anda tetap aman selama rutin menekan "Simpan Cadangan Data".',
          'info'
        );
      }
    } finally {
      setRequestingPersist(false);
    }
  };

  const handleBackupDownload = async () => {
    if (backingUp || sharingBackup) return;
    setBackingUp(true);
    try {
      await exportBackupJson();
      showToast('File cadangan data berhasil disimpan ke perangkat Anda.', 'success');
      void refreshStorageStatus();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal membuat file cadangan data.',
        'error'
      );
    } finally {
      setBackingUp(false);
    }
  };

  const handleShareBackup = async () => {
    if (sharingBackup || backingUp) return;
    setSharingBackup(true);
    try {
      const { mode } = await shareBackupJson();
      if (mode === 'shared') {
        showToast('Cadangan data berhasil dibagikan!', 'success');
        void refreshStorageStatus();
      } else if (mode === 'downloaded') {
        showToast(
          'File cadangan diunduh. Bapak/Ibu bisa kirim file tersebut ke WhatsApp sendiri atau Google Drive.',
          'info'
        );
        void refreshStorageStatus();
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

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const payload = await parseAndValidateBackupFile(file);
      setPendingRestorePayload(payload);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : 'File cadangan tidak cocok atau rusak. Pastikan Anda memilih file dari PresensiKu.',
        'error'
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestorePayload || restoring) return;
    setRestoring(true);
    const payload = pendingRestorePayload;
    setPendingRestorePayload(null);

    try {
      const counts = await restoreBackupPayload(payload);
      showToast(
        `Data berhasil dipulihkan: ${counts.classes} kelas, ${counts.students} siswa, ${counts.attendance} catatan absen.`,
        'success'
      );
      onAfterDataResetOrRestore();
      void refreshStorageStatus();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal memulihkan data cadangan.',
        'error'
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleLoadDemo = async () => {
    if (loadingDemo) return;
    setLoadingDemo(true);
    try {
      await loadDemoData();
      showToast('Data contoh kelas dan absensi berhasil dimuat.', 'success');
      onAfterDataResetOrRestore();
      void refreshStorageStatus();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal memuat data contoh.',
        'error'
      );
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleConfirmResetAll = async () => {
    setConfirmResetOpen(false);
    try {
      await resetAllData();
      showToast('Seluruh data berhasil dihapus dan dikembalikan ke awal.', 'success');
      onAfterDataResetOrRestore();
      void refreshStorageStatus();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Gagal menghapus data.',
        'error'
      );
    }
  };

  const daysSinceLastBackup = daysSinceIso(settings.lastBackupAt);

  const systemEffectiveLabel =
    themePreference === 'system'
      ? isDark
        ? 'Gelap'
        : 'Terang'
      : systemPrefersDark
        ? 'Gelap'
        : 'Terang';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-zinc-100">
          Pengaturan & Cadangan Data
        </h1>
        <p className="mt-0.5 text-sm text-stone-600 dark:text-zinc-400">
          Atur kenyamanan tampilan, aturan absensi, kop & tanda tangan cetak PDF, semester aktif,
          serta cadangan data agar selalu aman.
        </p>
      </div>

      {/* Section 0: Help & User Guide */}
      <section className="surface-card border-teal-200/80 bg-teal-50/40 p-5 sm:p-6 dark:border-teal-900/60 dark:bg-teal-950/20">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-white text-teal-700 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-400">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
              Bantuan & Panduan Cara Pakai
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-600 sm:text-sm dark:text-zinc-300">
              Masih bingung cara menambah siswa, mengisi absen harian, atau menyimpan cadangan
              data? Baca panduan singkat langkah demi langkah kapan saja.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenGuide?.()}
                className="btn-primary px-5 py-3 text-sm"
              >
                <BookOpen className="h-4 w-4" />
                <span>Buka Panduan Cara Pakai</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInstallGuide?.()}
                className="btn-secondary px-4 py-3 text-sm"
              >
                <Smartphone className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span>Cara Pasang di Layar HP (Android & iPhone)</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Appearance & Reading Comfort */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <Type className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
              Tampilan & Kenyamanan Baca
            </h2>
            <p className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
              Atur ukuran huruf dan warna layar agar mata tetap nyaman saat mencatat absensi.
            </p>
          </div>
        </div>

        {/* Font Size Choice */}
        <div className="mt-5">
          <div className="text-xs font-semibold text-stone-700 dark:text-zinc-300">
            Ukuran Teks
          </div>
          <div
            role="radiogroup"
            aria-label="Pilihan Ukuran Teks"
            className="mt-2.5 grid gap-2.5 sm:grid-cols-2"
          >
            {(
              [
                {
                  id: 'normal' as const,
                  label: 'Normal',
                  desc: 'Ukuran huruf standar dan ringkas untuk menampilkan banyak baris sekaligus.',
                  sampleClass: 'text-sm',
                },
                {
                  id: 'large' as const,
                  label: 'Besar — Lebih Nyaman Dibaca',
                  desc: 'Huruf dan jarak baca lebih besar agar lebih jelas dan tidak melelahkan mata.',
                  sampleClass: 'text-lg',
                },
              ] as const
            ).map((opt) => {
              const selected = fontSize === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChangeFontSize?.(opt.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-teal-600 bg-teal-50/60 text-stone-900 dark:border-teal-500 dark:bg-teal-950/40 dark:text-zinc-100'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50/80 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-semibold ${opt.sampleClass} ${
                      selected
                        ? 'border-teal-300 bg-white text-teal-800 dark:border-teal-700 dark:bg-teal-950/70 dark:text-teal-300'
                        : 'border-stone-200 bg-stone-50 text-stone-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    Aa
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-snug">{opt.label}</div>
                    <div className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
                      {opt.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Theme Choice */}
        <div className="mt-5 border-t border-stone-200/80 pt-5 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-700 dark:text-zinc-300">
              Warna Layar (Tema)
            </span>
            <span className="text-xs text-stone-500 dark:text-zinc-400">
              Aktif saat ini: <span className="font-medium text-stone-700 dark:text-zinc-200">{isDark ? 'Gelap' : 'Terang'}</span>
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Pilihan Tema"
            className="mt-2.5 grid gap-2.5 sm:grid-cols-3"
          >
            {(
              [
                {
                  id: 'system' as ThemePreference,
                  label: 'Ikuti HP/Laptop',
                  desc: `Otomatis (${systemEffectiveLabel})`,
                  icon: Monitor,
                },
                {
                  id: 'light' as ThemePreference,
                  label: 'Terang',
                  desc: 'Latar cerah untuk ruang kelas',
                  icon: Sun,
                },
                {
                  id: 'dark' as ThemePreference,
                  label: 'Gelap',
                  desc: 'Nyaman di ruangan redup',
                  icon: Moon,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = themePreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChangeTheme(opt.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-teal-600 bg-teal-50/60 text-stone-900 dark:border-teal-500 dark:bg-teal-950/40 dark:text-zinc-100'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50/80 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      selected
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-stone-400 dark:text-zinc-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium leading-snug">{opt.label}</div>
                    <div className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
                      {opt.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Form wrapping Rules + School Profile & Signatures */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Section 2: Rules & Columns */}
        <section className="surface-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Aturan Absensi & Penamaan Nomor Siswa
              </h2>
              <p className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
                Sesuaikan sebutan nomor induk siswa, batas peringatan alfa, dan pilihan status
                terlambat.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="student-id-label"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Sebutan Nomor Induk Siswa
              </label>
              <input
                id="student-id-label"
                type="text"
                value={studentIdLabel}
                onChange={(e) => setStudentIdLabel(e.target.value)}
                placeholder="No. Absen"
                maxLength={24}
                className="input-field mt-1.5"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-stone-500 dark:text-zinc-400">Pilihan cepat:</span>
                {STUDENT_ID_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setStudentIdLabel(preset)}
                    className={`rounded-md border px-2 py-0.5 text-xs font-medium transition-colors ${
                      studentIdLabel.trim() === preset
                        ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                        : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="alfa-threshold"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Batas Peringatan Siswa Sering Alfa (Hari)
              </label>
              <input
                id="alfa-threshold"
                type="number"
                min={1}
                max={99}
                value={alfaWarningThreshold}
                onChange={(e) => setAlfaWarningThreshold(e.target.value)}
                className="input-field mt-1.5 tabular-nums"
              />
              <p className="mt-1.5 text-[11px] text-stone-500 dark:text-zinc-400">
                Siswa dengan jumlah Alfa ≥ angka ini akan diberi tanda perhatian di Beranda & Rekap.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3 border-t border-stone-200/80 pt-4 dark:border-zinc-800">
            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-stone-200/80 p-3.5 transition-colors hover:bg-stone-50/70 dark:border-zinc-800 dark:hover:bg-zinc-900/50">
              <div>
                <div className="text-sm font-medium text-stone-900 dark:text-zinc-100">
                  Aktifkan Status Terlambat (T)
                </div>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                  Menambahkan pilihan tombol T (Terlambat) pada lembar absen harian dan kolom rekap.
                </p>
              </div>
              <input
                type="checkbox"
                checked={enableLateStatus}
                onChange={(e) => setEnableLateStatus(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-stone-300 text-teal-700 focus:ring-teal-600 dark:border-zinc-600 dark:bg-zinc-900"
              />
            </label>

            <label
              className={`flex items-start justify-between gap-4 rounded-xl border border-stone-200/80 p-3.5 transition-colors dark:border-zinc-800 ${
                enableLateStatus
                  ? 'cursor-pointer hover:bg-stone-50/70 dark:hover:bg-zinc-900/50'
                  : 'cursor-not-allowed opacity-60'
              }`}
            >
              <div>
                <div className="text-sm font-medium text-stone-900 dark:text-zinc-100">
                  Terlambat tetap dihitung Hadir pada persentase
                </div>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                  Jika aktif, status Terlambat (T) ikut menambah persentase kehadiran siswa.
                </p>
              </div>
              <input
                type="checkbox"
                checked={lateCountsAsPresent}
                disabled={!enableLateStatus}
                onChange={(e) => setLateCountsAsPresent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-stone-300 text-teal-700 focus:ring-teal-600 disabled:cursor-not-allowed dark:border-zinc-600 dark:bg-zinc-900"
              />
            </label>
          </div>
        </section>

        {/* Section 3: School Profile & PDF Signatures */}
        <section className="surface-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Profil Sekolah & Tanda Tangan Laporan PDF
              </h2>
              <p className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
                Nama sekolah, alamat, dan tanda tangan di bawah ini otomatis muncul saat Anda
                mengunduh laporan PDF atau Excel.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="school-name"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Nama Sekolah / Madrasah
              </label>
              <input
                id="school-name"
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Contoh: SMP Negeri 1 Nusantara"
                className="input-field mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="school-subtitle"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Alamat Sekolah (Opsional)
              </label>
              <input
                id="school-subtitle"
                type="text"
                value={schoolSubtitle}
                onChange={(e) => setSchoolSubtitle(e.target.value)}
                placeholder="Contoh: Jl. Pendidikan No. 12, Kec. Sukajadi"
                className="input-field mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="school-city"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Nama Kota (Tertulis di Sebelah Tanggal Laporan)
              </label>
              <input
                id="school-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Contoh: Bandung"
                className="input-field mt-1.5"
              />
            </div>
          </div>

          <div className="mt-6 grid gap-4 border-t border-stone-200/80 pt-5 sm:grid-cols-2 dark:border-zinc-800">
            {/* Left Signer */}
            <div className="surface-subtle space-y-3 p-4">
              <h3 className="text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Tanda Tangan Kiri (Contoh: Kepala Sekolah)
              </h3>
              <div>
                <label
                  htmlFor="left-signer-title"
                  className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
                >
                  Jabatan
                </label>
                <textarea
                  id="left-signer-title"
                  rows={2}
                  value={leftSignerTitle}
                  onChange={(e) => setLeftSignerTitle(e.target.value)}
                  placeholder={'Mengetahui,\nKepala Sekolah'}
                  className="input-field mt-1 resize-none"
                />
              </div>
              <div>
                <label
                  htmlFor="left-signer-name"
                  className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
                >
                  Nama Lengkap & Gelar
                </label>
                <input
                  id="left-signer-name"
                  type="text"
                  value={leftSignerName}
                  onChange={(e) => setLeftSignerName(e.target.value)}
                  placeholder="Drs. Hendra Wijaya, M.Pd."
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="left-signer-nip"
                  className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
                >
                  NIP / NUPTK (Opsional)
                </label>
                <input
                  id="left-signer-nip"
                  type="text"
                  value={leftSignerNip}
                  onChange={(e) => setLeftSignerNip(e.target.value)}
                  placeholder="19720415 199802 1 003"
                  className="input-field mt-1 tabular-nums"
                />
              </div>
            </div>

            {/* Right Signer */}
            <div className="surface-subtle space-y-3 p-4">
              <h3 className="text-xs font-semibold text-stone-700 dark:text-zinc-300">
                Tanda Tangan Kanan (Contoh: Wali Kelas)
              </h3>
              <div>
                <label
                  htmlFor="right-signer-title"
                  className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
                >
                  Jabatan
                </label>
                <textarea
                  id="right-signer-title"
                  rows={2}
                  value={rightSignerTitle}
                  onChange={(e) => setRightSignerTitle(e.target.value)}
                  placeholder="Wali Kelas"
                  className="input-field mt-1 resize-none"
                />
              </div>
              <div>
                <label
                  htmlFor="right-signer-name"
                  className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
                >
                  Nama Lengkap & Gelar
                </label>
                <input
                  id="right-signer-name"
                  type="text"
                  value={rightSignerName}
                  onChange={(e) => setRightSignerName(e.target.value)}
                  placeholder="Ratna Dewi, S.Pd."
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="right-signer-nip"
                  className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
                >
                  NIP / NUPTK (Opsional)
                </label>
                <input
                  id="right-signer-nip"
                  type="text"
                  value={rightSignerNip}
                  onChange={(e) => setRightSignerNip(e.target.value)}
                  placeholder="19880921 201403 2 005"
                  className="input-field mt-1 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/80 pt-4 dark:border-zinc-800">
            <span className="text-xs text-stone-500 dark:text-zinc-400">
              {hasUnsavedChanges
                ? 'Ada perubahan yang belum disimpan.'
                : 'Semua perubahan pengaturan sudah tersimpan.'}
            </span>
            <button
              type="submit"
              disabled={savingSettings}
              className="btn-primary"
            >
              <Save className="h-4 w-4" />
              <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>
          </div>
        </section>
      </form>

      {/* Section 4: Semester Management */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 px-5 py-4 sm:px-6 dark:border-zinc-800">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              <CalendarRange className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Daftar Semester & Tahun Ajaran
              </h2>
              <p className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
                Atur rentang tanggal semester aktif agar rekap kehadiran terhitung sesuai periode.
              </p>
            </div>
          </div>
          <button type="button" onClick={openAddSemesterModal} className="btn-secondary">
            <Plus className="h-4 w-4" />
            <span>Tambah Semester</span>
          </button>
        </div>

        <ul className="divide-y divide-stone-200/80 dark:divide-zinc-800">
          {sortedSemesters.map((sem) => {
            const isActive = sem.id === activeSemesterId;
            return (
              <li
                key={sem.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-stone-900 dark:text-zinc-100">
                      {sem.name}
                    </span>
                    <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium capitalize text-stone-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                      {sem.type}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
                        <Check className="h-3 w-3" />
                        Aktif
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                    <span className="tabular-nums">TA {sem.academicYear}</span>
                    <span>•</span>
                    <span className="tabular-nums">
                      {formatDateMedium(sem.startDate)} – {formatDateMedium(sem.endDate)}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSemester(sem.id);
                        showToast(`Semester "${sem.name}" diaktifkan.`, 'info');
                      }}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Jadikan Aktif
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditSemesterModal(sem)}
                    aria-label={`Edit ${sem.name}`}
                    className="rounded-lg border border-stone-200 p-2 text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingSemester(sem)}
                    disabled={semesters.length <= 1}
                    title={
                      semesters.length <= 1
                        ? 'Minimal harus ada 1 semester'
                        : `Hapus ${sem.name}`
                    }
                    aria-label={`Hapus ${sem.name}`}
                    className="rounded-lg border border-stone-200 p-2 text-stone-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-red-900/70 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Section 5: Cadangan & Keamanan Data */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
              Cadangan & Keamanan Data
            </h2>
            <p className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
              Seluruh data absensi tersimpan langsung di HP atau laptop Anda tanpa perlu internet.
              Simpan file cadangan secara berkala agar data tetap aman.
            </p>
          </div>
        </div>

        {/* Storage Status Grid */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="surface-subtle p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-zinc-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
              <span>Perlindungan Penyimpanan Perangkat</span>
            </div>
            <div className="mt-1.5 text-sm font-semibold text-stone-900 dark:text-zinc-100">
              {!storageSupported
                ? 'Belum Tersedia di Browser Ini'
                : storagePersisted === null
                  ? 'Memeriksa...'
                  : storagePersisted
                    ? 'Aktif (Data Terlindungi)'
                    : 'Belum Aktif'}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-stone-500 dark:text-zinc-400">
              Mencegah HP/browser menghapus data absen secara otomatis saat memori penuh.
            </p>
            {storageSupported && storagePersisted === false && (
              <button
                type="button"
                onClick={handleRequestPersist}
                disabled={requestingPersist}
                className="mt-2 text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
              >
                {requestingPersist ? 'Mengaktifkan...' : 'Aktifkan perlindungan sekarang'}
              </button>
            )}
          </div>

          <div className="surface-subtle p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-zinc-300">
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-stone-500 dark:text-zinc-400" />
              <span>Ruang Memori Terpakai</span>
            </div>
            <div className="mt-1.5 text-sm font-semibold tabular-nums text-stone-900 dark:text-zinc-100">
              {storageEstimate ? formatBytes(storageEstimate.usageBytes) : 'Tidak tersedia'}
            </div>
            {storageEstimate && storageEstimate.quotaBytes > 0 && (
              <div className="mt-1 text-[11px] tabular-nums text-stone-500 dark:text-zinc-400">
                dari kapasitas {formatBytes(storageEstimate.quotaBytes)}
              </div>
            )}
          </div>

          <div className="surface-subtle p-3.5">
            <div className="text-xs font-medium text-stone-600 dark:text-zinc-300">
              Cadangan Data Terakhir
            </div>
            <div className="mt-1.5 text-sm font-semibold text-stone-900 dark:text-zinc-100">
              {formatIsoDateTime(settings.lastBackupAt)}
            </div>
            {daysSinceLastBackup !== null && (
              <div className="mt-1 text-[11px] tabular-nums text-stone-500 dark:text-zinc-400">
                {daysSinceLastBackup === 0
                  ? 'Hari ini'
                  : `${daysSinceLastBackup} hari yang lalu`}
              </div>
            )}
          </div>
        </div>

        {/* Backup & Restore Actions */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleBackupDownload}
            disabled={backingUp || sharingBackup}
            className="btn-primary"
          >
            <Download className="h-4 w-4" />
            <span>{backingUp ? 'Menyiapkan Cadangan...' : 'Simpan Cadangan Data'}</span>
          </button>

          <button
            type="button"
            onClick={handleShareBackup}
            disabled={sharingBackup || backingUp}
            className="btn-secondary"
          >
            <Share2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <span>{sharingBackup ? 'Menyiapkan...' : 'Bagikan ke WA / Drive'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={restoring}
            className="btn-secondary"
          >
            <Upload className="h-4 w-4" />
            <span>{restoring ? 'Memulihkan...' : 'Pulihkan dari File Cadangan'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleBackupFileSelected}
            className="hidden"
          />
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
          Tips: Bapak/Ibu bisa langsung mengirim file cadangan ke chat WhatsApp sendiri atau
          menyimpannya di Google Drive supaya aman jika ganti HP.
        </p>

        {/* Demo & Reset Sub-section */}
        <div className="mt-6 border-t border-stone-200/80 pt-5 dark:border-zinc-800">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            Latihan & Bersihkan Data
          </h3>
          <p className="mt-1 text-xs text-stone-600 dark:text-zinc-400">
            Ingin mencoba dulu sebelum memakai data asli? Muat data contoh untuk latihan, atau
            bersihkan seluruh data untuk memulai tahun ajaran baru dari nol.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={loadingDemo}
              className="btn-secondary"
            >
              <Sparkles className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>
                {loadingDemo ? 'Memuat Data Contoh...' : 'Muat Data Contoh (Untuk Latihan)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="btn-danger"
            >
              <Trash2 className="h-4 w-4" />
              <span>Hapus Semua Data</span>
            </button>
          </div>
        </div>
      </section>

      {/* Semester Add/Edit Modal */}
      <Modal
        open={semesterModalOpen}
        onClose={() => setSemesterModalOpen(false)}
        title={semesterForm.id ? 'Ubah Semester' : 'Tambah Semester Baru'}
        description="Tentukan nama, tahun ajaran, jenis semester, dan rentang tanggal efektifnya."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSemesterModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              form="semester-form"
              disabled={savingSemester}
              className="btn-primary"
            >
              {savingSemester ? 'Menyimpan...' : 'Simpan Semester'}
            </button>
          </>
        }
      >
        <form id="semester-form" onSubmit={handleSaveSemester} className="space-y-4">
          {semesterFormError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
              {semesterFormError}
            </div>
          )}

          <div>
            <label
              htmlFor="sem-name"
              className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
            >
              Nama Semester
            </label>
            <input
              id="sem-name"
              type="text"
              value={semesterForm.name}
              onChange={(e) => setSemesterForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Semester Ganjil 2025/2026"
              className="input-field mt-1"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="sem-year"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Tahun Ajaran
              </label>
              <input
                id="sem-year"
                type="text"
                value={semesterForm.academicYear}
                onChange={(e) => setSemesterForm((f) => ({ ...f, academicYear: e.target.value }))}
                placeholder="2025/2026"
                className="input-field mt-1 tabular-nums"
                required
              />
            </div>

            <div>
              <label
                htmlFor="sem-type"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Tipe Semester
              </label>
              <select
                id="sem-type"
                value={semesterForm.type}
                onChange={(e) =>
                  setSemesterForm((f) => ({ ...f, type: e.target.value as SemesterType }))
                }
                className="input-field mt-1"
              >
                <option value="ganjil">Ganjil</option>
                <option value="genap">Genap</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="sem-start"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Tanggal Mulai
              </label>
              <input
                id="sem-start"
                type="date"
                value={semesterForm.startDate}
                onChange={(e) => setSemesterForm((f) => ({ ...f, startDate: e.target.value }))}
                className="input-field mt-1 tabular-nums"
                required
              />
            </div>

            <div>
              <label
                htmlFor="sem-end"
                className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Tanggal Selesai
              </label>
              <input
                id="sem-end"
                type="date"
                value={semesterForm.endDate}
                onChange={(e) => setSemesterForm((f) => ({ ...f, endDate: e.target.value }))}
                className="input-field mt-1 tabular-nums"
                required
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Semester */}
      <ConfirmDialog
        open={Boolean(deletingSemester)}
        title="Hapus Semester?"
        description={
          deletingSemester
            ? `Semester "${deletingSemester.name}" akan dihapus dari daftar periode. Data absensi yang sudah tercatat tidak akan terhapus.`
            : ''
        }
        confirmLabel="Hapus Semester"
        danger
        onConfirm={handleConfirmDeleteSemester}
        onCancel={() => setDeletingSemester(null)}
      />

      {/* Confirm Restore Backup */}
      <ConfirmDialog
        open={Boolean(pendingRestorePayload)}
        title="Pulihkan Data dari File Cadangan?"
        description={
          pendingRestorePayload
            ? `File cadangan ini berisi ${pendingRestorePayload.data.semesters.length} semester, ${pendingRestorePayload.data.classes.length} kelas, ${pendingRestorePayload.data.students.length} siswa, dan ${pendingRestorePayload.data.attendance.length} catatan absensi. Data yang ada saat ini di perangkat akan diganti dengan isi file cadangan ini.`
            : ''
        }
        confirmLabel="Ya, Pulihkan Data"
        onConfirm={handleConfirmRestore}
        onCancel={() => setPendingRestorePayload(null)}
      />

      {/* Confirm Reset All Data */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="Hapus Semua Data?"
        description='Seluruh kelas, daftar siswa, catatan absensi, dan pengaturan akan dihapus permanen dari perangkat ini. Pastikan Anda sudah menekan "Simpan Cadangan Data" terlebih dahulu jika data masih dibutuhkan.'
        confirmLabel="Ya, Hapus Semua Data"
        danger
        onConfirm={handleConfirmResetAll}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
