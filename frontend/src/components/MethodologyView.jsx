import React from 'react';

const GLOSSARY = [
  ['Heuristic evaluation', 'An expert inspects a design against a list of usability rules of thumb.'],
  ["Nielsen's 10 heuristics", 'A widely used list of usability principles, such as consistency, error prevention, and visibility of status.'],
  ['WCAG', 'Web Content Accessibility Guidelines: the international standard for making web content usable by everyone.'],
  ['Colour contrast ratio', 'How strongly text stands out from its background; WCAG asks for at least 4.5:1 for normal text.'],
  ['DOM', 'The tree structure of a web page (its HTML elements) that a program can read.'],
  ["Fitts's Law", 'Bigger and closer targets are faster and easier to hit; the basis for >= 44 px minimum button sizes.'],
  ['Visual hierarchy', 'How the design guides the eye to the most important things first.'],
  ['Gestalt principles', 'How humans group visual elements (proximity, similarity, alignment).'],
  ['Visual saliency', 'Which parts of an image naturally attract attention (shown via heatmap overlays).'],
  ['SUS', 'System Usability Scale: a standard 10-question survey that gives a usability score out of 100.'],
  ['Precision / Recall / F1', 'Precision: how many reported issues are real. Recall: how many real issues were found. F1: their balance.'],
  ['Ablation study', 'Removing one component at a time (Rules-Only vs AI-Only vs Hybrid) to show how much each part contributes.'],
];

export default function MethodologyView() {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Methodology &amp; Glossary</h1>
        <p className="text-sm text-slate-500 mt-1">
          Architecture of the 4-stage hybrid UI/UX evaluation pipeline and key academic reference terms.
        </p>
      </div>

      {/* 4-Stage Pipeline */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">4-Stage Evaluation Pipeline</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          {[
            {
              step: '1. Input',
              desc: 'Accepts UI screenshots, live website URLs, or HTML markup across desktop and mobile viewports.',
            },
            {
              step: '2. Analysis',
              desc: 'Extracts visual features (UI blocks, contrast, spacing, saliency) and structural DOM features (alt text, labels, headings).',
            },
            {
              step: '3. Scoring',
              desc: "Applies deterministic WCAG, Fitts's Law & Nielsen rules alongside grounded AI reasoning on a 0–4 severity scale.",
            },
            {
              step: '4. Improve',
              desc: 'Outputs ranked issues with visual bounding boxes, plain-language explanations, and copyable CSS/HTML fixes.',
            },
          ].map((s) => (
            <div key={s.step} className="p-4 rounded-md bg-slate-50 border border-slate-200">
              <div className="font-semibold text-teal-700 mb-1">{s.step}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Glossary */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Project Glossary</h2>
        </div>
        <div className="divide-y divide-slate-200">
          {GLOSSARY.map(([term, meaning]) => (
            <div key={term} className="px-6 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
              <div className="font-medium text-slate-900">{term}</div>
              <div className="sm:col-span-2 text-slate-600">{meaning}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
