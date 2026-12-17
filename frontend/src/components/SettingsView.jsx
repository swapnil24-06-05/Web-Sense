import React, { useEffect, useState } from 'react';
import { Save, ShieldAlert, LogOut, ShieldCheck } from 'lucide-react';
import { api } from '../api';

export default function SettingsView({ user, onLogout }) {
  const [weights, setWeights] = useState({
    weight_accessibility: 0.25,
    weight_readability: 0.20,
    weight_layout: 0.20,
    weight_consistency: 0.15,
    weight_heuristics: 0.20,
  });
  const [vlmProvider, setVlmProvider] = useState('builtin');
  const [vlmKey, setVlmKey] = useState('');
  const [keyMasked, setKeyMasked] = useState('');
  const [retentionDays, setRetentionDays] = useState(30);
  const [twoFaEnabled, setTwoFaEnabled] = useState(true);
  const [auditLogs, setAuditLogs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    async function load() {
      const [s, sec] = await Promise.all([api.getSettings(), api.getSecurityOverview()]);
      setWeights({
        weight_accessibility: s.weight_accessibility,
        weight_readability: s.weight_readability,
        weight_layout: s.weight_layout,
        weight_consistency: s.weight_consistency,
        weight_heuristics: s.weight_heuristics,
      });
      setVlmProvider(s.vlm_provider || 'builtin');
      setKeyMasked(s.vlm_api_key_masked || '');
      setRetentionDays(s.privacy_auto_delete_days || 30);
      setTwoFaEnabled(sec.user?.two_factor_enabled ?? true);
      setAuditLogs(sec.audit_logs || []);
    }
    load();
  }, []);

  async function handleToggle2fa() {
    const next = !twoFaEnabled;
    await api.toggle2FA(next);
    setTwoFaEnabled(next);
    const sec = await api.getSecurityOverview();
    setAuditLogs(sec.audit_logs || []);
    setMsg(`Two-Factor Authentication ${next ? 'enabled' : 'disabled'}.`);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      await api.updateSettings({
        ...weights,
        vlm_provider: vlmProvider,
        vlm_api_key: vlmKey || (keyMasked ? '__KEEP__' : ''),
        privacy_auto_delete_days: Number(retentionDays),
      });
      setMsg('Settings saved. Future evaluations will use these weights and preferences.');
      setVlmKey('');
    } finally {
      setSaving(false);
    }
  }

  const totalWeight = Object.values(weights).reduce((a, b) => a + Number(b), 0);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Settings &amp; Scoring Weights</h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure category scoring weights (Panel Q7), optional external AI reasoning, and data privacy controls (Panel Q11).
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Scoring Weights */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Category Scoring Weights</h2>
            <span className="text-xs font-mono text-slate-500">Sum: {totalWeight.toFixed(2)} (auto-normalized)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              ['weight_accessibility', 'Accessibility (WCAG)'],
              ['weight_readability', 'Readability'],
              ['weight_layout', 'Layout & Hierarchy'],
              ['weight_consistency', 'Consistency'],
              ['weight_heuristics', 'Usability Heuristics'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={weights[key]}
                  onChange={(e) => setWeights({ ...weights, [key]: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
            ))}
          </div>
        </div>

        {/* AI Reasoning & Privacy */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">AI Reasoning &amp; Privacy</h2>

          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              <strong>Privacy Notice:</strong> By default, all visual &amp; DOM analysis runs locally on your machine.
              If you enable an external AI API below, only extracted UI facts are sent to that provider.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reasoning Engine</label>
              <select
                value={vlmProvider}
                onChange={(e) => setVlmProvider(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="builtin">Built-in Grounded UX Engine (Local)</option>
                <option value="openai">OpenAI API (Optional External)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                API Key {keyMasked && <span className="text-slate-400 font-mono">({keyMasked})</span>}
              </label>
              <input
                type="password"
                value={vlmKey}
                onChange={(e) => setVlmKey(e.target.value)}
                placeholder={vlmProvider === 'builtin' ? 'Not required for local mode' : 'sk-...'}
                disabled={vlmProvider === 'builtin'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-medium text-slate-700 mb-1">Screenshot Retention Policy (Days)</label>
            <input
              type="number"
              min="1"
              max="365"
              value={retentionDays}
              onChange={(e) => setRetentionDays(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      {/* Security, Two-Factor Authentication & Database Audit Log */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#181D16] mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Two-Factor Authentication (2FA) &amp; Security Log</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every login, 2FA verification, Google Sign-In, and logout is recorded in SQLite.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggle2fa}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
              twoFaEnabled
                ? 'bg-[#181D16] text-white border-[#181D16]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {twoFaEnabled ? '2FA Enabled (Click to Disable)' : 'Enable 2FA'}
          </button>
        </div>

        <div className="border border-slate-200 rounded-md overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2 px-3">Event</th>
                <th className="py-2 px-3">Details</th>
                <th className="py-2 px-3">IP</th>
                <th className="py-2 px-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-slate-400">
                    No security events recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.slice(0, 8).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-3 font-mono font-semibold text-[#181D16]">{log.event_type}</td>
                    <td className="py-2 px-3 text-slate-600">{log.details}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{log.ip_address}</td>
                    <td className="py-2 px-3 text-slate-500">{new Date(log.created_at + 'Z').toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Account & Sign Out */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Account Session</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Signed in as <span className="font-medium text-slate-700">{user?.name}</span> ({user?.email}).
            Your evaluations remain saved when you sign out.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 rounded-md border border-slate-300 hover:bg-slate-50 text-sm font-medium text-slate-700 flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
