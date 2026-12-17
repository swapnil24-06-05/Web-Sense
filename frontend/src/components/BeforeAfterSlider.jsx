import React, { useState } from 'react';
import { MoveHorizontal, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function BeforeAfterSlider() {
  const [pos, setPos] = useState(50);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#181D16]">
            Interactive Showcase
          </span>
          <h2 className="text-base font-bold text-[#2B3148]">
            Before vs. After WebSense Improvements
          </h2>
          <p className="text-xs text-slate-500">
            Drag the slider left or right to compare the original flawed UI against WebSense&apos;s automated fixes.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="inline-flex items-center gap-1 text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
            <AlertTriangle className="w-3 h-3" /> Before: 58/100
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
            <CheckCircle2 className="w-3 h-3" /> After: 94/100
          </span>
        </div>
      </div>

      {/* Interactive Split-Screen Box */}
      <div className="relative h-72 rounded-lg border border-slate-200 overflow-hidden select-none bg-slate-100">
        {/* AFTER Layer (Full width underneath) */}
        <div className="absolute inset-0 bg-emerald-50/30 flex items-center justify-center p-6">
          <div className="w-full max-w-sm bg-white border border-emerald-200 rounded-lg p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Sign in to Workspace</span>
              <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                7.1:1 PASS
              </span>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1">Email address</div>
              <div className="h-9 rounded border border-slate-300 px-3 flex items-center text-xs text-slate-800 bg-white">
                student@university.edu
              </div>
            </div>
            <div className="text-[11px] bg-red-50 border border-red-200 text-red-700 px-2.5 py-1 rounded">
              Inline validation ready (Nielsen #5 &amp; #9)
            </div>
            <button
              type="button"
              className="w-full rounded bg-[#2B3148] text-white text-xs font-semibold flex items-center justify-between px-3"
              style={{ height: '44px' }}
            >
              <span>Login</span>
              <span className="text-[10px] font-mono text-emerald-300">44px target ✓</span>
            </button>
          </div>
        </div>

        {/* BEFORE Layer (Clipped by slider position) */}
        <div
          className="absolute inset-0 bg-slate-200/70 flex items-center justify-center p-6"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        >
          <div className="w-full max-w-sm bg-white border border-red-300 rounded-lg p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-800">Sign in to Workspace</span>
              <span className="text-[10px] font-mono bg-red-100 text-red-800 px-1.5 py-0.5 rounded">
                2.8:1 FAIL
              </span>
            </div>
            <div>
              <div className="text-xs mb-1" style={{ color: '#9AA5B1' }}>
                Email address (low contrast)
              </div>
              <div className="h-9 rounded border border-slate-200 px-3 flex items-center text-xs text-slate-400 bg-white">
                student@university.edu
              </div>
            </div>
            <div className="text-[11px] text-slate-400 italic">No error-message area on form</div>
            <button
              type="button"
              className="w-full rounded bg-blue-400 text-white text-xs font-medium flex items-center justify-between px-3"
              style={{ height: '30px' }}
            >
              <span>Login</span>
              <span className="text-[10px] font-mono text-red-100">30px (too small)</span>
            </button>
          </div>
        </div>

        {/* Vertical Divider Line */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#181D16] pointer-events-none"
          style={{ left: `${pos}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#181D16] text-white shadow-md flex items-center justify-center">
            <MoveHorizontal className="w-4 h-4" />
          </div>
        </div>

        {/* Invisible Range Input for Smooth Dragging */}
        <input
          type="range"
          min="5"
          max="95"
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label="Compare before and after UI"
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
        />
      </div>
    </div>
  );
}
