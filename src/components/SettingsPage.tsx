import { RotateCcw, Save } from 'lucide-react';
import { useState } from 'react';
import {
  DEFAULT_SEARCH_LIMITS,
  type SearchLimitsConfig,
} from '../types/railway';

interface SettingsPageProps {
  limits: SearchLimitsConfig;
  onSaveLimits: (next: SearchLimitsConfig) => void;
}

export function SettingsPage({ limits, onSaveLimits }: SettingsPageProps) {
  const [draft, setDraft] = useState<SearchLimitsConfig>(limits);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveLimits(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleResetDefaults = () => {
    setDraft(DEFAULT_SEARCH_LIMITS);
    onSaveLimits(DEFAULT_SEARCH_LIMITS);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <section className="glass-panel rounded-xl p-6 sm:p-7 max-w-4xl">
      <div className="border-b border-sky-400/12 pb-5">
        <h2 className="text-xl font-bold text-slate-50">
          Logic 6.0 Engine Limits & Reliability Settings
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Exhaustive ticket-combination discovery can issue many availability checks. Configure request ceilings, split depth, Stage 2 fallback behavior, and timeout limits here.
        </p>
      </div>

      <form onSubmit={handleSave} className="mt-6 space-y-6">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <label
              htmlFor="max-requests"
              className="block text-sm font-medium text-slate-200"
            >
              Max Availability Requests per Search (5–120)
            </label>
            <input
              id="max-requests"
              type="number"
              min={5}
              max={120}
              value={draft.maxRequests}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  maxRequests: Math.max(5, Math.min(120, Number(e.target.value) || 45)),
                })
              }
              className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3.5 py-2.5 font-mono text-sm text-slate-100 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            <p className="mt-1 text-xs text-slate-400">
              Prevents runaway provider quota usage while evaluating Stage 1 and Stage 2 combinations.
            </p>
          </div>

          <div>
            <label
              htmlFor="max-tickets"
              className="block text-sm font-medium text-slate-200"
            >
              Maximum Tickets per Combination
            </label>
            <select
              id="max-tickets"
              value={draft.maxTickets}
              onChange={(e) =>
                setDraft({ ...draft, maxTickets: Number(e.target.value) })
              }
              className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3.5 py-2.5 font-mono text-sm text-slate-100 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            >
              <option value={1}>1 Ticket (Direct A–C only)</option>
              <option value={2}>Up to 2 Tickets (Direct + 2-ticket splits)</option>
              <option value={3}>Up to 3 Tickets (Recommended)</option>
              <option value={4}>Up to 4 Tickets</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="timeout-ms"
              className="block text-sm font-medium text-slate-200"
            >
              Provider Request Timeout (ms)
            </label>
            <input
              id="timeout-ms"
              type="number"
              min={1000}
              max={20000}
              step={500}
              value={draft.requestTimeoutMs}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  requestTimeoutMs: Math.max(
                    1000,
                    Math.min(20000, Number(e.target.value) || 8000),
                  ),
                })
              }
              className="mt-1.5 w-full rounded-lg border border-sky-400/20 bg-[#071229] px-3.5 py-2.5 font-mono text-sm text-slate-100 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>
        </div>

        {/* Toggle options */}
        <div className="space-y-4 border-t border-sky-400/12 pt-5">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.allowStage2Extended}
              onChange={(e) =>
                setDraft({ ...draft, allowStage2Extended: e.target.checked })
              }
              className="mt-1 h-4 w-4 rounded border-sky-400/30 bg-[#071229] accent-blue-600"
            />
            <div>
              <div className="text-sm font-medium text-slate-100">
                Enable Stage 2 — Search Beyond Destination C (Only After Stage 1 Fails)
              </div>
              <div className="text-xs text-slate-400">
                Evaluates extended stations D, E, F beyond destination C with mandatory legal coverage notices when no Stage 1 combination confirms all passengers.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.allowIndependentGapAuthority}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  allowIndependentGapAuthority: e.target.checked,
                })
              }
              className="mt-1 h-4 w-4 rounded border-sky-400/30 bg-[#071229] accent-blue-600"
            />
            <div>
              <div className="text-sm font-medium text-slate-100">
                Allow Gap Segments Supported by Independent Railway Travel Authority
              </div>
              <div className="text-xs text-slate-400">
                By default (off), all uncovered journey gaps (Y after X) are strictly rejected. Enable only when you already hold a separate valid ticket, pass, or unreserved authority covering the intermediate gap.
              </div>
            </div>
          </label>

          {draft.allowIndependentGapAuthority && (
            <div className="pl-7">
              <label
                htmlFor="gap-authority-note"
                className="block text-xs font-medium text-slate-300"
              >
                Independent Travel Authority Reference (Optional)
              </label>
              <input
                id="gap-authority-note"
                type="text"
                placeholder="e.g. Existing confirmed PNR or valid season pass"
                value={draft.independentGapAuthorityNote ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    independentGapAuthorityNote: e.target.value,
                  })
                }
                className="mt-1 w-full max-w-md rounded-lg border border-sky-400/20 bg-[#071229] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sky-400/12 pt-5">
          <div className="text-xs text-emerald-400">
            {savedNotice ? 'Engine configuration saved.' : ''}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-400/20 px-4 py-2 text-sm font-medium text-slate-300 hover:border-sky-400/40 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Restore Defaults</span>
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Save Settings</span>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
