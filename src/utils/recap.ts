import type {
  AppSettings,
  AttendanceRecord,
  DailySummaryRow,
  MonthlyTrendPoint,
  SchoolClass,
  Semester,
  SemesterRecapSummary,
  Student,
  StudentRecapRow,
} from '../types';
import { formatDateLong, formatMonthShort } from './date';

export function buildAttendanceId(classId: string, studentId: string, date: string): string {
  return `${classId}_${studentId}_${date}`;
}

export function calculateSemesterRecap(params: {
  students: Student[];
  records: AttendanceRecord[];
  semester: Semester | null;
  settings: AppSettings;
  monthFilter?: string; // 'ALL' or 'YYYY-MM'
}): SemesterRecapSummary {
  const { students, records, semester, settings, monthFilter = 'ALL' } = params;

  const filteredRecords = records.filter((rec) => {
    if (semester) {
      if (rec.date < semester.startDate || rec.date > semester.endDate) return false;
    }
    if (monthFilter && monthFilter !== 'ALL') {
      if (!rec.date.startsWith(monthFilter)) return false;
    }
    return true;
  });

  const effectiveDateSet = new Set<string>();
  const byStudent = new Map<string, AttendanceRecord[]>();
  const byDate = new Map<string, AttendanceRecord[]>();
  const byMonth = new Map<string, AttendanceRecord[]>();

  for (const rec of filteredRecords) {
    effectiveDateSet.add(rec.date);

    const listS = byStudent.get(rec.studentId);
    if (listS) listS.push(rec);
    else byStudent.set(rec.studentId, [rec]);

    const listD = byDate.get(rec.date);
    if (listD) listD.push(rec);
    else byDate.set(rec.date, [rec]);

    const monthKey = rec.date.slice(0, 7);
    const listM = byMonth.get(monthKey);
    if (listM) listM.push(rec);
    else byMonth.set(monthKey, [rec]);
  }

  const effectiveDates = Array.from(effectiveDateSet).sort();
  const effectiveDays = effectiveDates.length;

  const totals = {
    hadir: 0,
    sakit: 0,
    izin: 0,
    alfa: 0,
    terlambat: 0,
    totalRecords: 0,
  };

  const sortedStudents = [...students].sort((a, b) => {
    const numA = a.studentNumber.trim();
    const numB = b.studentNumber.trim();
    if (numA && numB) {
      const cmp = numA.localeCompare(numB, 'id', { numeric: true });
      if (cmp !== 0) return cmp;
    }
    return a.name.localeCompare(b.name, 'id');
  });

  const rows: StudentRecapRow[] = sortedStudents.map((student) => {
    const studentRecords = (byStudent.get(student.id) ?? []).sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alfa = 0;
    let terlambat = 0;
    const nonPresentRecords: AttendanceRecord[] = [];

    for (const rec of studentRecords) {
      switch (rec.status) {
        case 'H':
          hadir += 1;
          break;
        case 'S':
          sakit += 1;
          nonPresentRecords.push(rec);
          break;
        case 'I':
          izin += 1;
          nonPresentRecords.push(rec);
          break;
        case 'A':
          alfa += 1;
          nonPresentRecords.push(rec);
          break;
        case 'T':
          terlambat += 1;
          nonPresentRecords.push(rec);
          break;
      }
    }

    totals.hadir += hadir;
    totals.sakit += sakit;
    totals.izin += izin;
    totals.alfa += alfa;
    totals.terlambat += terlambat;

    const recordedDays = hadir + sakit + izin + alfa + terlambat;
    totals.totalRecords += recordedDays;

    const presentCount = settings.lateCountsAsPresent ? hadir + terlambat : hadir;
    const attendanceRate =
      recordedDays > 0 ? Math.round((presentCount / recordedDays) * 1000) / 10 : 0;

    return {
      student,
      hadir,
      sakit,
      izin,
      alfa,
      terlambat,
      recordedDays,
      effectiveDays,
      attendanceRate,
      isAlfaWarning: alfa >= Math.max(1, settings.alfaWarningThreshold),
      nonPresentRecords,
    };
  });

  const totalPresent = settings.lateCountsAsPresent
    ? totals.hadir + totals.terlambat
    : totals.hadir;
  const averageAttendanceRate =
    totals.totalRecords > 0 ? Math.round((totalPresent / totals.totalRecords) * 1000) / 10 : 0;

  const alfaWarnings = rows
    .filter((r) => r.isAlfaWarning)
    .sort((a, b) => b.alfa - a.alfa || a.student.name.localeCompare(b.student.name, 'id'));

  const monthlyTrend: MonthlyTrendPoint[] = Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, monthRecords]) => {
      let hadir = 0;
      let sakit = 0;
      let izin = 0;
      let alfa = 0;
      let terlambat = 0;
      const monthDates = new Set<string>();

      for (const rec of monthRecords) {
        monthDates.add(rec.date);
        if (rec.status === 'H') hadir += 1;
        else if (rec.status === 'S') sakit += 1;
        else if (rec.status === 'I') izin += 1;
        else if (rec.status === 'A') alfa += 1;
        else if (rec.status === 'T') terlambat += 1;
      }

      const total = hadir + sakit + izin + alfa + terlambat;
      const present = settings.lateCountsAsPresent ? hadir + terlambat : hadir;

      return {
        monthKey,
        label: formatMonthShort(monthKey),
        hadir,
        sakit,
        izin,
        alfa,
        terlambat,
        effectiveDays: monthDates.size,
        attendanceRate: total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
      };
    });

  const dailySummaries: DailySummaryRow[] = Array.from(byDate.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, dayRecords]) => {
      let hadir = 0;
      let sakit = 0;
      let izin = 0;
      let alfa = 0;
      let terlambat = 0;
      for (const rec of dayRecords) {
        if (rec.status === 'H') hadir += 1;
        else if (rec.status === 'S') sakit += 1;
        else if (rec.status === 'I') izin += 1;
        else if (rec.status === 'A') alfa += 1;
        else if (rec.status === 'T') terlambat += 1;
      }
      return {
        date,
        hadir,
        sakit,
        izin,
        alfa,
        terlambat,
        total: dayRecords.length,
        records: dayRecords,
      };
    });

  return {
    rows,
    effectiveDates,
    effectiveDays,
    totals,
    averageAttendanceRate,
    alfaWarnings,
    monthlyTrend,
    dailySummaries,
  };
}

