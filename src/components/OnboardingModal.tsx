import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookCheck,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  ShieldCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { STATUS_META, type AttendanceStatus } from '../types';
import { Modal } from './ui/Modal';

interface OnboardingModalProps {
  open: boolean;
  hasExistingClasses: boolean;
  onClose: () => void;
  onStartDemo: () => Promise<void>;
  onStartOwnClass: () => void;
  onOpenInstallGuide?: () => void;
}

const TOTAL_STEPS = 4;

export function OnboardingModal({
  open,
  hasExistingClasses,
  onClose,
  onStartDemo,
  onStartOwnClass,
  onOpenInstallGuide,
}: OnboardingModalProps) {
  const [step, setStep] = useState(0);
  const [practiceStatus, setPracticeStatus] = useState<AttendanceStatus>('H');
  const [loadingDemo, setLoadingDemo] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(0);
      setPracticeStatus('H');
    }
  }, [open]);

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      await onStartDemo();
      onClose();
    } finally {
      setLoadingDemo(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Panduan Singkat PresensiKu"
      description={`Langkah ${step + 1} dari ${TOTAL_STEPS} — Bisa dibuka lagi kapan saja lewat tombol Panduan`}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-medium text-stone-500 underline-offset-2 hover:text-stone-800 hover:underline dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            Lewati Panduan
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="btn-secondary"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </button>
            )}

            {step < TOTAL_STEPS - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
                className="btn-primary"
              >
                Lanjut
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button type="button" onClick={onClose} className="btn-primary">
                <Check className="h-4 w-4" />
                Selesai & Mulai
              </button>
            )}
          </div>
        </div>
      }
    >
      {/* Step indicator bar */}
      <div className="mb-5 grid grid-cols-4 gap-2" aria-hidden="true">
        {Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
          <div
            key={idx}
            className={`h-2 rounded-full transition-colors ${
              idx <= step
                ? 'bg-teal-700 dark:bg-teal-500'
                : 'bg-stone-200 dark:bg-zinc-800'
            }`}
          />
        ))}
      </div>

      {/* Step 1: Welcome */}
      {step === 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-3.5 rounded-xl border border-teal-200/80 bg-teal-50/70 p-4 dark:border-teal-900/70 dark:bg-teal-950/35">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white dark:bg-teal-600">
              <BookCheck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                Selamat Datang, Bapak/Ibu Guru!
              </h3>
              <p className="mt-0.5 text-sm leading-relaxed text-stone-600 dark:text-zinc-300">
                PresensiKu adalah buku absen kelas versi digital yang sederhana, jelas dibaca, dan
                otomatis menghitung rekap tiap semester.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="surface-subtle p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-zinc-100">
                <WifiOff className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                Tetap Jalan Tanpa Internet
              </div>
              <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                Bisa dipakai langsung di ruang kelas walau sinyal lemah atau paket data mati.
              </p>
            </div>

            <div className="surface-subtle p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-zinc-100">
                <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                Data Tersimpan Aman di HP/Laptop
              </div>
              <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                Tidak perlu login atau kata sandi. Semua absen langsung tersimpan otomatis setiap
                kali ditekan.
              </p>
            </div>
          </div>

          <p className="rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs leading-relaxed text-stone-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
            <strong>Tips nyaman membaca:</strong> Jika tulisan terasa terlalu kecil, Bapak/Ibu bisa
            menekan tombol <strong>Teks Besar (A+)</strong> di bagian atas layar kapan saja.
          </p>
        </div>
      )}

      {/* Step 2: Classes & Students */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-teal-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-teal-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                1. Siapkan Kelas & Daftar Siswa
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-zinc-300">
                Buka menu <strong>Kelas & Siswa</strong>, buat nama kelas (misal <em>VII-A</em>),
                lalu masukkan nama siswa.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="surface-subtle flex items-start gap-3 p-3.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                A
              </span>
              <div className="text-sm text-stone-700 dark:text-zinc-200">
                <strong>Tambah satu per satu</strong> jika jumlah siswa sedikit atau ada siswa baru
                masuk.
              </div>
            </div>
            <div className="surface-subtle flex items-start gap-3 p-3.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                B
              </span>
              <div className="text-sm text-stone-700 dark:text-zinc-200">
                <strong>Unggah dari Excel</strong> biar tidak capek mengetik 30 nama siswa. Sudah
                tersedia contoh file Excel yang tinggal diisi.
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-stone-500 dark:text-zinc-400">
            Saat ganti dari Semester Ganjil ke Genap, daftar siswa tidak perlu diketik ulang — cukup
            ganti semester saja.
          </p>
        </div>
      )}

      {/* Step 3: Interactive Practice Attendance */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-teal-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-teal-400">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                2. Cara Cepat Absen Harian (Cuma 30 Detik)
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-zinc-300">
                Tekan tombol <strong>Tandai Semua Hadir</strong> terlebih dahulu, lalu ubah hanya
                siswa yang <strong>Sakit</strong>, <strong>Izin</strong>, atau{' '}
                <strong>Alfa</strong>.
              </p>
            </div>
          </div>

          {/* Interactive practice card */}
          <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-4 dark:border-zinc-700 dark:bg-zinc-900/70">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-stone-500 dark:text-zinc-400">
              <span>Coba tekan tombol di bawah untuk latihan:</span>
              <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Tersimpan otomatis
              </span>
            </div>

            <div className="rounded-lg border border-stone-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#181b1f]">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                    1. Budi Santoso
                  </div>
                  <div className="text-xs text-stone-500 dark:text-zinc-400">
                    Status saat ini:{' '}
                    <strong className="text-stone-800 dark:text-zinc-100">
                      {STATUS_META[practiceStatus].label}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(['H', 'S', 'I', 'A'] as const).map((code) => {
                  const meta = STATUS_META[code];
                  const active = practiceStatus === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setPracticeStatus(code)}
                      className={`flex min-h-[52px] flex-col items-center justify-center rounded-lg border px-2 py-1.5 transition-colors ${
                        active ? meta.pillActive : meta.pillIdle
                      }`}
                    >
                      <span className="text-base font-bold leading-none">{code}</span>
                      <span className="mt-1 text-[11px] font-medium leading-none opacity-90">
                        {meta.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
            Setelah selesai, tekan <strong>Salin Laporan WA</strong> untuk langsung mengirim laporan
            singkat ke grup WhatsApp sekolah atau orang tua.
          </p>
        </div>
      )}

      {/* Step 4: Recap, Export & Ready */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-teal-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-teal-400">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                3. Rekap Semester, Cetak PDF & Cadangkan Data
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-zinc-300">
                Di akhir bulan atau akhir semester, buka menu <strong>Rekap Semester</strong> untuk
                melihat total Hadir, Sakit, Izin, Alfa, dan persentase kehadiran tiap siswa.
              </p>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="surface-subtle p-3.5 text-xs leading-relaxed text-stone-700 dark:text-zinc-300">
              <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-stone-900 dark:text-zinc-100">
                <FileSpreadsheet className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                Unduh Excel & PDF
              </div>
              Langsung jadi tabel rapor kehadiran rapi, lengkap dengan kolom tanda tangan Kepala
              Sekolah & Wali Kelas.
            </div>
            <div className="surface-subtle p-3.5 text-xs leading-relaxed text-stone-700 dark:text-zinc-300">
              <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-stone-900 dark:text-zinc-100">
                <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                Simpan Cadangan Data
              </div>
              Sekali-kali tekan <strong>Simpan Cadangan</strong> atau{' '}
              <strong>Bagikan ke WA / Drive</strong> di Pengaturan agar data tetap aman walau ganti
              HP.
            </div>
          </div>

          {onOpenInstallGuide && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenInstallGuide();
              }}
              className="btn-secondary w-full text-xs"
            >
              Lihat Cara Pasang Ikon PresensiKu di Layar HP (Android & iPhone)
            </button>
          )}

          {!hasExistingClasses && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900/70 dark:bg-teal-950/35">
              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Mau mulai dengan cara apa sekarang?
              </div>
              <p className="mt-1 text-xs text-stone-600 dark:text-zinc-300">
                Boleh coba data contoh dulu biar terbiasa (nanti bisa dihapus 1 klik), atau langsung
                buat kelas Bapak/Ibu.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleLoadDemo}
                  disabled={loadingDemo}
                  className="btn-primary"
                >
                  {loadingDemo ? 'Memuat Data Contoh...' : 'Coba Data Contoh Dulu'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartOwnClass();
                  }}
                  className="btn-secondary"
                >
                  Buat Kelas Sendiri
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
