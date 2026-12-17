import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, RotateCcw } from 'lucide-react';

const CHECKLIST_ITEMS = [
  { id: 'c1', cat: 'Accessibility', title: 'Text contrast >= 4.5:1 (3.0:1 for large text)', ref: 'WCAG 1.4.3' },
  { id: 'c2', cat: 'Accessibility', title: 'All informative images have descriptive alt text', ref: 'WCAG 1.1.1' },
  { id: 'c3', cat: 'Accessibility', title: 'Every form input has a visible <label> or aria-label', ref: 'WCAG 3.3.2' },
  { id: 'c4', cat: 'Accessibility', title: 'Sequential heading hierarchy (single <h1>, no skipped levels)', ref: 'WCAG 1.3.1' },
  { id: 'c5', cat: 'Usability', title: 'Interactive buttons & tap targets are at least 44 x 44 px', ref: "Fitts's Law" },
  { id: 'c6', cat: 'Usability', title: 'Clear loading indicators & feedback for user actions', ref: 'Nielsen #1' },
  { id: 'c7', cat: 'Usability', title: 'Inline validation & recovery messages on all forms', ref: 'Nielsen #5 & #9' },
  { id: 'c8', cat: 'Usability', title: 'Consistent button styles, terminology, and navigation order', ref: 'Nielsen #4' },
  { id: 'c9', cat: 'Layout', title: 'No horizontal scrolling on mobile (390px) viewport', ref: 'WCAG 1.4.10' },
  { id: 'c10', cat: 'Layout', title: 'Primary call-to-action stands out clearly in visual hierarchy', ref: 'Gestalt / Nielsen #8' },
  { id: 'c11', cat: 'Layout', title: 'Generous whitespace & consistent grid alignment across cards', ref: 'Gestalt Alignment' },
  { id: 'c12', cat: 'Readability', title: 'Body copy >= 14-16 px with comfortable line-height (1.5)', ref: 'Typography' },
];

const STORAGE_KEY = 'uxaudit_checklist_v1';

export default function ChecklistView() {
  const [checked, setChecked] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  });
  const [filter, setFilter] = useState('All');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(checked));
  }, [checked]);

  const doneCount = CHECKLIST_ITEMS.filter((i) => checked[i.id]).length;
  const pct = Math.round((doneCount / CHECKLIST_ITEMS.length) * 100);
  const visible = CHECKLIST_ITEMS.filter((i) => filter === 'All' || i.cat === filter);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Pre-Launch UX &amp; WCAG Checklist</h1>
          <p className="text-sm text-slate-500 mt-1">
            Interactive audit checklist combining Nielsen&apos;s 10 Heuristics, WCAG 2.1, Fitts&apos;s Law, and Gestalt principles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setChecked({})}
          className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 self-start"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Checklist</span>
        </button>
      </div>

      {/* Readiness Progress */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold text-slate-900">UX Readiness Score</span>
          <span className="font-mono text-sm font-semibold text-teal-700">
            {doneCount} / {CHECKLIST_ITEMS.length} ({pct}%)
          </span>
        </div>
        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div className="h-full bg-teal-700 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {['All', 'Accessibility', 'Usability', 'Layout', 'Readability'].map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
              filter === cat
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Checklist Items */}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {visible.map((item) => {
          const isDone = Boolean(checked[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setChecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-3">
                {isDone ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300 shrink-0" />
                )}
                <span className={`text-sm ${isDone ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}`}>
                  {item.title}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">{item.cat}</span>
                <span className="text-[11px] font-mono text-teal-700">{item.ref}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