export function formatWhatsAppDailyReport(params: {
  schoolClass: SchoolClass;
  date: string;
  students: Student[];
  recordsByStudentId: Map<string, AttendanceRecord>;
  settings: AppSettings;
}): string {
  const { schoolClass, date, students, recordsByStudentId, settings } = params;

  const activeStudents = students.filter(
    (s) => s.isActive || recordsByStudentId.has(s.id)
  );

  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alfa = 0;
  let terlambat = 0;

  const sakitList: string[] = [];
  const izinList: string[] = [];
  const alfaList: string[] = [];
  const terlambatList: string[] = [];

  const sorted = [...activeStudents].sort((a, b) => a.name.localeCompare(b.name, 'id'));

  for (const student of sorted) {
    const rec = recordsByStudentId.get(student.id);
    if (!rec) continue;
    const labelWithNote = rec.note.trim() ? `${student.name} (${rec.note.trim()})` : student.name;
    switch (rec.status) {
      case 'H':
        hadir += 1;
        break;
      case 'S':
        sakit += 1;
        sakitList.push(labelWithNote);
        break;
      case 'I':
        izin += 1;
        izinList.push(labelWithNote);
        break;
      case 'A':
        alfa += 1;
        alfaList.push(labelWithNote);
        break;
      case 'T':
        terlambat += 1;
        terlambatList.push(labelWithNote);
        break;
    }
  }

  const lines: string[] = [];
  lines.push(`*Presensi Kelas ${schoolClass.name}*`);
  if (settings.schoolName.trim()) {
    lines.push(`${settings.schoolName.trim()}`);
  }
  lines.push(`${formatDateLong(date)}`);
  lines.push('');

  const summaryParts = [
    `Hadir: ${hadir}`,
    `Sakit: ${sakit}`,
    `Izin: ${izin}`,
    `Alfa: ${alfa}`,
  ];
  if (settings.enableLateStatus || terlambat > 0) {
    summaryParts.push(`Terlambat: ${terlambat}`);
  }
  lines.push(summaryParts.join(' | '));

  if (sakitList.length > 0) {
    lines.push(`• Sakit: ${sakitList.join(', ')}`);
  }
  if (izinList.length > 0) {
    lines.push(`• Izin: ${izinList.join(', ')}`);
  }
  if (alfaList.length > 0) {
    lines.push(`• Alfa: ${alfaList.join(', ')}`);
  }
  if (terlambatList.length > 0) {
    lines.push(`• Terlambat: ${terlambatList.join(', ')}`);
  }
  if (
    sakitList.length === 0 &&
    izinList.length === 0 &&
    alfaList.length === 0 &&
    terlambatList.length === 0 &&
    hadir > 0
  ) {
    lines.push('Alhamdulillah, seluruh siswa hadir lengkap.');
  }

  return lines.join('\n');
}

