export type AttendanceStatus = 'H' | 'S' | 'I' | 'A' | 'T';

export type ThemePreference = 'light' | 'dark' | 'system';

export type Gender = 'L' | 'P' | '';

export type SemesterType = 'ganjil' | 'genap';

export type PageId = 'dashboard' | 'attendance' | 'students' | 'recap' | 'settings';

export interface AppSettings {
  id: 'main';
  schoolName: string;
  schoolSubtitle: string;
  city: string;
  studentIdLabel: string;
  enableLateStatus: boolean;
  lateCountsAsPresent: boolean;
  alfaWarningThreshold: number;
  leftSignerTitle: string;
  leftSignerName: string;
  leftSignerNip: string;
  rightSignerTitle: string;
  rightSignerName: string;
  rightSignerNip: string;
  lastBackupAt: string | null;
  activeSemesterId: string | null;
  activeClassId: string | null;
}

export interface Semester {
  id: string;
  name: string;
  academicYear: string;
  type: SemesterType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  createdAt: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  academicYear: string;
  homeroomTeacher: string;
  isArchived: boolean;
  createdAt: string;
}

export interface Student {
  id: string;
  classId: string;
  studentNumber: string; // NIS / NISN / No. Induk sesuai pengaturan guru
  name: string;
  gender: Gender;
  isActive: boolean;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string; // `${classId}_${studentId}_${date}`
  classId: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note: string;
  updatedAt: string;
}

export interface StudentRecapRow {
  student: Student;
  hadir: number;
  sakit: number;
  izin: number;
  alfa: number;
  terlambat: number;
  recordedDays: number;
  effectiveDays: number;
  attendanceRate: number;
  isAlfaWarning: boolean;
  nonPresentRecords: AttendanceRecord[];
}

export interface MonthlyTrendPoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Jan"
  hadir: number;
  sakit: number;
  izin: number;
  alfa: number;
  terlambat: number;
  attendanceRate: number;
  effectiveDays: number;
}

export interface DailySummaryRow {
  date: string;
  hadir: number;
  sakit: number;
  izin: number;
  alfa: number;
  terlambat: number;
  total: number;
  records: AttendanceRecord[];
}

export interface SemesterRecapSummary {
  rows: StudentRecapRow[];
  effectiveDates: string[];
  effectiveDays: number;
  totals: {
    hadir: number;
    sakit: number;
    izin: number;
    alfa: number;
    terlambat: number;
    totalRecords: number;
  };
  averageAttendanceRate: number;
  alfaWarnings: StudentRecapRow[];
  monthlyTrend: MonthlyTrendPoint[];
  dailySummaries: DailySummaryRow[];
}

export interface BackupPayload {
  app: 'PresensiKu';
  version: 1;
  exportedAt: string;
  data: {
    settings: AppSettings[];
    semesters: Semester[];
    classes: SchoolClass[];
    students: Student[];
    attendance: AttendanceRecord[];
  };
}

export interface ImportedStudentCandidate {
  rowIndex: number;
  studentNumber: string;
  name: string;
  gender: Gender;
  error?: string;
}

export const STATUS_META: Record<
  AttendanceStatus,
  {
    code: AttendanceStatus;
    label: string;
    shortLabel: string;
    colorHex: string;
    pillActive: string;
    pillIdle: string;
    badgeClass: string;
  }
> = {
  H: {
    code: 'H',
    label: 'Hadir',
    shortLabel: 'Hadir',
    colorHex: '#0f766e',
    pillActive:
      'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600 dark:text-white shadow-xs',
    pillIdle:
      'bg-white text-stone-600 border-stone-200 hover:border-teal-300 hover:text-teal-800 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:border-teal-700 dark:hover:text-teal-300',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
  },
  S: {
    code: 'S',
    label: 'Sakit',
    shortLabel: 'Sakit',
    colorHex: '#d97706',
    pillActive:
      'bg-amber-600 text-white border-amber-600 dark:bg-amber-500 dark:border-amber-500 dark:text-zinc-950 shadow-xs',
    pillIdle:
      'bg-white text-stone-600 border-stone-200 hover:border-amber-300 hover:text-amber-800 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:border-amber-700 dark:hover:text-amber-300',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  },
  I: {
    code: 'I',
    label: 'Izin',
    shortLabel: 'Izin',
    colorHex: '#2563eb',
    pillActive:
      'bg-blue-600 text-white border-blue-600 dark:bg-blue-500 dark:border-blue-500 dark:text-white shadow-xs',
    pillIdle:
      'bg-white text-stone-600 border-stone-200 hover:border-blue-300 hover:text-blue-800 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:border-blue-700 dark:hover:text-blue-300',
    badgeClass:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
  },
  A: {
    code: 'A',
    label: 'Alfa',
    shortLabel: 'Alfa',
    colorHex: '#dc2626',
    pillActive:
      'bg-red-600 text-white border-red-600 dark:bg-red-500 dark:border-red-500 dark:text-white shadow-xs',
    pillIdle:
      'bg-white text-stone-600 border-stone-200 hover:border-red-300 hover:text-red-700 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:border-red-700 dark:hover:text-red-300',
    badgeClass:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70',
  },
  T: {
    code: 'T',
    label: 'Terlambat',
    shortLabel: 'Telat',
    colorHex: '#7c3aed',
    pillActive:
      'bg-slate-700 text-white border-slate-700 dark:bg-slate-500 dark:border-slate-500 dark:text-white shadow-xs',
    pillIdle:
      'bg-white text-stone-600 border-stone-200 hover:border-slate-400 hover:text-slate-800 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:border-slate-500 dark:hover:text-slate-200',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-700',
  },
};
