import type { ReactNode } from 'react';
import {
  BarChart3,
  BookCheck,
  ClipboardCheck,
  Download,
  HelpCircle,
  LayoutDashboard,
  Moon,
  RefreshCw,
  Settings,
  Smartphone,
  Sun,
  Type,
  Users,
  WifiOff,
} from 'lucide-react';
import type { PageId, SchoolClass, Semester } from '../types';

interface LayoutProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  semesters: Semester[];
  activeSemesterId: string | null;
  onSelectSemester: (id: string) => void;
  classes: SchoolClass[];
  activeClassId: string | null;
  onSelectClass: (id: string) => void;
  schoolName: string;
  isDark: boolean;
  onToggleTheme: () => void;
  isLargeText: boolean;
  onToggleFontSize: () => void;
  onOpenGuide: () => void;
  onOpenInstallGuide: () => void;
  isOnline: boolean;
  canInstall: boolean;
  isInstalled: boolean;
  onInstallPWA: () => void;
  needRefresh: boolean;
  onApplyUpdate: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Beranda', shortLabel: 'Beranda', icon: LayoutDashboard },
  { id: 'attendance', label: 'Absen Harian', shortLabel: 'Absen', icon: ClipboardCheck },
  { id: 'students', label: 'Kelas & Siswa', shortLabel: 'Siswa', icon: Users },
  { id: 'recap', label: 'Rekap Semester', shortLabel: 'Rekap', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', shortLabel: 'Atur', icon: Settings },
];

