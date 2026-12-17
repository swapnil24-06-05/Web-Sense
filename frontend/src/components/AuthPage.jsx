import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, KeyRound, RefreshCw, X } from 'lucide-react';
import { api, saveSession } from '../api';
import WebSenseLogo from './WebSenseLogo';

export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Student / Researcher');
  const [enable2fa, setEnable2fa] = useState(true);

  // 2FA Challenge state
  const [twoFaState, setTwoFaState] = useState(null);
  const [otpCode, setOtpCode] = useState('');

  // Google Sign-In modal
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'signup'
          ? await api.signup({ name, email, password, role, enable_2fa: enable2fa })
          : await api.login({ email, password });

      if (res.requires_2fa) {
        setTwoFaState({
          challenge_token: res.challenge_token,
          email: res.email,
          dev_otp_preview: res.dev_otp_preview,
          message: res.message,
        });
        setOtpCode('');
      } else if (res.token && res.user) {
        saveSession(res.token, res.user);
        onAuthSuccess(res.user);
      } else {
        setError('Unexpected server response. Please try again.');
      }
    } catch (err) {
      const msg = err.message || 'Authentication failed.';
      if (mode === 'signup' && msg.toLowerCase().includes('already')) {
        setError('An account with this email already exists. Click below to Sign In instead.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickDemoLogin() {
    setError('');
    setLoading(true);
    const demoEmail = 'demo@websense.edu';
    const demoPass = 'demo1234';
    try {
      let res;
      try {
        res = await api.login({ email: demoEmail, password: demoPass });
      } catch {
        res = await api.signup({
          name: 'Demo Researcher',
          email: demoEmail,
          password: demoPass,
          role: 'Student / Researcher',
          enable_2fa: false,
        });
      }
      if (res.requires_2fa) {
        const v = await api.verify2FA({
          challenge_token: res.challenge_token,
          code: res.dev_otp_preview,
        });
        saveSession(v.token, v.user);
        onAuthSuccess(v.user);
      } else if (res.token && res.user) {
        saveSession(res.token, res.user);
        onAuthSuccess(res.user);
      }
    } catch (err) {
      setError(err.message || 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify2fa(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.verify2FA({
        challenge_token: twoFaState.challenge_token,
        code: otpCode.trim(),
      });
      saveSession(res.token, res.user);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err.message || 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    setError('');
    try {
      const res = await api.resend2FA({ challenge_token: twoFaState.challenge_token });
      setTwoFaState((prev) => ({
        ...prev,
        challenge_token: res.challenge_token,
        dev_otp_preview: res.dev_otp_preview,
      }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGoogleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.googleSignIn({
        email: googleEmail.trim(),
        name: googleName.trim(),
      });
      setShowGoogleModal(false);
      if (res.requires_2fa) {
        setTwoFaState({
          challenge_token: res.challenge_token,
          email: res.email,
          dev_otp_preview: res.dev_otp_preview,
          message: res.message,
        });
        setOtpCode('');
      } else if (res.token && res.user) {
        saveSession(res.token, res.user);
        onAuthSuccess(res.user);
      }
    } catch (err) {
      setError(err.message || 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col">
      {/* Liberty-Style Top Plum Announcement Bar */}
      <div className="bg-[#181D16] text-white text-[11px] tracking-widest uppercase px-6 py-2 flex items-center justify-between">
        <span>EST. 2026</span>
        <span className="font-medium">WEBSENSE · AUTOMATED UI/UX EVALUATION &amp; DESIGN IMPROVEMENT</span>
        <span className="hidden sm:inline">2FA &amp; GOOGLE PROTECTED</span>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Left Editorial Backdrop with Generated Image */}
        <div
          className="lg:w-1/2 relative min-h-[320px] flex flex-col justify-between p-8 lg:p-14 text-white bg-cover bg-center"
          style={{ backgroundImage: `url('/images/auth-bg.jpg')` }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B24]/90 via-[#2C3328]/55 to-[#1E1B24]/45" />
          <div className="relative z-10">
            <WebSenseLogo size={40} dark />
          </div>

          <div className="relative z-10 max-w-lg space-y-3 mt-12">
            <span className="inline-block px-2.5 py-1 rounded bg-[#181D16] text-white text-[11px] tracking-widest uppercase font-semibold">
              Human-Centered UX Intelligence
            </span>
            <h1 className="text-3xl sm:text-4xl font-serif tracking-tight leading-snug">
              Design Evaluation, Refined.
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Upload a screenshot or paste any live website link. WebSense pinpoints WCAG contrast failures,
              Fitts&apos;s Law target issues, and layout flaws—protected by two-factor authentication.
            </p>
          </div>
        </div>

        {/* Right Panel: Auth Form or 2FA Challenge */}
        <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-12 bg-[#FAF9F6]">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8 shadow-sm">
            {twoFaState ? (
              <div className="space-y-5">
                <div className="flex items-center gap-2.5 text-[#181D16]">
                  <KeyRound className="w-5 h-5" />
                  <h2 className="text-xl font-semibold text-slate-900">Two-Factor Verification</h2>
                </div>
                <p className="text-sm text-slate-600">
                  {twoFaState.message} Sent for <span className="font-semibold text-slate-900">{twoFaState.email}</span>.
                </p>

                {twoFaState.dev_otp_preview && (
                  <div className="p-3 rounded-md bg-[#181D16]/5 border border-[#181D16]/20 text-xs text-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span>Local 2FA Code: </span>
                      <span className="font-mono text-base font-bold tracking-widest text-[#181D16]">
                        {twoFaState.dev_otp_preview}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOtpCode(twoFaState.dev_otp_preview)}
                      className="px-2.5 py-1 rounded bg-[#181D16] text-white text-[11px] font-semibold hover:bg-[#2C3328]"
                    >
                      Auto-Fill
                    </button>
                  </div>
                )}

                {error && (
                  <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <form onSubmit={handleVerify2fa} className="space-y-4">
                  <div>
                    <label htmlFor="otp-code" className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
                      6-Digit Security Code
                    </label>
                    <input
                      id="otp-code"
                      type="text"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full px-3 py-2.5 text-center text-lg tracking-[0.4em] font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#181D16]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading || otpCode.length < 6}
                    className="w-full py-2.5 px-4 bg-[#181D16] hover:bg-[#2C3328] disabled:opacity-50 text-white text-sm font-semibold rounded-md flex items-center justify-center gap-2"
                  >
                    <span>{loading ? 'Verifying...' : 'Verify & Enter Workspace'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    className="text-[#181D16] font-medium hover:underline inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Resend Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTwoFaState(null);
                      setError('');
                    }}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Back to Sign In
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex border-b border-slate-200 mb-6">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`pb-3 text-xs uppercase tracking-widest font-semibold mr-6 border-b-2 transition-colors ${
                      mode === 'login'
                        ? 'border-[#181D16] text-[#181D16]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError('');
                    }}
                    className={`pb-3 text-xs uppercase tracking-widest font-semibold border-b-2 transition-colors ${
                      mode === 'signup'
                        ? 'border-[#181D16] text-[#181D16]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <h2 className="text-xl font-semibold text-slate-900">
                  {mode === 'login' ? 'Sign in to WebSense' : 'Create your WebSense account'}
                </h2>
                <p className="text-sm text-slate-500 mt-1 mb-5">
                  Protected with PBKDF2 hashing, audit logging, and two-factor authentication.
                </p>

                {error && (
                  <div role="alert" className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-700 space-y-2">
                    <div>{error}</div>
                    {mode === 'signup' && error.toLowerCase().includes('already') && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setError('');
                        }}
                        className="text-xs font-semibold text-[#181D16] underline"
                      >
                        Switch to Sign In with {email} →
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setShowGoogleModal(true);
                    }}
                    className="py-2.5 px-3 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-md flex items-center justify-center gap-2 transition-colors"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                    </svg>
                    <span>Google Sign-In</span>
                  </button>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleQuickDemoLogin}
                    className="py-2.5 px-3 border border-[#181D16]/30 bg-[#181D16]/5 hover:bg-[#181D16]/10 text-[#181D16] text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>1-Click Demo Login</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="relative flex py-2 items-center mb-4">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="flex-shrink mx-3 text-[11px] uppercase tracking-wider text-slate-400">
                    Or with email
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === 'signup' && (
                    <>
                      <div>
                        <label htmlFor="name" className="block text-sm font-medium text-slate-700 mb-1">
                          Full Name
                        </label>
                        <input
                          id="name"
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#181D16]"
                        />
                      </div>
                      <div>
                        <label htmlFor="role" className="block text-sm font-medium text-slate-700 mb-1">
                          Role
                        </label>
                        <select
                          id="role"
                          value={role}
                          onChange={(e) => setRole(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#181D16]"
                        >
                          <option value="Student / Researcher">Student / Researcher</option>
                          <option value="UX Evaluator">UX Evaluator</option>
                          <option value="Frontend Developer">Frontend Developer</option>
                          <option value="Panel Reviewer">Panel Reviewer</option>
                        </select>
                      </div>
                    </>
                  )}

                  <div>
                    <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
                      Email Address
                    </label>
                    <input
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@university.edu"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#181D16]"
                    />
                  </div>

                  <div>
                    <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1">
                      Password
                    </label>
                    <input
                      id="password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#181D16]"
                    />
                  </div>

                  {mode === 'signup' && (
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={enable2fa}
                        onChange={(e) => setEnable2fa(e.target.checked)}
                        className="rounded border-slate-300 accent-[#181D16]"
                      />
                      <span>Enable Two-Factor Authentication (2FA) for extra security</span>
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 py-2.5 px-4 bg-[#181D16] hover:bg-[#2C3328] disabled:opacity-60 text-white text-sm font-semibold rounded-md flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>{loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-slate-200 flex items-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-[#181D16] shrink-0" />
                  <span>All logins, 2FA challenges, and audits are recorded in your encrypted SQLite store.</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Google Account Sign-In Modal */}
      {showGoogleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-sm w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Sign in with Google</h3>
              <button onClick={() => setShowGoogleModal(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Enter your Google account details to authenticate and link your profile with WebSense 2FA.
            </p>
            <form onSubmit={handleGoogleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Google Email</label>
                <input
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 px-4 rounded-md bg-[#181D16] hover:bg-[#2C3328] text-white text-sm font-semibold"
              >
                {loading ? 'Connecting...' : 'Continue with Google Account'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
