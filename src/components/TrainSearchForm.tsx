import { Calendar, FlaskConical, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import { useMemo } from 'react';
import {
  QUOTA_OPTIONS,
  TRAVEL_CLASSES,
  TRAVEL_CLASS_LABELS,
  type DataMode,
  type DemoTrainPreset,
  type QuotaCode,
  type TrainSearchRequest,
  type TravelClass,
  type ValidationIssue,
} from '../types/railway';

export interface SearchFormState {
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  originStation: string;
  destinationStation: string;
  passengerCount: number;
  preferredClasses: TravelClass[];
  quota: QuotaCode;
}

interface TrainSearchFormProps {
  form: SearchFormState;
  mode: DataMode;
  apiConnected: boolean;
  demoPresets: DemoTrainPreset[];
  validationIssues: ValidationIssue[];
  isSearching: boolean;
  onModeChange: (mode: DataMode) => void;
  onChange: (next: SearchFormState) => void;
  onApplyDemoPreset: (preset: DemoTrainPreset) => void;
  onSubmit: (e: React.FormEvent) => void;
  onReset: () => void;
}

export function TrainSearchForm({
  form,
  mode,
  apiConnected,
  demoPresets,
  validationIssues,
  isSearching,
  onModeChange,
  onChange,
  onApplyDemoPreset,
  onSubmit,
  onReset,
}: TrainSearchFormProps) {
  const issueByField = useMemo(() => {
    const map = new Map<string, string>();
    for (const issue of validationIssues) {
      if (!map.has(issue.field)) {
        map.set(issue.field, issue.message);
      }
    }
    return map;
  }, [validationIssues]);

  const selectedQuota = QUOTA_OPTIONS.find((q) => q.code === form.quota);

  const toggleClass = (cls: TravelClass) => {
    const exists = form.preferredClasses.includes(cls);
    const next = exists
      ? form.preferredClasses.filter((c) => c !== cls)
      : [...form.preferredClasses, cls];
    onChange({ ...form, preferredClasses: next });
  };

  return (
    <section
      aria-labelledby="search-form-heading"
      className="glass-panel rounded-xl p-6 sm:p-7"
    >
      {/* Mode Switcher Toolbar */}
      <div className="flex flex-col gap-4 border-b border-sky-400/12 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2
            id="search-form-heading"
            className="text-lg font-semibold tracking-tight text-slate-100"
          >
            Train Availability & Logic 6.0 Search Parameters
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Journey date must be the date the train departs its originating station for this exact run.
          </p>
        </div>

        {/* Segmented Mode Control (Live vs Demo Mode) */}
        <div
          role="group"
          aria-label="Data source mode"
          className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto shrink-0 items-center gap-1 rounded-lg bg-[#071127] p-1 border border-sky-400/15"
        >
          <button
            type="button"
            onClick={() => onModeChange('live')}
            aria-pressed={mode === 'live'}
            className={`px-2.5 sm:px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer text-center ${
              mode === 'live'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span className="sm:hidden">
              Live ({apiConnected ? 'On' : 'Offline'})
            </span>
            <span className="hidden sm:inline">
              Live API ({apiConnected ? 'Connected' : 'Not Connected'})
            </span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('demo')}
            aria-pressed={mode === 'demo'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
              mode === 'demo'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Demo Mode</span>
            <span className="hidden sm:inline">Demo Mode (Simulated)</span>
          </button>
        </div>
      </div>

      {/* Mode Notice Banner */}
      {mode === 'live' && !apiConnected && (
        <div
          role="status"
          className="mt-5 flex items-start gap-3 rounded-lg border border-rose-500/25 bg-rose-950/25 px-4 py-3 text-sm text-rose-200"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <div>
            <p className="font-medium text-rose-100">
              Live railway availability is not connected. No real ticket availability has been verified.
            </p>
            <p className="mt-1 text-xs text-rose-200/80">
              Live queries will stay safely blocked until backend environment credentials are configured. Switch to{' '}
              <button
                type="button"
                onClick={() => onModeChange('demo')}
                className="underline decoration-sky-400/60 underline-offset-2 text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                Demo Mode (Simulated)
              </button>{' '}
              to test Logic 6.0 with clearly labelled fictional sample trains.
            </p>
          </div>
        </div>
      )}

      {mode === 'demo' && (
        <div className="mt-5 rounded-lg border border-sky-400/25 bg-sky-950/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-sky-200 leading-relaxed">
              <span className="font-mono font-semibold text-sky-300">
                DEMO MODE · SIMULATED DATA ONLY
              </span>
              <span className="mx-2 text-sky-500/70">|</span>
              <span className="text-slate-300">
                {!apiConnected
                  ? 'Live API is NOT CONNECTED (no API credentials required). Uses fictional trains (99001–99003) and fictional stations — never mixed with live railway data.'
                  : 'Uses fictional trains (99001–99003) and fictional stations for offline algorithm testing. Never mixed with live railway data.'}
              </span>
            </div>
          </div>

          {demoPresets.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {demoPresets.map((preset) => (
                <button
                  key={preset.trainNumber}
                  type="button"
                  onClick={() => onApplyDemoPreset(preset)}
                  className="text-left rounded-lg border border-sky-400/15 bg-[#08142d]/80 px-3.5 py-2.5 transition-colors hover:border-sky-400/45 hover:bg-sky-900/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-xs text-sky-300">
                    <span>Train {preset.trainNumber}</span>
                    <span className="text-slate-400">
                      {preset.originStation} → {preset.destinationStation}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-100 line-clamp-1">
                    {preset.scenarioTitle}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {preset.recommendedDate} · {preset.passengerCount} pax · {preset.preferredClasses.join('/')}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Form */}
      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {/* Train Number (Mandatory) */}
          <div>
            <label
              htmlFor="train-number"
              className="block text-sm font-medium text-slate-200"
            >
              Train Number <span className="text-rose-400">*</span>
            </label>
            <input
              id="train-number"
              name="trainNumber"
              type="text"
              inputMode="numeric"
              maxLength={5}
              placeholder={mode === 'demo' ? '99001' : 'e.g. 12951'}
              value={form.trainNumber}
              onChange={(e) =>
                onChange({ ...form, trainNumber: e.target.value.replace(/[^\d]/g, '') })
              }
              aria-invalid={issueByField.has('trainNumber')}
              aria-describedby={issueByField.has('trainNumber') ? 'err-train-number' : undefined}
              className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            {issueByField.has('trainNumber') && (
              <p id="err-train-number" className="mt-1.5 text-xs text-rose-400">
                {issueByField.get('trainNumber')}
              </p>
            )}
          </div>

          {/* Train Name (Optional) */}
          <div>
            <label
              htmlFor="train-name"
              className="block text-sm font-medium text-slate-200"
            >
              Train Name <span className="text-xs font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              id="train-name"
              name="trainName"
              type="text"
              placeholder={mode === 'demo' ? 'SimuRail Horizon Express' : 'Optional train name'}
              value={form.trainName}
              onChange={(e) => onChange({ ...form, trainName: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          {/* Originating Journey Date (Mandatory) */}
          <div>
            <label
              htmlFor="journey-date"
              className="block text-sm font-medium text-slate-200"
            >
              Originating Journey Date <span className="text-rose-400">*</span>
            </label>
            <div className="relative mt-1.5">
              <input
                id="journey-date"
                name="journeyDate"
                type="date"
                value={form.journeyDate}
                onChange={(e) => onChange({ ...form, journeyDate: e.target.value })}
                aria-invalid={issueByField.has('journeyDate')}
                aria-describedby={issueByField.has('journeyDate') ? 'err-journey-date' : 'hint-journey-date'}
                className="w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3.5 py-2.5 font-mono text-sm text-slate-100 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 [color-scheme:dark]"
              />
            </div>
            {issueByField.has('journeyDate') ? (
              <p id="err-journey-date" className="mt-1.5 text-xs text-rose-400">
                {issueByField.get('journeyDate')}
              </p>
            ) : (
              <p id="hint-journey-date" className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                <Calendar className="h-3 w-3 shrink-0 text-sky-400" aria-hidden="true" />
                <span>Date the train departs its originating station (handles overnight rollovers).</span>
              </p>
            )}
          </div>

          {/* Origin Station A */}
          <div>
            <label
              htmlFor="origin-station"
              className="block text-sm font-medium text-slate-200"
            >
              Origin Station A (Code or Name) <span className="text-rose-400">*</span>
            </label>
            <input
              id="origin-station"
              name="originStation"
              type="text"
              placeholder={mode === 'demo' ? 'SMA (SimStation Alpha)' : 'e.g. NDLS or New Delhi'}
              value={form.originStation}
              onChange={(e) => onChange({ ...form, originStation: e.target.value })}
              aria-invalid={issueByField.has('originStation')}
              aria-describedby={issueByField.has('originStation') ? 'err-origin' : undefined}
              className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            {issueByField.has('originStation') && (
              <p id="err-origin" className="mt-1.5 text-xs text-rose-400">
                {issueByField.get('originStation')}
              </p>
            )}
          </div>

          {/* Actual Destination Station C */}
          <div>
            <label
              htmlFor="destination-station"
              className="block text-sm font-medium text-slate-200"
            >
              Actual Destination Station C <span className="text-rose-400">*</span>
            </label>
            <input
              id="destination-station"
              name="destinationStation"
              type="text"
              placeholder={mode === 'demo' ? 'SMF (SimStation Frontier)' : 'e.g. MMCT or Mumbai Central'}
              value={form.destinationStation}
              onChange={(e) => onChange({ ...form, destinationStation: e.target.value })}
              aria-invalid={issueByField.has('destinationStation')}
              aria-describedby={issueByField.has('destinationStation') ? 'err-dest' : undefined}
              className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            {issueByField.has('destinationStation') && (
              <p id="err-dest" className="mt-1.5 text-xs text-rose-400">
                {issueByField.get('destinationStation')}
              </p>
            )}
          </div>

          {/* Passenger Count & Quota side by side */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="passenger-count"
                className="block text-sm font-medium text-slate-200"
              >
                Passengers <span className="text-rose-400">*</span>
              </label>
              <select
                id="passenger-count"
                name="passengerCount"
                value={form.passengerCount}
                onChange={(e) =>
                  onChange({ ...form, passengerCount: Number(e.target.value) })
                }
                className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3 py-2.5 font-mono text-sm text-slate-100 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'Passenger' : 'Passengers'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="quota-select"
                className="block text-sm font-medium text-slate-200"
              >
                Quota <span className="text-rose-400">*</span>
              </label>
              <select
                id="quota-select"
                name="quota"
                value={form.quota}
                onChange={(e) =>
                  onChange({ ...form, quota: e.target.value as QuotaCode })
                }
                className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                {QUOTA_OPTIONS.map((q) => (
                  <option key={q.code} value={q.code}>
                    {q.label} ({q.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Quota eligibility guidance */}
        {selectedQuota && (
          <p className="text-xs text-slate-400">
            <span className="font-medium text-slate-300">
              {selectedQuota.label} ({selectedQuota.code}) eligibility:
            </span>{' '}
            {selectedQuota.eligibilityNote}
          </p>
        )}

        {/* Preferred Classes Multi-Select */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-200">
              Preferred Travel Classes <span className="text-rose-400">*</span>
            </span>
            <span className="text-xs text-slate-400">
              Order indicates tie-break preference · {form.preferredClasses.length} selected
            </span>
          </div>
          <div
            role="group"
            aria-label="Preferred travel classes"
            className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8"
          >
            {TRAVEL_CLASSES.map((cls) => {
              const selected = form.preferredClasses.includes(cls);
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => toggleClass(cls)}
                  aria-pressed={selected}
                  title={TRAVEL_CLASS_LABELS[cls]}
                  className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    selected
                      ? 'border-sky-400/60 bg-blue-600/20 text-sky-100'
                      : 'border-sky-400/12 bg-[#071229]/70 text-slate-400 hover:border-sky-400/30 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono text-sm font-semibold">{cls}</span>
                  <span className="mt-0.5 text-[11px] text-slate-400 truncate w-full">
                    {TRAVEL_CLASS_LABELS[cls].replace(` (${cls})`, '')}
                  </span>
                </button>
              );
            })}
          </div>
          {issueByField.has('preferredClasses') && (
            <p className="mt-1.5 text-xs text-rose-400">
              {issueByField.get('preferredClasses')}
            </p>
          )}
        </div>

        {/* Form Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sky-400/12 pt-5">
          <div className="text-xs text-slate-400">
            Deterministic Logic 6.0 · Stage 1 inside A–C first · Stage 2 beyond C only if Stage 1 fails
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onReset}
              disabled={isSearching}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-400/20 bg-transparent px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:border-sky-400/40 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>
            <button
              type="submit"
              disabled={isSearching}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#060D1F]"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isSearching
                  ? 'Running Logic 6.0...'
                  : mode === 'demo'
                    ? 'Search (Demo Mode)'
                    : 'Search Availability'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
