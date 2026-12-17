import React, { useState } from 'react';
import { CheckCircle2, XCircle, Copy, Check } from 'lucide-react';

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [15, 23, 42];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function relLum([r, g, b]) {
  const conv = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * conv(r) + 0.7152 * conv(g) + 0.0722 * conv(b);
}

function calcContrast(fgHex, bgHex) {
  const l1 = relLum(hexToRgb(fgHex));
  const l2 = relLum(hexToRgb(bgHex));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export default function DesignFixSimulator() {
  const [fgColor, setFgColor] = useState('#334155');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [btnHeight, setBtnHeight] = useState(44);
  const [fontSize, setFontSize] = useState(14);
  const [showInlineError, setShowInlineError] = useState(true);
  const [copied, setCopied] = useState(false);

  const contrast = calcContrast(fgColor, bgColor);
  const passAA = contrast >= 4.5;
  const passAAA = contrast >= 7.0;
  const passTarget = btnHeight >= 44;

  const generatedCss = `.ui-label {
  color: ${fgColor}; /* Contrast: ${contrast}:1 */
  font-size: ${fontSize}px;
}
.ui-primary-btn {
  min-height: ${btnHeight}px;
  padding: 0 20px;
}`;

  function copyCss() {
    navigator.clipboard.writeText(generatedCss);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Interactive Before / After Fix Simulator</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Adjust contrast, typography, and Fitts&apos;s Law target height to test fixes live and copy production CSS.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFgColor('#334155');
            setBgColor('#FFFFFF');
            setBtnHeight(44);
            setFontSize(14);
            setShowInlineError(true);
          }}
          className="text-xs font-medium text-teal-700 hover:underline self-start sm:self-auto"
        >
          Reset to Recommended
        </button>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-md">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Text Colour ({fgColor})</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={fgColor}
              onChange={(e) => setFgColor(e.target.value.toUpperCase())}
              className="w-9 h-8 rounded border border-slate-300 cursor-pointer"
            />
            <input
              type="text"
              value={fgColor}
              onChange={(e) => setFgColor(e.target.value)}
              className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Surface Colour ({bgColor})</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value.toUpperCase())}
              className="w-9 h-8 rounded border border-slate-300 cursor-pointer"
            />
            <input
              type="text"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Button Height: <span className="font-mono">{btnHeight} px</span>
          </label>
          <input
            type="range"
            min="26"
            max="56"
            value={btnHeight}
            onChange={(e) => setBtnHeight(Number(e.target.value))}
            className="w-full accent-teal-700 mt-1.5"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Label Font Size: <span className="font-mono">{fontSize} px</span>
          </label>
          <input
            type="range"
            min="10"
            max="20"
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="w-full accent-teal-700 mt-1.5"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 mt-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showInlineError}
              onChange={(e) => setShowInlineError(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>Inline validation slot</span>
          </label>
        </div>
      </div>

      {/* Live Before vs After Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border border-slate-200 rounded-md p-4 bg-slate-50/70">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Before (Baseline Issues)</span>
            <span className="text-xs font-mono text-red-700">2.8:1 • 30px btn</span>
          </div>
          <div className="p-4 rounded border border-slate-200 bg-white space-y-3">
            <div className="text-xs" style={{ color: '#9AA5B1' }}>Email address</div>
            <div className="h-9 rounded border border-slate-200 px-3 flex items-center text-xs text-slate-400">
              student@university.edu
            </div>
            <button
              type="button"
              className="w-full rounded bg-teal-500 text-white text-xs font-medium"
              style={{ height: '30px' }}
            >
              Login
            </button>
          </div>
        </div>

        <div className="border border-teal-200 rounded-md p-4 bg-teal-50/40">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-800">After (Live Interactive Preview)</span>
            <div className="flex items-center gap-2 text-xs font-mono">
              <span className={`inline-flex items-center gap-1 ${passAA ? 'text-emerald-700' : 'text-red-700'}`}>
                {passAA ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                {contrast}:1 {passAAA ? 'AAA' : passAA ? 'AA' : 'FAIL'}
              </span>
              <span className={`inline-flex items-center gap-1 ${passTarget ? 'text-emerald-700' : 'text-amber-700'}`}>
                {passTarget ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                {btnHeight}px
              </span>
            </div>
          </div>

          <div className="p-4 rounded border border-slate-200 space-y-2.5" style={{ backgroundColor: bgColor }}>
            <div className="font-medium" style={{ color: fgColor, fontSize: `${fontSize}px` }}>
              Email address
            </div>
            <div className="h-10 rounded border border-slate-300 px-3 flex items-center text-sm text-slate-700 bg-white">
              student@university.edu
            </div>
            {showInlineError && (
              <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1">
                Inline validation ready: Please enter a valid university email.
              </div>
            )}
            <button
              type="button"
              className="w-full rounded bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium transition-all"
              style={{ height: `${btnHeight}px` }}
            >
              Login
            </button>
          </div>
        </div>
      </div>

      {/* Generated CSS */}
      <div className="relative">
        <pre className="p-3 rounded bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto">{generatedCss}</pre>
        <button
          type="button"
          onClick={copyCss}
          className="absolute top-2 right-2 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied CSS' : 'Copy CSS'}</span>
        </button>
      </div>
    </div>
  );
}
