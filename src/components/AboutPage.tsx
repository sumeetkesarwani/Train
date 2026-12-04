export function AboutPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <section className="glass-panel rounded-xl p-6 sm:p-8 space-y-4">
        <p className="font-mono text-xs text-sky-400">
          Architecture & Engineering Specification
        </p>
        <h2 className="text-2xl font-bold text-slate-50">
          About Railway AI Finder — Logic 6.0
        </h2>
        <p className="text-sm leading-relaxed text-slate-300">
          Railway AI Finder is a deterministic Indian Railways seat availability search and ticket-combination discovery platform. All ticket-combination decisions, continuity audits, gap rejections, and overnight calendar rollovers are executed strictly by the deterministic Logic 6.0 engine — never fabricated by probabilistic guesses or unverified predictions.
        </p>
      </section>

      <section className="glass-panel rounded-xl p-6 space-y-5">
        <h3 className="text-base font-semibold text-slate-100">
          Core Logic 6.0 Guarantees
        </h3>
        <div className="divide-y divide-sky-400/10 text-sm">
          <div className="py-3.5">
            <h4 className="font-medium text-slate-100">
              1. Strict Confirmation Gate
            </h4>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Every requested passenger (1–6) must hold a confirmed allocation on every ticket in the combination. Waitlist (WL), Reservation Against Cancellation (RAC), Regret, partial confirmation, or uncertain prediction scores are never classified as confirmed.
            </p>
          </div>
          <div className="py-3.5">
            <h4 className="font-medium text-slate-100">
              2. Overnight Journey Date Integrity
            </h4>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Every query is anchored to the train&apos;s originating departure date for that exact run. When a train departs Station A on 5 December at 21:00 and reaches Station B on 6 December at 01:00, B→C queries remain bound to the 5 December originating train run while computing accurate local boarding dates across midnight, month-end, leap-year, and year-end rollovers.
            </p>
          </div>
          <div className="py-3.5">
            <h4 className="font-medium text-slate-100">
              3. Stage 1 Inside A–C Before Stage 2 Beyond C
            </h4>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Direct A–C availability is checked first. If direct confirmation fails, all viable 2-ticket and 3+ ticket combinations inside A–C are evaluated within configured request budgets. Stage 2 beyond destination C runs only after Stage 1 yields zero confirmed options and always attaches explicit legal coverage warnings.
            </p>
          </div>
          <div className="py-3.5">
            <h4 className="font-medium text-slate-100">
              4. Cost-Irrelevant Deterministic Ranking
            </h4>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Combinations are ranked strictly by Stage 1 preference, zero uncovered gaps, minimum number of tickets, minimum overlap stations/kilometers, and minimum class changes. Ticket fare is shown for reference only and never influences rank order.
            </p>
          </div>
          <div className="py-3.5">
            <h4 className="font-medium text-slate-100">
              5. Provider-Independent Backend & Legal Compliance
            </h4>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              External railway APIs integrate through IRailwayProviderAdapter using server-side environment variables only (RAILWAY_API_BASE_URL, RAILWAY_API_KEY). The system never scrapes IRCTC, never automates IRCTC login, and never performs automated ticket booking.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
