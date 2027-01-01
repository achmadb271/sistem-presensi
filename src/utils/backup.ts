import { createId, db, DEFAULT_SETTINGS, updateSettings } from '../db/database';
import type {
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  BackupPayload,
  Gender,
  SchoolClass,
  Semester,
  SemesterType,
  Student,
} from '../types';
import { getDefaultSemesterPreset, toLocalDateKey } from './date';

const VALID_STATUSES: ReadonlySet<string> = new Set<AttendanceStatus>(['H', 'S', 'I', 'A', 'T']);
const VALID_SEMESTER_TYPES: ReadonlySet<string> = new Set<SemesterType>(['ganjil', 'genap']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeGender(value: unknown): Gender {
  if (value === 'L' || value === 'P' || value === '') return value;
  return '';
}

function triggerJsonDownload(payload: BackupPayload, filename: string): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function canShareBackupFile(): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' ||
    typeof File === 'undefined'
  ) {
    return false;
  }

  try {
    const probe = new File(['{}'], 'presensiku-backup.json', {
      type: 'application/json',
    });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function shareBackupJson(): Promise<{
  payload: BackupPayload;
  mode: 'shared' | 'downloaded' | 'cancelled';
}> {
  const exportedAt = new Date().toISOString();

  const [rawSettings, semesters, classes, students, attendance] = await Promise.all([
    db.settings.toArray(),
    db.semesters.toArray(),
    db.classes.toArray(),
    db.students.toArray(),
    db.attendance.toArray(),
  ]);

  const settings: AppSettings[] =
    rawSettings.length > 0
      ? rawSettings.map((item) =>
          item.id === 'main' ? { ...item, lastBackupAt: exportedAt } : item
        )
      : [{ ...DEFAULT_SETTINGS, lastBackupAt: exportedAt }];

  const payload: BackupPayload = {
    app: 'PresensiKu',
    version: 1,
    exportedAt,
    data: {
      settings,
      semesters,
      classes,
      students,
      attendance,
    },
  };

  const filename = `presensiku-backup-${toLocalDateKey()}.json`;
  const jsonString = JSON.stringify(payload, null, 2);

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    const file = new File([jsonString], filename, { type: 'application/json' });
    let supported = false;
    try {
      supported = Boolean(navigator.canShare?.({ files: [file] }));
    } catch {
      supported = false;
    }

    if (supported) {
      try {
        await navigator.share({
          files: [file],
          title: 'Cadangan Data PresensiKu',
          text: 'File cadangan data absensi siswa PresensiKu. Simpan di WhatsApp sendiri atau Google Drive agar aman.',
        });
        await updateSettings({ lastBackupAt: exportedAt });
        return { payload, mode: 'shared' };
      } catch (err) {
        const isAbortError =
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && err.name === 'AbortError');
        if (isAbortError) {
          return { payload, mode: 'cancelled' };
        }
        throw err;
      }
    }
  }

  await updateSettings({ lastBackupAt: exportedAt });
  triggerJsonDownload(payload, filename);
  return { payload, mode: 'downloaded' };
}

export async function exportBackupJson(): Promise<BackupPayload> {
  const exportedAt = new Date().toISOString();

  await updateSettings({ lastBackupAt: exportedAt });

  const [settings, semesters, classes, students, attendance] = await Promise.all([
    db.settings.toArray(),
    db.semesters.toArray(),
    db.classes.toArray(),
    db.students.toArray(),
    db.attendance.toArray(),
  ]);

  const payload: BackupPayload = {
    app: 'PresensiKu',
    version: 1,
    exportedAt,
    data: {
      settings,
      semesters,
      classes,
      students,
      attendance,
    },
  };

  const filename = `presensiku-backup-${toLocalDateKey()}.json`;
  triggerJsonDownload(payload, filename);

  return payload;
}

