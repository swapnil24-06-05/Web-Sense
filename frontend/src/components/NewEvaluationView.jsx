import React, { useState } from 'react';
import { Upload, Globe, Code2, Monitor, Smartphone, Play, ArrowRight } from 'lucide-react';
import { api } from '../api';

const SAMPLE_HTML = `<!DOCTYPE html>
<html>
<head><title>Checkout Page</title></head>
<body>
  <header>
    <h3>Store Checkout</h3>
  </header>
  <img src="product-hero.png" />
  <form>
    <input type="text" placeholder="Full Name" />
    <input type="email" placeholder="Email Address" />
    <button style="height: 32px;">Complete Order</button>
  </form>
  <a href="/terms">Click here</a>
</body>
</html>`;

export default function NewEvaluationView({ onEvaluationComplete }) {
  const [inputTab, setInputTab] = useState('screenshot'); // 'screenshot' | 'url' | 'html'
  const [title, setTitle] = useState('');
  const [viewport, setViewport] = useState('desktop');
  const [mode, setMode] = useState('hybrid');

  // Screenshot state
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');

  // URL & HTML state
  const [url, setUrl] = useState('');
  const [html, setHtml] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function handleFileChange(selected) {
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    if (!title) {
      setTitle(selected.name.replace(/\.[^.]+$/, ''));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let report;
      if (inputTab === 'screenshot') {
        if (!file) throw new Error('Please select a screenshot image (PNG, JPG, or WebP).');
        const fd = new FormData();
        fd.append('file', file);
        fd.append('title', title || file.name);
        fd.append('viewport', viewport);
        fd.append('mode', mode);
        report = await api.evaluateScreenshot(fd);
      } else if (inputTab === 'url') {
        if (!url.trim()) throw new Error('Please enter a website URL.');
        report = await api.evaluateUrlOrHtml({
          title: title || url.trim(),
          url: url.trim(),
          viewport,
          mode,
        });
      } else {
        if (!html.trim()) throw new Error('Please paste HTML markup to analyze.');
        report = await api.evaluateUrlOrHtml({
          title: title || 'HTML Markup Audit',
          html: html.trim(),
          viewport,
          mode,
        });
      }
      onEvaluationComplete(report.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleWorkedExample() {
    setError('');
    setLoading(true);
    try {
      const report = await api.runDemo({ mode, viewport: 'mobile' });
      onEvaluationComplete(report.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">New UI/UX Evaluation</h1>
          <p className="text-sm text-slate-500 mt-1">
            Stage 1 Input: Provide a UI screenshot, live webpage URL, or HTML snippet to run the 4-stage pipeline.
          </p>
        </div>
        <button
          type="button"
          onClick={handleWorkedExample}
          disabled={loading}
          className="px-3.5 py-2 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-medium flex items-center gap-2 shrink-0"
        >
          <Play className="w-4 h-4 text-amber-700" />
          <span>Load Worked Example (Login Screen)</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        {/* Input type tabs */}
        <div className="flex border-b border-slate-200 gap-6">
          {[
            { id: 'screenshot', label: 'Screenshot Upload', icon: Upload },
            { id: 'url', label: 'Website URL', icon: Globe },
            { id: 'html', label: 'Paste HTML', icon: Code2 },
          ].map((t) => {
            const Icon = t.icon;
            const active = inputTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setInputTab(t.id);
                  setError('');
                }}
                className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-colors ${
                  active
                    ? 'border-teal-700 text-teal-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Title */}
        <div>
          <label htmlFor="eval-title" className="block text-sm font-medium text-slate-700 mb-1">
            Evaluation Title
          </label>
          <input
            id="eval-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Student Portal Login Page"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        {/* Tab-specific input */}
        {inputTab === 'screenshot' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">UI Screenshot (PNG, JPG, WebP)</label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-teal-500 rounded-lg p-8 cursor-pointer bg-slate-50 transition-colors">
              {previewUrl ? (
                <img src={previewUrl} alt="Preview" className="max-h-64 rounded border border-slate-200 object-contain" />
              ) : (
                <>
                  <Upload className="w-8 h-8 text-slate-400 mb-2" />
                  <span className="text-sm font-medium text-slate-700">Click to select a screenshot</span>
                  <span className="text-xs text-slate-500 mt-1">Supports desktop &amp; mobile UI captures</span>
                </>
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </label>
          </div>
        )}

        {inputTab === 'url' && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="eval-url" className="block text-sm font-medium text-slate-700">
                Target Webpage URL
              </label>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Try:</span>
                {['https://example.com', 'https://news.ycombinator.com'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setUrl(preset);
                      if (!title) setTitle(preset.replace(/^https?:\/\//, ''));
                    }}
                    className="text-teal-700 hover:underline font-mono"
                  >
                    {preset.replace(/^https?:\/\//, '')}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="eval-url"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 font-mono"
            />
            <p className="text-xs text-slate-500 mt-1.5">
              Opens the live link in headless Chromium, captures a real screenshot, and inspects rendered contrast, target sizes, and DOM accessibility.
            </p>
          </div>
        )}

        {inputTab === 'html' && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="eval-html" className="block text-sm font-medium text-slate-700">
                HTML Markup
              </label>
              <button
                type="button"
                onClick={() => {
                  setHtml(SAMPLE_HTML);
                  if (!title) setTitle('Sample Checkout Form');
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Insert Sample HTML
              </button>
            </div>
            <textarea
              id="eval-html"
              rows={8}
              value={html}
              onChange={(e) => setHtml(e.target.value)}
              placeholder="<html>...</html>"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        )}

        {/* Viewport & Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-slate-200">
          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">Target Viewport</span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'desktop', label: 'Desktop (1440px)', icon: Monitor },
                { id: 'mobile', label: 'Mobile (390px)', icon: Smartphone },
              ].map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewport(v.id)}
                    className={`px-3 py-2 rounded-md border text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                      viewport === v.id
                        ? 'border-teal-700 bg-teal-50 text-teal-700'
                        : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{v.id === 'desktop' ? 'Desktop' : 'Mobile'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="eval-mode" className="block text-sm font-medium text-slate-700 mb-2">
              Evaluation Pipeline Mode (RQ2 Ablation)
            </label>
            <select
              id="eval-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="hybrid">Hybrid: Rules + AI Reasoning (Recommended)</option>
              <option value="rules_only">Rules-Only (WCAG, Fitts&apos;s Law, Heuristics)</option>
              <option value="ai_only">AI-Only (Subjective UX Assessment)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-md bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <span>{loading ? 'Running 4-Stage Pipeline...' : 'Run UI/UX Evaluation'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
