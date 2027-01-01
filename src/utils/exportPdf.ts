import type { jsPDF as JsPDFInstance } from 'jspdf';
import type { RowInput, Styles } from 'jspdf-autotable';
import type {
  AppSettings,
  SchoolClass,
  Semester,
  SemesterRecapSummary,
} from '../types';
import { formatDateFormal, toLocalDateKey } from './date';

interface JsPDFWithAutoTable extends JsPDFInstance {
  lastAutoTable?: {
    finalY?: number;
  };
}

function sanitizeFilenamePart(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

function splitMultilineText(doc: JsPDFInstance, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const part of text.split(/\r?\n/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const wrapped = doc.splitTextToSize(trimmed, maxWidth) as string[];
    lines.push(...wrapped);
  }
  return lines;
}

export async function exportSemesterRecapToPdf(params: {
  summary: SemesterRecapSummary;
  schoolClass: SchoolClass;
  semester: Semester;
  settings: AppSettings;
  periodLabel: string;
}): Promise<void> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable = autoTableModule.default;

  const { summary, schoolClass, semester, settings, periodLabel } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPDFWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const todayFormatted = formatDateFormal(toLocalDateKey());

  const showLate = settings.enableLateStatus || summary.totals.terlambat > 0;
  const idLabel = settings.studentIdLabel.trim() || 'No. Absen';
  const schoolName = settings.schoolName.trim() || 'PresensiKu';
  const schoolSubtitle = settings.schoolSubtitle.trim();

  // --- Header / Kop Surat ---
  let cursorY = 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  const schoolNameLines = doc.splitTextToSize(schoolName.toUpperCase(), contentWidth) as string[];
  doc.text(schoolNameLines, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += schoolNameLines.length * 5.8;

  if (schoolSubtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    const subtitleLines = splitMultilineText(doc, schoolSubtitle, contentWidth);
    doc.text(subtitleLines, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += subtitleLines.length * 4.4;
  }

  cursorY += 1.5;

  // Garis pemisah ganda tipis
  doc.setDrawColor(15, 118, 110);
  doc.setLineWidth(0.75);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  doc.setLineWidth(0.25);
  doc.line(marginX, cursorY + 1.2, pageWidth - marginX, cursorY + 1.2);
  cursorY += 8;

  // --- Judul Dokumen ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text('REKAPITULASI PRESENSI SISWA', pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 7;

  // --- Metadata Rapi (2 Kolom) ---
  const semesterPeriodText =
    periodLabel && periodLabel.trim() && periodLabel.trim() !== semester.name.trim()
      ? `${semester.name} (${periodLabel.trim()})`
      : semester.name;

  const leftMeta: [string, string][] = [
    ['Kelas', schoolClass.name],
    ['Semester / Periode', semesterPeriodText],
    ['Wali Kelas', schoolClass.homeroomTeacher.trim() || '-'],
  ];

  const rightMeta: [string, string][] = [
    ['Tahun Ajaran', semester.academicYear || schoolClass.academicYear || '-'],
    ['Hari Efektif', `${summary.effectiveDays} hari`],
    ['Jumlah Siswa', `${summary.rows.length} siswa`],
  ];

  const leftLabelX = marginX;
  const leftColonX = marginX + 31;
  const leftValueX = marginX + 34;
  const leftValueMaxWidth = 68;

  const rightLabelX = marginX + 108;
  const rightColonX = marginX + 133;
  const rightValueX = marginX + 136;
  const rightValueMaxWidth = pageWidth - marginX - rightValueX;

  doc.setFontSize(9);
  const rowCount = Math.max(leftMeta.length, rightMeta.length);

  for (let i = 0; i < rowCount; i += 1) {
    let rowHeight = 5;

    if (leftMeta[i]) {
      const [label, val] = leftMeta[i];
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(label, leftLabelX, cursorY);
      doc.text(':', leftColonX, cursorY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const wrapped = doc.splitTextToSize(val, leftValueMaxWidth) as string[];
      doc.text(wrapped, leftValueX, cursorY);
      rowHeight = Math.max(rowHeight, wrapped.length * 4.5);
    }

    if (rightMeta[i]) {
      const [label, val] = rightMeta[i];
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(label, rightLabelX, cursorY);
      doc.text(':', rightColonX, cursorY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const wrapped = doc.splitTextToSize(val, rightValueMaxWidth) as string[];
      doc.text(wrapped, rightValueX, cursorY);
      rowHeight = Math.max(rowHeight, wrapped.length * 4.5);
    }

    cursorY += rowHeight;
  }

  cursorY += 3;

  // --- Tabel Rekap Siswa ---
  const headRow: string[] = ['No', idLabel, 'Nama Siswa', 'L/P', 'H', 'S', 'I', 'A'];
  if (showLate) {
    headRow.push('T');
  }
  headRow.push('% Hadir');

  const bodyRows: RowInput[] =
    summary.rows.length > 0
      ? summary.rows.map((row, index) => {
          const cells: string[] = [
            String(index + 1),
            row.student.studentNumber.trim() || '-',
            row.student.name,
            row.student.gender || '-',
            String(row.hadir),
            String(row.sakit),
            String(row.izin),
            String(row.alfa),
          ];
          if (showLate) {
            cells.push(String(row.terlambat));
          }
          cells.push(`${row.attendanceRate}%`);
          return cells;
        })
      : [
          [
            {
              content: 'Belum ada data siswa pada kelas ini.',
              colSpan: headRow.length,
              styles: { halign: 'center', fontStyle: 'italic', textColor: [100, 116, 139] },
            },
          ],
        ];

  const totalFootRow: RowInput = [
    {
      content: 'Total',
      colSpan: 4,
      styles: { halign: 'right', fontStyle: 'bold' },
    },
    { content: String(summary.totals.hadir), styles: { halign: 'center', fontStyle: 'bold' } },
    { content: String(summary.totals.sakit), styles: { halign: 'center', fontStyle: 'bold' } },
    { content: String(summary.totals.izin), styles: { halign: 'center', fontStyle: 'bold' } },
    { content: String(summary.totals.alfa), styles: { halign: 'center', fontStyle: 'bold' } },
    ...(showLate
      ? [{ content: String(summary.totals.terlambat), styles: { halign: 'center' as const, fontStyle: 'bold' as const } }]
      : []),
    {
      content: `${summary.averageAttendanceRate}%`,
      styles: { halign: 'right', fontStyle: 'bold' },
    },
  ];

  const averageFootRow: RowInput = [
    {
      content: 'Rata-rata Kehadiran Kelas',
      colSpan: headRow.length - 1,
      styles: { halign: 'right', fontStyle: 'bold', fillColor: [241, 245, 249] },
    },
    {
      content: `${summary.averageAttendanceRate}%`,
      styles: {
        halign: 'right',
        fontStyle: 'bold',
        fillColor: [241, 245, 249],
        textColor: [15, 118, 110],
      },
    },
  ];

  const columnStyles: Record<string, Partial<Styles>> = {
    '0': { halign: 'center', cellWidth: 9 },
    '1': { halign: 'left', cellWidth: 25 },
    '2': { halign: 'left' },
    '3': { halign: 'center', cellWidth: 10 },
    '4': { halign: 'center', cellWidth: 11 },
    '5': { halign: 'center', cellWidth: 11 },
    '6': { halign: 'center', cellWidth: 11 },
    '7': { halign: 'center', cellWidth: 11 },
  };

  if (showLate) {
    columnStyles['8'] = { halign: 'center', cellWidth: 11 };
    columnStyles['9'] = { halign: 'right', cellWidth: 19 };
  } else {
    columnStyles['8'] = { halign: 'right', cellWidth: 19 };
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [headRow],
    body: bodyRows,
    foot: [totalFootRow, averageFootRow],
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      cellPadding: { top: 2.2, right: 2.2, bottom: 2.2, left: 2.2 },
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    footStyles: {
      fillColor: [240, 253, 250],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 1 || data.column.index === 2) {
          data.cell.styles.halign = 'left';
        } else if (data.column.index === headRow.length - 1) {
          data.cell.styles.halign = 'right';
        }
      }
    },
  });

  let afterTableY = (doc.lastAutoTable?.finalY ?? cursorY) + 4.5;

  // Keterangan singkatan status
  const legendText = showLate
    ? 'Keterangan: H = Hadir, S = Sakit, I = Izin, A = Alfa, T = Terlambat'
    : 'Keterangan: H = Hadir, S = Sakit, I = Izin, A = Alfa';

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(legendText, marginX, afterTableY);
  afterTableY += 10;

  // --- Area Tanda Tangan ---
  const signerColWidth = 72;
  const leftCenterX = marginX + contentWidth * 0.23;
  const rightCenterX = marginX + contentWidth * 0.77;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  const leftTitleLines = splitMultilineText(
    doc,
    settings.leftSignerTitle.trim() || 'Mengetahui,\nKepala Sekolah',
    signerColWidth
  );
  const cityText = settings.city.trim() || '..........';
  const rightDateLine = `${cityText}, ${todayFormatted}`;
  const rightTitleLines = [
    rightDateLine,
    ...splitMultilineText(doc, settings.rightSignerTitle.trim() || 'Wali Kelas', signerColWidth),
  ];

  const maxTitleLines = Math.max(leftTitleLines.length, rightTitleLines.length, 2);
  const titleBlockHeight = maxTitleLines * 4.6;
  const signatureGap = 18;
  const hasAnyNip = Boolean(settings.leftSignerNip.trim() || settings.rightSignerNip.trim());
  const totalSignatureHeight = titleBlockHeight + signatureGap + (hasAnyNip ? 11 : 6);
  const footerReserve = 18;

  if (afterTableY + totalSignatureHeight > pageHeight - footerReserve) {
    doc.addPage();
    afterTableY = 22;
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  // Align bottom of title lines so signature space is symmetrical
  const leftStartOffset = (maxTitleLines - leftTitleLines.length) * 4.6;
  const rightStartOffset = (maxTitleLines - rightTitleLines.length) * 4.6;

  leftTitleLines.forEach((line, idx) => {
    doc.text(line, leftCenterX, afterTableY + leftStartOffset + idx * 4.6, { align: 'center' });
  });

  rightTitleLines.forEach((line, idx) => {
    doc.text(line, rightCenterX, afterTableY + rightStartOffset + idx * 4.6, { align: 'center' });
  });

  const nameY = afterTableY + titleBlockHeight + signatureGap;

  const leftName = settings.leftSignerName.trim() || '........................................';
  const rightName =
    settings.rightSignerName.trim() ||
    schoolClass.homeroomTeacher.trim() ||
    '........................................';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text(leftName, leftCenterX, nameY, { align: 'center' });
  doc.text(rightName, rightCenterX, nameY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  const leftNip = settings.leftSignerNip.trim();
  const rightNip = settings.rightSignerNip.trim();

  if (leftNip) {
    doc.text(`NIP. ${leftNip}`, leftCenterX, nameY + 4.8, { align: 'center' });
  }
  if (rightNip) {
    doc.text(`NIP. ${rightNip}`, rightCenterX, nameY + 4.8, { align: 'center' });
  }

  // --- Footer Nomor Halaman ---
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Dicetak melalui PresensiKu • ${todayFormatted}`, marginX, pageHeight - 8.5);
    doc.text(`Halaman ${page} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  const safeClassName = sanitizeFilenamePart(schoolClass.name, 'Kelas');
  const safeSemesterName = sanitizeFilenamePart(semester.name, 'Semester');
  doc.save(`Rekap-${safeClassName}-${safeSemesterName}.pdf`);
}