export function formatParentWhatsAppReport(params: {
  row: StudentRecapRow;
  schoolClass?: SchoolClass | null;
  semesterName: string;
  settings: AppSettings;
}): string {
  const { row, schoolClass, semesterName, settings } = params;
  const { student } = row;

  const lines: string[] = [];
  lines.push(`Assalamu'alaikum / Selamat pagi Bapak/Ibu Wali Murid dari *${student.name}*,`);
  lines.push('');

  const classPart = schoolClass ? `*Kelas ${schoolClass.name}*` : 'kelas';
  const schoolPart = settings.schoolName.trim() ? ` (${settings.schoolName.trim()})` : '';
  lines.push(
    `Berikut kami sampaikan ringkasan kehadiran ananda di ${classPart}${schoolPart} pada *${semesterName}*:`,
  );
  lines.push(`• Hadir: ${row.hadir} hari`);
  lines.push(`• Sakit: ${row.sakit} hari`);
  lines.push(`• Izin: ${row.izin} hari`);
  lines.push(`• Alfa (tanpa keterangan): ${row.alfa} hari`);
  if (settings.enableLateStatus || row.terlambat > 0) {
    lines.push(`• Terlambat: ${row.terlambat} kali`);
  }
  lines.push(`• Persentase Kehadiran: *${row.attendanceRate}%*`);

  if (row.nonPresentRecords.length > 0) {
    const statusLabelMap: Record<string, string> = {
      S: 'Sakit',
      I: 'Izin',
      A: 'Alfa',
      T: 'Terlambat',
    };
    lines.push('');
    lines.push('Rincian tanggal ketidakhadiran / catatan:');
    const shown = row.nonPresentRecords.slice(0, 12);
    for (const rec of shown) {
      const label = statusLabelMap[rec.status] ?? rec.status;
      const noteText = rec.note.trim() ? ` — ${rec.note.trim()}` : '';
      lines.push(`- ${formatDateLong(rec.date)}: ${label}${noteText}`);
    }
    if (row.nonPresentRecords.length > shown.length) {
      lines.push(`- dan ${row.nonPresentRecords.length - shown.length} catatan lainnya.`);
    }
  } else if (row.hadir > 0) {
    lines.push('');
    lines.push('Alhamdulillah, ananda selalu hadir dengan baik tanpa catatan ketidakhadiran.');
  }

  lines.push('');
  lines.push('Terima kasih atas perhatian dan kerja sama Bapak/Ibu.');

  const signer =
    settings.rightSignerName.trim() || schoolClass?.homeroomTeacher.trim() || 'Wali Kelas';
  lines.push('Hormat kami,');
  lines.push(signer);

  return lines.join('\n');
}

