import React, { useState } from 'react';
import {
  Search,
  ShoppingBag,
  User,
  LogOut,
  Settings,
  X,
  Trash2,
  Copy,
  Check,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import WebSenseLogo from './WebSenseLogo';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Audits' },
  { id: 'new', label: 'New Scan' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'validation', label: 'Validation' },
  { id: 'methodology', label: 'Methodology' },
  { id: 'settings', label: 'Settings' },
];

export default function SidebarLayout({
  user,
  activeTab,
  onNavigate,
  onLogout,
  onQuickUrlAudit,
  searchQuery,
  onSearchQueryChange,
  fixQueue = [],
  onRemoveFromQueue,
  onClearQueue,
  onOpenReport,
  children,
}) {
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [barMode, setBarMode] = useState('url');
  const [barInput, setBarInput] = useState('');
  const [barBusy, setBarBusy] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  async function handleBarSubmit(e) {
    e.preventDefault();
    if (barMode === 'search') {
      onSearchQueryChange?.(barInput);
      onNavigate('dashboard');
      return;
    }
    if (!barInput.trim() || !onQuickUrlAudit) return;
    setBarBusy(true);
    try {
      await onQuickUrlAudit(barInput.trim());
      setBarInput('');
      setShowSearchBar(false);
    } finally {
      setBarBusy(false);
    }
  }

  function handleCopyAllCss() {
    const snippets = fixQueue
      .map((item, i) => `/* ${i + 1}. ${item.title} */\n${item.code_snippet || `/* Fix: ${item.suggested_fix} */`}`)
      .join('\n\n');
    navigator.clipboard.writeText(snippets);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1600);
  }

  return (
    <div className="min-h-screen bg-[#F6F4EF] flex flex-col">
      {/* VineWinner-Inspired Editorial Header */}
      <header className="no-print sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur-md border-b border-[#E5E0D5]">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-10 h-16 flex items-center justify-between gap-6">
          {/* Left-Aligned Classy Logo */}
          <button type="button" onClick={() => onNavigate('dashboard')} className="shrink-0 text-left">
            <WebSenseLogo size={32} />
          </button>

          {/* Centered Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id || (activeTab === 'report' && item.id === 'dashboard');
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className={`text-xs font-medium py-1 border-b transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#181D16] text-[#181D16] font-semibold'
                      : 'border-transparent text-stone-600 hover:text-[#181D16]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Minimalist Icons (Search/Scan, Account, Fix Queue) */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowSearchBar((v) => !v)}
              className="p-2 rounded-full hover:bg-stone-200/60 text-[#181D16] transition-colors"
              title="Scan Live URL or Search Audits"
            >
              <Search className="w-4 h-4 stroke-[1.75]" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAccountMenu((v) => !v)}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-full hover:bg-stone-200/60 transition-colors text-[#181D16]"
              >
                <User className="w-4 h-4 stroke-[1.75]" />
                <span className="hidden md:inline text-xs font-medium">{user?.name?.split(' ')[0]}</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {showAccountMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white text-[#181D16] rounded-md shadow-lg border border-[#E5E0D5] py-1.5 z-50">
                  <div className="px-4 py-2 border-b border-stone-100">
                    <p className="text-sm font-semibold truncate">{user?.name}</p>
                    <p className="text-xs text-stone-500 truncate">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      onNavigate('settings');
                    }}
                    className="w-full px-4 py-2 text-left text-sm hover:bg-stone-50 flex items-center gap-2"
                  >
                    <Settings className="w-4 h-4 text-stone-500" />
                    <span>Security, 2FA &amp; Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      onLogout();
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-red-700 hover:bg-red-50 flex items-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowQueueDrawer(true)}
              className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-full hover:bg-stone-200/60 text-[#181D16] transition-colors"
              title="Fix Queue"
            >
              <ShoppingBag className="w-4 h-4 stroke-[1.75]" />
              <span className="px-1.5 py-0.5 rounded-full bg-[#181D16] text-white text-[10px] font-semibold font-mono leading-none">
                {fixQueue.length}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="lg:hidden border-t border-[#E5E0D5] px-4 flex items-center gap-4 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id || (activeTab === 'report' && item.id === 'dashboard');
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`text-xs font-medium py-2.5 border-b-2 whitespace-nowrap ${
                  active ? 'border-[#181D16] text-[#181D16]' : 'border-transparent text-stone-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Expandable Search / URL Audit Drawer */}
        {showSearchBar && (
          <div className="border-t border-[#E5E0D5] bg-[#F6F4EF] px-4 lg:px-10 py-3">
            <form onSubmit={handleBarSubmit} className="max-w-3xl mx-auto flex items-stretch bg-white rounded-md border border-[#D8D1C5] overflow-hidden">
              <select
                value={barMode}
                onChange={(e) => {
                  setBarMode(e.target.value);
                  if (e.target.value === 'search') setBarInput(searchQuery || '');
                  else setBarInput('');
                }}
                className="bg-[#FAF8F4] text-[#181D16] text-xs font-semibold px-3 border-r border-[#E5E0D5]"
              >
                <option value="url">Scan Live URL</option>
                <option value="search">Search Audits</option>
              </select>
              <input
                type="text"
                autoFocus
                value={barInput}
                onChange={(e) => {
                  setBarInput(e.target.value);
                  if (barMode === 'search') onSearchQueryChange?.(e.target.value);
                }}
                placeholder={
                  barMode === 'url'
                    ? 'Paste any website link (e.g. https://example.com)...'
                    : 'Search saved evaluations...'
                }
                className="flex-1 px-3 py-2 text-sm text-[#181D16] focus:outline-none"
              />
              <button
                type="submit"
                disabled={barBusy}
                className="px-5 bg-[#181D16] hover:bg-[#2C3328] text-white text-xs font-semibold"
              >
                {barBusy ? 'Scanning...' : barMode === 'url' ? 'Scan URL' : 'Search'}
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6">{children}</main>

      {/* Slide-out Fix Queue Drawer */}
      {showQueueDrawer && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="w-full max-w-md bg-[#FAF8F4] h-full shadow-2xl flex flex-col justify-between border-l border-[#E5E0D5]">
            <div className="p-5 border-b border-[#E5E0D5] bg-white flex items-center justify-between">
              <div>
                <h3 className="text-lg font-serif font-semibold text-[#181D16]">Fix Queue ({fixQueue.length})</h3>
                <p className="text-xs text-stone-500">Issues queued for batch CSS/HTML fixing</p>
              </div>
              <button
                type="button"
                onClick={() => setShowQueueDrawer(false)}
                className="p-1.5 rounded hover:bg-stone-100 text-stone-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {fixQueue.length === 0 ? (
                <div className="text-center py-14 px-4 text-sm text-stone-500">
                  Your Fix Queue is empty. Open any evaluation report and click <strong>+ Queue Fix</strong> on issues you want to export together.
                </div>
              ) : (
                fixQueue.map((item) => (
                  <div key={item.id} className="p-3.5 rounded-lg border border-[#E5E0D5] bg-white space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-[#181D16]">{item.title}</span>
                      <button
                        type="button"
                        onClick={() => onRemoveFromQueue?.(item.id)}
                        className="text-stone-400 hover:text-red-700 p-0.5"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-stone-600">{item.suggested_fix}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-mono text-[#8B6B35]">{item.rule_reference}</span>
                      {item.evaluation_id && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowQueueDrawer(false);
                            onOpenReport?.(item.evaluation_id);
                          }}
                          className="text-xs font-medium text-[#181D16] hover:underline flex items-center gap-1"
                        >
                          <span>View</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {fixQueue.length > 0 && (
              <div className="p-4 border-t border-[#E5E0D5] bg-white flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAllCss}
                  className="flex-1 py-2.5 px-4 rounded-md bg-[#181D16] hover:bg-[#2C3328] text-white font-semibold text-sm flex items-center justify-center gap-2"
                >
                  {copiedAll ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedAll ? 'Copied All CSS!' : 'Copy All CSS Fixes'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onClearQueue?.()}
                  className="py-2.5 px-3 rounded-md border border-[#D8D1C5] bg-white hover:bg-stone-50 text-xs font-medium text-stone-700"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