export function Layout({
  currentPage,
  onNavigate,
  semesters,
  activeSemesterId,
  onSelectSemester,
  classes,
  activeClassId,
  onSelectClass,
  schoolName,
  isDark,
  onToggleTheme,
  isLargeText,
  onToggleFontSize,
  onOpenGuide,
  onOpenInstallGuide,
  isOnline,
  canInstall,
  isInstalled,
  onInstallPWA,
  needRefresh,
  onApplyUpdate,
  children,
}: LayoutProps) {
  const visibleClasses = classes.filter((c) => !c.isArchived);

  return (
    <div className="min-h-dvh bg-[#fafaf9] text-stone-900 dark:bg-[#111315] dark:text-zinc-100 md:flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:border-r md:border-stone-200/90 md:bg-white dark:md:border-zinc-800 dark:md:bg-[#181b1f]">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          aria-label="Kembali ke Beranda PresensiKu"
          className="flex w-full items-center gap-2.5 border-b border-stone-200/80 px-5 py-4 text-left transition-colors hover:bg-stone-50 dark:border-zinc-800 dark:hover:bg-zinc-900/60"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white dark:bg-teal-600">
            <BookCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-base font-bold tracking-tight text-stone-900 dark:text-zinc-100">
              PresensiKu
            </div>
            <div className="truncate text-xs text-stone-500 dark:text-zinc-400">
              {schoolName || 'Buku Presensi Sekolah'}
            </div>
          </div>
        </button>

        <nav className="flex-1 space-y-1.5 px-3 py-4" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-teal-700 dark:text-teal-400' : 'text-stone-400 dark:text-zinc-500'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-stone-200/80 p-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={onOpenGuide}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <HelpCircle className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            Panduan Cara Pakai
          </button>

          {!isInstalled && (
            <button
              type="button"
              onClick={canInstall ? onInstallPWA : onOpenInstallGuide}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300"
            >
              {canInstall ? (
                <Download className="h-3.5 w-3.5" />
              ) : (
                <Smartphone className="h-3.5 w-3.5" />
              )}
              {canInstall ? 'Pasang di Layar HP' : 'Cara Pasang di HP'}
            </button>
          )}

          <div className="flex items-center justify-between gap-1 px-1.5 pt-1 text-xs text-stone-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  isOnline ? 'bg-teal-600 dark:bg-teal-400' : 'bg-amber-500'
                }`}
              />
              {isOnline ? 'Siap Tanpa Internet' : 'Sedang Offline'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleFontSize}
                title={isLargeText ? 'Kembalikan ukuran teks normal' : 'Perbesar ukuran teks'}
                className={`rounded-lg px-2 py-1 text-xs font-bold transition-colors ${
                  isLargeText
                    ? 'bg-teal-700 text-white dark:bg-teal-600'
                    : 'text-stone-600 hover:bg-stone-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                A+
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                title={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
                className="rounded-lg p-1.5 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 border-b border-stone-200/90 bg-white/95 backdrop-blur-xs dark:border-zinc-800 dark:bg-[#181b1f]/95">
          {needRefresh && (
            <div className="flex items-center justify-between gap-3 bg-teal-700 px-4 py-2 text-xs text-white dark:bg-teal-600">
              <span>Versi baru PresensiKu sudah siap dipakai.</span>
              <button
                type="button"
                onClick={onApplyUpdate}
                className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 font-semibold hover:bg-white/25"
              >
                <RefreshCw className="h-3 w-3" />
                Perbarui
              </button>
            </div>
          )}

          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 md:px-6">
            {/* Mobile Brand (clickable link back to Beranda) */}
            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                aria-label="Kembali ke Beranda PresensiKu"
                className="flex items-center gap-2 rounded-lg py-0.5 pr-1 text-left transition-opacity hover:opacity-85"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white dark:bg-teal-600">
                  <BookCheck className="h-4 w-4" />
                </div>
                <span className="text-base font-bold tracking-tight">PresensiKu</span>
              </button>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  <WifiOff className="h-3 w-3" />
                  Offline
                </span>
              )}
            </div>

            {/* Context Switchers: Semester & Class with clear labels */}
            <div className="order-3 grid w-full grid-cols-2 gap-2 pt-1 md:order-1 md:flex md:w-auto md:items-center md:pt-0">
              <div className="flex min-w-0 flex-col gap-0.5 md:flex-row md:items-center md:gap-2">
                <label
                  htmlFor="header-semester-select"
                  className="text-[11px] font-semibold text-stone-500 dark:text-zinc-400"
                >
                  Semester
                </label>
                <select
                  id="header-semester-select"
                  value={activeSemesterId ?? ''}
                  onChange={(e) => onSelectSemester(e.target.value)}
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-800 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 md:w-52"
                >
                  {semesters.map((sem) => (
                    <option key={sem.id} value={sem.id}>
                      {sem.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex min-w-0 flex-col gap-0.5 md:flex-row md:items-center md:gap-2">
                <label
                  htmlFor="header-class-select"
                  className="text-[11px] font-semibold text-stone-500 dark:text-zinc-400"
                >
                  Kelas
                </label>
                <select
                  id="header-class-select"
                  value={activeClassId ?? ''}
                  onChange={(e) => onSelectClass(e.target.value)}
                  disabled={visibleClasses.length === 0}
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-800 focus:border-teal-600 focus:outline-none disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 md:w-44"
                >
                  {visibleClasses.length === 0 ? (
                    <option value="">Belum ada kelas</option>
                  ) : (
                    visibleClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        Kelas {cls.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* Right Quick Accessibility & Help Controls */}
            <div className="order-2 flex items-center gap-1.5 md:order-2">
              <button
                type="button"
                onClick={onToggleFontSize}
                aria-pressed={isLargeText}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  isLargeText
                    ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                    : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
                }`}
              >
                <Type className="h-3.5 w-3.5" />
                <span>{isLargeText ? 'Teks Besar' : 'Teks A+'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 md:hidden"
              >
                <HelpCircle className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                <span>Panduan</span>
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={canInstall ? onInstallPWA : onOpenInstallGuide}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 md:hidden"
                >
                  {canInstall ? (
                    <Download className="h-3.5 w-3.5" />
                  ) : (
                    <Smartphone className="h-3.5 w-3.5" />
                  )}
                  <span>Pasang</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-stone-300 bg-white px-2.5 text-stone-700 transition-colors hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 md:hidden"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 md:px-6 md:py-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah"
        className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/90 bg-white/95 backdrop-blur-xs dark:border-zinc-800 dark:bg-[#181b1f]/95 md:hidden"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-stone-500 hover:text-stone-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
