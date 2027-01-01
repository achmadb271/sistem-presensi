import { Calendar, Copy, FileText, Share2 } from 'lucide-react';
import { STATUS_META, type AppSettings, type SchoolClass, type StudentRecapRow } from '../types';
import { formatDateLong } from '../utils/date';
import { formatParentWhatsAppReport } from '../utils/recap';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

interface StudentDetailModalProps {
  row: StudentRecapRow | null;
  schoolClass?: SchoolClass | null;
  settings: AppSettings;
  semesterName: string;
  onClose: () => void;
  onJumpToDate?: (date: string) => void;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function StudentDetailModal({
  row,
  schoolClass,
  settings,
  semesterName,
  onClose,
  onJumpToDate,
}: StudentDetailModalProps) {
  const { showToast } = useToast();

  if (!row) return null;

  const { student } = row;
  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const buildParentMessage = () =>
    formatParentWhatsAppReport({
      row,
      schoolClass,
      semesterName,
      settings,
    });

  const handleCopyParentMessage = async () => {
    const ok = await copyToClipboard(buildParentMessage());
    if (ok) {
      showToast('Pesan untuk orang tua berhasil disalin, siap tempel di WhatsApp!');
    } else {
      showToast('Gagal menyalin pesan ke papan klip.', 'error');
    }
  };

  const handleShareParentMessage = async () => {
    const text = buildParentMessage();
    if (!canWebShare) {
      await handleCopyParentMessage();
      return;
    }
    try {
      await navigator.share({
        title: `Rekap Kehadiran ${student.name}`,
        text,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      await handleCopyParentMessage();
    }
  };

  return (
    <Modal
      open={Boolean(row)}
      onClose={onClose}
      title={student.name}
      description={`${settings.studentIdLabel}: ${student.studentNumber || '-'} • ${semesterName}`}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyParentMessage}
              className="btn-secondary text-xs"
            >
              <Copy className="h-4 w-4" />
              Salin Pesan ke Orang Tua
            </button>
            {canWebShare && (
              <button
                type="button"
                onClick={handleShareParentMessage}
                className="btn-primary text-xs"
              >
                <Share2 className="h-4 w-4" />
                Kirim ke WA
              </button>
            )}
          </div>
          <button type="button" onClick={onClose} className="btn-secondary">
            Tutup
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="surface-subtle p-3 text-center">
            <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Hadir</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
              {row.hadir}
            </div>
          </div>
          <div className="surface-subtle p-3 text-center">
            <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Sakit</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {row.sakit}
            </div>
          </div>
          <div className="surface-subtle p-3 text-center">
            <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Izin</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-blue-700 dark:text-blue-400">
              {row.izin}
            </div>
          </div>
          <div className="surface-subtle p-3 text-center">
            <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Alfa</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-red-700 dark:text-red-400">
              {row.alfa}
            </div>
          </div>
          <div className="surface-subtle col-span-2 p-3 text-center sm:col-span-1">
            <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">Kehadiran</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-stone-900 dark:text-zinc-100">
              {row.attendanceRate}%
            </div>
          </div>
        </div>

        {(settings.enableLateStatus || row.terlambat > 0) && (
          <div className="flex items-center justify-between rounded-lg border border-stone-200 px-3.5 py-2 text-xs text-stone-600 dark:border-zinc-800 dark:text-zinc-300">
            <span>Catatan Terlambat</span>
            <span className="font-semibold tabular-nums">{row.terlambat} kali</span>
          </div>
        )}

        <div>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            Riwayat Ketidakhadiran & Catatan ({row.nonPresentRecords.length})
          </h3>

          {row.nonPresentRecords.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 px-4 py-6 text-center text-sm text-stone-500 dark:border-zinc-800 dark:text-zinc-400">
              Tidak ada catatan sakit, izin, atau alfa pada periode ini.
            </div>
          ) : (
            <ul className="divide-y divide-stone-200/80 rounded-xl border border-stone-200/80 dark:divide-zinc-800 dark:border-zinc-800">
              {row.nonPresentRecords.map((rec) => {
                const meta = STATUS_META[rec.status];
                return (
                  <li
                    key={rec.id}
                    className="flex items-start justify-between gap-3 px-3.5 py-3 text-sm"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-stone-600 dark:text-zinc-300">
                          <Calendar className="h-3.5 w-3.5 text-stone-400" />
                          {formatDateLong(rec.date)}
                        </span>
                      </div>
                      {rec.note.trim() && (
                        <p className="flex items-start gap-1.5 text-xs text-stone-500 dark:text-zinc-400">
                          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                          <span>{rec.note}</span>
                        </p>
                      )}
                    </div>
                    {onJumpToDate && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToDate(rec.date);
                          onClose();
                        }}
                        className="shrink-0 rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        Ubah
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
