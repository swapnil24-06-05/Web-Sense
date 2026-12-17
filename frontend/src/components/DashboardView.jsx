import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Trash2,
  GitCompare,
  Star,
  Globe,
  Image as ImageIcon,
  Code2,
  Sparkles,
  SlidersHorizontal,
  X,
  ArrowRight,
  PlusCircle,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import BeforeAfterSlider from './BeforeAfterSlider';

const SAMPLE_CHECKOUT_HTML = `<!DOCTYPE html>
<html>
<head><title>E-Commerce Checkout</title></head>
<body>
  <header><h3>Checkout</h3></header>
  <img src="cart-banner.png" />
  <form>
    <input type="text" placeholder="Cardholder Name" />
    <input type="text" placeholder="Card Number" />
    <button style="height: 32px;">Pay Now</button>
  </form>
  <a href="/policy">Click here</a>
</body>
</html>`;

const HERO_SLIDES = [
  {
    tag: 'WEBSENSE LIVE SCANNER',
    title: 'Design.\nIntelligence.\nIntuition.',
    desc: 'Drop a screenshot or paste any website link. WebSense highlights contrast, target size, and layout issues in seconds.',
    cta: 'Start Your UX Audit',
    action: 'new',
    img: '/images/hero-ux.jpg',
  },
  {
    tag: 'VISUAL ATTENTION & HEATMAPS',
    title: 'Clarity.\nPrecision.\nBalance.',
    desc: 'See where users look first with automated visual saliency heatmaps and plain-language design fixes.',
    cta: 'Run Worked Example',
    action: 'demo',
    img: '/images/strip-heatmap.jpg',
  },
  {
    tag: 'EMPIRICAL RESEARCH LAB',
    title: 'Measure.\nValidate.\nImprove.',
    desc: 'Built for Final Year Project validation: compare Hybrid vs. Rules-Only vs. AI-Only, Cohen’s Kappa, and SUS gains.',
    cta: 'Open Validation Lab',
    action: 'validation',
    img: '/images/auth-bg.jpg',
  },
];

function getGrade(score) {
  if (score >= 90) return { grade: 'A+', stars: 5 };
  if (score >= 80) return { grade: 'A', stars: 4 };
  if (score >= 70) return { grade: 'B', stars: 4 };
  if (score >= 60) return { grade: 'C', stars: 3 };
  return { grade: 'D', stars: 2 };
}

