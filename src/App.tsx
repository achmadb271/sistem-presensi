import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { InstallGuideModal } from './components/InstallGuideModal';
import { Layout } from './components/Layout';
import { OnboardingModal } from './components/OnboardingModal';
import { ToastProvider, useToast } from './components/ui/Toast';
import {
  db,
  DEFAULT_SETTINGS,
  ensureDatabaseReady,
  requestPersistentStorage,
  updateSettings,
} from './db/database';
import { loadDemoData } from './db/demoData';
import { useFontSize } from './hooks/useFontSize';
import { usePWA } from './hooks/usePWA';
import { useTheme } from './hooks/useTheme';
import { DashboardPage } from './pages/DashboardPage';
import type { PageId } from './types';
import { toLocalDateKey } from './utils/date';

const AttendancePage = lazy(() =>
  import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage })),
);
const StudentsPage = lazy(() =>
  import('./pages/StudentsPage').then((m) => ({ default: m.StudentsPage })),
);
const RecapPage = lazy(() =>
  import('./pages/RecapPage').then((m) => ({ default: m.RecapPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

const ONBOARDING_STORAGE_KEY = 'presensiku-onboarding-done';

function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markOnboardingDone(): void {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function PageFallback() {
  return (
    <div className="surface-card flex min-h-[240px] items-center justify-center text-sm text-stone-500 dark:text-zinc-400">
      Memuat halaman...
    </div>
  );
}

function PresensiKuShell() {
  const [ready, setReady] = useState(false);
  const [currentPage, setCurrentPage] = useState<PageId>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateKey());
  const [guideOpen, setGuideOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  const { preference, isDark, setTheme, toggleQuick } = useTheme();
  const { fontSize, isLargeText, setFontSize, toggleFontSize } = useFontSize();
  const { isOnline, isInstalled, canInstall, promptInstall, needRefresh, applyUpdate } = usePWA();
  const { showToast } = useToast();

  useEffect(() => {
    let active = true;
    ensureDatabaseReady().then(() => {
      if (active) {
        setReady(true);
        if (!hasCompletedOnboarding()) {
          setGuideOpen(true);
        }
      }
    });
    requestPersistentStorage();
    return () => {
      active = false;
    };
  }, []);

  const settingsRecord = useLiveQuery(() => db.settings.get('main'), []);
  const semesters =
    useLiveQuery(() => db.semesters.orderBy('startDate').reverse().toArray(), []) ?? [];
  const classes = useLiveQuery(() => db.classes.orderBy('name').toArray(), []) ?? [];

  const settings = settingsRecord ?? DEFAULT_SETTINGS;

  const activeSemester = useMemo(() => {
    if (semesters.length === 0) return null;
    return semesters.find((s) => s.id === settings.activeSemesterId) ?? semesters[0];
  }, [semesters, settings.activeSemesterId]);

  const nonArchivedClasses = useMemo(() => classes.filter((c) => !c.isArchived), [classes]);

  const activeClass = useMemo(() => {
    if (nonArchivedClasses.length === 0) return null;
    return (
      nonArchivedClasses.find((c) => c.id === settings.activeClassId) ?? nonArchivedClasses[0]
    );
  }, [nonArchivedClasses, settings.activeClassId]);

  const handleSelectSemester = useCallback(async (semesterId: string) => {
    await updateSettings({ activeSemesterId: semesterId });
  }, []);

  const handleSelectClass = useCallback(async (classId: string | null) => {
    await updateSettings({ activeClassId: classId });
  }, []);

  const handleJumpToAttendanceDate = useCallback((date: string) => {
    setSelectedDate(date);
    setCurrentPage('attendance');
  }, []);

  const handleAfterDemoLoaded = useCallback(
    async ({ classId, semesterId }: { classId: string; semesterId: string }) => {
      await updateSettings({ activeClassId: classId, activeSemesterId: semesterId });
      showToast('Data contoh berhasil dimuat! Silakan langsung coba absen dan rekap.');
    },
    [showToast],
  );

  const handleStartDemoFromGuide = useCallback(async () => {
    const ids = await loadDemoData();
    await handleAfterDemoLoaded(ids);
  }, [handleAfterDemoLoaded]);

  const handleCloseGuide = useCallback(() => {
    markOnboardingDone();
    setGuideOpen(false);
  }, []);

  const handleOpenGuide = useCallback(() => {
    setGuideOpen(true);
  }, []);

  const handleOpenInstallGuide = useCallback(() => {
    setInstallGuideOpen(true);
  }, []);

  const handleInstallPWA = useCallback(async () => {
    const accepted = await promptInstall();
    if (accepted) {
      setInstallGuideOpen(false);
      showToast('PresensiKu berhasil dipasang di layar utama perangkat.');
    }
  }, [promptInstall, showToast]);

  const handleAfterDataResetOrRestore = useCallback(() => {
    setSelectedDate(toLocalDateKey());
    setCurrentPage('dashboard');
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#fafaf9] text-sm text-stone-500 dark:bg-[#111315] dark:text-zinc-400">
        Menyiapkan PresensiKu...
      </div>
    );
  }

  return (
    <>
      <Layout
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        semesters={semesters}
        activeSemesterId={activeSemester?.id ?? null}
        onSelectSemester={handleSelectSemester}
        classes={classes}
        activeClassId={activeClass?.id ?? null}
        onSelectClass={handleSelectClass}
        schoolName={settings.schoolName}
        isDark={isDark}
        onToggleTheme={toggleQuick}
        isLargeText={isLargeText}
        onToggleFontSize={toggleFontSize}
        onOpenGuide={handleOpenGuide}
        onOpenInstallGuide={handleOpenInstallGuide}
        isOnline={isOnline}
        canInstall={canInstall}
        isInstalled={isInstalled}
        onInstallPWA={handleInstallPWA}
        needRefresh={needRefresh}
        onApplyUpdate={applyUpdate}
      >
        {currentPage === 'dashboard' && (
          <DashboardPage
            activeClass={activeClass}
            activeSemester={activeSemester}
            settings={settings}
            onNavigate={setCurrentPage}
            onJumpToAttendanceDate={handleJumpToAttendanceDate}
            onAfterDemoLoaded={handleAfterDemoLoaded}
            onOpenGuide={handleOpenGuide}
          />
        )}

        <Suspense fallback={<PageFallback />}>
          {currentPage === 'attendance' && (
            <AttendancePage
              activeClass={activeClass}
              activeSemester={activeSemester}
              settings={settings}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'students' && (
            <StudentsPage
              classes={classes}
              activeClassId={activeClass?.id ?? null}
              onSelectClass={handleSelectClass}
              activeSemester={activeSemester}
              settings={settings}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'recap' && (
            <RecapPage
              activeClass={activeClass}
              activeSemester={activeSemester}
              settings={settings}
              onNavigate={setCurrentPage}
              onJumpToAttendanceDate={handleJumpToAttendanceDate}
            />
          )}

          {currentPage === 'settings' && (
            <SettingsPage
              settings={settings}
              semesters={semesters}
              activeSemesterId={activeSemester?.id ?? null}
              onSelectSemester={handleSelectSemester}
              themePreference={preference}
              onChangeTheme={setTheme}
              isDark={isDark}
              fontSize={fontSize}
              onChangeFontSize={setFontSize}
              onOpenGuide={handleOpenGuide}
              onOpenInstallGuide={handleOpenInstallGuide}
              onAfterDataResetOrRestore={handleAfterDataResetOrRestore}
            />
          )}
        </Suspense>
      </Layout>

      <OnboardingModal
        open={guideOpen}
        hasExistingClasses={nonArchivedClasses.length > 0}
        onClose={handleCloseGuide}
        onStartDemo={handleStartDemoFromGuide}
        onStartOwnClass={() => setCurrentPage('students')}
        onOpenInstallGuide={handleOpenInstallGuide}
      />

      <InstallGuideModal
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        canInstall={canInstall}
        isInstalled={isInstalled}
        onInstallPWA={handleInstallPWA}
      />
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <PresensiKuShell />
    </ToastProvider>
  );
}
