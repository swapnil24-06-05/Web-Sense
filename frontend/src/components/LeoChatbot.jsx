import React, { useEffect, useRef, useState } from 'react';
import { Send, X, RotateCcw, ArrowRight } from 'lucide-react';
import { api } from '../api';

export function LeoAvatar({ size = 40 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Leo Avatar"
      className="shrink-0 drop-shadow-sm"
    >
      {/* Bright, High-Visibility Warm Cream & Gold Ring */}
      <circle cx="24" cy="24" r="22.5" fill="#FEF3C7" stroke="#D4AF37" strokeWidth="2.2" />
      {/* Shoulders */}
      <path d="M10.5 41C12.2 33.8 17.4 30.5 24 30.5C30.6 30.5 35.8 33.8 37.5 41" fill="#181D16" />
      {/* Collar V */}
      <path d="M20 31L24 35.5L28 31" fill="#FFFFFF" />
      {/* Face */}
      <circle cx="24" cy="20.5" r="8.8" fill="#FCD9BD" stroke="#E5B692" strokeWidth="0.8" />
      {/* Hair */}
      <path
        d="M15 19.2C15 13.5 19 10.2 24.2 10.2C29.4 10.2 33 13.8 33 19.2C30.8 16.3 27.6 15.2 24 15.2C20.4 15.2 17.2 16.5 15 19.2Z"
        fill="#292524"
      />
      {/* Expressive Eyes & Glasses */}
      <circle cx="20.4" cy="20.8" r="1.1" fill="#181D16" />
      <circle cx="27.6" cy="20.8" r="1.1" fill="#181D16" />
      <rect x="17.2" y="18.4" width="6" height="4.4" rx="1.6" stroke="#8B6B35" strokeWidth="1.3" />
      <rect x="24.8" y="18.4" width="6" height="4.4" rx="1.6" stroke="#8B6B35" strokeWidth="1.3" />
      <line x1="23.2" y1="20.5" x2="24.8" y2="20.5" stroke="#8B6B35" strokeWidth="1.2" />
      {/* Friendly Smile */}
      <path d="M21 24.8C22.2 26.2 25.8 26.2 27 24.8" stroke="#9A3412" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

const QUICK_PROMPTS = [
  'Check my latest audit',
  'How does WebSense work?',
  'How to fix contrast?',
  'Explain SUS & Kappa',
];

export default function LeoChatbot({ activeTab, selectedReportId, onNavigate, onOpenReport }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'leo',
      text: "Hi! I'm Leo, your WebSense UX assistant. Ask me anything—about your audit scores, contrast fixes, button sizes, how the pipeline works, or how to export your PDF report.",
      actions: [{ label: 'Start New Scan', tab: 'new' }],
    },
  ]);

  const listRef = useRef(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, busy, open]);

  async function sendMessage(text) {
    const clean = text.trim();
    if (!clean || busy) return;
    setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'user', text: clean }]);
    setBusy(true);

    try {
      // Natural thinking pause (~800ms) while fetching response
      const [res] = await Promise.all([
        api.chatWithLeo({
          message: clean,
          active_tab: activeTab,
          evaluation_id: selectedReportId || null,
        }),
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);

      setMessages((prev) => [
        ...prev,
        {
          id: `l-${Date.now()}`,
          sender: 'leo',
          text: res.reply,
          actions: res.actions || [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'leo',
          text: 'I had trouble connecting just now—please make sure you are signed in and try again.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="no-print fixed bottom-5 right-5 z-50">
      {open ? (
        <div className="w-[350px] sm:w-[390px] h-[510px] bg-[#FAF8F4] border border-[#D8D1C5] rounded-xl shadow-2xl flex flex-col overflow-hidden animate-fade-in">
          {/* Header */}
          <div className="bg-[#181D16] text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative">
                <LeoAvatar size={40} />
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#181D16]" />
              </div>
              <div>
                <div className="font-serif italic text-lg leading-none text-white">Leo</div>
                <div className="text-[10px] text-[#D4AF37] tracking-wider uppercase mt-0.5">
                  WebSense UX Assistant · Online
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setMessages([
                    {
                      id: 'reset',
                      sender: 'leo',
                      text: "Chat cleared! Ask me any question about your UI/UX audits or WebSense features.",
                      actions: [],
                    },
                  ])
                }
                className="p-1.5 rounded hover:bg-white/10 text-stone-300"
                title="Reset Chat"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded hover:bg-white/10 text-stone-300"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start items-end gap-2'}`}>
                {m.sender === 'leo' && <LeoAvatar size={28} />}
                <div
                  className={`max-w-[82%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#181D16] text-white'
                      : 'bg-white border border-[#E5E0D5] text-[#181D16]'
                  }`}
                >
                  <p>{m.text}</p>
                  {m.actions && m.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.actions.map((act) => (
                        <button
                          key={act.label}
                          type="button"
                          onClick={() => {
                            if (act.report_id) onOpenReport?.(act.report_id);
                            else if (act.tab) onNavigate?.(act.tab);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F6F4EF] hover:bg-[#EAE5DC] border border-[#D8D1C5] text-[11px] font-medium text-[#181D16]"
                        >
                          <span>{act.label}</span>
                          <ArrowRight className="w-3 h-3 text-[#8B6B35]" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2.5 text-xs text-stone-600">
                <LeoAvatar size={28} />
                <div className="bg-white border border-[#E5E0D5] rounded-lg px-3 py-2 inline-flex items-center gap-1.5">
                  <span className="text-[11px] text-stone-500">Leo is thinking</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8B6B35] animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8B6B35] animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8B6B35] animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 py-2 border-t border-[#E5E0D5] bg-white flex gap-1.5 overflow-x-auto">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => sendMessage(qp)}
                className="px-2.5 py-1 rounded-full border border-[#E5E0D5] bg-[#FAF8F4] hover:border-[#8B6B35] text-[11px] text-[#181D16] whitespace-nowrap transition-colors"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-2.5 border-t border-[#E5E0D5] bg-white flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Leo any question..."
              className="flex-1 px-3 py-2 text-xs border border-[#D8D1C5] rounded-md bg-[#FAF8F4] focus:outline-none focus:ring-1 focus:ring-[#181D16]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="p-2 rounded-md bg-[#181D16] hover:bg-[#2C3328] disabled:opacity-50 text-white"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2.5 pl-2 pr-4 py-2 rounded-full bg-[#181D16] hover:bg-[#2C3328] text-white shadow-xl border border-[#D4AF37]/70 transition-all hover:-translate-y-0.5"
        >
          <div className="relative">
            <LeoAvatar size={40} />
            <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#181D16]" />
          </div>
          <div className="text-left leading-tight">
            <div className="text-xs font-semibold">Ask Leo</div>
            <div className="text-[10px] text-[#D4AF37]">UX Assistant</div>
          </div>
        </button>
      )}
    </div>
  );
}