function UxRadarChart({ scores }) {
  const axes = [
    { label: 'Accessibility', val: scores.acc },
    { label: 'Readability', val: scores.read },
    { label: 'Layout', val: scores.layout },
    { label: 'Consistency', val: scores.cons },
    { label: 'Heuristics', val: scores.heur },
  ];
  const cx = 130;
  const cy = 115;
  const rMax = 76;

  const pt = (idx, pct) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / 5;
    const r = (pct / 100) * rMax;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const polyPoints = axes.map((a, i) => pt(i, a.val).join(',')).join(' ');
  const targetPoints = axes.map((_, i) => pt(i, 85).join(',')).join(' ');

  return (
    <svg viewBox="0 0 260 230" className="w-full max-w-[260px] mx-auto">
      {[25, 50, 75, 100].map((ring) => (
        <polygon
          key={ring}
          points={axes.map((_, i) => pt(i, ring).join(',')).join(' ')}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="1"
        />
      ))}
      {axes.map((a, i) => {
        const [x, y] = pt(i, 100);
        const [lx, ly] = pt(i, 120);
        return (
          <g key={a.label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="#CBD5E1" strokeWidth="1" />
            <text
              x={lx}
              y={ly + 3}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#334155"
            >
              {a.label}
            </text>
          </g>
        );
      })}
      {/* Target 85% dashed outline */}
      <polygon
        points={targetPoints}
        fill="none"
        stroke="#0F766E"
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />
      {/* Actual user average polygon */}
      <polygon
        points={polyPoints}
        fill="rgba(27, 67, 50, 0.20)"
        stroke="#181D16"
        strokeWidth="2"
      />
      {axes.map((a, i) => {
        const [x, y] = pt(i, a.val);
        return <circle key={`d-${i}`} cx={x} cy={y} r="3.2" fill="#181D16" />;
      })}
    </svg>
  );
}

export default function DashboardView({
  onNewEval,
  onOpenReport,
  onNavigate,
  searchQuery = '',
}) {
  const [evaluations, setEvaluations] = useState([]);
  const [stats, setStats] = useState({ total_evaluations: 0, avg_score: 0, total_issues: 0, total_resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');

  // Instant Drop-Zone & Link Scanner
  const [instantUrl, setInstantUrl] = useState('');
  const [instantVp, setInstantVp] = useState('desktop');
  const [dragActive, setDragActive] = useState(false);

  // Hero Carousel
  const [slideIdx, setSlideIdx] = useState(0);
  const stripRef = useRef(null);
  const videoRef = useRef(null);

  // Faceted Filters & Sort
  const [typeFilter, setTypeFilter] = useState('all');
  const [scoreFilter, setScoreFilter] = useState('all');
  const [vpFilter, setVpFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  // Compare
  const [compareIds, setCompareIds] = useState([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await api.listEvaluations();
      setEvaluations(data.evaluations || []);
      setStats(data.stats || { total_evaluations: 0, avg_score: 0, total_issues: 0, total_resolved: 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setSlideIdx((s) => (s + 1) % HERO_SLIDES.length), 6500);
    return () => clearInterval(t);
  }, []);

  async function handleInstantFile(file) {
    if (!file) return;
    setBusyAction('drop');
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', file.name.replace(/\.[^.]+$/, ''));
      fd.append('viewport', instantVp);
      fd.append('mode', 'hybrid');
      const report = await api.evaluateScreenshot(fd);
      onOpenReport(report.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleInstantUrl(e) {
    e.preventDefault();
    if (!instantUrl.trim()) return;
    setBusyAction('instant_url');
    setError('');
    try {
      const report = await api.evaluateUrlOrHtml({
        title: instantUrl.trim().replace(/^https?:\/\//, '').split('/')[0],
        url: instantUrl.trim(),
        viewport: instantVp,
        mode: 'hybrid',
      });
      onOpenReport(report.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleRunDemo() {
    setBusyAction('demo');
    setError('');
    try {
      const report = await api.runDemo({ mode: 'hybrid', viewport: 'mobile' });
      onOpenReport(report.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleSampleHtml() {
    setBusyAction('html');
    setError('');
    try {
      const report = await api.evaluateUrlOrHtml({
        title: 'Sample E-Commerce Checkout',
        html: SAMPLE_CHECKOUT_HTML,
        viewport: 'mobile',
        mode: 'hybrid',
      });
      onOpenReport(report.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handlePresetUrl(targetUrl) {
    setBusyAction(targetUrl);
    setError('');
    try {
      const report = await api.evaluateUrlOrHtml({
        title: targetUrl.replace(/^https?:\/\//, ''),
        url: targetUrl,
        viewport: 'desktop',
        mode: 'hybrid',
      });
      onOpenReport(report.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleDelete(e, id) {
    e.stopPropagation();
    if (!window.confirm('Delete this evaluation permanently?')) return;
    try {
      await api.deleteEvaluation(id);
      setCompareIds((prev) => prev.filter((x) => x !== id));
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  function toggleCompare(e, id) {
    e.stopPropagation();
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  function scrollStrip(dir) {
    stripRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  }

  const filtered = evaluations
    .filter((ev) => {
      if (
        searchQuery &&
        !ev.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !(ev.source_url || '').toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      if (typeFilter !== 'all' && ev.input_type !== typeFilter) return false;
      if (vpFilter !== 'all' && ev.viewport !== vpFilter) return false;
      if (scoreFilter === 'high' && ev.overall_score < 80) return false;
      if (scoreFilter === 'mid' && (ev.overall_score < 60 || ev.overall_score >= 80)) return false;
      if (scoreFilter === 'low' && ev.overall_score >= 60) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'highest') return b.overall_score - a.overall_score;
      if (sortBy === 'lowest') return a.overall_score - b.overall_score;
      if (sortBy === 'issues') return (b.issue_count || 0) - (a.issue_count || 0);
      return b.id - a.id;
    });

  const avgField = (key, fallback) =>
    evaluations.length
      ? Math.round(evaluations.reduce((s, e) => s + (e[key] || 0), 0) / evaluations.length)
      : fallback;

  const radarScores = {
    acc: avgField('score_accessibility', 72),
    read: avgField('score_readability', 78),
    layout: avgField('score_layout', 74),
    cons: avgField('score_consistency', 80),
    heur: avgField('score_heuristics', 70),
  };

  const comparePair = compareIds.map((id) => evaluations.find((e) => e.id === id)).filter(Boolean);
  const activeSlide = HERO_SLIDES[slideIdx];

  return (
    <div className="space-y-6 animate-fade-in">
      {error && (
        <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      {/* 1. VineWinner-Inspired Sliding Editorial Hero Carousel */}
      <div className="relative rounded-xl overflow-hidden text-white shadow-md min-h-[380px] sm:min-h-[430px] flex flex-col justify-end">
        {/* Smoothly Sliding Background Image Track */}
        <div
          className="absolute inset-0 flex transition-transform duration-700 ease-in-out"
          style={{ transform: `translateX(-${slideIdx * 100}%)` }}
        >
          {HERO_SLIDES.map((s) => (
            <div
              key={s.tag}
              className="w-full h-full shrink-0 bg-cover bg-center"
              style={{ backgroundImage: `url('${s.img}')` }}
            />
          ))}
        </div>

        <div className="absolute inset-0 bg-gradient-to-t from-[#141711]/85 via-[#1C2017]/40 to-[#141711]/25 pointer-events-none" />

        {/* Bottom-Left Floating Dark Olive Pick Card */}
        <button
          type="button"
          onClick={handleRunDemo}
          disabled={Boolean(busyAction)}
          className="hidden md:flex flex-col justify-between text-left absolute left-6 bottom-6 z-20 w-48 p-4 rounded-sm bg-[#181D16]/95 border border-white/15 hover:border-[#D4AF37]/60 shadow-xl transition-all"
        >
          <div className="text-[10px] text-stone-300 leading-tight text-center">
            This week&apos;s UX pick<br />for evaluators
          </div>
          <div className="text-center tracking-[0.16em] text-xs font-semibold text-white mt-3">
            LOGIN AUDIT
          </div>
          <div className="my-3 h-14 border-y border-white/10 flex items-center justify-center">
            <span className="font-serif italic text-lg text-[#D4AF37]">WebSense</span>
          </div>
          <div className="text-center text-[10px] text-stone-300 leading-snug">
            2.8:1 Contrast · 30px Button<br />
            <span className="text-[#D4AF37] font-medium">Click to Inspect →</span>
          </div>
        </button>

        {/* Centered Large Italic Serif Headline & Frosted Pill CTA */}
        <div className="relative z-10 px-6 sm:px-10 py-10 flex flex-col items-center text-center">
          <h1 className="font-serif italic font-semibold text-4xl sm:text-6xl leading-[0.95] tracking-tight text-white drop-shadow-sm whitespace-pre-line">
            {activeSlide.title}
          </h1>
          <p className="mt-3 text-xs sm:text-sm text-stone-200 max-w-md">
            {activeSlide.desc}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => {
                if (activeSlide.action === 'demo') handleRunDemo();
                else if (activeSlide.action === 'validation') onNavigate?.('validation');
                else onNewEval();
              }}
              className="px-6 py-2.5 rounded-full border border-white/60 bg-black/35 backdrop-blur-sm hover:bg-white hover:text-[#181D16] text-white text-xs font-medium tracking-wide transition-all flex items-center gap-2"
            >
              <span>{busyAction === 'demo' ? 'Running Demo...' : activeSlide.cta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Left / Right Slide Arrows */}
        <button
          type="button"
          onClick={() => setSlideIdx((s) => (s - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
          className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-black/30 hover:bg-black/55 text-white transition-colors"
          title="Previous Slide"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setSlideIdx((s) => (s + 1) % HERO_SLIDES.length)}
          className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-black/30 hover:bg-black/55 text-white transition-colors"
          title="Next Slide"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* Slide Dots */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex gap-1.5">
          {HERO_SLIDES.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSlideIdx(i)}
              className={`h-1.5 rounded-full transition-all ${i === slideIdx ? 'w-6 bg-[#D4AF37]' : 'w-2 bg-white/45'}`}
            />
          ))}
        </div>

        {/* Top-Right Compact Stats Strip */}
        <div className="hidden lg:flex absolute top-5 right-6 z-10 gap-2">
          {[
            ['Audits', stats.total_evaluations],
            ['Avg Score', stats.total_evaluations ? stats.avg_score : '—'],
            ['Issues', stats.total_issues],
            ['Resolved', stats.total_resolved],
          ].map(([lbl, val]) => (
            <div key={lbl} className="bg-[#181D16]/75 backdrop-blur-sm border border-white/15 rounded-md px-3 py-1.5 text-center">
              <div className="text-[10px] text-stone-300 uppercase tracking-wider">{lbl}</div>
              <div className="text-sm font-bold font-mono text-white">{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 1.5. Interactive 15-Second Walkthrough Video (Immediately Visible After Login) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7">
          <div className="rounded-lg overflow-hidden border border-slate-200 bg-[#FAF9F6] shadow-sm">
            <video
              ref={videoRef}
              src="/videos/websense-walkthrough.webm"
              poster="/images/hero-ux.jpg"
              controls
              autoPlay
              muted
              loop
              playsInline
              className="w-full h-auto block"
            />
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#181D16]">
              15-Second Walkthrough
            </span>
            <span className="text-[11px] font-mono text-slate-500">Dec 17, 2026</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            See How WebSense Works
          </h2>
          <p className="text-xs text-slate-500">
            Watch how WebSense scans a live site or screenshot, highlights every issue, and builds your PDF report.
          </p>

          <div className="space-y-2">
            {[
              { time: 0, label: '0:00 · Step 1: Scan Uploaded Screenshot & Site' },
              { time: 5.1, label: '0:05 · Step 2: Interactive UX Feature Cards' },
              { time: 10.6, label: '0:11 · Step 3: Score Boost & Branded PDF Report' },
            ].map((ch) => (
              <button
                key={ch.label}
                type="button"
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = ch.time;
                    videoRef.current.play();
                  }
                }}
                className="w-full text-left px-3 py-2 rounded-md border border-slate-200 hover:border-[#181D16] hover:bg-[#181D16]/5 text-xs font-medium text-slate-700 transition-colors"
              >
                {ch.label}
              </button>
            ))}
          </div>

          <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            <strong>Recommendation:</strong> Try the <strong>Login Page Audit</strong> or drop your own screenshot below to see live highlights in under 10 seconds.
          </div>
        </div>
      </div>

      {/* 1.8. Unified Formal 5-Card UX Showcase Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {[
          {
            tag: 'WCAG 4.5:1+',
            title: 'Colour Contrast Audit',
            foot: 'Spot faint text fast',
            img: '/images/strip-contrast.png',
            onClick: handleRunDemo,
          },
          {
            tag: "Fitts's Law",
            title: '44 px Tap Targets',
            foot: 'Mobile button ergonomics',
            img: '/images/strip-mobile.png',
            onClick: onNewEval,
          },
          {
            tag: 'AI Attention',
            title: 'Saliency Heatmaps',
            foot: 'See user focus zones',
            img: '/images/strip-heatmap.jpg',
            onClick: () => handlePresetUrl('https://example.com'),
          },
          {
            tag: 'Live Browser',
            title: 'URL Link Scanner',
            foot: 'Real Chromium render',
            img: '/images/hero-ux.jpg',
            onClick: onNewEval,
          },
          {
            tag: 'RQ1 - RQ3',
            title: 'SUS & Kappa Lab',
            foot: 'Research validation',
            img: '/images/strip-research.png',
            onClick: () => onNavigate?.('validation'),
          },
        ].map((card) => (
          <button
            key={card.title}
            type="button"
            disabled={Boolean(busyAction)}
            onClick={card.onClick}
            className="bg-[#FAF8F4] hover:bg-white border border-[#E5E0D5] hover:border-[#C7BFB0] text-[#181D16] rounded-md p-3 text-left flex flex-col justify-between transition-all duration-200"
          >
            <div>
              <div className="flex items-center justify-between text-[10px] font-normal uppercase tracking-widest text-[#8B6B35]">
                <span>{card.tag}</span>
                <span className="text-stone-400">Dec 17</span>
              </div>
              <h3 className="font-serif text-lg font-medium mt-1 leading-snug text-[#181D16]">{card.title}</h3>
            </div>
            <div className="my-2.5 h-24 rounded-sm overflow-hidden border border-[#EAE5DC] bg-white">
              <img src={card.img} alt={card.title} className="w-full h-full object-cover" />
            </div>
            <div className="pt-1.5 border-t border-[#EAE5DC] text-xs font-normal text-stone-600 flex items-center justify-between">
              <span>{card.foot}</span>
              <span className="text-[#8B6B35]">→</span>
            </div>
          </button>
        ))}
      </div>

      {/* 2. UNIQUE FEATURE: Instant Screenshot Drop & Link Scanner + 5-Axis UX Health Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#2B3148]">Instant Problem Finder</h2>
              <p className="text-xs text-slate-500">
                Upload a UI screenshot or paste any website link to immediately highlight issues &amp; get simple fixes.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {['desktop', 'mobile'].map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setInstantVp(vp)}
                  className={`px-2.5 py-1 rounded font-medium capitalize border ${
                    instantVp === vp
                      ? 'bg-[#2B3148] text-white border-[#2B3148]'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {vp}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Instant Drop-Zone */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleInstantFile(e.dataTransfer.files?.[0]);
              }}
              className={`border-2 border-dashed rounded-lg p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                dragActive ? 'border-[#181D16] bg-rose-50/40' : 'border-slate-300 hover:border-[#181D16] bg-slate-50'
              }`}
            >
              <Upload className="w-7 h-7 text-[#181D16] mb-2" />
              <span className="text-sm font-semibold text-slate-800">
                {busyAction === 'drop' ? 'Analyzing Screenshot...' : 'Drop Screenshot Here'}
              </span>
              <span className="text-xs text-slate-500 mt-1">or click to browse PNG / JPG / WebP</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleInstantFile(e.target.files?.[0])}
              />
            </label>

            {/* Instant Link Scanner */}
            <form
              onSubmit={handleInstantUrl}
              className="border border-slate-200 rounded-lg p-5 bg-slate-50 flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 mb-1">
                  <Globe className="w-4 h-4 text-teal-700" />
                  <span>Paste Website Link</span>
                </div>
                <p className="text-xs text-slate-500 mb-2.5">
                  Opens the live site in Chromium &amp; highlights contrast, button size, and DOM issues.
                </p>
                <input
                  type="text"
                  value={instantUrl}
                  onChange={(e) => setInstantUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#181D16]"
                />
              </div>
              <button
                type="submit"
                disabled={Boolean(busyAction) || !instantUrl.trim()}
                className="w-full py-2 px-4 rounded-md bg-[#181D16] hover:bg-[#E11D48] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
              >
                {busyAction === 'instant_url' ? 'Accessing Link & Highlighting...' : 'Scan Website & Show Problems'}
              </button>
            </form>
          </div>
        </div>

        {/* 5-Axis UX Health Radar */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2B3148]">5-Axis UX Health Radar</h2>
              <span className="text-[11px] font-mono text-teal-700">Target: 85+</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {evaluations.length ? 'Average profile across your audits' : 'Sample baseline (run an audit to update)'}
            </p>
          </div>
          <UxRadarChart scores={radarScores} />
          <div className="flex items-center justify-center gap-4 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#181D16]" /> Your Audits
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t-2 border-dashed border-teal-700" /> Benchmark (85)
            </span>
          </div>
        </div>
      </div>

      {/* 3. Recommended Benchmarks Strip (BookMyShow Horizontal Carousel Style) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#181D16]" />
            <h2 className="text-base font-bold text-[#2B3148]">Recommended Audits &amp; Live Demos</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollStrip(-1)}
              className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-100 text-slate-600"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollStrip(1)}
              className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-100 text-slate-600"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div ref={stripRef} className="flex gap-4 overflow-x-auto pb-2 scroll-smooth">
          {[
            {
              key: 'demo',
              badge: 'Worked Example',
              badgeCls: 'bg-rose-100 text-[#E11D48]',
              title: 'Login Page Audit',
              sub: 'Tests 2.8:1 contrast, 30px button & missing error slot',
              icon: Play,
              onClick: handleRunDemo,
            },
            {
              key: 'html',
              badge: 'Sample HTML',
              badgeCls: 'bg-teal-100 text-teal-900',
              title: 'E-Commerce Checkout',
              sub: 'Tests unlabeled card inputs, missing alt & target size',
              icon: Code2,
              onClick: handleSampleHtml,
            },
            {
              key: 'https://example.com',
              badge: 'Live Website',
              badgeCls: 'bg-slate-100 text-slate-800',
              title: 'example.com',
              sub: 'Live Chromium capture & computed WCAG check',
              icon: Globe,
              onClick: () => handlePresetUrl('https://example.com'),
            },
            {
              key: 'https://news.ycombinator.com',
              badge: 'Live Website',
              badgeCls: 'bg-slate-100 text-slate-800',
              title: 'news.ycombinator.com',
              sub: 'Dense link layout, target size & contrast audit',
              icon: Globe,
              onClick: () => handlePresetUrl('https://news.ycombinator.com'),
            },
            {
              key: 'https://en.wikipedia.org',
              badge: 'Live Website',
              badgeCls: 'bg-slate-100 text-slate-800',
              title: 'en.wikipedia.org',
              sub: 'Content hierarchy, heading order & mobile reflow',
              icon: Globe,
              onClick: () => handlePresetUrl('https://en.wikipedia.org'),
            },
          ].map((card) => {
            const Icon = card.icon;
            const isBusy = busyAction === card.key;
            return (
              <div
                key={card.key}
                className="min-w-[240px] max-w-[240px] border border-slate-200 rounded-lg p-4 flex flex-col justify-between hover:border-[#181D16] hover:shadow-md transition-all bg-white"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${card.badgeCls}`}>
                      {card.badge}
                    </span>
                    <Icon className="w-4 h-4 text-slate-400" />
                  </div>
                  <h3 className="text-sm font-bold text-[#2B3148]">{card.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{card.sub}</p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={card.onClick}
                  className="mt-4 w-full py-1.5 px-3 rounded bg-[#2B3148] hover:bg-[#1E2235] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                >
                  {isBusy ? 'Scanning...' : 'Audit Now'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Interactive Before/After Showcase + Audit Impact */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <BeforeAfterSlider />
        </div>
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Pipeline Impact
            </span>
            <h2 className="text-base font-bold text-[#2B3148] mt-0.5">
              Fix Resolution &amp; Quality Metrics
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Track how many detected UI/UX issues have been resolved across your audited interfaces.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Resolution Progress</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {stats.total_issues > 0
                    ? `${Math.round((stats.total_resolved / stats.total_issues) * 100)}%`
                    : '0%'}
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{
                    width: `${
                      stats.total_issues > 0
                        ? Math.round((stats.total_resolved / stats.total_issues) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Total Issues</div>
                <div className="text-lg font-bold font-mono text-[#2B3148]">{stats.total_issues}</div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-[11px] text-emerald-700">Resolved</div>
                <div className="text-lg font-bold font-mono text-emerald-700">{stats.total_resolved}</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate?.('validation')}
            className="w-full py-2 px-3 rounded-md border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-[#2B3148] transition-colors"
          >
            Open Research Validation Lab →
          </button>
        </div>
      </div>

      {/* 5. BookMyShow-Style Poster Catalog + Left Filter Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5 space-y-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2 font-bold text-sm text-[#2B3148]">
              <SlidersHorizontal className="w-4 h-4 text-[#181D16]" />
              <span>Filters</span>
            </div>
            {(typeFilter !== 'all' || scoreFilter !== 'all' || vpFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setScoreFilter('all');
                  setVpFilter('all');
                }}
                className="text-xs font-medium text-[#181D16] hover:underline"
              >
                Clear All
              </button>
            )}
          </div>

          <div>
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Input Type</h4>
            <div className="space-y-1.5">
              {[
                ['all', 'All Types'],
                ['url', 'Live Website URL'],
                ['screenshot', 'Uploaded Screenshot'],
                ['html', 'HTML Snippet'],
                ['demo', 'Worked Example'],
              ].map(([val, lbl]) => (
                <label key={val} className="flex items-center gap-2 cursor-pointer text-slate-700 hover:text-slate-900">
                  <input
                    type="radio"
                    name="typeFilter"
                    checked={typeFilter === val}
                    onChange={() => setTypeFilter(val)}
                    className="accent-[#181D16]"
                  />
                  <span className="text-xs">{lbl}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">UX Score Rating</h4>
            <div className="space-y-1.5">
              {[
                ['all', 'Any Score'],
                ['high', '80+ (Grade A / Excellent)'],
                ['mid', '60–79 (Grade B–C / Fair)'],
                ['low', 'Below 60 (Needs Fix)'],
              ].map(([val, lbl]) => (
                <label key={val} className="flex items-center gap-2 cursor-pointer text-slate-700 hover:text-slate-900">
                  <input
                    type="radio"
                    name="scoreFilter"
                    checked={scoreFilter === val}
                    onChange={() => setScoreFilter(val)}
                    className="accent-[#181D16]"
                  />
                  <span className="text-xs">{lbl}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Viewport</h4>
            <div className="flex gap-2">
              {['all', 'desktop', 'mobile'].map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setVpFilter(vp)}
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize border ${
                    vpFilter === vp
                      ? 'bg-[#181D16] text-white border-[#181D16]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {vp}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Poster-Card Catalog */}
        <div className="lg:col-span-9 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="text-sm text-slate-700">
              Showing <span className="font-bold text-[#2B3148]">{filtered.length}</span> evaluation
              {filtered.length === 1 ? '' : 's'}
              {searchQuery && <span className="ml-1 text-[#181D16] font-medium">for &quot;{searchQuery}&quot;</span>}
            </div>

            <div className="flex items-center gap-3">
              {compareIds.length === 2 && (
                <button
                  type="button"
                  onClick={() => setShowCompareModal(true)}
                  className="px-3 py-1.5 rounded bg-[#181D16] hover:bg-[#E11D48] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>Compare Selected (2)</span>
                </button>
              )}
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Sort by:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="border border-slate-300 rounded px-2 py-1 bg-white text-slate-700 font-medium"
                >
                  <option value="newest">Newest First</option>
                  <option value="highest">Score: High to Low</option>
                  <option value="lowest">Score: Low to High</option>
                  <option value="issues">Most Issues</option>
                </select>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
              Loading your evaluation catalog...
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
              <ImageIcon className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-semibold text-slate-900">No evaluations yet</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Drop a screenshot or paste a website link in the Instant Problem Finder above to see highlighted issues right away.
              </p>
              <button
                type="button"
                onClick={onNewEval}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#181D16] hover:bg-[#E11D48] text-white font-semibold text-sm"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Create New Evaluation</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((ev) => {
                const g = getGrade(ev.overall_score);
                const isCmp = compareIds.includes(ev.id);
                return (
                  <div
                    key={ev.id}
                    onClick={() => onOpenReport(ev.id)}
                    className={`bg-white border rounded-xl overflow-hidden cursor-pointer flex flex-col justify-between transition-all hover:shadow-lg ${
                      isCmp ? 'border-[#181D16] ring-2 ring-[#181D16]/30' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      {/* BookMyShow Poster-Style Card with Dark Rating Bar at Bottom */}
                      <div className="relative h-44 bg-slate-100 overflow-hidden">
                        {ev.image_path ? (
                          <img
                            src={ev.image_path}
                            alt={ev.title}
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                            No Preview
                          </div>
                        )}
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold uppercase">
                          {ev.input_type} · {ev.viewport}
                        </span>
                        {/* Dark Rating Strip at bottom of thumbnail (BookMyShow signature) */}
                        <div className="absolute bottom-0 inset-x-0 bg-black/85 text-white px-3 py-1.5 flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1 font-bold">
                            <Star className="w-3.5 h-3.5 fill-[#181D16] text-[#181D16]" />
                            {ev.overall_score}/100
                          </span>
                          <span className="text-[11px] text-slate-300 font-mono">Grade {g.grade}</span>
                        </div>
                      </div>

                      <div className="p-4 space-y-1.5">
                        <h3 className="text-sm font-bold text-[#2B3148] line-clamp-1">{ev.title}</h3>
                        {ev.source_url && (
                          <p className="text-xs text-slate-400 truncate font-mono">{ev.source_url}</p>
                        )}
                        <div className="text-xs font-medium text-slate-600 pt-1">
                          <span className="font-mono font-semibold">{ev.issue_count}</span> problems highlighted
                          {ev.high_count > 0 && (
                            <span className="ml-1.5 text-[#E11D48] font-semibold">({ev.high_count} high)</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                      <label
                        onClick={(e) => toggleCompare(e, ev.id)}
                        className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={isCmp}
                          onChange={() => {}}
                          className="rounded border-slate-300 accent-[#181D16]"
                        />
                        <span>Compare</span>
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, ev.id)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 py-1 rounded bg-[#181D16] text-white text-xs font-semibold">
                          Inspect →
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Comparison Modal */}
      {showCompareModal && comparePair.length === 2 && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-[#2B3148]">Side-by-Side Evaluation Comparison</h3>
              <button onClick={() => setShowCompareModal(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="font-semibold text-slate-500">Metric</div>
              <div className="font-bold text-slate-900 truncate">{comparePair[0].title}</div>
              <div className="font-bold text-slate-900 truncate">{comparePair[1].title}</div>

              {[
                ['Overall Score', 'overall_score'],
                ['Accessibility', 'score_accessibility'],
                ['Readability', 'score_readability'],
                ['Layout & Hierarchy', 'score_layout'],
                ['Consistency', 'score_consistency'],
                ['Usability Heuristics', 'score_heuristics'],
              ].map(([lbl, key]) => {
                const a = comparePair[0][key];
                const b = comparePair[1][key];
                const diff = Number((b - a).toFixed(1));
                return (
                  <React.Fragment key={key}>
                    <div className="text-slate-600 py-1.5 border-t border-slate-100">{lbl}</div>
                    <div className="font-mono py-1.5 border-t border-slate-100">{a}/100</div>
                    <div className="font-mono py-1.5 border-t border-slate-100">
                      {b}/100{' '}
                      <span className={`text-xs font-semibold ${diff >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        ({diff >= 0 ? `+${diff}` : diff})
                      </span>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
