import { useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Info,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { createId, db } from '../db/database';
import type {
  AppSettings,
  Gender,
  ImportedStudentCandidate,
  PageId,
  SchoolClass,
  Semester,
  Student,
} from '../types';
import { downloadStudentImportTemplate, parseStudentImportFile } from '../utils/exportExcel';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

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

export function StudentsPage({
  classes,
  activeClassId,
  onSelectClass,
  activeSemester,
  settings,
  onNavigate,
}: {
  classes: SchoolClass[];
  activeClassId: string | null;
  onSelectClass: (id: string | null) => void;
  activeSemester: Semester | null;
  settings: AppSettings;
  onNavigate: (page: PageId) => void;
}) {
  const { showToast } = useToast();
  const studentIdLabel = settings.studentIdLabel.trim() || 'No. Absen';
  const studentIdPlaceholder = studentIdLabel.toLowerCase().includes('absen')
    ? 'Contoh: 01'
    : 'Contoh: 2025001';

  // Class modal state
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [classNameInput, setClassNameInput] = useState('');
  const [classYearInput, setClassYearInput] = useState('');
  const [classHomeroomInput, setClassHomeroomInput] = useState('');
  const [copySourceClassId, setCopySourceClassId] = useState('');
  const [classFormError, setClassFormError] = useState('');
  const [isSavingClass, setIsSavingClass] = useState(false);

  // Class archive / delete state
  const [showArchivedClasses, setShowArchivedClasses] = useState(false);
  const [deleteClassTarget, setDeleteClassTarget] = useState<SchoolClass | null>(null);

  // Student list filters
  const [searchQuery, setSearchQuery] = useState('');
  const [showInactiveStudents, setShowInactiveStudents] = useState(false);

  // Student modal state
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentNameInput, setStudentNameInput] = useState('');
  const [studentNumberInput, setStudentNumberInput] = useState('');
  const [studentGenderInput, setStudentGenderInput] = useState<Gender>('');
  const [studentFormError, setStudentFormError] = useState('');
  const [isSavingStudent, setIsSavingStudent] = useState(false);

  // Student delete confirmation
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<Student | null>(null);

  // Import Excel/CSV wizard modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importCandidates, setImportCandidates] = useState<ImportedStudentCandidate[]>([]);
  const [importParseError, setImportParseError] = useState('');
  const [isParsingImport, setIsParsingImport] = useState(false);
  const [isSavingImport, setIsSavingImport] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allStudents = useLiveQuery(() => db.students.toArray(), []);

  const studentCountsByClass = useMemo(() => {
    const map = new Map<string, { active: number; total: number }>();
    for (const s of allStudents ?? []) {
      const current = map.get(s.classId) ?? { active: 0, total: 0 };
      current.total += 1;
      if (s.isActive) current.active += 1;
      map.set(s.classId, current);
    }
    return map;
  }, [allStudents]);

  const activeClasses = useMemo(() => classes.filter((c) => !c.isArchived), [classes]);
  const archivedClasses = useMemo(() => classes.filter((c) => c.isArchived), [classes]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId) ?? activeClasses[0] ?? null,
    [classes, activeClassId, activeClasses]
  );

  const classStudents = useMemo(() => {
    if (!activeClass || !allStudents) return [];
    return sortStudents(allStudents.filter((s) => s.classId === activeClass.id));
  }, [activeClass, allStudents]);

  const studentStats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let male = 0;
    let female = 0;
    for (const s of classStudents) {
      if (s.isActive) {
        active += 1;
        if (s.gender === 'L') male += 1;
        else if (s.gender === 'P') female += 1;
      } else {
        inactive += 1;
      }
    }
    return { active, inactive, male, female, total: classStudents.length };
  }, [classStudents]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classStudents.filter((s) => {
      if (!showInactiveStudents && !s.isActive) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) || s.studentNumber.toLowerCase().includes(q)
      );
    });
  }, [classStudents, searchQuery, showInactiveStudents]);

  const classesWithActiveStudents = useMemo(
    () => classes.filter((c) => (studentCountsByClass.get(c.id)?.active ?? 0) > 0),
    [classes, studentCountsByClass]
  );

  const validImportCandidates = useMemo(
    () => importCandidates.filter((c) => !c.error),
    [importCandidates]
  );
  const invalidImportCandidates = useMemo(
    () => importCandidates.filter((c) => Boolean(c.error)),
    [importCandidates]
  );

  // --- Class Handlers ---
  function openCreateClassModal() {
    setEditingClass(null);
    setClassNameInput('');
    setClassYearInput(activeSemester?.academicYear ?? '');
    setClassHomeroomInput('');
    setCopySourceClassId('');
    setClassFormError('');
    setClassModalOpen(true);
  }

  function openEditClassModal(target: SchoolClass) {
    setEditingClass(target);
    setClassNameInput(target.name);
    setClassYearInput(target.academicYear);
    setClassHomeroomInput(target.homeroomTeacher);
    setCopySourceClassId('');
    setClassFormError('');
    setClassModalOpen(true);
  }

  async function handleSaveClass(e: FormEvent) {
    e.preventDefault();
    const trimmedName = classNameInput.trim();
    if (!trimmedName) {
      setClassFormError('Nama kelas wajib diisi.');
      return;
    }

    setIsSavingClass(true);
    setClassFormError('');
    try {
      if (editingClass) {
        await db.classes.update(editingClass.id, {
          name: trimmedName,
          academicYear: classYearInput.trim(),
          homeroomTeacher: classHomeroomInput.trim(),
        });
        setClassModalOpen(false);
        showToast(`Kelas ${trimmedName} diperbarui.`);
      } else {
        const now = new Date().toISOString();
        const newClassId = createId('cls');
        let copiedCount = 0;

        await db.transaction('rw', [db.classes, db.students], async () => {
          await db.classes.put({
            id: newClassId,
            name: trimmedName,
            academicYear: classYearInput.trim() || activeSemester?.academicYear || '',
            homeroomTeacher: classHomeroomInput.trim(),
            isArchived: false,
            createdAt: now,
          });

          if (copySourceClassId) {
            const sourceStudents = await db.students
              .where('classId')
              .equals(copySourceClassId)
              .toArray();
            const toCopy = sourceStudents.filter((s) => s.isActive);
            if (toCopy.length > 0) {
              const clones: Student[] = toCopy.map((s) => ({
                id: createId('stu'),
                classId: newClassId,
                studentNumber: s.studentNumber,
                name: s.name,
                gender: s.gender,
                isActive: true,
                createdAt: now,
              }));
              await db.students.bulkPut(clones);
              copiedCount = clones.length;
            }
          }
        });

        onSelectClass(newClassId);
        setClassModalOpen(false);
        showToast(
          copiedCount > 0
            ? `Kelas ${trimmedName} dibuat dengan ${copiedCount} siswa salinan.`
            : `Kelas ${trimmedName} berhasil dibuat.`
        );
      }
    } finally {
      setIsSavingClass(false);
    }
  }

  async function handleToggleArchiveClass(target: SchoolClass) {
    const nextArchived = !target.isArchived;
    await db.classes.update(target.id, { isArchived: nextArchived });

    if (nextArchived && activeClass?.id === target.id) {
      const nextActive = classes.find((c) => c.id !== target.id && !c.isArchived) ?? null;
      onSelectClass(nextActive?.id ?? null);
    } else if (!nextArchived) {
      onSelectClass(target.id);
    }

    showToast(
      nextArchived
        ? `Kelas ${target.name} diarsipkan. Data siswa dan presensi tetap aman.`
        : `Kelas ${target.name} diaktifkan kembali.`,
      'info'
    );
  }

  async function handleConfirmDeleteClass() {
    if (!deleteClassTarget) return;
    const target = deleteClassTarget;
    setDeleteClassTarget(null);

    await db.transaction('rw', [db.classes, db.students, db.attendance], async () => {
      await db.attendance.where('classId').equals(target.id).delete();
      await db.students.where('classId').equals(target.id).delete();
      await db.classes.delete(target.id);
    });

    if (activeClass?.id === target.id) {
      const fallback = classes.find((c) => c.id !== target.id && !c.isArchived) ?? null;
      onSelectClass(fallback?.id ?? null);
    }
    showToast(`Kelas ${target.name} beserta data siswa & presensinya telah dihapus.`, 'info');
  }

  // --- Student Handlers ---
  function openCreateStudentModal() {
    setEditingStudent(null);
    setStudentNameInput('');
    setStudentNumberInput('');
    setStudentGenderInput('');
    setStudentFormError('');
    setStudentModalOpen(true);
  }

  function openEditStudentModal(student: Student) {
    setEditingStudent(student);
    setStudentNameInput(student.name);
    setStudentNumberInput(student.studentNumber);
    setStudentGenderInput(student.gender);
    setStudentFormError('');
    setStudentModalOpen(true);
  }

  async function saveStudentRecord(keepOpenForNext: boolean) {
    if (!activeClass) return;
    const trimmedName = studentNameInput.trim();
    if (!trimmedName) {
      setStudentFormError('Nama lengkap siswa wajib diisi.');
      return;
    }

    setIsSavingStudent(true);
    setStudentFormError('');
    try {
      if (editingStudent) {
        await db.students.update(editingStudent.id, {
          name: trimmedName,
          studentNumber: studentNumberInput.trim(),
          gender: studentGenderInput,
        });
        setStudentModalOpen(false);
        showToast(`Data ${trimmedName} diperbarui.`);
      } else {
        await db.students.put({
          id: createId('stu'),
          classId: activeClass.id,
          name: trimmedName,
          studentNumber: studentNumberInput.trim(),
          gender: studentGenderInput,
          isActive: true,
          createdAt: new Date().toISOString(),
        });
        if (keepOpenForNext) {
          setStudentNameInput('');
          setStudentNumberInput('');
          setStudentGenderInput('');
          showToast(`${trimmedName} ditambahkan. Lanjut isi siswa berikutnya.`);
        } else {
          setStudentModalOpen(false);
          showToast(`${trimmedName} ditambahkan ke kelas ${activeClass.name}.`);
        }
      }
    } finally {
      setIsSavingStudent(false);
    }
  }

  async function handleToggleStudentActive(student: Student) {
    const nextActive = !student.isActive;
    await db.students.update(student.id, { isActive: nextActive });
    showToast(
      nextActive
        ? `${student.name} diaktifkan kembali.`
        : `${student.name} dinonaktifkan. Histori presensi lama tetap terjaga.`,
      'info'
    );
  }

  async function handleConfirmDeleteStudent() {
    if (!deleteStudentTarget) return;
    const target = deleteStudentTarget;
    setDeleteStudentTarget(null);

    await db.transaction('rw', [db.students, db.attendance], async () => {
      await db.attendance.where('studentId').equals(target.id).delete();
      await db.students.delete(target.id);
    });
    showToast(`Siswa ${target.name} dan histori presensinya dihapus.`, 'info');
  }

  // --- Import Excel / CSV Handlers ---
  function openImportModal() {
    setImportFileName('');
    setImportCandidates([]);
    setImportParseError('');
    setIsParsingImport(false);
    setIsSavingImport(false);
    setImportModalOpen(true);
  }

  async function handleDownloadTemplate() {
    if (isDownloadingTemplate) return;
    setIsDownloadingTemplate(true);
    try {
      await downloadStudentImportTemplate(studentIdLabel);
      showToast('Contoh file Excel siswa mulai diunduh.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyiapkan contoh file Excel. Silakan coba lagi.';
      showToast(msg, 'error');
    } finally {
      setIsDownloadingTemplate(false);
    }
  }

  async function processImportFile(file: File) {
    setImportFileName(file.name);
    setImportParseError('');
    setImportCandidates([]);
    setIsParsingImport(true);
    try {
      const results = await parseStudentImportFile(file);
      if (results.length === 0) {
        setImportParseError(
          'Tidak ditemukan daftar nama siswa pada file ini. Pastikan format kolom mengikuti contoh file Excel.'
        );
      } else {
        setImportCandidates(results);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'File tidak dapat dibaca. Pastikan yang dipilih adalah file Excel (.xlsx / .xls) atau .csv yang benar.';
      setImportParseError(msg);
    } finally {
      setIsParsingImport(false);
    }
  }

  function handleDropFile(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processImportFile(file);
    }
  }

  async function handleCommitImport() {
    if (!activeClass || validImportCandidates.length === 0) return;
    setIsSavingImport(true);
    try {
      const now = new Date().toISOString();
      const newStudents: Student[] = validImportCandidates.map((item) => ({
        id: createId('stu'),
        classId: activeClass.id,
        studentNumber: item.studentNumber.trim(),
        name: item.name.trim(),
        gender: item.gender,
        isActive: true,
        createdAt: now,
      }));
      await db.students.bulkPut(newStudents);
      setImportModalOpen(false);
      showToast(`${newStudents.length} siswa berhasil ditambahkan ke kelas ${activeClass.name}.`);
    } finally {
      setIsSavingImport(false);
    }
  }

  const deleteClassStudentCount = deleteClassTarget
    ? (studentCountsByClass.get(deleteClassTarget.id)?.total ?? 0)
    : 0;

  return (
    <div className="space-y-4">
      {/* Manajemen Kelas */}
      <section className="surface-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-stone-900 sm:text-lg dark:text-zinc-100">
              Kelas & Daftar Siswa
            </h1>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
              Kelola kelas aktif, daftar siswa, atau unggah banyak siswa sekaligus dari file Excel.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {archivedClasses.length > 0 && (
              <button
                type="button"
                onClick={() => setShowArchivedClasses((prev) => !prev)}
                className="btn-secondary px-3 py-2 text-xs"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>
                  {showArchivedClasses
                    ? 'Tutup Arsip'
                    : `Arsip (${archivedClasses.length})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={openCreateClassModal}
              className="btn-primary px-3.5 py-2"
            >
              <Plus className="h-4 w-4" />
              <span>Kelas Baru</span>
            </button>
          </div>
        </div>

        {/* Tab / Pill Kelas Aktif */}
        {activeClasses.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {activeClasses.map((cls) => {
              const isSelected = activeClass?.id === cls.id;
              const count = studentCountsByClass.get(cls.id)?.active ?? 0;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => {
                    onSelectClass(cls.id);
                    setSearchQuery('');
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    isSelected
                      ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-600 dark:bg-teal-600'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>{cls.name}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-stone-100 text-stone-500 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Daftar Kelas Arsip (jika dibuka) */}
        {showArchivedClasses && archivedClasses.length > 0 && (
          <div className="mt-3 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
            <p className="mb-2 text-xs font-medium text-stone-500 dark:text-zinc-400">
              Kelas Diarsipkan
            </p>
            <div className="flex flex-wrap gap-2">
              {archivedClasses.map((cls) => {
                const isSelected = activeClass?.id === cls.id;
                const count = studentCountsByClass.get(cls.id)?.total ?? 0;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => {
                      onSelectClass(cls.id);
                      setSearchQuery('');
                    }}
                    className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      isSelected
                        ? 'border-stone-700 bg-stone-800 text-white dark:border-zinc-300 dark:bg-zinc-200 dark:text-zinc-900'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    <Archive className="h-3.5 w-3.5 opacity-70" />
                    <span>{cls.name}</span>
                    <span className="tabular-nums opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Konten Kelas Aktif */}
      {!activeClass ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="Belum Ada Kelas"
          description="Buat kelas pertama Anda (misalnya VII-A atau X IPA 1) untuk mulai mengelola daftar siswa dan presensi."
          action={
            <button type="button" onClick={openCreateClassModal} className="btn-primary">
              <Plus className="h-4 w-4" />
              <span>Buat Kelas Pertama</span>
            </button>
          }
        />
      ) : (
        <>
          {/* Ringkasan & Aksi Kelas Terpilih */}
          <section className="surface-card p-4">
            {activeClass.isArchived && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-100/80 px-3 py-2 text-xs text-stone-700 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300">
                <span>Kelas ini sedang berstatus arsip.</span>
                <button
                  type="button"
                  onClick={() => handleToggleArchiveClass(activeClass)}
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline dark:text-teal-400"
                >
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  <span>Aktifkan Kembali</span>
                </button>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-stone-900 dark:text-zinc-100">
                    Kelas {activeClass.name}
                  </h2>
                  {activeClass.academicYear && (
                    <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-600 tabular-nums dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                      TA {activeClass.academicYear}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                  Wali Kelas:{' '}
                  <span className="font-medium text-stone-700 dark:text-zinc-200">
                    {activeClass.homeroomTeacher || 'Belum diatur'}
                  </span>
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-teal-50 px-2 py-1 font-medium text-teal-800 tabular-nums dark:bg-teal-950/60 dark:text-teal-300">
                    {studentStats.active} Aktif
                  </span>
                  <span className="rounded-md bg-stone-100 px-2 py-1 text-stone-600 tabular-nums dark:bg-zinc-800 dark:text-zinc-300">
                    L: {studentStats.male} · P: {studentStats.female}
                  </span>
                  {studentStats.inactive > 0 && (
                    <span className="rounded-md bg-stone-100 px-2 py-1 text-stone-500 tabular-nums dark:bg-zinc-800 dark:text-zinc-400">
                      {studentStats.inactive} Nonaktif
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!activeClass.isArchived && studentStats.active > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('attendance')}
                    className="btn-primary px-3 py-2 text-xs"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>Mulai Absen</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditClassModal(activeClass)}
                  className="btn-secondary px-3 py-2 text-xs"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Ubah</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleArchiveClass(activeClass)}
                  className="btn-secondary px-3 py-2 text-xs"
                >
                  {activeClass.isArchived ? (
                    <>
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      <span>Pulihkan</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" />
                      <span>Arsipkan</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteClassTarget(activeClass)}
                  className="btn-danger px-3 py-2 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          </section>

          {/* Toolbar Siswa */}
          <section className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Cari nama atau ${studentIdLabel}...`}
                  aria-label="Cari siswa"
                  className="input-field min-h-[42px] pr-9 pl-9"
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

              {studentStats.inactive > 0 && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 select-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={showInactiveStudents}
                    onChange={(e) => setShowInactiveStudents(e.target.checked)}
                    className="h-4 w-4 rounded border-stone-300 accent-teal-700"
                  />
                  <span>Tampilkan nonaktif ({studentStats.inactive})</span>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openImportModal}
                className="btn-secondary min-h-[42px] flex-1 sm:flex-none"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Unggah dari Excel</span>
              </button>
              <button
                type="button"
                onClick={openCreateStudentModal}
                className="btn-primary min-h-[42px] flex-1 sm:flex-none"
              >
                <UserPlus className="h-4 w-4" />
                <span>Tambah Siswa</span>
              </button>
            </div>
          </section>

          {/* Tips ramah siswa pindah */}
          {studentStats.total > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-stone-200/90 bg-stone-50/80 px-3.5 py-2.5 text-xs text-stone-700 sm:items-center dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 sm:mt-0 dark:text-teal-400" />
              <p className="leading-relaxed">
                <span className="font-semibold text-stone-900 dark:text-zinc-100">Tips:</span> Jika
                ada siswa yang pindah atau keluar, cukup tekan{' '}
                <span className="font-semibold text-stone-900 dark:text-zinc-100">
                  &ldquo;Nonaktifkan&rdquo;
                </span>{' '}
                (bukan Hapus) agar riwayat absen lamanya tidak hilang.
              </p>
            </div>
          )}

          {/* Daftar Siswa */}
          {studentStats.total === 0 ? (
            <EmptyState
              icon={<UserPlus className="h-5 w-5" />}
              title={`Belum Ada Siswa di Kelas ${activeClass.name}`}
              description="Tambahkan siswa satu per satu atau unggah dari file Excel untuk memasukkan seluruh kelas sekaligus."
              action={
                <>
                  <button
                    type="button"
                    onClick={openCreateStudentModal}
                    className="btn-primary"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Tambah Siswa</span>
                  </button>
                  <button
                    type="button"
                    onClick={openImportModal}
                    className="btn-secondary"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>Unggah dari Excel</span>
                  </button>
                </>
              }
            />
          ) : (
            <section className="surface-card overflow-hidden">
              {filteredStudents.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm font-medium text-stone-700 dark:text-zinc-200">
                    Tidak ada siswa yang ditampilkan
                  </p>
                  <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                    {searchQuery
                      ? `Tidak ada siswa yang cocok dengan "${searchQuery}".`
                      : 'Semua siswa di kelas ini berstatus nonaktif.'}
                  </p>
                  <div className="mt-3 flex justify-center gap-2">
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="btn-secondary"
                      >
                        Reset Pencarian
                      </button>
                    )}
                    {!showInactiveStudents && studentStats.inactive > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowInactiveStudents(true)}
                        className="btn-secondary"
                      >
                        Tampilkan Siswa Nonaktif
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-stone-200/80 bg-stone-50/70 text-xs font-medium text-stone-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                        <tr>
                          <th className="w-14 px-4 py-3">No</th>
                          <th className="px-4 py-3">{studentIdLabel}</th>
                          <th className="px-4 py-3">Nama Lengkap</th>
                          <th className="w-20 px-4 py-3">L/P</th>
                          <th className="w-28 px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200/80 dark:divide-zinc-800">
                        {filteredStudents.map((student, idx) => (
                          <tr
                            key={student.id}
                            className={`transition-colors hover:bg-stone-50/70 dark:hover:bg-zinc-900/40 ${
                              !student.isActive ? 'opacity-65' : ''
                            }`}
                          >
                            <td className="px-4 py-3 text-xs text-stone-500 tabular-nums dark:text-zinc-400">
                              {idx + 1}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-stone-600 tabular-nums dark:text-zinc-300">
                              {student.studentNumber || '-'}
                            </td>
                            <td className="px-4 py-3 font-medium text-stone-900 dark:text-zinc-100">
                              {student.name}
                            </td>
                            <td className="px-4 py-3 text-stone-600 dark:text-zinc-300">
                              {student.gender || '-'}
                            </td>
                            <td className="px-4 py-3">
                              {student.isActive ? (
                                <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
                                  Aktif
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                                  Nonaktif
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openEditStudentModal(student)}
                                  aria-label={`Ubah ${student.name}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>Ubah</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleStudentActive(student)}
                                  title={
                                    student.isActive
                                      ? 'Nonaktifkan siswa agar riwayat absen lama tetap aman'
                                      : 'Aktifkan kembali siswa'
                                  }
                                  aria-label={
                                    student.isActive
                                      ? `Nonaktifkan ${student.name}`
                                      : `Aktifkan ${student.name}`
                                  }
                                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                    student.isActive
                                      ? 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
                                      : 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                                  }`}
                                >
                                  {student.isActive ? (
                                    <>
                                      <UserX className="h-3.5 w-3.5" />
                                      <span>Nonaktifkan</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5" />
                                      <span>Aktifkan</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteStudentTarget(student)}
                                  title="Hapus permanen siswa"
                                  aria-label={`Hapus ${student.name}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-red-900 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List */}
                  <ul className="divide-y divide-stone-200/80 md:hidden dark:divide-zinc-800">
                    {filteredStudents.map((student, idx) => (
                      <li
                        key={student.id}
                        className={`flex flex-col gap-3 px-4 py-3.5 ${
                          !student.isActive ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-100 text-xs font-medium text-stone-500 tabular-nums dark:bg-zinc-800 dark:text-zinc-400">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-stone-900 dark:text-zinc-100">
                                {student.name}
                              </span>
                              {!student.isActive && (
                                <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-600 dark:bg-zinc-800 dark:text-zinc-400">
                                  Nonaktif
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-stone-500 tabular-nums dark:text-zinc-400">
                              {studentIdLabel}: {student.studentNumber || '-'}
                              {student.gender ? ` · ${student.gender}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pl-8">
                          <button
                            type="button"
                            onClick={() => openEditStudentModal(student)}
                            aria-label={`Ubah ${student.name}`}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStudentActive(student)}
                            aria-label={
                              student.isActive
                                ? `Nonaktifkan ${student.name}`
                                : `Aktifkan ${student.name}`
                            }
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                              student.isActive
                                ? 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
                                : 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                            }`}
                          >
                            {student.isActive ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>Nonaktifkan</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Aktifkan</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteStudentTarget(student)}
                            aria-label={`Hapus ${student.name}`}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-red-900 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </>
      )}

      {/* Modal Tambah / Ubah Kelas */}
      <Modal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title={editingClass ? `Ubah Kelas ${editingClass.name}` : 'Buat Kelas Baru'}
        description={
          editingClass
            ? 'Perbarui informasi nama kelas, tahun ajaran, atau wali kelas.'
            : 'Tambahkan kelas baru dan opsional salin daftar siswa dari kelas sebelumnya.'
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setClassModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              form="class-form"
              disabled={isSavingClass}
              className="btn-primary"
            >
              {editingClass ? 'Simpan Perubahan' : 'Buat Kelas'}
            </button>
          </>
        }
      >
        <form id="class-form" onSubmit={handleSaveClass} className="space-y-4">
          {classFormError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
              {classFormError}
            </div>
          )}

          <div>
            <label
              htmlFor="class-name-input"
              className="mb-1.5 block text-xs font-medium text-stone-700 dark:text-zinc-300"
            >
              Nama Kelas <span className="text-red-600">*</span>
            </label>
            <input
              id="class-name-input"
              type="text"
              required
              autoFocus
              value={classNameInput}
              onChange={(e) => setClassNameInput(e.target.value)}
              placeholder="Contoh: VII-A, X IPA 1, 5B"
              className="input-field"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="class-year-input"
                className="mb-1.5 block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Tahun Ajaran
              </label>
              <input
                id="class-year-input"
                type="text"
                value={classYearInput}
                onChange={(e) => setClassYearInput(e.target.value)}
                placeholder="Contoh: 2025/2026"
                className="input-field"
              />
            </div>

            <div>
              <label
                htmlFor="class-homeroom-input"
                className="mb-1.5 block text-xs font-medium text-stone-700 dark:text-zinc-300"
              >
                Wali Kelas
              </label>
              <input
                id="class-homeroom-input"
                type="text"
                value={classHomeroomInput}
                onChange={(e) => setClassHomeroomInput(e.target.value)}
                placeholder="Opsional"
                className="input-field"
              />
            </div>
          </div>

          {!editingClass && classesWithActiveStudents.length > 0 && (
            <div className="surface-subtle p-3.5">
              <label
                htmlFor="copy-source-class"
                className="mb-1.5 block text-xs font-medium text-stone-700 dark:text-zinc-200"
              >
                Salin Daftar Siswa dari Kelas Lain (Opsional)
              </label>
              <select
                id="copy-source-class"
                value={copySourceClassId}
                onChange={(e) => setCopySourceClassId(e.target.value)}
                className="input-field"
              >
                <option value="">Jangan salin — mulai dengan kelas kosong</option>
                {classesWithActiveStudents.map((cls) => {
                  const activeCount = studentCountsByClass.get(cls.id)?.active ?? 0;
                  return (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                      {cls.academicYear ? ` (${cls.academicYear})` : ''} — {activeCount} siswa
                      aktif
                    </option>
                  );
                })}
              </select>
              <p className="mt-1.5 text-[11px] text-stone-500 dark:text-zinc-400">
                Cocok saat naik semester atau tahun ajaran baru agar tidak perlu mengetik ulang
                daftar siswa.
              </p>
            </div>
          )}
        </form>
      </Modal>

      {/* Modal Tambah / Ubah Siswa */}
      <Modal
        open={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        title={editingStudent ? 'Ubah Data Siswa' : `Tambah Siswa · ${activeClass?.name ?? ''}`}
        footer={
          <>
            <button
              type="button"
              onClick={() => setStudentModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            {!editingStudent && (
              <button
                type="button"
                disabled={isSavingStudent}
                onClick={() => saveStudentRecord(true)}
                className="btn-secondary"
              >
                Simpan & Tambah Lagi
              </button>
            )}
            <button
              type="submit"
              form="student-form"
              disabled={isSavingStudent}
              className="btn-primary"
            >
              Simpan
            </button>
          </>
        }
      >
        <form
          id="student-form"
          onSubmit={(e) => {
            e.preventDefault();
            void saveStudentRecord(false);
          }}
          className="space-y-4"
        >
          {studentFormError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
              {studentFormError}
            </div>
          )}

          <div>
            <label
              htmlFor="student-name-input"
              className="mb-1.5 block text-xs font-medium text-stone-700 dark:text-zinc-300"
            >
              Nama Lengkap <span className="text-red-600">*</span>
            </label>
            <input
              id="student-name-input"
              type="text"
              required
              autoFocus
              value={studentNameInput}
              onChange={(e) => setStudentNameInput(e.target.value)}
              placeholder="Masukkan nama lengkap siswa"
              className="input-field"
            />
          </div>

          <div>
            <label
              htmlFor="student-number-input"
              className="mb-1.5 block text-xs font-medium text-stone-700 dark:text-zinc-300"
            >
              {studentIdLabel} (Opsional)
            </label>
            <input
              id="student-number-input"
              type="text"
              value={studentNumberInput}
              onChange={(e) => setStudentNumberInput(e.target.value)}
              placeholder={studentIdPlaceholder}
              className="input-field tabular-nums"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-stone-700 dark:text-zinc-300">
              Jenis Kelamin
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'L' as Gender, label: 'Laki-laki (L)' },
                  { value: 'P' as Gender, label: 'Perempuan (P)' },
                  { value: '' as Gender, label: 'Tidak diisi' },
                ] as const
              ).map((opt) => {
                const selected = studentGenderInput === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setStudentGenderInput(opt.value)}
                    className={`min-h-[42px] rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-teal-700 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Unggah Siswa dari Excel */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title={`Unggah dari Excel · Kelas ${activeClass?.name ?? ''}`}
        description="Masukkan banyak nama siswa sekaligus menggunakan file Excel. Ikuti 3 langkah mudah di bawah ini."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isSavingImport || validImportCandidates.length === 0}
              onClick={handleCommitImport}
              className="btn-primary"
            >
              Simpan {validImportCandidates.length} Siswa
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Langkah 1: Unduh contoh file Excel */}
          <div className="surface-subtle flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                1
              </span>
              <div>
                <p className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                  Langkah 1: Unduh contoh file Excel
                </p>
                <p className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
                  Kolom yang dipakai: <strong>{studentIdLabel}</strong>,{' '}
                  <strong>Nama</strong> (wajib diisi), dan <strong>L/P</strong>.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void handleDownloadTemplate();
              }}
              disabled={isDownloadingTemplate}
              className="btn-secondary shrink-0 px-3 py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isDownloadingTemplate ? 'Menyiapkan...' : 'Unduh Contoh File Excel'}</span>
            </button>
          </div>

          {/* Langkah 2: Isi nama siswa lalu simpan */}
          <div className="surface-subtle flex items-start gap-2.5 p-3.5">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
              2
            </span>
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Langkah 2: Isi nama siswa lalu simpan
              </p>
              <p className="mt-0.5 text-xs text-stone-600 dark:text-zinc-400">
                Buka file Excel yang baru diunduh, ketik atau tempel daftar nama siswa kelas{' '}
                <strong>{activeClass?.name}</strong>, lalu simpan file tersebut di komputer atau HP
                Anda.
              </p>
            </div>
          </div>

          {/* Langkah 3: Pilih file di bawah ini */}
          <div>
            <div className="mb-2 flex items-center gap-2.5">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                3
              </span>
              <p className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Langkah 3: Pilih file di bawah ini
              </p>
            </div>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDropFile}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                isDraggingFile
                  ? 'border-teal-600 bg-teal-50/60 dark:border-teal-500 dark:bg-teal-950/25'
                  : 'border-stone-300 bg-stone-50/50 hover:border-teal-500/70 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900/40 dark:hover:border-teal-600'
              }`}
            >
              <Upload className="h-6 w-6 text-teal-700 dark:text-teal-400" />
              <p className="mt-2 text-sm font-semibold text-stone-800 dark:text-zinc-100">
                {isParsingImport
                  ? 'Sedang membaca file Excel...'
                  : importFileName
                    ? `File terpilih: ${importFileName}`
                    : 'Klik di sini untuk memilih file Excel'}
              </p>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                Mendukung file Excel (.xlsx, .xls) maupun .csv
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    void processImportFile(file);
                  }
                }}
              />
            </div>

            {importParseError && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{importParseError}</span>
              </div>
            )}
          </div>

          {/* Hasil Pembacaan File */}
          {importCandidates.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-stone-800 dark:text-zinc-100">
                  Periksa Daftar Siswa Sebelum Disimpan
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 font-medium text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {validImportCandidates.length} valid
                  </span>
                  {invalidImportCandidates.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 font-medium text-red-700 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {invalidImportCandidates.length} bermasalah (dilewati)
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-60 overflow-auto rounded-xl border border-stone-200 dark:border-zinc-800">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-stone-200 bg-stone-50 text-stone-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                    <tr>
                      <th className="px-3 py-2">Baris</th>
                      <th className="px-3 py-2">{studentIdLabel}</th>
                      <th className="px-3 py-2">Nama</th>
                      <th className="px-3 py-2">L/P</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/80 dark:divide-zinc-800">
                    {importCandidates.map((row) => (
                      <tr
                        key={`${row.rowIndex}-${row.name}-${row.studentNumber}`}
                        className={
                          row.error
                            ? 'bg-red-50/60 dark:bg-red-950/20'
                            : 'bg-white dark:bg-[#181b1f]'
                        }
                      >
                        <td className="px-3 py-2 text-stone-500 tabular-nums dark:text-zinc-400">
                          {row.rowIndex}
                        </td>
                        <td className="px-3 py-2 font-mono text-stone-700 tabular-nums dark:text-zinc-300">
                          {row.studentNumber || '-'}
                        </td>
                        <td className="px-3 py-2 font-medium text-stone-900 dark:text-zinc-100">
                          {row.name || '-'}
                        </td>
                        <td className="px-3 py-2 text-stone-600 dark:text-zinc-300">
                          {row.gender || '-'}
                        </td>
                        <td className="px-3 py-2">
                          {row.error ? (
                            <span className="font-medium text-red-700 dark:text-red-400">
                              {row.error}
                            </span>
                          ) : (
                            <span className="font-medium text-teal-700 dark:text-teal-400">
                              Siap disimpan
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Konfirmasi Hapus Kelas */}
      <ConfirmDialog
        open={Boolean(deleteClassTarget)}
        title={`Hapus Kelas ${deleteClassTarget?.name ?? ''}?`}
        description={`Menghapus kelas ini akan menghapus permanen seluruh ${deleteClassStudentCount} siswa beserta semua catatan presensi milik kelas ini. Jika hanya ingin menyembunyikan kelas dari semester berjalan, gunakan tombol Arsipkan.`}
        confirmLabel="Ya, Hapus Permanen"
        danger
        onCancel={() => setDeleteClassTarget(null)}
        onConfirm={() => {
          void handleConfirmDeleteClass();
        }}
      />

      {/* Konfirmasi Hapus Siswa */}
      <ConfirmDialog
        open={Boolean(deleteStudentTarget)}
        title={`Hapus Siswa ${deleteStudentTarget?.name ?? ''}?`}
        description="Menghapus siswa akan menghapus permanen seluruh riwayat presensi siswa ini. Jika siswa pindah atau keluar di tengah semester, sebaiknya gunakan tombol Nonaktifkan agar rekap lama tetap utuh."
        confirmLabel="Ya, Hapus Siswa"
        danger
        onCancel={() => setDeleteStudentTarget(null)}
        onConfirm={() => {
          void handleConfirmDeleteStudent();
        }}
      />
    </div>
  );
}