export async function parseAndValidateBackupFile(file: File): Promise<BackupPayload> {
  let rawText: string;
  try {
    rawText = await file.text();
  } catch {
    throw new Error('Gagal membaca file backup. Pastikan file dapat diakses dan tidak rusak.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File bukan format JSON yang valid. Pilih file backup .json dari PresensiKu.');
  }

  if (!isRecord(parsed)) {
    throw new Error('Struktur file backup tidak valid.');
  }

  if (parsed.app !== 'PresensiKu') {
    throw new Error('File ini bukan file backup resmi dari aplikasi PresensiKu.');
  }

  if (parsed.version !== 1) {
    throw new Error('Versi format backup tidak didukung oleh versi aplikasi saat ini.');
  }

  if (!isRecord(parsed.data)) {
    throw new Error('Bagian data pada file backup tidak ditemukan atau rusak.');
  }

  const { settings, semesters, classes, students, attendance } = parsed.data;

  if (
    !Array.isArray(settings) ||
    !Array.isArray(semesters) ||
    !Array.isArray(classes) ||
    !Array.isArray(students) ||
    !Array.isArray(attendance)
  ) {
    throw new Error(
      'Struktur data backup tidak lengkap. Pastikan berisi settings, semesters, classes, students, dan attendance.'
    );
  }

  const normalizedSettings: AppSettings[] = settings.map((item, idx) => {
    if (!isRecord(item)) {
      throw new Error(`Data pengaturan pada indeks ${idx} tidak valid.`);
    }
    return {
      ...DEFAULT_SETTINGS,
      id: 'main',
      schoolName: asString(item.schoolName, DEFAULT_SETTINGS.schoolName),
      schoolSubtitle: asString(item.schoolSubtitle, DEFAULT_SETTINGS.schoolSubtitle),
      city: asString(item.city, DEFAULT_SETTINGS.city),
      studentIdLabel: asString(item.studentIdLabel, DEFAULT_SETTINGS.studentIdLabel),
      enableLateStatus: asBoolean(item.enableLateStatus, DEFAULT_SETTINGS.enableLateStatus),
      lateCountsAsPresent: asBoolean(
        item.lateCountsAsPresent,
        DEFAULT_SETTINGS.lateCountsAsPresent
      ),
      alfaWarningThreshold: Math.max(
        1,
        Math.round(asNumber(item.alfaWarningThreshold, DEFAULT_SETTINGS.alfaWarningThreshold))
      ),
      leftSignerTitle: asString(item.leftSignerTitle, DEFAULT_SETTINGS.leftSignerTitle),
      leftSignerName: asString(item.leftSignerName, DEFAULT_SETTINGS.leftSignerName),
      leftSignerNip: asString(item.leftSignerNip, DEFAULT_SETTINGS.leftSignerNip),
      rightSignerTitle: asString(item.rightSignerTitle, DEFAULT_SETTINGS.rightSignerTitle),
      rightSignerName: asString(item.rightSignerName, DEFAULT_SETTINGS.rightSignerName),
      rightSignerNip: asString(item.rightSignerNip, DEFAULT_SETTINGS.rightSignerNip),
      lastBackupAt: typeof item.lastBackupAt === 'string' ? item.lastBackupAt : null,
      activeSemesterId: typeof item.activeSemesterId === 'string' ? item.activeSemesterId : null,
      activeClassId: typeof item.activeClassId === 'string' ? item.activeClassId : null,
    };
  });

  const normalizedSemesters: Semester[] = semesters.map((item, idx) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      typeof item.startDate !== 'string' ||
      typeof item.endDate !== 'string'
    ) {
      throw new Error(`Data semester pada baris ke-${idx + 1} tidak lengkap atau rusak.`);
    }
    const rawType = asString(item.type, 'ganjil');
    const type: SemesterType = VALID_SEMESTER_TYPES.has(rawType)
      ? (rawType as SemesterType)
      : 'ganjil';
    return {
      id: item.id,
      name: item.name,
      academicYear: asString(item.academicYear, ''),
      type,
      startDate: item.startDate,
      endDate: item.endDate,
      createdAt: asString(item.createdAt, new Date().toISOString()),
    };
  });

  const normalizedClasses: SchoolClass[] = classes.map((item, idx) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      typeof item.name !== 'string' ||
      !item.name.trim()
    ) {
      throw new Error(`Data kelas pada baris ke-${idx + 1} tidak lengkap atau rusak.`);
    }
    return {
      id: item.id,
      name: item.name,
      academicYear: asString(item.academicYear, ''),
      homeroomTeacher: asString(item.homeroomTeacher, ''),
      isArchived: asBoolean(item.isArchived, false),
      createdAt: asString(item.createdAt, new Date().toISOString()),
    };
  });

  const normalizedStudents: Student[] = students.map((item, idx) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      typeof item.classId !== 'string' ||
      !item.classId.trim() ||
      typeof item.name !== 'string' ||
      !item.name.trim()
    ) {
      throw new Error(`Data siswa pada baris ke-${idx + 1} tidak lengkap atau rusak.`);
    }
    return {
      id: item.id,
      classId: item.classId,
      studentNumber: asString(item.studentNumber, ''),
      name: item.name,
      gender: normalizeGender(item.gender),
      isActive: asBoolean(item.isActive, true),
      createdAt: asString(item.createdAt, new Date().toISOString()),
    };
  });

  const normalizedAttendance: AttendanceRecord[] = attendance.map((item, idx) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      typeof item.classId !== 'string' ||
      !item.classId.trim() ||
      typeof item.studentId !== 'string' ||
      !item.studentId.trim() ||
      typeof item.date !== 'string' ||
      !item.date.trim() ||
      typeof item.status !== 'string' ||
      !VALID_STATUSES.has(item.status)
    ) {
      throw new Error(`Data presensi pada baris ke-${idx + 1} tidak valid atau rusak.`);
    }
    return {
      id: item.id,
      classId: item.classId,
      studentId: item.studentId,
      date: item.date,
      status: item.status as AttendanceStatus,
      note: asString(item.note, ''),
      updatedAt: asString(item.updatedAt, new Date().toISOString()),
    };
  });

  return {
    app: 'PresensiKu',
    version: 1,
    exportedAt: asString(parsed.exportedAt, new Date().toISOString()),
    data: {
      settings: normalizedSettings,
      semesters: normalizedSemesters,
      classes: normalizedClasses,
      students: normalizedStudents,
      attendance: normalizedAttendance,
    },
  };
}

