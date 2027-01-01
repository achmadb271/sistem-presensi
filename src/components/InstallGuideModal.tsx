import { useState } from 'react';
import { CheckCircle2, Download, MoreVertical, PlusSquare, Share, Smartphone } from 'lucide-react';
import { Modal } from './ui/Modal';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  canInstall: boolean;
  isInstalled: boolean;
  onInstallPWA: () => void;
}

function detectInitialPlatform(): 'android' | 'iphone' {
  if (typeof navigator === 'undefined') return 'android';
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua)) return 'iphone';
  return 'android';
}

export function InstallGuideModal({
  open,
  onClose,
  canInstall,
  isInstalled,
  onInstallPWA,
}: InstallGuideModalProps) {
  const [platform, setPlatform] = useState<'android' | 'iphone'>(detectInitialPlatform);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cara Pasang PresensiKu di Layar HP"
      description="Supaya ikon PresensiKu tampil di layar depan HP seperti WhatsApp dan bisa dibuka tanpa internet."
      maxWidthClass="max-w-lg"
      footer={
        <button type="button" onClick={onClose} className="btn-primary">
          Tutup
        </button>
      }
    >
      <div className="space-y-4">
        {isInstalled && (
          <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 p-3.5 text-sm text-teal-900 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-700 dark:text-teal-400" />
            <div>
              <strong>Sudah terpasang!</strong> PresensiKu saat ini sudah berjalan sebagai aplikasi
              di perangkat Bapak/Ibu.
            </div>
          </div>
        )}

        {canInstall && !isInstalled && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/80 p-4 dark:border-teal-800 dark:bg-teal-950/40">
            <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Perangkat mendukung pemasangan langsung 1 klik!
            </div>
            <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-300">
              Tekan tombol di bawah ini untuk langsung memasang ikon PresensiKu ke layar utama.
            </p>
            <button
              type="button"
              onClick={onInstallPWA}
              className="btn-primary mt-3 w-full sm:w-auto"
            >
              <Download className="h-4 w-4" />
              Pasang PresensiKu Sekarang
            </button>
          </div>
        )}

        {/* Platform tabs */}
        <div
          role="tablist"
          aria-label="Pilih jenis HP"
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200 bg-stone-100 p-1 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'android'}
            onClick={() => setPlatform('android')}
            className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              platform === 'android'
                ? 'bg-white text-teal-800 shadow-xs dark:bg-[#181b1f] dark:text-teal-300'
                : 'text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Smartphone className="h-4 w-4" />
            HP Android (Chrome)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'iphone'}
            onClick={() => setPlatform('iphone')}
            className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              platform === 'iphone'
                ? 'bg-white text-teal-800 shadow-xs dark:bg-[#181b1f] dark:text-teal-300'
                : 'text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Smartphone className="h-4 w-4" />
            iPhone / iPad (Safari)
          </button>
        </div>

        {platform === 'android' ? (
          <ol className="space-y-3">
            <li className="surface-subtle flex items-start gap-3 p-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                1
              </span>
              <div className="text-sm leading-relaxed text-stone-700 dark:text-zinc-200">
                Pastikan halaman ini dibuka menggunakan aplikasi <strong>Google Chrome</strong>.
              </div>
            </li>
            <li className="surface-subtle flex items-start gap-3 p-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                2
              </span>
              <div className="text-sm leading-relaxed text-stone-700 dark:text-zinc-200">
                Ketuk ikon <strong>titik tiga</strong>{' '}
                <span className="inline-flex items-center rounded border border-stone-300 bg-white px-1 py-0.5 align-middle dark:border-zinc-700 dark:bg-zinc-900">
                  <MoreVertical className="h-3.5 w-3.5" />
                </span>{' '}
                di pojok kanan atas layar Chrome.
              </div>
            </li>
            <li className="surface-subtle flex items-start gap-3 p-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                3
              </span>
              <div className="text-sm leading-relaxed text-stone-700 dark:text-zinc-200">
                Pilih <strong>&ldquo;Tambahkan ke layar utama&rdquo;</strong> atau{' '}
                <strong>&ldquo;Instal aplikasi&rdquo;</strong>, lalu tekan{' '}
                <strong>Instal / Tambahkan</strong>.
              </div>
            </li>
          </ol>
        ) : (
          <ol className="space-y-3">
            <li className="surface-subtle flex items-start gap-3 p-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                1
              </span>
              <div className="text-sm leading-relaxed text-stone-700 dark:text-zinc-200">
                Pastikan halaman ini dibuka melalui browser <strong>Safari</strong> bawaan iPhone.
              </div>
            </li>
            <li className="surface-subtle flex items-start gap-3 p-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                2
              </span>
              <div className="text-sm leading-relaxed text-stone-700 dark:text-zinc-200">
                Ketuk tombol <strong>Bagikan (kotak dengan panah ke atas)</strong>{' '}
                <span className="inline-flex items-center rounded border border-stone-300 bg-white px-1.5 py-0.5 align-middle dark:border-zinc-700 dark:bg-zinc-900">
                  <Share className="h-3.5 w-3.5" />
                </span>{' '}
                di bagian bawah tengah layar.
              </div>
            </li>
            <li className="surface-subtle flex items-start gap-3 p-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white dark:bg-teal-600">
                3
              </span>
              <div className="text-sm leading-relaxed text-stone-700 dark:text-zinc-200">
                Geser ke bawah lalu pilih{' '}
                <span className="inline-flex items-center gap-1 font-semibold">
                  <PlusSquare className="h-3.5 w-3.5" />
                  &ldquo;Tambah ke Layar Utama&rdquo;
                </span>
                , kemudian tekan <strong>Tambah</strong> di pojok kanan atas.
              </div>
            </li>
          </ol>
        )}

        <p className="rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs leading-relaxed text-stone-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
          Setelah terpasang, ikon <strong>PresensiKu</strong> akan muncul di layar utama HP dan
          tetap bisa dipakai absen di kelas meskipun internet mati.
        </p>
      </div>
    </Modal>
  );
}
