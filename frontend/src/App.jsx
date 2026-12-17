import React, { useEffect, useState } from 'react';
import { api, clearSession, getStoredUser, getToken } from './api';
import AuthPage from './components/AuthPage';
import SidebarLayout from './components/SidebarLayout';
import DashboardView from './components/DashboardView';
import NewEvaluationView from './components/NewEvaluationView';
import ReportView from './components/ReportView';
import ValidationLabView from './components/ValidationLabView';
import MethodologyView from './components/MethodologyView';
import SettingsView from './components/SettingsView';
import ChecklistView from './components/ChecklistView';
import LeoChatbot from './components/LeoChatbot';

const QUEUE_KEY = 'uxaudit_fix_queue_v1';

export default function App() {
  const [user, setUser] = useState(getStoredUser());
  const [checkingAuth, setCheckingAuth] = useState(Boolean(getToken()));
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState('');
  const [fixQueue, setFixQueue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(fixQueue));
  }, [fixQueue]);

  function notify(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  }

  useEffect(() => {
    let mounted = true;
    async function verify() {
      if (!getToken()) {
        setCheckingAuth(false);
        return;
      }
      try {
        const res = await api.me();
        if (mounted) setUser(res.user);
      } catch {
        clearSession();
        if (mounted) setUser(null);
      } finally {
        if (mounted) setCheckingAuth(false);
      }
    }
    verify();
    return () => {
      mounted = false;
    };
  }, []);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Ignore network errors on logout
    }
    clearSession();
    setUser(null);
    setActiveTab('dashboard');
    setSelectedReportId(null);
  }

  async function handleQuickUrlAudit(url) {
    try {
      const report = await api.evaluateUrlOrHtml({
        title: url.replace(/^https?:\/\//, '').split('/')[0],
        url,
        viewport: 'desktop',
        mode: 'hybrid',
      });
      setSelectedReportId(report.id);
      setActiveTab('report');
      notify(`Audited ${report.title} (${report.overall_score}/100)`);
    } catch (err) {
      notify(err.message || 'Could not audit URL.');
    }
  }

  function handleAddToQueue(issue, evaluationId) {
    setFixQueue((prev) => {
      if (prev.some((x) => x.id === issue.id)) return prev;
      return [...prev, { ...issue, evaluation_id: evaluationId }];
    });
    notify('Added issue to Fix Queue');
  }

  function handleRemoveFromQueue(issueId) {
    setFixQueue((prev) => prev.filter((x) => x.id !== issueId));
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center text-sm text-slate-500">
        Restoring workspace session...
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthSuccess={(u) => setUser(u)} />;
  }

  function openReport(id) {
    setSelectedReportId(id);
    setActiveTab('report');
  }

  return (
    <SidebarLayout
      user={user}
      activeTab={activeTab}
      onNavigate={(tab) => setActiveTab(tab)}
      onLogout={handleLogout}
      onQuickUrlAudit={handleQuickUrlAudit}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      fixQueue={fixQueue}
      onRemoveFromQueue={handleRemoveFromQueue}
      onClearQueue={() => setFixQueue([])}
      onOpenReport={openReport}
    >
      {activeTab === 'dashboard' && (
        <DashboardView
          onNewEval={() => setActiveTab('new')}
          onOpenReport={openReport}
          onNavigate={(tab) => setActiveTab(tab)}
          searchQuery={searchQuery}
        />
      )}
      {activeTab === 'new' && <NewEvaluationView onEvaluationComplete={openReport} />}
      {activeTab === 'checklist' && <ChecklistView />}
      {activeTab === 'report' && selectedReportId && (
        <ReportView
          evaluationId={selectedReportId}
          onBack={() => setActiveTab('dashboard')}
          fixQueue={fixQueue}
          onAddToQueue={handleAddToQueue}
        />
      )}
      {activeTab === 'validation' && <ValidationLabView />}
      {activeTab === 'methodology' && <MethodologyView />}
      {activeTab === 'settings' && <SettingsView user={user} onLogout={handleLogout} />}

      {toast && (
        <div className="no-print fixed bottom-5 left-5 z-50 px-4 py-2.5 rounded-md bg-[#181D16] text-white text-sm font-medium shadow-lg border border-[#D4AF37]/40">
          {toast}
        </div>
      )}

      <LeoChatbot
        activeTab={activeTab}
        selectedReportId={selectedReportId}
        onNavigate={(tab) => setActiveTab(tab)}
        onOpenReport={openReport}
      />
    </SidebarLayout>
  );
}
