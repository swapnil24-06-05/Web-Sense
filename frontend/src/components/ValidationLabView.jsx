import React, { useEffect, useState } from 'react';
import { api } from '../api';

const SUS_QUESTIONS = [
  'I think that I would like to use this interface frequently.',
  'I found the interface unnecessarily complex.',
  'I thought the interface was easy to use.',
  'I think that I would need the support of a technical person to use this interface.',
  'I found the various functions in this interface were well integrated.',
  'I thought there was too much inconsistency in this interface.',
  'I would imagine that most people would learn to use this interface very quickly.',
  'I found the interface very cumbersome to use.',
  'I felt very confident using the interface.',
  'I needed to learn a lot of things before I could get going with this interface.',
];

export default function ValidationLabView() {
  const [tab, setTab] = useState('expert'); // 'expert' | 'sus'
  const [evaluations, setEvaluations] = useState([]);
  const [expertData, setExpertData] = useState({ annotations: [], averages: {} });
  const [susData, setSusData] = useState({ responses: [], summary: { before: {}, after: {} } });

  // Expert form
  const [evalId, setEvalId] = useState('');
  const [expertName, setExpertName] = useState('');
  const [tp, setTp] = useState(4);
  const [fp, setFp] = useState(1);
  const [fn, setFn] = useState(1);
  const [tn, setTn] = useState(12);
  const [notes, setNotes] = useState('');

  // SUS form
  const [participant, setParticipant] = useState('P1');
  const [condition, setCondition] = useState('after');
  const [answers, setAnswers] = useState([4, 2, 4, 2, 4, 2, 4, 2, 4, 2]);
  const [taskSuccess, setTaskSuccess] = useState(true);
  const [timeSec, setTimeSec] = useState(38);
  const [msg, setMsg] = useState('');

  async function loadAll() {
    const [evRes, expRes, sRes] = await Promise.all([
      api.listEvaluations(),
      api.listExpertAnnotations(),
      api.listSusResponses(),
    ]);
    const evs = evRes.evaluations || [];
    setEvaluations(evs);
    if (evs.length && !evalId) setEvalId(String(evs[0].id));
    setExpertData(expRes);
    setSusData(sRes);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleExpertSubmit(e) {
    e.preventDefault();
    setMsg('');
    if (!evalId) return;
    await api.createExpertAnnotation({
      evaluation_id: Number(evalId),
      expert_name: expertName,
      tp_count: Number(tp),
      fp_count: Number(fp),
      fn_count: Number(fn),
      tn_count: Number(tn),
      notes,
    });
    setExpertName('');
    setNotes('');
    setMsg('Expert annotation saved and metrics computed.');
    await loadAll();
  }

  async function handleSusSubmit(e) {
    e.preventDefault();
    setMsg('');
    await api.submitSus({
      evaluation_id: evalId ? Number(evalId) : null,
      participant_label: participant,
      condition,
      answers,
      task_success: taskSuccess,
      time_on_task_sec: Number(timeSec),
    });
    setMsg('SUS response recorded.');
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Validation &amp; Research Lab</h1>
        <p className="text-sm text-slate-500 mt-1">
          Empirical validation tools for RQ1 (Expert Agreement: Precision, Recall, F1, Cohen&apos;s Kappa) and RQ3 (Before/After SUS User Study).
        </p>
      </div>

      <div className="flex border-b border-slate-200 gap-6">
        <button
          onClick={() => {
            setTab('expert');
            setMsg('');
          }}
          className={`pb-3 text-sm font-medium border-b-2 ${
            tab === 'expert' ? 'border-teal-700 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Expert Comparison (RQ1)
        </button>
        <button
          onClick={() => {
            setTab('sus');
            setMsg('');
          }}
          className={`pb-3 text-sm font-medium border-b-2 ${
            tab === 'sus' ? 'border-teal-700 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          SUS &amp; User Study (RQ3)
        </button>
      </div>

      {msg && (
        <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>
      )}

      {tab === 'expert' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Mean Precision', val: expertData.averages?.precision ?? 0 },
              { label: 'Mean Recall', val: expertData.averages?.recall ?? 0 },
              { label: 'Mean F1 Score', val: expertData.averages?.f1 ?? 0 },
              { label: "Cohen's Kappa", val: expertData.averages?.kappa ?? 0 },
            ].map((m) => (
              <div key={m.label} className="bg-white border border-slate-200 rounded-lg p-4">
                <p className="text-xs font-medium text-slate-500 uppercase">{m.label}</p>
                <p className="text-2xl font-semibold font-mono text-slate-900 mt-1">{m.val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleExpertSubmit} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Record Expert Annotation</h2>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Target Evaluation</label>
                <select
                  value={evalId}
                  onChange={(e) => setEvalId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {evaluations.length === 0 && <option value="">Run an evaluation first</option>}
                  {evaluations.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      #{ev.id} — {ev.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">UX Expert Name</label>
                <input
                  type="text"
                  required
                  value={expertName}
                  onChange={(e) => setExpertName(e.target.value)}
                  placeholder="e.g. Dr. Mehta (HCI Reviewer)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">True Positives (TP)</label>
                  <input type="number" min="0" value={tp} onChange={(e) => setTp(e.target.value)} className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">False Positives (FP)</label>
                  <input type="number" min="0" value={fp} onChange={(e) => setFp(e.target.value)} className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">False Negatives (FN)</label>
                  <input type="number" min="0" value={fn} onChange={(e) => setFn(e.target.value)} className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">True Negatives (TN)</label>
                  <input type="number" min="0" value={tn} onChange={(e) => setTn(e.target.value)} className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reviewer Notes</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md" />
              </div>
              <button
                type="submit"
                disabled={!evaluations.length}
                className="w-full py-2 px-4 rounded-md bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-sm font-medium"
              >
                Save &amp; Compute Agreement
              </button>
            </form>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
                Expert Validation Log
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2.5 px-4">Evaluation</th>
                      <th className="py-2.5 px-3">Expert</th>
                      <th className="py-2.5 px-3">P / R / F1</th>
                      <th className="py-2.5 px-3">Kappa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {expertData.annotations.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500">
                          No expert annotations recorded yet.
                        </td>
                      </tr>
                    ) : (
                      expertData.annotations.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{a.evaluation_title}</td>
                          <td className="py-2.5 px-3 text-slate-600">{a.expert_name}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">
                            {a.precision_val} / {a.recall_val} / {a.f1_val}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-teal-700">{a.kappa_val}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'sus' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: 'Before Applying Suggestions', data: susData.summary?.before },
              { title: 'After Applying Suggestions', data: susData.summary?.after },
            ].map((card) => (
              <div key={card.title} className="bg-white border border-slate-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">{card.title}</h3>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">Avg SUS Score</span>
                    <span className="font-mono text-lg font-semibold text-slate-900">{card.data?.avg_sus ?? 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Task Success</span>
                    <span className="font-mono text-lg font-semibold text-slate-900">{card.data?.success_rate ?? 0}%</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Avg Time</span>
                    <span className="font-mono text-lg font-semibold text-slate-900">{card.data?.avg_time_sec ?? 0}s</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSusSubmit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">10-Item System Usability Scale (SUS) Questionnaire</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Participant ID</label>
                <input
                  type="text"
                  required
                  value={participant}
                  onChange={(e) => setParticipant(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Study Condition</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="before">Before Fixes</option>
                  <option value="after">After Fixes</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Time on Task (sec)</label>
                <input
                  type="number"
                  min="1"
                  value={timeSec}
                  onChange={(e) => setTimeSec(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taskSuccess}
                    onChange={(e) => setTaskSuccess(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <span>Task Completed</span>
                </label>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-slate-200 pt-4">
              {SUS_QUESTIONS.map((q, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5 border-b border-slate-100 text-sm">
                  <span className="text-slate-700">
                    <span className="font-mono text-xs text-slate-400 mr-2">{idx + 1}.</span>
                    {q}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          const copy = [...answers];
                          copy[idx] = val;
                          setAnswers(copy);
                        }}
                        className={`w-7 h-7 rounded text-xs font-mono border ${
                          answers[idx] === val
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium"
              >
                Submit SUS Response
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
