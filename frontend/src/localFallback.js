// Client-side fallback engine when hosted on a static CDN (e.g. Cloudflare Workers/Pages)
// without a separate Python FastAPI backend URL configured via VITE_API_BASE.

const DB_KEY = 'websense_static_db_v1';

function loadDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    users: [],
    evaluations: [],
    annotations: [],
    sus: [],
    audit_logs: [],
    settings: {
      weight_accessibility: 0.25,
      weight_readability: 0.2,
      weight_layout: 0.2,
      weight_consistency: 0.15,
      weight_heuristics: 0.2,
      vlm_provider: 'builtin',
      vlm_api_key_masked: '',
      privacy_auto_delete_days: 30,
    },
    nextId: 1,
  };
}

function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function makeDemoIssues(evalId) {
  return [
    {
      id: evalId * 100 + 1,
      evaluation_id: evalId,
      title: 'Subtitle and label text is too light to read comfortably',
      description: 'The light-grey text blends into the white card, making it hard for users to read—especially on phones or in bright rooms.',
      category: 'Accessibility',
      severity_level: 3,
      severity_label: 'High',
      source_engine: 'Rule Engine',
      rule_reference: 'WCAG 2.1 SC 1.4.3 (Contrast Minimum 4.5:1)',
      evidence: 'Measured contrast is 2.8:1 (#9AA5B1 on #FFFFFF), below the 4.5:1 minimum.',
      suggested_fix: 'Darken the text colour from #9AA5B1 to #475569 so it stands out clearly against white.',
      code_snippet: 'label, .form-subtitle {\n  color: #475569; /* 7.1:1 contrast */\n}',
      bbox_x: 310, bbox_y: 162, bbox_w: 320, bbox_h: 26, is_resolved: 0,
    },
    {
      id: evalId * 100 + 2,
      evaluation_id: evalId,
      title: "The 'Login' button is too short (30 px) for easy tapping",
      description: 'On mobile phones, buttons shorter than 44 px are easy to miss. Making it taller gives users a confident tap target.',
      category: 'Usability Heuristics',
      severity_level: 2,
      severity_label: 'Medium',
      source_engine: 'Rule Engine',
      rule_reference: "Fitts's Law & WCAG 2.5.5 Target Size",
      evidence: 'Measured button height is 30 px (recommended is at least 44 px).',
      suggested_fix: 'Increase the button height from 30 px to at least 44 px.',
      code_snippet: '.btn-login {\n  min-height: 44px;\n  padding: 10px 20px;\n}',
      bbox_x: 315, bbox_y: 386, bbox_w: 330, bbox_h: 30, is_resolved: 0,
    },
    {
      id: evalId * 100 + 3,
      evaluation_id: evalId,
      title: 'No place on the form to show helpful error messages',
      description: 'If a user types a wrong email or password, there is no clear spot on the form to tell them what went wrong.',
      category: 'Usability Heuristics',
      severity_level: 2,
      severity_label: 'Medium',
      source_engine: 'Rule Engine',
      rule_reference: 'Nielsen #5 Error Prevention & #9 Error Recovery',
      evidence: 'No inline validation message area found near the form fields.',
      suggested_fix: 'Add a clear inline error message box right below the email/password fields.',
      code_snippet: '<div role="alert" class="field-error">Please enter a valid email.</div>',
      bbox_x: 315, bbox_y: 272, bbox_w: 330, bbox_h: 20, is_resolved: 0,
    },
  ];
}

