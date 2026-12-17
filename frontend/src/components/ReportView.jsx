import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Printer,
  Trash2,
  Eye,
  Flame,
  CheckCircle2,
  Circle,
  Copy,
  Check,
  BoxSelect,
  SlidersHorizontal,
  Play,
  Pause,
  ZoomIn,
} from 'lucide-react';
import { api } from '../api';
import DesignFixSimulator from './DesignFixSimulator';
import WebSenseLogo from './WebSenseLogo';

function SeverityBadge({ level, label }) {
  const styles = {
    4: 'bg-red-100 text-red-800 border-red-300',
    3: 'bg-red-50 text-red-700 border-red-200',
    2: 'bg-amber-50 text-amber-800 border-amber-200',
    1: 'bg-slate-100 text-slate-700 border-slate-300',
    0: 'bg-slate-50 text-slate-600 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium ${styles[level] || styles[2]}`}>
      {label} (Sev {level}/4)
    </span>
  );
}

function ScoreBar({ label, score }) {
  const color = score >= 80 ? 'bg-emerald-600' : score >= 60 ? 'bg-amber-500' : 'bg-red-600';
  return (
    <div>
      <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
        <span>{label}</span>
        <span className="font-mono">{score}/100</span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full ${color} transition-all`} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

export default function ReportView({ evaluationId, onBack, fixQueue = [], onAddToQueue }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showBoxes, setShowBoxes] = useState(true);
  const [showElements, setShowElements] = useState(false);
  const [hoveredEl, setHoveredEl] = useState(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [heatmapOpacity, setHeatmapOpacity] = useState(75);
  const [selectedIssueId, setSelectedIssueId] = useState(null);
  const [sevFilter, setSevFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);
  const [imgDims, setImgDims] = useState({ w: 960, h: 620 });
  const [zoomPct, setZoomPct] = useState(100);
  const [tourActive, setTourActive] = useState(false);
  const [frameMode, setFrameMode] = useState('browser');
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const data = await api.getEvaluation(evaluationId);
        if (mounted) {
          setReport(data);
          if (data.issues?.length) setSelectedIssueId(data.issues[0].id);
        }
      } catch (err) {
        if (mounted) setError(err.message);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [evaluationId]);

  useEffect(() => {
    if (!tourActive || !report?.issues?.length) return;
    const boxed = report.issues.filter((i) => i.bbox_w > 0 && i.bbox_h > 0);
    if (boxed.length <= 1) return;
    const t = setInterval(() => {
      setSelectedIssueId((curr) => {
        const idx = boxed.findIndex((i) => i.id === curr);
        return boxed[(idx + 1) % boxed.length].id;
      });
    }, 3200);
    return () => clearInterval(t);
  }, [tourActive, report]);

  async function handleToggleResolved(issue) {
    const next = !issue.is_resolved;
    try {
      await api.toggleIssueResolved(report.id, issue.id, next);
      setReport((prev) => ({
        ...prev,
        issues: prev.issues.map((i) => (i.id === issue.id ? { ...i, is_resolved: next ? 1 : 0 } : i)),
      }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this evaluation and its uploaded files permanently?')) return;
    await api.deleteEvaluation(report.id);
    onBack();
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uxaudit-report-${report.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleCopyCode(id, code) {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  function handleCopyMarkdown() {
    if (!report) return;
    const lines = [
      `# WebSense UI/UX Audit: ${report.title}`,
      `- **Overall Score:** ${report.overall_score}/100 (${report.viewport} · ${report.mode})`,
      `- **Summary:** ${report.ai_summary}`,
      '',
      `## Detected Issues (${issues.length})`,
      ...issues.map(
        (i, idx) =>
          `${idx + 1}. **[${i.severity_label}] ${i.title}** (${i.rule_reference})\n   - Evidence: ${i.evidence}\n   - Fix: ${i.suggested_fix}`
      ),
    ];
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1600);
  }

  if (loading) return <div className="p-10 text-sm text-slate-500">Loading evaluation report...</div>;
  if (error) return <div className="p-6 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>;
  if (!report) return null;

  const issues = report.issues || [];
  const filteredIssues = issues.filter((i) => {
    if (sevFilter === 'high') return i.severity_level >= 3;
    if (sevFilter === 'medium') return i.severity_level === 2;
    if (sevFilter === 'low') return i.severity_level <= 1;
    return true;
  });

  const ablation = report.ablation || {};
  const boxedIssues = issues.filter((i) => i.bbox_w > 0 && i.bbox_h > 0);
  const detectedElements = report.elements_detected || [];
  const resolvedCount = issues.filter((i) => i.is_resolved).length;
  const unresolvedIssues = issues.filter((i) => !i.is_resolved);
  const penaltySum = unresolvedIssues.reduce((acc, i) => acc + ({ 4: 8, 3: 5, 2: 3, 1: 1 }[i.severity_level] || 2), 0);
  const projectedScore = resolvedCount > 0 ? Math.min(100, Math.round((report.overall_score + (100 - report.overall_score) * (resolvedCount / Math.max(1, issues.length))) * 10) / 10) : report.overall_score;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Formal Print / PDF Report Header with WebSense Logo */}
      <div className="hidden print-only border-b-2 border-[#181D16] pb-4 mb-4">
        <div className="flex items-center justify-between">
          <WebSenseLogo size={36} />
          <div className="text-right text-xs text-slate-600">
            <div className="font-semibold text-slate-900">Automated UI/UX Evaluation Report #{report.id}</div>
            <div>Generated: {new Date().toLocaleDateString()} · {report.viewport.toUpperCase()} · {report.mode.toUpperCase()}</div>
          </div>
        </div>
      </div>

      {/* Top action bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCopyMarkdown}
            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5"
          >
            {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedMd ? 'Copied Markdown!' : 'Copy Markdown'}</span>
          </button>
          <button
            onClick={handleExportJson}
            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
          <button
            onClick={handleDelete}
            className="px-3 py-1.5 rounded-md border border-red-200 bg-white hover:bg-red-50 text-xs font-medium text-red-700 flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Header & Overall Score */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span className="uppercase font-medium bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                {report.input_type}
              </span>
              <span className="capitalize">{report.viewport} viewport</span>
              <span>•</span>
              <span className="font-mono">{report.mode} mode</span>
              <span>•</span>
              <span>{new Date(report.created_at + 'Z').toLocaleString()}</span>
            </div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">{report.title}</h1>
            <p className="mt-2 text-sm text-slate-600 max-w-3xl leading-relaxed">{report.ai_summary}</p>
          </div>

          <div className="shrink-0 flex gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-5 py-4 text-center min-w-[140px]">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Overall Score</p>
              <p
                className={`text-3xl font-bold font-mono mt-1 ${
                  report.overall_score >= 80
                    ? 'text-emerald-700'
                    : report.overall_score >= 60
                    ? 'text-amber-600'
                    : 'text-red-700'
                }`}
              >
                {report.overall_score}
                <span className="text-base font-normal text-slate-400">/100</span>
              </p>
            </div>
            {resolvedCount > 0 && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-5 py-4 text-center min-w-[140px]">
                <p className="text-xs font-medium text-emerald-700 uppercase tracking-wider">Projected</p>
                <p className="text-3xl font-bold font-mono text-emerald-700 mt-1">
                  {projectedScore}
                  <span className="text-base font-normal text-emerald-500">/100</span>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 5 Category Score Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-6 pt-6 border-t border-slate-200">
          <ScoreBar label="Accessibility" score={report.score_accessibility} />
          <ScoreBar label="Readability" score={report.score_readability} />
          <ScoreBar label="Layout & Hierarchy" score={report.score_layout} />
          <ScoreBar label="Consistency" score={report.score_consistency} />
          <ScoreBar label="Usability Heuristics" score={report.score_heuristics} />
        </div>
      </div>

      {/* Interactive Visual Inspector + Ablation Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Annotated Screenshot */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-slate-900">Visual Evidence Inspector</h2>
            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBoxes((v) => !v)}
                className={`px-2.5 py-1 rounded border text-xs font-medium flex items-center gap-1.5 ${
                  showBoxes
                    ? 'bg-teal-50 border-teal-300 text-teal-700'
                    : 'bg-white border-slate-300 text-slate-600'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Issue Boxes ({boxedIssues.length})</span>
              </button>
              {detectedElements.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowElements((v) => !v);
                    setHoveredEl(null);
                  }}
                  className={`px-2.5 py-1 rounded border text-xs font-medium flex items-center gap-1.5 ${
                    showElements
                      ? 'bg-slate-800 border-slate-800 text-white'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  <BoxSelect className="w-3.5 h-3.5" />
                  <span>Elements ({detectedElements.length})</span>
                </button>
              )}
              {report.heatmap_path && (
                <button
                  type="button"
                  onClick={() => setShowHeatmap((v) => !v)}
                  className={`px-2.5 py-1 rounded border text-xs font-medium flex items-center gap-1.5 ${
                    showHeatmap
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>Saliency Heatmap</span>
                </button>
              )}
              {boxedIssues.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowBoxes(true);
                    setTourActive((v) => !v);
                  }}
                  className={`px-2.5 py-1 rounded border text-xs font-semibold flex items-center gap-1.5 ${
                    tourActive
                      ? 'bg-[#181D16] border-[#181D16] text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tourActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-[#181D16]" />}
                  <span>{tourActive ? 'Pause Tour' : 'Auto-Tour Problems'}</span>
                </button>
              )}
              <div className="inline-flex items-center gap-1 border border-slate-300 rounded px-2 py-1 bg-white text-xs text-slate-600">
                <ZoomIn className="w-3.5 h-3.5" />
                <select
                  value={zoomPct}
                  onChange={(e) => setZoomPct(Number(e.target.value))}
                  className="bg-transparent focus:outline-none font-mono"
                >
                  <option value={100}>100%</option>
                  <option value={125}>125%</option>
                  <option value={150}>150%</option>
                </select>
              </div>
              <div className="inline-flex rounded border border-slate-300 overflow-hidden text-xs">
                {['raw', 'browser', 'mobile'].map((fm) => (
                  <button
                    key={fm}
                    type="button"
                    onClick={() => setFrameMode(fm)}
                    className={`px-2 py-1 capitalize font-medium ${
                      frameMode === fm ? 'bg-[#2B3148] text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {fm}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {showHeatmap && report.heatmap_path && (
            <div className="no-print mb-3 flex items-center gap-3 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <span>Heatmap Opacity:</span>
              <input
                type="range"
                min="20"
                max="100"
                value={heatmapOpacity}
                onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                className="w-32 accent-amber-600"
              />
              <span className="font-mono">{heatmapOpacity}%</span>
            </div>
          )}

          {report.image_path ? (
            <div
              className={`border border-slate-200 overflow-auto max-h-[540px] ${
                frameMode === 'mobile'
                  ? 'rounded-3xl border-8 border-[#2B3148] max-w-[410px] mx-auto bg-[#2B3148]'
                  : frameMode === 'browser'
                  ? 'rounded-lg bg-slate-100 shadow-sm'
                  : 'rounded bg-slate-100'
              }`}
            >
              {frameMode === 'browser' && (
                <div className="no-print h-7 bg-slate-200 border-b border-slate-300 px-3 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-[10px] font-mono text-slate-500 truncate">
                    {report.source_url || report.title}
                  </span>
                </div>
              )}
              <div className="relative bg-white" style={{ width: `${zoomPct}%` }}>
                <img
                  src={report.image_path}
                  alt="Evaluated UI"
                  onLoad={(e) => setImgDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                  className="w-full h-auto block"
                />
              {showHeatmap && report.heatmap_path && (
                <img
                  src={report.heatmap_path}
                  alt="Saliency Heatmap"
                  style={{ opacity: heatmapOpacity / 100 }}
                  className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                />
              )}
              {(showBoxes || showElements) && (
                <svg
                  viewBox={`0 0 ${imgDims.w} ${imgDims.h}`}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {showElements &&
                    detectedElements.map((el, idx) => (
                      <rect
                        key={`el-${idx}`}
                        x={el.bbox.x}
                        y={el.bbox.y}
                        width={el.bbox.w}
                        height={el.bbox.h}
                        fill={hoveredEl === el ? 'rgba(15, 23, 42, 0.12)' : 'transparent'}
                        stroke="#475569"
                        strokeWidth={1}
                        strokeDasharray="4 2"
                        className="pointer-events-auto cursor-crosshair"
                        onMouseEnter={() => setHoveredEl(el)}
                        onMouseLeave={() => setHoveredEl(null)}
                      />
                    ))}
                  {showBoxes &&
                    boxedIssues.map((iss, idx) => {
                      const isSel = selectedIssueId === iss.id;
                      const stroke = iss.severity_level >= 3 ? '#DC2626' : '#D97706';
                      return (
                        <g
                          key={iss.id}
                          className="pointer-events-auto cursor-pointer"
                          onClick={() => setSelectedIssueId(iss.id)}
                        >
                          <rect
                            x={iss.bbox_x}
                            y={iss.bbox_y}
                            width={iss.bbox_w}
                            height={iss.bbox_h}
                            fill={isSel ? 'rgba(27, 67, 50, 0.16)' : 'transparent'}
                            stroke={isSel ? '#181D16' : stroke}
                            strokeWidth={isSel ? 3.5 : 2}
                            rx={3}
                          />
                          <rect x={iss.bbox_x} y={Math.max(0, iss.bbox_y - 18)} width={22} height={18} fill={isSel ? '#181D16' : stroke} rx={2} />
                          <text
                            x={iss.bbox_x + 11}
                            y={Math.max(13, iss.bbox_y - 5)}
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize="11"
                            fontWeight="600"
                          >
                            {idx + 1}
                          </text>
                        </g>
                      );
                    })}
                </svg>
              )}
              </div>
            </div>
          ) : (
            <div className="p-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded">
              No visual preview available.
            </div>
          )}

          {hoveredEl && (
            <div className="mt-2.5 p-2.5 rounded bg-slate-900 text-slate-100 text-xs font-mono flex flex-wrap items-center gap-3">
              <span className="text-teal-300">&lt;{hoveredEl.tag || hoveredEl.kind}&gt;</span>
              {hoveredEl.text && <span className="text-slate-300 truncate max-w-[200px]">&quot;{hoveredEl.text}&quot;</span>}
              <span>
                {hoveredEl.bbox.w}x{hoveredEl.bbox.h}px
              </span>
              <span>Contrast: {hoveredEl.contrast_ratio}:1</span>
              <span>FG: {hoveredEl.fg_hex}</span>
              <span>BG: {hoveredEl.bg_hex}</span>
            </div>
          )}

          {/* Simple Explanation Directly Below the Highlighted Screenshot */}
          {(() => {
            const activeIdx = boxedIssues.findIndex((i) => i.id === selectedIssueId);
            const activeIss = activeIdx >= 0 ? boxedIssues[activeIdx] : boxedIssues[0] || issues[0];
            if (!activeIss) return null;
            return (
              <div className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-xs font-mono font-semibold">
                      Problem #{activeIdx >= 0 ? activeIdx + 1 : 1}
                    </span>
                    <SeverityBadge level={activeIss.severity_level} label={activeIss.severity_label} />
                  </div>
                  {boxedIssues.length > 1 && (
                    <div className="no-print flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          const prev = (activeIdx - 1 + boxedIssues.length) % boxedIssues.length;
                          setSelectedIssueId(boxedIssues[prev].id);
                        }}
                        className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-medium"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (activeIdx + 1) % boxedIssues.length;
                          setSelectedIssueId(boxedIssues[next].id);
                        }}
                        className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-medium"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-slate-900">{activeIss.title}</h3>
                <p className="text-xs text-slate-700 leading-relaxed">{activeIss.description}</p>
                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs border-t border-slate-200">
                  <span className="text-teal-800 font-medium">
                    Simple Fix: <span className="font-normal text-slate-700">{activeIss.suggested_fix}</span>
                  </span>
                  {activeIss.bbox_w > 0 && (
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      Area: ({activeIss.bbox_x}, {activeIss.bbox_y}) {activeIss.bbox_w}×{activeIss.bbox_h}px
                    </span>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Ablation Study & DOM Structural Summary */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-1">Ablation &amp; Baseline Comparison (RQ2)</h2>
            <p className="text-xs text-slate-500 mb-4">
              Compares Rules-Only, AI-Only, and Hybrid evaluation against a technical accessibility baseline.
            </p>
            <div className="space-y-2.5 text-sm">
              {[
                { name: 'Hybrid (Rules + AI)', data: ablation.hybrid, highlight: true },
                { name: 'Rules-Only Engine', data: ablation.rules_only },
                { name: 'AI-Only Reasoning', data: ablation.ai_only },
              ].map((row) => (
                <div
                  key={row.name}
                  className={`flex items-center justify-between px-3 py-2 rounded border ${
                    row.highlight ? 'bg-teal-50 border-teal-200' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <span className="font-medium text-slate-800">{row.name}</span>
                  <div className="font-mono text-xs text-slate-700">
                    {row.data?.issue_count ?? 0} issues • {row.data?.overall_score ?? '—'}/100
                  </div>
                </div>
              ))}
              {ablation.baseline_lighthouse_est && (
                <div className="px-3 py-2 rounded border border-slate-200 bg-white text-xs text-slate-600">
                  <span className="font-medium text-slate-800">Technical Baseline (axe/Lighthouse est.):</span>{' '}
                  {ablation.baseline_lighthouse_est.issue_count} technical issues.{' '}
                  {ablation.baseline_lighthouse_est.note}
                </div>
              )}
            </div>
          </div>

          {report.dom_summary && Object.keys(report.dom_summary).length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">DOM Structural Features</h2>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                  <dt className="text-slate-500">Images Missing Alt</dt>
                  <dd className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                    {report.dom_summary.missing_alt_count} / {report.dom_summary.total_images}
                  </dd>
                </div>
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                  <dt className="text-slate-500">Unlabeled Inputs</dt>
                  <dd className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                    {report.dom_summary.unlabeled_inputs_count} / {report.dom_summary.total_inputs}
                  </dd>
                </div>
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                  <dt className="text-slate-500">Headings / H1 Count</dt>
                  <dd className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                    {report.dom_summary.heading_count} ({report.dom_summary.h1_count} h1)
                  </dd>
                </div>
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                  <dt className="text-slate-500">Semantic &lt;main&gt;</dt>
                  <dd className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                    {report.dom_summary.has_main_landmark ? 'Present' : 'Missing'}
                  </dd>
                </div>
                {report.dom_summary.load_ms != null && (
                  <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                    <dt className="text-slate-500">Live Load Time</dt>
                    <dd className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                      {report.dom_summary.load_ms} ms
                    </dd>
                  </div>
                )}
                {report.dom_summary.dom_node_count != null && (
                  <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                    <dt className="text-slate-500">Rendered DOM Nodes</dt>
                    <dd className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                      {report.dom_summary.dom_node_count}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Top Recommended Design Upgrades */}
      {issues.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Top Recommended Design Upgrades</h2>
          <p className="text-xs text-slate-500 mb-4">
            Prioritised action plan based on severity and estimated UX score impact.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {issues.slice(0, 3).map((iss, idx) => {
              const estGain = iss.severity_level >= 3 ? '+8 to +12 pts' : iss.severity_level === 2 ? '+4 to +7 pts' : '+2 to +3 pts';
              return (
                <button
                  key={`rec-${iss.id}`}
                  type="button"
                  onClick={() => setSelectedIssueId(iss.id)}
                  className="text-left p-3.5 rounded-md border border-slate-200 hover:border-teal-600 hover:bg-teal-50/40 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-700">Priority {idx + 1}</span>
                    <span className="font-mono text-emerald-700 font-medium">{estGain}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-900 line-clamp-2">{iss.suggested_fix}</div>
                  <div className="text-[11px] text-slate-500 mt-1.5">{iss.rule_reference}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Ranked Issues & Actionable Design Improvements */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Ranked Issues &amp; Actionable Fixes ({filteredIssues.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ordered by Nielsen&apos;s 0–4 severity scale. Fix High/Critical items first.
            </p>
          </div>
          <div className="no-print flex items-center gap-1.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'high', label: 'High / Critical' },
              { id: 'medium', label: 'Medium' },
              { id: 'low', label: 'Low' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setSevFilter(f.id)}
                className={`px-2.5 py-1 rounded text-xs font-medium border ${
                  sevFilter === f.id
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded">
            No issues match this filter.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredIssues.map((iss, idx) => {
              const isSel = selectedIssueId === iss.id;
              return (
                <div
                  key={iss.id}
                  onClick={() => setSelectedIssueId(iss.id)}
                  className={`border rounded-lg p-5 transition-colors cursor-pointer ${
                    iss.is_resolved
                      ? 'bg-slate-50 border-slate-200 opacity-75'
                      : isSel
                      ? 'bg-white border-teal-500 ring-1 ring-teal-600'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-slate-500">#{idx + 1}</span>
                        <SeverityBadge level={iss.severity_level} label={iss.severity_label} />
                        <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {iss.category}
                        </span>
                        <span className="text-xs text-slate-500">{iss.source_engine}</span>
                      </div>
                      <h3 className={`text-base font-semibold ${iss.is_resolved ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                        {iss.title}
                      </h3>
                    </div>

                    <div className="no-print flex items-center gap-2">
                      {onAddToQueue && (() => {
                        const queued = fixQueue.some((q) => q.id === iss.id);
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToQueue(iss, report.id);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-xs font-medium ${
                              queued
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>{queued ? 'In Fix Queue ✓' : '+ Queue Fix'}</span>
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleResolved(iss);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium ${
                          iss.is_resolved
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {iss.is_resolved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                        <span>{iss.is_resolved ? 'Resolved' : 'Mark Resolved'}</span>
                      </button>
                    </div>
                  </div>

                  <p className="mt-2 text-sm text-slate-600">{iss.description}</p>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded bg-slate-50 border border-slate-200">
                      <span className="font-semibold text-slate-800 block mb-1">
                        What Was Found (In Simple Words)
                      </span>
                      <span className="text-slate-600">{iss.evidence}</span>
                      <span className="block mt-1 text-[11px] text-slate-400">Standard: {iss.rule_reference}</span>
                    </div>
                    <div className="p-3 rounded bg-teal-50/60 border border-teal-200">
                      <span className="font-semibold text-teal-900 block mb-1">How to Fix It</span>
                      <span className="text-teal-900">{iss.suggested_fix}</span>
                    </div>
                  </div>

                  {iss.code_snippet && (
                    <div className="mt-3 relative">
                      <pre className="p-3 rounded bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto">
                        {iss.code_snippet}
                      </pre>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyCode(iss.id, iss.code_snippet);
                        }}
                        className="no-print absolute top-2 right-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center gap-1"
                      >
                        {copiedId === iss.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === iss.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Growth & User-Attraction Recommendations (Included in Print/PDF) */}
      <div className="print-card bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#181D16]">
            Strategic UX Roadmap
          </span>
          <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
            Where to Improve &amp; Features to Add to Attract Users
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Actionable product &amp; design recommendations tailored to this interface.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <h3 className="font-semibold text-sm text-slate-900">1. Where to Change First</h3>
            <ul className="space-y-1.5 text-slate-600 list-disc pl-4">
              <li>Fix any low-contrast text (&lt; 4.5:1) so headlines and form labels are effortless to read.</li>
              <li>Ensure every primary button is at least 44 px tall for comfortable mobile tapping.</li>
              <li>Add clear inline validation messages so users never feel stuck on forms.</li>
            </ul>
          </div>

          <div className="p-4 rounded-lg bg-[#181D16]/5 border border-[#181D16]/20 space-y-2">
            <h3 className="font-semibold text-sm text-[#181D16]">2. Features to Add</h3>
            <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
              <li>Add a 1-click interactive preview or demo right above the fold so visitors experience value in 5 seconds.</li>
              <li>Include social proof (ratings, testimonials, or trust badges) near primary sign-up buttons.</li>
              <li>Offer quick social/Google sign-in and helpful empty-state templates.</li>
            </ul>
          </div>

          <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-2">
            <h3 className="font-semibold text-sm text-emerald-900">3. Easy-to-Use Polish</h3>
            <ul className="space-y-1.5 text-emerald-900/80 list-disc pl-4">
              <li>Keep a consistent 24 px grid margin and generous whitespace between sections.</li>
              <li>Use one unmistakable primary button colour for the main user action on every screen.</li>
              <li>Verify mobile reflow at 390 px width so there is zero horizontal scrolling.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Interactive Before / After Fix Simulator */}
      <div className="no-print">
        <DesignFixSimulator />
      </div>
    </div>
  );
}
