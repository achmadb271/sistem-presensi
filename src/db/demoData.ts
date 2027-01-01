import type { AttendanceRecord, AttendanceStatus, Gender, Student } from '../types';
import { addDays, parseDateKey, toLocalDateKey } from '../utils/date';
import { buildAttendanceId } from '../utils/recap';
import { createId, db, DEFAULT_SETTINGS } from './database';

const DEMO_STUDENTS: Array<{ no: string; name: string; gender: Gender }> = [
  { no: '01', name: 'Aditya Pratama', gender: 'L' },
  { no: '02', name: 'Aisyah Nur Rahma', gender: 'P' },
  { no: '03', name: 'Bagas Saputra', gender: 'L' },
  { no: '04', name: 'Bunga Citra Lestari', gender: 'P' },
  { no: '05', name: 'Daffa Ramadhan', gender: 'L' },
  { no: '06', name: 'Dewi Anggraini', gender: 'P' },
  { no: '07', name: 'Fajar Nugroho', gender: 'L' },
  { no: '08', name: 'Farah Salsabila', gender: 'P' },
  { no: '09', name: 'Galih Permana', gender: 'L' },
  { no: '10', name: 'Hana Putri Maharani', gender: 'P' },
  { no: '11', name: 'Ilham Maulana', gender: 'L' },
  { no: '12', name: 'Intan Kusuma', gender: 'P' },
  { no: '13', name: 'Kevin Alfarizi', gender: 'L' },
  { no: '14', name: 'Laila Khairunnisa', gender: 'P' },
  { no: '15', name: 'Muhammad Rizky', gender: 'L' },
  { no: '16', name: 'Nabila Azzahra', gender: 'P' },
  { no: '17', name: 'Rafi Akbar', gender: 'L' },
  { no: '18', name: 'Siti Aminah', gender: 'P' },
];

const SICK_NOTES = [
  'Demam, ada surat dokter',
  'Flu dan batuk, izin orang tua via WA',
  'Sakit perut',
  'Istirahat di rumah (surat dokter)',
];

const IZIN_NOTES = [
  'Acara keluarga di luar kota',
  'Mengikuti lomba OSN tingkat kota',
  'Keperluan keluarga',
  'Mengurus administrasi keluarga',
];

export async function loadDemoData(): Promise<{ classId: string; semesterId: string }> {
  const todayKey = toLocalDateKey();
  const todayDate = parseDateKey(todayKey);
  const year = todayDate.getFullYear();
  const month = todayDate.getMonth() + 1;

  // Create a semester that comfortably covers recent 60 days up to today
  const startDateObj = new Date(todayDate);
  startDateObj.setDate(startDateObj.getDate() - 55);
  const isSecondHalf = month >= 7;
  const academicYear = isSecondHalf ? `${year}/${year + 1}` : `${year - 1}/${year}`;
  const semType = isSecondHalf ? 'ganjil' : 'genap';
  const semStart = isSecondHalf ? `${year}-07-01` : `${year}-01-01`;
  const semEnd = isSecondHalf ? `${year}-12-31` : `${year}-06-30`;

  // Ensure demo dates fall inside semester range even on Jan 1 or Jul 1
  const effectiveSemStart =
    toLocalDateKey(startDateObj) < semStart ? toLocalDateKey(startDateObj) : semStart;

  const semesterId = createId('sem');
  const classId = createId('cls');
  const nowIso = new Date().toISOString();

  const students: Student[] = DEMO_STUDENTS.map((item) => ({
    id: createId('std'),
    classId,
    studentNumber: item.no,
    name: item.name,
    gender: item.gender,
    isActive: true,
    createdAt: nowIso,
  }));

  // Pick realistic school days (Mon-Fri) over the last ~35 days (excluding today so user can try today's check-in!)
  const schoolDates: string[] = [];
  for (let offset = 42; offset >= 1; offset -= 1) {
    const dk = addDays(todayKey, -offset);
    const dayOfWeek = parseDateKey(dk).getDay();
    if (dayOfWeek >= 1 && dayOfWeek <= 5 && dk >= effectiveSemStart && dk <= semEnd) {
      schoolDates.push(dk);
    }
  }

  const attendanceRecords: AttendanceRecord[] = [];
  // Give 2 students higher alfa so the Alfa Warning widget immediately shines
  const highAlfaIndices = new Set([2, 10]); // Bagas Saputra, Ilham Maulana

  schoolDates.forEach((date, dayIdx) => {
    students.forEach((student, stdIdx) => {
      let status: AttendanceStatus = 'H';
      let note = '';

      const hash = (dayIdx * 31 + stdIdx * 17) % 100;

      if (highAlfaIndices.has(stdIdx) && (dayIdx === 3 || dayIdx === 9 || dayIdx === 15 || (stdIdx === 2 && dayIdx === 21))) {
        status = 'A';
        note = dayIdx === 15 ? 'Tanpa keterangan, orang tua belum dihubungi' : '';
      } else if (hash === 7 || hash === 43) {
        status = 'S';
        note = SICK_NOTES[(dayIdx + stdIdx) % SICK_NOTES.length];
      } else if (hash === 19) {
        status = 'I';
        note = IZIN_NOTES[(dayIdx + stdIdx) % IZIN_NOTES.length];
      } else if (hash === 89 && stdIdx % 4 === 0) {
        status = 'A';
        note = '';
      }

      attendanceRecords.push({
        id: buildAttendanceId(classId, student.id, date),
        classId,
        studentId: student.id,
        date,
        status,
        note,
        updatedAt: nowIso,
      });
    });
  });

  await db.transaction(
    'rw',
    [db.settings, db.semesters, db.classes, db.students, db.attendance],
    async () => {
      const existingSettings = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;

      await db.semesters.put({
        id: semesterId,
        name: `Semester ${semType === 'ganjil' ? 'Ganjil' : 'Genap'} ${academicYear}`,
        academicYear,
        type: semType,
        startDate: effectiveSemStart,
        endDate: semEnd,
        createdAt: nowIso,
      });

      await db.classes.put({
        id: classId,
        name: 'VII-A (Contoh)',
        academicYear,
        homeroomTeacher: existingSettings.rightSignerName || 'Ibu Ratna Dewi, S.Pd.',
        isArchived: false,
        createdAt: nowIso,
      });

      await db.students.bulkPut(students);
      await db.attendance.bulkPut(attendanceRecords);

      await db.settings.put({
        ...existingSettings,
        schoolName: existingSettings.schoolName || 'SMP Negeri 1 Nusantara',
        city: existingSettings.city || 'Bandung',
        leftSignerName: existingSettings.leftSignerName || 'Drs. Hendra Wijaya, M.Pd.',
        leftSignerNip: existingSettings.leftSignerNip || '19720415 199802 1 003',
        rightSignerName: existingSettings.rightSignerName || 'Ratna Dewi, S.Pd.',
        rightSignerNip: existingSettings.rightSignerNip || '19880921 201403 2 005',
        activeSemesterId: semesterId,
        activeClassId: classId,
      });
    }
  );

  return { classId, semesterId };
}