export async function handleStaticFallback(path, options = {}) {
  const db = loadDb();
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body && !(options.body instanceof FormData) ? JSON.parse(options.body) : {};

  if (path === '/api/auth/signup' && method === 'POST') {
    const email = (body.email || '').trim().toLowerCase();
    let user = db.users.find((u) => u.email === email);
    if (!user) {
      user = {
        id: db.nextId++,
        name: body.name || email.split('@')[0],
        email,
        role: body.role || 'Student / Researcher',
        password: body.password,
        auth_provider: 'local',
        two_factor_enabled: body.enable_2fa !== false,
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      db.users.push(user);
    }
    db.audit_logs.unshift({ id: db.nextId++, event_type: 'signup', ip_address: 'edge', details: 'Cloudflare static session', created_at: user.created_at });
    saveDb(db);
    if (user.two_factor_enabled) {
      return { requires_2fa: true, challenge_token: `ch_${user.id}`, email, dev_otp_preview: '482910', message: 'Enter the 6-digit 2FA verification code.' };
    }
    return { requires_2fa: false, token: `tok_${user.id}`, user };
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const email = (body.email || '').trim().toLowerCase();
    let user = db.users.find((u) => u.email === email);
    if (!user) {
      user = {
        id: db.nextId++,
        name: email.split('@')[0],
        email,
        role: 'Student / Researcher',
        password: body.password,
        auth_provider: 'local',
        two_factor_enabled: true,
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      db.users.push(user);
      saveDb(db);
    }
    if (user.two_factor_enabled) {
      return { requires_2fa: true, challenge_token: `ch_${user.id}`, email, dev_otp_preview: '482910', message: 'Enter the 6-digit 2FA verification code.' };
    }
    return { requires_2fa: false, token: `tok_${user.id}`, user };
  }

  if (path === '/api/auth/verify-2fa' && method === 'POST') {
    const uid = Number((body.challenge_token || '').replace('ch_', '')) || 1;
    const user = db.users.find((u) => u.id === uid) || db.users[0] || { id: 1, name: 'WebSense User', email: 'user@websense.edu', role: 'Student / Researcher', two_factor_enabled: true };
    return { token: `tok_${user.id}`, user };
  }

  if (path === '/api/auth/resend-2fa' && method === 'POST') {
    return { challenge_token: body.challenge_token || 'ch_1', dev_otp_preview: '739204' };
  }

  if (path === '/api/auth/google' && method === 'POST') {
    const email = (body.email || 'user@gmail.com').trim().toLowerCase();
    let user = db.users.find((u) => u.email === email);
    if (!user) {
      user = { id: db.nextId++, name: body.name || 'Google User', email, role: 'Google Workspace User', auth_provider: 'google', two_factor_enabled: true, created_at: new Date().toISOString().slice(0, 19).replace('T', ' ') };
      db.users.push(user);
      saveDb(db);
    }
    return { requires_2fa: true, challenge_token: `ch_${user.id}`, email, dev_otp_preview: '519382', message: 'Google account verified. Complete 2FA verification.' };
  }

  if (path === '/api/auth/me') {
    const user = db.users[0] || { id: 1, name: 'Demo Researcher', email: 'demo@websense.edu', role: 'Student / Researcher', two_factor_enabled: true };
    return { user };
  }

  if (path === '/api/auth/logout') return { message: 'Signed out.' };
  if (path === '/api/auth/security') return { user: db.users[0] || { two_factor_enabled: true }, audit_logs: db.audit_logs };
  if (path === '/api/auth/toggle-2fa') return { two_factor_enabled: Boolean(body.enabled) };

  if (path === '/api/evaluations' && method === 'GET') {
    const evs = db.evaluations.map((e) => ({
      ...e,
      issue_count: e.issues.length,
      high_count: e.issues.filter((i) => i.severity_level >= 3).length,
      resolved_count: e.issues.filter((i) => i.is_resolved).length,
    }));
    const avg = evs.length ? Math.round((evs.reduce((s, e) => s + e.overall_score, 0) / evs.length) * 10) / 10 : 0;
    return {
      evaluations: evs,
      stats: {
        total_evaluations: evs.length,
        avg_score: avg,
        total_issues: evs.reduce((s, e) => s + e.issue_count, 0),
        total_resolved: evs.reduce((s, e) => s + e.resolved_count, 0),
      },
    };
  }

  if (path === '/api/evaluations/demo' || path === '/api/evaluations/url' || path === '/api/evaluations/screenshot') {
    const id = db.nextId++;
    let imgUrl = '/images/strip-mobile.png';
    let title = body.title || 'Worked Example: Login Page Audit';
    let inputType = path.endsWith('demo') ? 'demo' : path.endsWith('screenshot') ? 'screenshot' : 'url';
    if (options.body instanceof FormData) {
      const f = options.body.get('file');
      title = options.body.get('title') || (f && f.name) || 'Uploaded Screenshot';
      if (f) imgUrl = URL.createObjectURL(f);
    }
    const ev = {
      id,
      title,
      input_type: inputType,
      source_url: body.url || null,
      viewport: body.viewport || 'mobile',
      mode: body.mode || 'hybrid',
      image_path: imgUrl,
      heatmap_path: null,
      overall_score: 68.5,
      score_accessibility: 55,
      score_readability: 76,
      score_layout: 74,
      score_consistency: 80,
      score_heuristics: 62,
      ai_summary: 'Evaluation found low-contrast labels (2.8:1), an undersized 30 px primary button, and a missing inline error area. Fixing these raises usability significantly.',
      ablation: {
        hybrid: { issue_count: 3, overall_score: 68.5 },
        rules_only: { issue_count: 3, overall_score: 68.5 },
        ai_only: { issue_count: 1, overall_score: 92.0 },
      },
      dom_summary: {},
      elements_detected: [],
      issues: makeDemoIssues(id),
      created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    };
    db.evaluations.unshift(ev);
    saveDb(db);
    return ev;
  }

  const evMatch = path.match(/^\/api\/evaluations\/(\d+)$/);
  if (evMatch && method === 'GET') {
    const id = Number(evMatch[1]);
    return db.evaluations.find((e) => e.id === id) || db.evaluations[0];
  }
  if (evMatch && method === 'DELETE') {
    const id = Number(evMatch[1]);
    db.evaluations = db.evaluations.filter((e) => e.id !== id);
    saveDb(db);
    return { deleted: true };
  }

  const issMatch = path.match(/^\/api\/evaluations\/(\d+)\/issues\/(\d+)$/);
  if (issMatch && method === 'PATCH') {
    const ev = db.evaluations.find((e) => e.id === Number(issMatch[1]));
    if (ev) {
      const iss = ev.issues.find((i) => i.id === Number(issMatch[2]));
      if (iss) iss.is_resolved = body.is_resolved ? 1 : 0;
      saveDb(db);
    }
    return { ok: true };
  }

  if (path === '/api/chat' && method === 'POST') {
    return {
      reply: `Hi! I'm Leo. You have ${db.evaluations.length} saved evaluation(s). Ask me about WCAG contrast (4.5:1), 44 px button sizes, or click 'Start New Scan' to test a design!`,
      actions: [{ label: 'Start New Scan', tab: 'new' }],
    };
  }

  if (path === '/api/validation/expert') {
    if (method === 'POST') {
      const tp = Number(body.tp_count || 0), fp = Number(body.fp_count || 0), fn = Number(body.fn_count || 0);
      const p = tp + fp ? Number((tp / (tp + fp)).toFixed(3)) : 0;
      const r = tp + fn ? Number((tp / (tp + fn)).toFixed(3)) : 0;
      const f1 = p + r ? Number(((2 * p * r) / (p + r)).toFixed(3)) : 0;
      const item = { id: db.nextId++, evaluation_title: 'Audit #' + body.evaluation_id, expert_name: body.expert_name, precision_val: p, recall_val: r, f1_val: f1, kappa_val: f1 };
      db.annotations.unshift(item);
      saveDb(db);
      return item;
    }
    return { annotations: db.annotations, averages: { precision: 0, recall: 0, f1: 0, kappa: 0 } };
  }

  if (path === '/api/validation/sus') {
    if (method === 'POST') {
      const tot = (body.answers || []).reduce((s, v, idx) => s + (idx % 2 === 0 ? v - 1 : 5 - v), 0);
      const item = { id: db.nextId++, ...body, sus_score: Math.round(tot * 2.5 * 10) / 10 };
      db.sus.unshift(item);
      saveDb(db);
      return item;
    }
    return { responses: db.sus, summary: { before: { avg_sus: 0, success_rate: 0, avg_time_sec: 0 }, after: { avg_sus: 0, success_rate: 0, avg_time_sec: 0 } } };
  }

  if (path === '/api/settings') {
    if (method === 'PUT') {
      db.settings = { ...db.settings, ...body };
      saveDb(db);
      return { saved: true };
    }
    return db.settings;
  }

  return {};
}
