import {
  History,
  Info,
  LayoutDashboard,
  Menu,
  Plug,
  Search,
  Settings,
  TrainFront,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AboutPage } from './components/AboutPage';
import { ApiConnectionPage } from './components/ApiConnectionPage';
import { DashboardHome } from './components/DashboardHome';
import { ResultsDashboard } from './components/ResultsDashboard';
import { SearchHistoryPage } from './components/SearchHistoryPage';
import { SettingsPage } from './components/SettingsPage';
import {
  TrainSearchForm,
  type SearchFormState,
} from './components/TrainSearchForm';
import { validateTrainSearchRequest } from './lib/validation';
import {
  executeTrainSearch,
  fetchConnectionStatus,
  fetchDemoPresets,
} from './services/apiClient';
import {
  DEFAULT_SEARCH_LIMITS,
  type ApiConnectionStatus,
  type DataMode,
  type DemoTrainPreset,
  type SearchHistoryEntry,
  type SearchLimitsConfig,
  type TrainSearchResponse,
  type ValidationIssue,
} from './types/railway';

type NavPage =
  | 'dashboard'
  | 'search'
  | 'history'
  | 'connection'
  | 'settings'
  | 'about';

const NAV_ITEMS: { id: NavPage; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'search', label: 'New Train Search', icon: Search },
  { id: 'history', label: 'Search History', icon: History },
  { id: 'connection', label: 'API Connection', icon: Plug },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'about', label: 'About', icon: Info },
];

const HISTORY_STORAGE_KEY = 'railway_ai_finder_history_v1';
const LIMITS_STORAGE_KEY = 'railway_ai_finder_limits_v1';

const EMPTY_FORM: SearchFormState = {
  trainNumber: '',
  trainName: '',
  journeyDate: '',
  originStation: '',
  destinationStation: '',
  passengerCount: 2,
  preferredClasses: ['3A', 'SL'],
  quota: 'GN',
};

