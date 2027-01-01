import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  AttendanceRecord,
  SchoolClass,
  Semester,
  Student,
} from '../types';
import { getDefaultSemesterPreset } from '../utils/date';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'main',
  schoolName: 'SMP Negeri 1 Nusantara',
  schoolSubtitle: '',
  city: 'Jakarta',
  studentIdLabel: 'No. Absen',
  enableLateStatus: false,
  lateCountsAsPresent: true,
  alfaWarningThreshold: 3,
  leftSignerTitle: 'Mengetahui,\nKepala Sekolah',
  leftSignerName: '',
  leftSignerNip: '',
  rightSignerTitle: 'Wali Kelas',
  rightSignerName: '',
  rightSignerNip: '',
  lastBackupAt: null,
  activeSemesterId: null,
  activeClassId: null,
};

class PresensiKuDatabase extends Dexie {
  settings!: EntityTable<AppSettings, 'id'>;
  semesters!: EntityTable<Semester, 'id'>;
  classes!: EntityTable<SchoolClass, 'id'>;
  students!: EntityTable<Student, 'id'>;
  attendance!: EntityTable<AttendanceRecord, 'id'>;

  constructor() {
    super('PresensiKuDB');
    this.version(1).stores({
      settings: 'id',
      semesters: 'id, academicYear, startDate, endDate',
      classes: 'id, name, academicYear, isArchived',
      students: 'id, classId, studentNumber, name, isActive',
      attendance: 'id, classId, studentId, date, [classId+date], [classId+studentId]',
    });
  }
}

export const db = new PresensiKuDatabase();

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

let initPromise: Promise<void> | null = null;

export function ensureDatabaseReady(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const existingSettings = await db.settings.get('main');
      const existingSemesters = await db.semesters.toArray();

      let activeSemesterId = existingSettings?.activeSemesterId ?? null;

      if (existingSemesters.length === 0) {
        const preset = getDefaultSemesterPreset();
        const semId = createId('sem');
        await db.semesters.put({
          id: semId,
          ...preset,
          createdAt: new Date().toISOString(),
        });
        activeSemesterId = semId;
      } else if (!activeSemesterId || !existingSemesters.some((s) => s.id === activeSemesterId)) {
        activeSemesterId = existingSemesters[0].id;
      }

      if (!existingSettings) {
        await db.settings.put({
          ...DEFAULT_SETTINGS,
          activeSemesterId,
        });
      } else if (existingSettings.activeSemesterId !== activeSemesterId) {
        await db.settings.update('main', { activeSemesterId });
      }
    })();
  }
  return initPromise;
}

export async function updateSettings(patch: Partial<Omit<AppSettings, 'id'>>): Promise<void> {
  const current = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
  await db.settings.put({
    ...current,
    ...patch,
    id: 'main',
  });
}

export async function requestPersistentStorage(): Promise<{
  supported: boolean;
  persisted: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return { supported: false, persisted: false };
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return { supported: true, persisted: true };
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: granted };
  } catch {
    return { supported: true, persisted: false };
  }
}

export async function getStorageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
} | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return null;
  }
  try {
    const est = await navigator.storage.estimate();
    return {
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
    };
  } catch {
    return null;
  }
}

export async function resetAllData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.settings, db.semesters, db.classes, db.students, db.attendance],
    async () => {
      await db.attendance.clear();
      await db.students.clear();
      await db.classes.clear();
      await db.semesters.clear();
      const preset = getDefaultSemesterPreset();
      const semId = createId('sem');
      await db.semesters.put({
        id: semId,
        ...preset,
        createdAt: new Date().toISOString(),
      });
      await db.settings.put({
        ...DEFAULT_SETTINGS,
        activeSemesterId: semId,
        activeClassId: null,
      });
    }
  );
}
