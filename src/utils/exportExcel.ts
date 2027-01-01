import type { ColInfo, Range, WorkBook } from 'xlsx';
import {
  STATUS_META,
  type AppSettings,
  type Gender,
  type ImportedStudentCandidate,
  type SchoolClass,
  type Semester,
  type SemesterRecapSummary,
  type Student,
} from '../types';
import { formatDateFormal, toLocalDateKey } from './date';

function sanitizeFilenamePart(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

function normalizeHeaderText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[()[\].,:;_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeGender(raw: string): Gender {
  const value = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!value) return '';

  if (
    value === 'l' ||
    value === 'lk' ||
    value === 'laki' ||
    value === 'lakilaki' ||
    value === 'male' ||
    value === 'm' ||
    value === 'pria' ||
    value === 'putra'
  ) {
    return 'L';
  }

  if (
    value === 'p' ||
    value === 'pr' ||
    value === 'perempuan' ||
    value === 'female' ||
    value === 'f' ||
    value === 'wanita' ||
    value === 'putri'
  ) {
    return 'P';
  }

  return '';
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

interface DetectedColumns {
  headerRowIndex: number;
  studentNumberIndex: number;
  nameIndex: number;
  genderIndex: number;
}

function matchHeaderColumns(row: string[]): {
  primaryIdIdx: number;
  fallbackIdIdx: number;
  nameIdx: number;
  genderIdx: number;
} {
  let primaryIdIdx = -1;
  let fallbackIdIdx = -1;
  let nameIdx = -1;
  let genderIdx = -1;

  row.forEach((cell, idx) => {
    const normalized = normalizeHeaderText(cell);
    if (!normalized) return;

    const compact = normalized.replace(/\s+/g, '');

    // Gender detection
    if (
      genderIdx === -1 &&
      (normalized === 'jk' ||
        normalized === 'l/p' ||
        normalized === 'l p' ||
        compact === 'lp' ||
        normalized === 'gender' ||
        normalized === 'sex' ||
        normalized === 'kelamin' ||
        normalized.includes('jenis kelamin') ||
        normalized.includes('gender') ||
        normalized.includes('kelamin'))
    ) {
      genderIdx = idx;
      return;
    }

    // Name detection
    if (
      nameIdx === -1 &&
      (normalized === 'nama' ||
        normalized === 'nama lengkap' ||
        normalized === 'nama siswa' ||
        normalized === 'siswa' ||
        normalized === 'peserta didik' ||
        normalized === 'nama peserta didik' ||
        normalized === 'name' ||
        normalized === 'full name' ||
        normalized === 'student name' ||
        normalized.includes('nama'))
    ) {
      nameIdx = idx;
      return;
    }

    // Primary student ID detection (preferred over generic "No")
    if (
      primaryIdIdx === -1 &&
      (normalized === 'nis' ||
        normalized === 'nisn' ||
        normalized === 'nis / nisn' ||
        normalized === 'nis/nisn' ||
        normalized === 'nim' ||
        normalized === 'nrp' ||
        normalized === 'nomor induk' ||
        normalized === 'no induk' ||
        normalized === 'id siswa' ||
        normalized === 'student id' ||
        normalized === 'student number' ||
        normalized.startsWith('nis ') ||
        normalized.startsWith('nis/') ||
        normalized.includes('nomor induk') ||
        normalized.includes('no induk'))
    ) {
      primaryIdIdx = idx;
      return;
    }

    // Fallback student ID detection (No / No Absen / Nomor)
    if (
      fallbackIdIdx === -1 &&
      (normalized === 'no' ||
        normalized === 'nomor' ||
        normalized === 'no absen' ||
        normalized === 'nomor absen' ||
        normalized === 'absen' ||
        normalized === 'id' ||
        normalized === 'kode' ||
        normalized.includes('no absen') ||
        normalized.includes('nomor absen'))
    ) {
      fallbackIdIdx = idx;
    }
  });

  return { primaryIdIdx, fallbackIdIdx, nameIdx, genderIdx };
}

function detectColumns(rows: string[][]): DetectedColumns {
  const maxScan = Math.min(rows.length, 6);

  for (let i = 0; i < maxScan; i += 1) {
    const row = rows[i];
    if (!row || row.every((cell) => cell === '')) continue;

    const { primaryIdIdx, fallbackIdIdx, nameIdx, genderIdx } = matchHeaderColumns(row);
    const idIdx = primaryIdIdx !== -1 ? primaryIdIdx : fallbackIdIdx;

    if (nameIdx !== -1 || idIdx !== -1 || genderIdx !== -1) {
      let resolvedNameIdx = nameIdx;
      if (resolvedNameIdx === -1) {
        // Choose first column not already assigned to id or gender
        for (let c = 0; c < Math.max(row.length, 3); c += 1) {
          if (c !== idIdx && c !== genderIdx) {
            resolvedNameIdx = c;
            break;
          }
        }
      }

      return {
        headerRowIndex: i,
        studentNumberIndex: idIdx,
        nameIndex: resolvedNameIdx,
        genderIndex: genderIdx,
      };
    }
  }

  // No header row detected: fall back to positional mapping
  const firstNonEmpty = rows.find((row) => row.some((cell) => cell !== '')) ?? [];
  if (firstNonEmpty.length <= 1) {
    return {
      headerRowIndex: -1,
      studentNumberIndex: -1,
      nameIndex: 0,
      genderIndex: -1,
    };
  }

  return {
    headerRowIndex: -1,
    studentNumberIndex: 0,
    nameIndex: 1,
    genderIndex: firstNonEmpty.length >= 3 ? 2 : -1,
  };
}

export async function downloadStudentImportTemplate(studentIdLabel: string): Promise<void> {
  const XLSX = await import('xlsx');
  const idLabel = studentIdLabel.trim() || 'No. Absen';

  const rows: string[][] = [
    [idLabel, 'Nama Lengkap', 'Jenis Kelamin (L/P)'],
    ['01', 'Ahmad Fauzan', 'L'],
    ['02', 'Siti Aisyah', 'P'],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 18 }, { wch: 30 }, { wch: 24 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Siswa');
  XLSX.writeFile(workbook, 'template-siswa-presensiku.xlsx');
}

export async function parseStudentImportFile(file: File): Promise<ImportedStudentCandidate[]> {
  const XLSX = await import('xlsx');
  const lowerName = file.name.toLowerCase();
  let workbook: WorkBook;

  if (lowerName.endsWith('.csv')) {
    const text = await file.text();
    workbook = XLSX.read(text, { type: 'string' });
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array' });
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];

  const worksheet = workbook.Sheets[firstSheetName];
  if (!worksheet) return [];

  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  const normalizedRows: string[][] = rawRows.map((row) =>
    Array.isArray(row) ? row.map(cellToString) : []
  );

  if (normalizedRows.length === 0) return [];

  const { headerRowIndex, studentNumberIndex, nameIndex, genderIndex } =
    detectColumns(normalizedRows);

  const candidates: ImportedStudentCandidate[] = [];
  const startRow = headerRowIndex >= 0 ? headerRowIndex + 1 : 0;

  for (let i = startRow; i < normalizedRows.length; i += 1) {
    const row = normalizedRows[i];
    if (!row || row.every((cell) => cell === '')) {
      continue;
    }

    const studentNumber =
      studentNumberIndex >= 0 ? (row[studentNumberIndex] ?? '').trim() : '';
    const name = nameIndex >= 0 ? (row[nameIndex] ?? '').trim() : '';
    const rawGender = genderIndex >= 0 ? (row[genderIndex] ?? '').trim() : '';
    const gender = normalizeGender(rawGender);

    const candidate: ImportedStudentCandidate = {
      rowIndex: i + 1,
      studentNumber,
      name,
      gender,
    };

    if (!name) {
      candidate.error = 'Nama siswa wajib diisi';
    }

    candidates.push(candidate);
  }

  return candidates;
}

export async function exportSemesterRecapToExcel(params: {
  summary: SemesterRecapSummary;
  schoolClass: SchoolClass;
  semester: Semester;
  settings: AppSettings;
  periodLabel: string;
}): Promise<void> {
  const XLSX = await import('xlsx');
  const { summary, schoolClass, semester, settings, periodLabel } = params;

  const showLate = settings.enableLateStatus || summary.totals.terlambat > 0;
  const idLabel = settings.studentIdLabel.trim() || 'No. Absen';
  const schoolName = settings.schoolName.trim() || 'PresensiKu';
  const schoolSubtitle = settings.schoolSubtitle.trim();
  const exportDateLabel = formatDateFormal(toLocalDateKey());

  // --- Sheet 1: Rekap Semester ---
  const recapRows: (string | number)[][] = [];
  recapRows.push([schoolName]);
  if (schoolSubtitle) {
    recapRows.push([schoolSubtitle]);
  }
  recapRows.push(['REKAPITULASI PRESENSI SISWA']);
  recapRows.push([]);
  recapRows.push([
    'Kelas',
    schoolClass.name,
    '',
    'Tahun Ajaran',
    semester.academicYear || schoolClass.academicYear || '-',
  ]);
  recapRows.push([
    'Semester',
    semester.name,
    '',
    'Wali Kelas',
    schoolClass.homeroomTeacher.trim() || '-',
  ]);
  recapRows.push([
    'Periode',
    periodLabel || semester.name,
    '',
    'Hari Efektif',
    `${summary.effectiveDays} hari`,
  ]);
  recapRows.push([
    'Tanggal Ekspor',
    exportDateLabel,
    '',
    'Rata-rata Hadir',
    `${summary.averageAttendanceRate}%`,
  ]);
  recapRows.push([]);

  const tableHeader: string[] = [
    'No',
    idLabel,
    'Nama Siswa',
    'L/P',
    'Hadir',
    'Sakit',
    'Izin',
    'Alfa',
  ];
  if (showLate) {
    tableHeader.push('Terlambat');
  }
  tableHeader.push('Total Hari', '% Kehadiran');
  recapRows.push(tableHeader);

  summary.rows.forEach((row, index) => {
    const dataRow: (string | number)[] = [
      index + 1,
      row.student.studentNumber.trim() || '-',
      row.student.name,
      row.student.gender || '-',
      row.hadir,
      row.sakit,
      row.izin,
      row.alfa,
    ];
    if (showLate) {
      dataRow.push(row.terlambat);
    }
    dataRow.push(row.recordedDays, `${row.attendanceRate}%`);
    recapRows.push(dataRow);
  });

  const totalRow: (string | number)[] = [
    '',
    '',
    'TOTAL',
    '',
    summary.totals.hadir,
    summary.totals.sakit,
    summary.totals.izin,
    summary.totals.alfa,
  ];
  if (showLate) {
    totalRow.push(summary.totals.terlambat);
  }
  totalRow.push(summary.totals.totalRecords, '');
  recapRows.push(totalRow);

  const avgRow: (string | number)[] = [
    '',
    '',
    'RATA-RATA KEHADIRAN KELAS',
    '',
    '',
    '',
    '',
    '',
  ];
  if (showLate) {
    avgRow.push('');
  }
  avgRow.push('', `${summary.averageAttendanceRate}%`);
  recapRows.push(avgRow);

  const recapSheet = XLSX.utils.aoa_to_sheet(recapRows);
  const colCount = tableHeader.length;
  const lastColIdx = colCount - 1;

  const merges: Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
  ];
  if (schoolSubtitle) {
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } });
    merges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: lastColIdx } });
  } else {
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } });
  }
  recapSheet['!merges'] = merges;

  const recapCols: ColInfo[] = [
    { wch: 6 },  // No
    { wch: 16 }, // NIS/ID
    { wch: 32 }, // Nama Siswa
    { wch: 7 },  // L/P
    { wch: 9 },  // Hadir
    { wch: 9 },  // Sakit
    { wch: 9 },  // Izin
    { wch: 9 },  // Alfa
  ];
  if (showLate) {
    recapCols.push({ wch: 12 }); // Terlambat
  }
  recapCols.push(
    { wch: 12 }, // Total Hari
    { wch: 14 }  // % Kehadiran
  );
  recapSheet['!cols'] = recapCols;

  // --- Sheet 2: Detail Harian ---
  const studentMap = new Map<string, Student>();
  const studentOrderMap = new Map<string, number>();
  summary.rows.forEach((row, idx) => {
    studentMap.set(row.student.id, row.student);
    studentOrderMap.set(row.student.id, idx);
  });

  const allDailyRecords = summary.dailySummaries
    .flatMap((day) => day.records)
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      const orderA = studentOrderMap.get(a.studentId) ?? Number.MAX_SAFE_INTEGER;
      const orderB = studentOrderMap.get(b.studentId) ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      const nameA = studentMap.get(a.studentId)?.name ?? '';
      const nameB = studentMap.get(b.studentId)?.name ?? '';
      return nameA.localeCompare(nameB, 'id');
    });

  const detailRows: string[][] = [['Tanggal', idLabel, 'Nama Siswa', 'Status', 'Catatan']];
  for (const record of allDailyRecords) {
    const student = studentMap.get(record.studentId);
    const statusLabel = STATUS_META[record.status]?.label ?? record.status;
    detailRows.push([
      formatDateFormal(record.date),
      student?.studentNumber.trim() || '-',
      student?.name ?? '(Siswa tidak ditemukan)',
      statusLabel,
      record.note.trim(),
    ]);
  }

  const detailSheet = XLSX.utils.aoa_to_sheet(detailRows);
  detailSheet['!cols'] = [
    { wch: 20 }, // Tanggal
    { wch: 16 }, // NIS/ID
    { wch: 30 }, // Nama Siswa
    { wch: 14 }, // Status
    { wch: 36 }, // Catatan
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, recapSheet, 'Rekap Semester');
  XLSX.utils.book_append_sheet(workbook, detailSheet, 'Detail Harian');

  const safeClassName = sanitizeFilenamePart(schoolClass.name, 'Kelas');
  const safeSemesterName = sanitizeFilenamePart(semester.name, 'Semester');
  XLSX.writeFile(workbook, `Rekap-${safeClassName}-${safeSemesterName}.xlsx`);
}