function loadSavedHistory(): SearchHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SearchHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function loadSavedLimits(): SearchLimitsConfig {
  try {
    const raw = localStorage.getItem(LIMITS_STORAGE_KEY);
    if (!raw) return DEFAULT_SEARCH_LIMITS;
    return { ...DEFAULT_SEARCH_LIMITS, ...(JSON.parse(raw) as Partial<SearchLimitsConfig>) };
  } catch {
    return DEFAULT_SEARCH_LIMITS;
  }
}

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [connectionStatus, setConnectionStatus] =
    useState<ApiConnectionStatus | null>(null);
  const [demoPresets, setDemoPresets] = useState<DemoTrainPreset[]>([]);

  const [mode, setMode] = useState<DataMode>('demo');
  const [form, setForm] = useState<SearchFormState>(EMPTY_FORM);
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<TrainSearchResponse | null>(null);

  const [limits, setLimits] = useState<SearchLimitsConfig>(loadSavedLimits);
  const [history, setHistory] = useState<SearchHistoryEntry[]>(loadSavedHistory);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const refreshBackendStatus = useCallback(async () => {
    try {
      const [status, demoData] = await Promise.all([
        fetchConnectionStatus(),
        fetchDemoPresets(),
      ]);
      setConnectionStatus(status);
      setDemoPresets(demoData.presets);
      setMode(status.connected ? 'live' : 'demo');
    } catch {
      // Keep safe default NOT CONNECTED state if status fetch fails
    }
  }, []);

  useEffect(() => {
    void refreshBackendStatus();
  }, [refreshBackendStatus]);

  const saveHistoryEntry = useCallback((res: TrainSearchResponse) => {
    if (!res.train) return;
    const bestLabel = res.bestCombination
      ? `${res.bestCombination.stage === 'STAGE_1_DIRECT' ? 'Direct' : res.bestCombination.stage === 'STAGE_1_SPLIT' ? 'Stage 1 Split' : 'Stage 2 Extended'} (${res.bestCombination.tickets.length} ticket${res.bestCombination.tickets.length > 1 ? 's' : ''})`
      : 'No confirmed option';

    const entry: SearchHistoryEntry = {
      id: res.searchId,
      savedAt: res.timestamp,
      mode: res.mode,
      isSimulated: res.isSimulated,
      trainNumber: res.train.trainNumber,
      trainName: res.train.trainName,
      journeyDate: res.train.originatingJourneyDate,
      originStation: res.train.originStation.stationCode,
      destinationStation: res.train.destinationStation.stationCode,
      passengerCount: res.request.passengerCount,
      quota: res.request.quota,
      preferredClasses: res.request.preferredClasses,
      bestOutcomeLabel: bestLabel,
      totalTickets: res.bestCombination?.tickets.length ?? null,
      response: res,
    };

    setHistory((prev) => {
      const next = [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 25);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const runSearchPayload = useCallback(
    async (nextForm: SearchFormState, targetMode: DataMode) => {
      setValidationIssues([]);
      setSearchError(null);

      const validation = validateTrainSearchRequest({
        trainNumber: nextForm.trainNumber,
        trainName: nextForm.trainName || undefined,
        journeyDate: nextForm.journeyDate,
        originStation: nextForm.originStation,
        destinationStation: nextForm.destinationStation,
        passengerCount: nextForm.passengerCount,
        preferredClasses: nextForm.preferredClasses,
        quota: nextForm.quota,
        mode: targetMode,
        limits,
      });

      if (!validation.valid || !validation.normalized) {
        setValidationIssues(validation.issues);
        return;
      }

      setIsSearching(true);
      try {
        const res = await executeTrainSearch(validation.normalized);
        setSearchResult(res);
        saveHistoryEntry(res);
        // Smoothly bring results dashboard into view
        requestAnimationFrame(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        // Refresh usage counters from backend
        fetchConnectionStatus()
          .then(setConnectionStatus)
          .catch(() => undefined);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Unable to execute train search.';
        setSearchError(msg);
      } finally {
        setIsSearching(false);
      }
    },
    [limits, saveHistoryEntry],
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearchPayload(form, mode);
  };

  const handleResetForm = () => {
    setForm(EMPTY_FORM);
    setValidationIssues([]);
    setSearchError(null);
    setSearchResult(null);
  };

  const handleApplyDemoPreset = (preset: DemoTrainPreset, autoRun = false) => {
    const nextForm: SearchFormState = {
      trainNumber: preset.trainNumber,
      trainName: preset.trainName,
      journeyDate: preset.recommendedDate,
      originStation: preset.originStation,
      destinationStation: preset.destinationStation,
      passengerCount: preset.passengerCount,
      preferredClasses: [...preset.preferredClasses],
      quota: preset.quota,
    };
    setMode('demo');
    setForm(nextForm);
    setValidationIssues([]);
    setSearchError(null);
    setActivePage('search');
    if (autoRun) {
      void runSearchPayload(nextForm, 'demo');
    }
  };

  const handleSaveLimits = (next: SearchLimitsConfig) => {
    setLimits(next);
    try {
      localStorage.setItem(LIMITS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleOpenHistoryEntry = (entry: SearchHistoryEntry) => {
    setMode(entry.mode);
    setForm({
      trainNumber: entry.trainNumber,
      trainName: entry.trainName,
      journeyDate: entry.journeyDate,
      originStation: entry.originStation,
      destinationStation: entry.destinationStation,
      passengerCount: entry.passengerCount,
      preferredClasses: [...entry.preferredClasses],
      quota: entry.quota,
    });
    setSearchResult(entry.response);
    setValidationIssues([]);
    setSearchError(null);
    setActivePage('search');
  };

  const navigateTo = (page: NavPage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activePage)?.label ?? 'Dashboard';

  const isConnected = connectionStatus?.connected ?? false;

  return (
    <div className="min-h-screen flex bg-[#060D1F] text-slate-100">
      {/* Desktop Sidebar Navigation (256px) */}
      <aside
        aria-label="Primary sidebar navigation"
        className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-sky-400/12 bg-[#071026]/95 backdrop-blur-md z-30"
      >
        <div className="flex h-16 items-center gap-2.5 px-6 border-b border-sky-400/12">
          <TrainFront className="h-5 w-5 text-sky-400 shrink-0" aria-hidden="true" />
          <span className="font-display text-base font-bold tracking-tight text-slate-50 whitespace-nowrap">
            Railway AI Finder
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-600/20 text-sky-200 border border-sky-400/25'
                    : 'text-slate-400 hover:bg-sky-500/[0.06] hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Footer API State Summary (Real backend connection status, no fake telemetry) */}
        <div className="border-t border-sky-400/12 px-5 py-4 space-y-1">
          <div className="text-xs text-slate-400">Live Railway API</div>
          <div
            className={`font-mono text-xs font-semibold ${
              isConnected ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {connectionStatus?.statusLabel ?? 'NOT CONNECTED'}
          </div>
          <div className="text-[11px] text-slate-500">Logic 6.0 Deterministic Engine</div>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Mobile navigation menu"
              className="fixed inset-y-0 left-0 w-64 bg-[#071026] border-r border-sky-400/15 flex flex-col z-50"
            >
              <div className="flex h-15 items-center justify-between px-5 border-b border-sky-400/12">
                <div className="flex items-center gap-2">
                  <TrainFront className="h-5 w-5 text-sky-400 shrink-0" aria-hidden="true" />
                  <span className="font-display text-sm font-bold text-slate-50 whitespace-nowrap">
                    Railway AI Finder
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 text-slate-400 hover:text-white rounded-md cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-blue-600/20 text-sky-200 border border-sky-400/25'
                          : 'text-slate-300 hover:bg-sky-500/[0.06] hover:text-white border border-transparent'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="border-t border-sky-400/12 px-5 py-4 text-xs">
                <div className="text-slate-400">Live Railway API</div>
                <div
                  className={`mt-0.5 font-mono font-semibold ${
                    isConnected ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {connectionStatus?.statusLabel ?? 'NOT CONNECTED'}
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Viewport Area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Clean Top Header Bar (Contextual breadcrumb + 1 primary action) */}
        <header className="sticky top-0 z-20 flex h-15 lg:h-16 items-center justify-between gap-4 border-b border-sky-400/12 bg-[#060D1F]/90 px-4 sm:px-6 lg:px-8 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-300 hover:text-white rounded-md cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="font-display font-semibold text-slate-400 hidden sm:inline whitespace-nowrap">
                Railway AI Finder
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-slate-100 truncate">
                {currentNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center shrink-0">
            {activePage !== 'search' && (
              <button
                type="button"
                onClick={() => navigateTo('search')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>New Train Search</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1400px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activePage === 'dashboard' && (
                <DashboardHome
                  connectionStatus={connectionStatus}
                  history={history}
                  demoPresets={demoPresets}
                  onStartSearch={(targetMode) => {
                    setMode(targetMode);
                    navigateTo('search');
                  }}
                  onLaunchDemoPreset={(preset) =>
                    handleApplyDemoPreset(preset, true)
                  }
                  onOpenApiConnection={() => navigateTo('connection')}
                  onOpenHistoryEntry={handleOpenHistoryEntry}
                />
              )}

              {activePage === 'search' && (
                <div className="space-y-6">
                  <TrainSearchForm
                    form={form}
                    mode={mode}
                    apiConnected={isConnected}
                    demoPresets={demoPresets}
                    validationIssues={validationIssues}
                    isSearching={isSearching}
                    onModeChange={(nextMode) => {
                      setMode(nextMode);
                      setSearchError(null);
                    }}
                    onChange={setForm}
                    onApplyDemoPreset={(preset) =>
                      handleApplyDemoPreset(preset, false)
                    }
                    onSubmit={handleFormSubmit}
                    onReset={handleResetForm}
                  />

                  {searchError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-5 py-4 text-sm text-rose-200"
                    >
                      {searchError}
                    </div>
                  )}

                  {isSearching && (
                    <div
                      aria-busy="true"
                      className="glass-panel rounded-xl p-6 space-y-4"
                    >
                      <div className="h-5 w-56 rounded bg-sky-500/15" />
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                        <div className="h-14 rounded bg-sky-500/10" />
                        <div className="h-14 rounded bg-sky-500/10" />
                        <div className="h-14 rounded bg-sky-500/10" />
                        <div className="h-14 rounded bg-sky-500/10" />
                      </div>
                      <div className="h-28 rounded bg-sky-500/10" />
                    </div>
                  )}

                  {!isSearching && searchResult && (
                    <div ref={resultsRef} className="scroll-mt-20">
                      <ResultsDashboard
                        result={searchResult}
                        onSwitchToDemo={() => {
                          setMode('demo');
                          if (demoPresets[0]) {
                            handleApplyDemoPreset(demoPresets[0], true);
                          }
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {activePage === 'history' && (
                <SearchHistoryPage
                  history={history}
                  onOpenEntry={handleOpenHistoryEntry}
                  onClearHistory={handleClearHistory}
                  onStartNewSearch={() => navigateTo('search')}
                />
              )}

              {activePage === 'connection' && (
                <ApiConnectionPage
                  status={connectionStatus}
                  onStatusUpdated={setConnectionStatus}
                />
              )}

              {activePage === 'settings' && (
                <SettingsPage limits={limits} onSaveLimits={handleSaveLimits} />
              )}

              {activePage === 'about' && <AboutPage />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
