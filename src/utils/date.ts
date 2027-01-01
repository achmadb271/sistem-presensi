const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAYS_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateLong(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${DAYS_ID[date.getDay()]}, ${date.getDate()} ${MONTHS_ID[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDateMedium(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${date.getDate()} ${MONTHS_SHORT_ID[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDateFormal(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${date.getDate()} ${MONTHS_ID[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTHS_ID[(m || 1) - 1]} ${y}`;
}

export function formatMonthShort(monthKey: string): string {
  const [, m] = monthKey.split('-').map(Number);
  return MONTHS_SHORT_ID[(m || 1) - 1] ?? monthKey;
}

export function getDayShortName(dateKey: string): string {
  return DAYS_SHORT_ID[parseDateKey(dateKey).getDay()];
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toLocalDateKey(d);
}

export function getMonthsBetween(startDate: string, endDate: string): { key: string; label: string }[] {
  const start = parseDateKey(startDate);
  const end = parseDateKey(endDate);
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  const result: { key: string; label: string }[] = [];

  while (cursor <= end) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    result.push({ key, label: formatMonthLabel(key) });
    cursor.setMonth(cursor.getMonth() + 1);
    if (result.length > 24) break;
  }

  return result;
}

export function getMonthCalendarGrid(year: number, monthIndex: number): (string | null)[] {
  // Monday-first grid (Senin - Minggu)
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7; // 0 = Senin, 6 = Minggu

  const cells: (string | null)[] = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }
  return cells;
}

export function daysSinceIso(isoString: string | null): number | null {
  if (!isoString) return null;
  const then = new Date(isoString).getTime();
  if (Number.isNaN(then)) return null;
  const diffMs = Date.now() - then;
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function getDefaultSemesterPreset(todayKey: string = toLocalDateKey()): {
  name: string;
  academicYear: string;
  type: 'ganjil' | 'genap';
  startDate: string;
  endDate: string;
} {
  const date = parseDateKey(todayKey);
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // 1-12

  if (month >= 7) {
    const academicYear = `${year}/${year + 1}`;
    return {
      name: `Semester Ganjil ${academicYear}`,
      academicYear,
      type: 'ganjil',
      startDate: `${year}-07-01`,
      endDate: `${year}-12-31`,
    };
  }

  const academicYear = `${year - 1}/${year}`;
  return {
    name: `Semester Genap ${academicYear}`,
    academicYear,
    type: 'genap',
    startDate: `${year}-01-01`,
    endDate: `${year}-06-30`,
  };
}