export async function restoreBackupPayload(payload: BackupPayload): Promise<{
  semesters: number;
  classes: number;
  students: number;
  attendance: number;
}> {
  const semestersToRestore: Semester[] =
    payload.data.semesters.length > 0
      ? payload.data.semesters
      : [
          {
            id: createId('sem'),
            ...getDefaultSemesterPreset(),
            createdAt: new Date().toISOString(),
          },
        ];

  const classesToRestore = payload.data.classes;
  const studentsToRestore = payload.data.students;
  const attendanceToRestore = payload.data.attendance;

  const incomingSettings = payload.data.settings[0];
  const mergedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(incomingSettings ?? {}),
    id: 'main',
  };

  // Pastikan activeSemesterId selalu merujuk ke semester yang tersedia
  const hasActiveSemester =
    mergedSettings.activeSemesterId !== null &&
    semestersToRestore.some((s) => s.id === mergedSettings.activeSemesterId);
  if (!hasActiveSemester) {
    mergedSettings.activeSemesterId = semestersToRestore[0].id;
  }

  // Pastikan activeClassId merujuk ke kelas yang valid atau null bila tidak ada kelas
  const hasActiveClass =
    mergedSettings.activeClassId !== null &&
    classesToRestore.some((c) => c.id === mergedSettings.activeClassId);
  if (!hasActiveClass) {
    const firstActiveClass = classesToRestore.find((c) => !c.isArchived) ?? classesToRestore[0];
    mergedSettings.activeClassId = firstActiveClass ? firstActiveClass.id : null;
  }

  await db.transaction(
    'rw',
    [db.settings, db.semesters, db.classes, db.students, db.attendance],
    async () => {
      await db.attendance.clear();
      await db.students.clear();
      await db.classes.clear();
      await db.semesters.clear();
      await db.settings.clear();

      await db.settings.put(mergedSettings);
      await db.semesters.bulkPut(semestersToRestore);

      if (classesToRestore.length > 0) {
        await db.classes.bulkPut(classesToRestore);
      }
      if (studentsToRestore.length > 0) {
        await db.students.bulkPut(studentsToRestore);
      }
      if (attendanceToRestore.length > 0) {
        await db.attendance.bulkPut(attendanceToRestore);
      }
    }
  );

  return {
    semesters: semestersToRestore.length,
    classes: classesToRestore.length,
    students: studentsToRestore.length,
    attendance: attendanceToRestore.length,
  };
}
