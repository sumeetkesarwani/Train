import { ArrowRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { SearchHistoryEntry } from '../types/railway';

interface SearchHistoryPageProps {
  history: SearchHistoryEntry[];
  onOpenEntry: (entry: SearchHistoryEntry) => void;
  onClearHistory: () => void;
  onStartNewSearch: () => void;
}

export function SearchHistoryPage({
  history,
  onOpenEntry,
  onClearHistory,
  onStartNewSearch,
}: SearchHistoryPageProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'live' | 'demo'>('all');

  const filtered = history.filter((item) => {
    if (filterMode === 'live') return !item.isSimulated;
    if (filterMode === 'demo') return item.isSimulated;
    return true;
  });

  return (
    <section className="glass-panel rounded-xl p-6 sm:p-7 space-y-5">
      <div className="flex flex-col gap-4 border-b border-sky-400/12 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-50">Search History</h2>
          <p className="mt-1 text-sm text-slate-400">
            Previously executed Logic 6.0 searches stored locally in this browser. Live and Simulated Demo entries remain strictly separated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filter history by data mode"
            className="inline-flex items-center gap-1 rounded-lg bg-[#071127] p-1 border border-sky-400/15"
          >
            {(['all', 'live', 'demo'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterMode(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize cursor-pointer whitespace-nowrap ${
                  filterMode === tab
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'demo' ? 'Demo (Simulated)' : 'Live'}
              </button>
            ))}
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-950/30 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear History</span>
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center space-y-3">
          <p className="text-sm text-slate-400">
            {history.length === 0
              ? 'No searches saved yet. Run a train search to populate your history.'
              : 'No search history matches the selected filter.'}
          </p>
          <button
            type="button"
            onClick={onStartNewSearch}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors cursor-pointer"
          >
            <span>New Train Search</span>
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sky-400/12 text-xs text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Saved At</th>
                <th className="py-2.5 px-3 font-medium">Mode</th>
                <th className="py-2.5 px-3 font-medium">Train & Corridor</th>
                <th className="py-2.5 px-3 font-medium">Run Date</th>
                <th className="py-2.5 px-3 font-medium">Pax / Quota</th>
                <th className="py-2.5 px-3 font-medium">Outcome</th>
                <th className="py-2.5 pl-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-400/10">
              {filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-sky-500/[0.04]">
                  <td className="py-3 pr-3 font-mono text-xs text-slate-400 whitespace-nowrap tabular-nums">
                    {new Date(entry.savedAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs whitespace-nowrap">
                    <span
                      className={
                        entry.isSimulated ? 'text-sky-300' : 'text-emerald-400'
                      }
                    >
                      {entry.isSimulated ? 'SIMULATED' : 'LIVE'}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-mono text-xs font-semibold text-slate-100">
                      {entry.trainNumber} · {entry.originStation} → {entry.destinationStation}
                    </div>
                    <div className="text-xs text-slate-400">{entry.trainName}</div>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-300 tabular-nums">
                    {entry.journeyDate}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-300 tabular-nums">
                    {entry.passengerCount} pax · {entry.quota}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-200">
                    {entry.bestOutcomeLabel}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenEntry(entry)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap cursor-pointer"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
