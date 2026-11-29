/**
 * BulkRoundOps.jsx
 *
 * Two bulk operation cards:
 *   1. Round-wise Interview Scheduling
 *      - Bulk Assign All Applied Students to Round 1 (with full Round 1 Interview Details Form)
 *      - Upload Excel -> Preview -> Confirm shortlist advancement -> Schedule Interview
 *   2. Declare Final Results (Company Selection Excel)
 *      - Upload Final Selected Roll Numbers Excel -> Preview -> Explicit Confirm
 *      - Marks matched as Selected + remaining eligible as Rejected + Result records + locks job
 *      - Tracks failed emails and provides Retry Failed Emails
 */
import { useState, useRef, useEffect } from 'react';
import api, { errMsg } from '../api';
import { Alert, Modal } from './ui';

// ─── Shared micro-components ───────────────────────────────────────────────
function SummaryRow({ label, value, highlight }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid #f3f4f6' }}>
      <span style={{ color: 'var(--muted)', fontSize: '.85rem' }}>{label}</span>
      <strong style={{ color: highlight ? 'var(--primary)' : 'inherit' }}>{value}</strong>
    </div>
  );
}

function Tag({ children, color }) {
  const palette = {
    green:  { background: '#dcfce7', color: '#166534' },
    red:    { background: '#fee2e2', color: '#991b1b' },
    yellow: { background: '#fef3c7', color: '#92400e' },
    blue:   { background: '#dbeafe', color: '#1d4ed8' },
    gray:   { background: '#f3f4f6', color: '#4b5563' },
  };
  return (
    <span style={{ ...(palette[color] || palette.gray), borderRadius: 999, padding: '1px 8px', fontSize: '.75rem', fontWeight: 600 }}>
      {children}
    </span>
  );
}

function StepBar({ step, steps = ['Upload & Preview', 'Confirm Shortlist', 'Schedule Interview'] }) {
  return (
    <div style={{ display: 'flex', gap: 0, marginBottom: 20 }}>
      {steps.map((s, i) => {
        const done   = i + 1 < step;
        const active = i + 1 === step;
        return (
          <div key={s} style={{ flex: 1, textAlign: 'center', position: 'relative' }}>
            {i > 0 && (
              <div style={{
                position: 'absolute', top: 14, left: 0, width: '50%', height: 2,
                background: done || active ? 'var(--primary)' : '#e5e7eb',
              }} />
            )}
            {i < steps.length - 1 && (
              <div style={{
                position: 'absolute', top: 14, right: 0, width: '50%', height: 2,
                background: done ? 'var(--primary)' : '#e5e7eb',
              }} />
            )}
            <div style={{
              width: 28, height: 28, borderRadius: '50%', margin: '0 auto 4px',
              background: done || active ? '#4f46e5' : '#e5e7eb',
              color: done || active ? '#fff' : 'var(--muted)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 700, fontSize: '.8rem', position: 'relative', zIndex: 1,
            }}>
              {done ? '✓' : i + 1}
            </div>
            <div style={{ fontSize: '.72rem', color: active ? 'var(--primary)' : done ? '#374151' : 'var(--muted)', fontWeight: active ? 700 : 400 }}>
              {s}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const DEFAULT_IV_FORM = {
  roundName: '',
  date: '',
  time: '10:00',
  endTime: '',
  whatWillHappen: '',
  description: '',
  topics: '',
  additionalInstructions: '',
  mode: 'Online',
  meetingPlatform: 'Google Meet',
  meetingLink: '',
  meetingInstructions: '',
  venue: '',
  buildingRoom: '',
  completeAddress: '',
  reportingTime: '',
  venueInstructions: '',
};

/** Reusable Rich Interview Details Form Fields */
function InterviewDetailsFields({ form, setForm, roundLabel }) {
  const setF = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));
  return (
    <>
      <h4 className="full" style={{ margin: '4px 0 0', color: 'var(--primary)' }}>Basic Information ({roundLabel})</h4>
      <label className="full">
        Round Title *
        <input value={form.roundName} onChange={setF('roundName')} placeholder="e.g. Technical Interview – Round 1" required />
      </label>
      <label>
        Interview Date *
        <input type="date" value={form.date} onChange={setF('date')} required />
      </label>
      <label>
        Start Time *
        <input type="time" value={form.time} onChange={setF('time')} required />
      </label>
      <label>
        End Time (optional)
        <input type="time" value={form.endTime} onChange={setF('endTime')} />
      </label>

      <h4 className="full" style={{ margin: '8px 0 0', color: 'var(--primary)' }}>Interview Information</h4>
      <label className="full">
        What will happen in this round?
        <textarea rows="2" value={form.whatWillHappen} onChange={setF('whatWillHappen')}
          placeholder="e.g. Live coding + core CS fundamentals + project discussion" />
      </label>
      <label className="full">
        Interview Description
        <textarea rows="2" value={form.description} onChange={setF('description')}
          placeholder="Overview of the round format and expectations" />
      </label>
      <label>
        Topics / Skills Evaluated (optional)
        <input value={form.topics} onChange={setF('topics')} placeholder="e.g. DSA, DBMS, React, Node.js" />
      </label>
      <label>
        Additional Instructions
        <input value={form.additionalInstructions} onChange={setF('additionalInstructions')} placeholder="Any extra instructions for students" />
      </label>

      <h4 className="full" style={{ margin: '8px 0 0', color: 'var(--primary)' }}>Interview Mode</h4>
      <label className="full">
        Mode *
        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          {['Online', 'Offline'].map((m) => (
            <label key={m} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 18px', border: `2px solid ${form.mode === m ? 'var(--primary)' : 'var(--border)'}`,
              borderRadius: 8, cursor: 'pointer', flex: 1, justifyContent: 'center',
              background: form.mode === m ? '#eef2ff' : '#fff',
              fontWeight: form.mode === m ? 700 : 400,
              color: form.mode === m ? 'var(--primary)' : 'var(--text)',
            }}>
              <input type="radio" name="ivMode" value={m} checked={form.mode === m} onChange={setF('mode')} style={{ display: 'none' }} />
              {m === 'Online' ? '🌐' : '🏢'} {m}
            </label>
          ))}
        </div>
      </label>

      {form.mode === 'Online' ? (
        <>
          <label>
            Meeting Platform
            <select value={form.meetingPlatform} onChange={setF('meetingPlatform')}>
              <option>Google Meet</option>
              <option>Zoom</option>
              <option>Microsoft Teams</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            Meeting Link *
            <input type="url" value={form.meetingLink} onChange={setF('meetingLink')} placeholder="https://meet.google.com/xxx-xxxx-xxx" required />
          </label>
          <label className="full">
            Meeting Instructions
            <input value={form.meetingInstructions} onChange={setF('meetingInstructions')} placeholder="e.g. Join 10 minutes early with camera on" />
          </label>
        </>
      ) : (
        <>
          <label>
            Interview Venue *
            <input value={form.venue} onChange={setF('venue')} placeholder="e.g. College Seminar Hall" required />
          </label>
          <label>
            Building / Room Number
            <input value={form.buildingRoom} onChange={setF('buildingRoom')} placeholder="e.g. Main Block, Room 302" />
          </label>
          <label className="full">
            Complete Address
            <input value={form.completeAddress} onChange={setF('completeAddress')} placeholder="e.g. Techno Main Salt Lake, EM-4/1, Sector V, Kolkata" />
          </label>
          <label>
            Reporting Time
            <input value={form.reportingTime} onChange={setF('reportingTime')} placeholder="e.g. 9:30 AM" />
          </label>
          <label>
            Venue Instructions
            <input value={form.venueInstructions} onChange={setF('venueInstructions')} placeholder="e.g. Carry college ID & 2 copies of resume" />
          </label>
        </>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
export default function BulkRoundOps({ jobId, jobLabel, onDone }) {
  const [stats,        setStats]        = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [notif,        setNotif]        = useState({ error: '', success: '' });

  // ── Modal toggles ──
  const [showAssign1, setShowAssign1] = useState(false);
  const [showExcel,   setShowExcel]   = useState(false);
  const [showFinal,   setShowFinal]   = useState(false);

  // ── Assign-Round-1 with Round 1 Details Form ──
  const [assign1Loading, setAssign1Loading] = useState(false);
  const [includeR1Form,  setIncludeR1Form]  = useState(true);
  const [r1Form,         setR1Form]         = useState({ ...DEFAULT_IV_FORM, roundName: 'Round 1 — Technical / Screening' });

  // ── Excel Shortlist Import (3-step) ──
  const fileRef                         = useRef();
  const [excelRound,   setExcelRound]   = useState(1);
  const [uploading,    setUploading]    = useState(false);
  const [preview,      setPreview]      = useState(null);
  const [confirming,   setConfirming]   = useState(false);
  const [advancedAppIds, setAdvancedAppIds] = useState([]);
  const [nextRoundInfo,  setNextRoundInfo]  = useState(null);
  const [showInterview,  setShowInterview]  = useState(false);
  const [ivForm,       setIvForm]       = useState(DEFAULT_IV_FORM);
  const [scheduling,   setScheduling]   = useState(false);

  // ── Final Result Declaration (Company Excel) ──
  const finalFileRef                    = useRef();
  const [finalUploading, setFinalUploading] = useState(false);
  const [finalPreview,   setFinalPreview]   = useState(null);
  const [finalInstr,     setFinalInstr]     = useState('');
  const [finalConfirming, setFinalConfirming] = useState(false);
  const [finalResultSummary, setFinalResultSummary] = useState(null);
  const [retryingEmails, setRetryingEmails] = useState(false);

  // ── Helpers ──
  const flash  = (success) => { setNotif({ success, error: '' }); setTimeout(() => setNotif({ success: '', error: '' }), 6000); };
  const flashE = (error)   => setNotif({ success: '', error });

  const loadStats = async () => {
    if (!jobId) return;
    setStatsLoading(true);
    try { const r = await api.get(`/bulk/stats/${jobId}`); setStats(r.data); }
    catch (e) { flashE(errMsg(e)); }
    finally   { setStatsLoading(false); }
  };

  useEffect(() => {
    loadStats();
    setFinalResultSummary(null);
    // eslint-disable-next-line
  }, [jobId]);

  const downloadTemplate = async (type) => {
    try {
      const res = await api.get(`/bulk/template/${type}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = type === 'selection' ? 'Company_Final_Selection_Template.xlsx' : 'Round_Shortlist_Template.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) { flashE(errMsg(e)); }
  };

  const reopenResults = async () => {
    const reason = prompt(`Reopen final results workflow for ${jobLabel}? Enter reason (logged in audit history):`);
    if (!reason || !reason.trim()) return;
    try {
      const r = await api.post('/bulk/reopen-results', { jobId, reason: reason.trim() });
      flash(r.data.message);
      setFinalResultSummary(null);
      await loadStats();
      onDone && onDone();
    } catch (e) { flashE(errMsg(e)); }
  };

  // ═══════════════════════════════════════════════
  // FEATURE 1: Assign All to Round 1 + Round 1 Details Form
  // ═══════════════════════════════════════════════
  const openAssign1 = async () => {
    await loadStats();
    setR1Form({ ...DEFAULT_IV_FORM, roundName: 'Round 1 — Technical / Screening' });
    setIncludeR1Form(true);
    setShowAssign1(true);
  };

  const confirmAssign1 = async (e) => {
    e.preventDefault();
    if (includeR1Form) {
      if (!r1Form.roundName || !r1Form.date || !r1Form.time) return flashE('Round title, date and start time are required.');
      if (r1Form.mode === 'Online' && !r1Form.meetingLink.trim()) return flashE('Meeting link is required for Online mode.');
      if (r1Form.mode === 'Offline' && !r1Form.venue.trim()) return flashE('Interview venue is required for Offline mode.');
    }
    setAssign1Loading(true);
    try {
      const r = await api.post('/bulk/assign-round1', {
        jobId,
        interviewDetails: includeR1Form ? r1Form : undefined,
      });
      setShowAssign1(false);
      flash(r.data.message);
      onDone && onDone();
      await loadStats();
    } catch (err) { flashE(errMsg(err)); }
    finally       { setAssign1Loading(false); }
  };

  // ═══════════════════════════════════════════════
  // FEATURE 2A: Excel Shortlist Import
  // ═══════════════════════════════════════════════
  const openExcel = () => {
    setPreview(null);
    setAdvancedAppIds([]);
    setShowInterview(false);
    setExcelRound(stats?.maxRound >= 1 ? stats.maxRound : 1);
    setShowExcel(true);
  };

  const handlePreview = async (e) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return flashE('Please select a file');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('jobId', jobId);
    fd.append('currentRound', excelRound);
    setUploading(true); setPreview(null);
    try {
      const r = await api.post('/bulk/preview-shortlist', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setPreview(r.data);
    } catch (err) { flashE(errMsg(err)); }
    finally       { setUploading(false); }
  };

  const handleConfirm = async () => {
    if (!preview?.details?.eligible?.length) return;
    const applicationIds = preview.details.eligible.map((e) => e.applicationId);
    setConfirming(true);
    try {
      const r = await api.post('/bulk/confirm-shortlist', {
        jobId, currentRound: excelRound, applicationIds, autoRejectOthers: true,
      });
      setAdvancedAppIds(applicationIds);
      setNextRoundInfo({
        nextRound: preview.meta.nextRound,
        jobTitle : preview.meta.jobTitle,
        company  : preview.meta.company,
      });
      setIvForm({
        ...DEFAULT_IV_FORM,
        roundName: `Technical Interview – Round ${preview.meta.nextRound}`,
      });
      setPreview(null);
      setShowInterview(true);
      flash(r.data.message);
      onDone && onDone();
      await loadStats();
    } catch (err) { flashE(errMsg(err)); }
    finally       { setConfirming(false); }
  };

  const handleScheduleInterview = async (e) => {
    e.preventDefault();
    if (ivForm.mode === 'Online' && !ivForm.meetingLink.trim()) return flashE('Meeting link is required for Online mode');
    if (ivForm.mode === 'Offline' && !ivForm.venue.trim())      return flashE('Venue is required for Offline mode');

    setScheduling(true);
    try {
      const r = await api.post('/bulk/schedule-interviews', {
        jobId,
        roundNumber: nextRoundInfo?.nextRound,
        ...ivForm,
        applicationIds: advancedAppIds,
      });
      setShowExcel(false);
      setShowInterview(false);
      setAdvancedAppIds([]);
      flash(r.data.message);
      onDone && onDone();
    } catch (err) { flashE(errMsg(err)); }
    finally       { setScheduling(false); }
  };

  const skipSchedule = () => {
    setShowExcel(false);
    setShowInterview(false);
    setAdvancedAppIds([]);
  };

  // ═══════════════════════════════════════════════
  // FEATURE 2B: Declare Final Results (Company Excel)
  // ═══════════════════════════════════════════════
  const openFinalModal = () => {
    setFinalPreview(null);
    setFinalInstr('');
    setShowFinal(true);
  };

  const handleFinalPreview = async (e) => {
    e.preventDefault();
    const file = finalFileRef.current?.files?.[0];
    if (!file) return flashE('Please select an Excel or CSV file');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('jobId', jobId);
    setFinalUploading(true); setFinalPreview(null);
    try {
      const r = await api.post('/bulk/preview-company-select', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setFinalPreview(r.data);
    } catch (err) { flashE(errMsg(err)); }
    finally       { setFinalUploading(false); }
  };

  const handleFinalConfirm = async () => {
    if (!finalPreview?.details?.eligible?.length) return;
    const ok = confirm(
      `Are you sure you want to declare the final results for this job?\n\nThis action will mark ${finalPreview.summary.eligibleToSelect} matched student(s) as Selected and ${finalPreview.summary.willBeRejected} remaining eligible applicant(s) as Rejected, and lock this job.`
    );
    if (!ok) return;

    const applicationIds = finalPreview.details.eligible.map((e) => e.applicationId);
    setFinalConfirming(true);
    try {
      const r = await api.post('/bulk/confirm-company-select', {
        jobId,
        applicationIds,
        instructions: finalInstr,
      });
      setShowFinal(false);
      setFinalPreview(null);
      setFinalResultSummary(r.data);
      flash(r.data.message);
      onDone && onDone();
      await loadStats();
    } catch (err) { flashE(errMsg(err)); }
    finally       { setFinalConfirming(false); }
  };

  const handleRetryFailedEmails = async () => {
    if (!finalResultSummary?.failedEmails?.length) return;
    setRetryingEmails(true);
    try {
      const r = await api.post('/bulk/retry-result-emails', {
        jobId,
        failedEmails: finalResultSummary.failedEmails,
        instructions: finalInstr,
      });
      setFinalResultSummary((prev) => ({ ...prev, ...r.data }));
      flash(r.data.message);
    } catch (err) { flashE(errMsg(err)); }
    finally       { setRetryingEmails(false); }
  };

  if (!jobId) return null;

  const isLocked = !!stats?.job?.resultDeclared;
  const excelStep = showInterview ? 3 : preview ? 2 : 1;

  return (
    <>
      <Alert error={!showAssign1 && !showExcel && !showFinal && notif.error} success={notif.success} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
        {/* ── CARD 1: Round-wise Interview Scheduling ── */}
        <div className="card" style={{ margin: 0, border: '1px solid var(--border)', background: '#fff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: '.92rem' }}>📅 1. Round-wise Interview Scheduling</strong>
            {stats && !statsLoading && (
              <span className="muted small">
                {stats.totalApplicants} applied · {stats.assignedToRound1} in Rnd 1+
                {stats.maxRound > 0 ? ` · Max Rnd ${stats.maxRound}` : ''}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={openAssign1} disabled={isLocked}>
              ⚡ Assign All to Round 1
            </button>
            <button className="btn ghost sm" onClick={() => { loadStats(); openExcel(); }} disabled={isLocked}>
              📥 Import Shortlisted Students
            </button>
            <button className="btn ghost sm" onClick={() => downloadTemplate('shortlist')} title="Download Excel template with Roll Number column">
              📄 Shortlist Template
            </button>
          </div>
        </div>

        {/* ── CARD 2: Declare Final Results ── */}
        <div className="card" style={{ margin: 0, border: '1px solid var(--border)', background: '#fff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: '.92rem' }}>🏆 2. Declare Final Results</strong>
            {isLocked ? (
              <span className="status locked">🔒 Results Declared</span>
            ) : (
              stats && <span className="muted small">{stats.totalSelected} selected · {stats.totalRejected} rejected</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!isLocked ? (
              <button className="btn sm" onClick={openFinalModal} style={{ background: '#7c3aed', color: '#fff' }}>
                📤 Upload Final Selected Excel
              </button>
            ) : (
              <button className="btn ghost sm" onClick={reopenResults}>
                🔓 Reopen Results
              </button>
            )}
            <button className="btn ghost sm" onClick={() => downloadTemplate('selection')} title="Download Excel template for company final selected roll numbers">
              📄 Selection Template
            </button>
          </div>
        </div>
      </div>

      {/* Retry Failed Emails banner */}
      {finalResultSummary?.failedEmails?.length > 0 && (
        <div className="card" style={{ marginTop: 10, borderLeft: '4px solid var(--danger)', background: '#fef2f2' }}>
          <div className="row between">
            <div>
              <strong style={{ color: 'var(--danger)' }}>
                ⚠ {finalResultSummary.failedEmails.length} final result email(s) failed to send
              </strong>
              <div className="muted small">
                {finalResultSummary.failedEmails.map((f) => `${f.rollNumber} (${f.email})`).join(', ')}
              </div>
            </div>
            <button className="btn danger sm" onClick={handleRetryFailedEmails} disabled={retryingEmails}>
              {retryingEmails ? 'Retrying…' : '🔄 Retry Failed Emails'}
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          MODAL A: Assign All to Round 1 + Details Form
      ══════════════════════════════════════════ */}
      {showAssign1 && (
        <Modal title="Assign All to Round 1 & Schedule Details" onClose={() => setShowAssign1(false)}>
          <Alert error={notif.error} />
          <p style={{ margin: '0 0 10px', lineHeight: 1.5 }}>
            Bulk-assign all eligible applied students for <strong>{jobLabel}</strong> to <strong>Round 1</strong>.
          </p>
          {stats && (
            <div className="card" style={{ margin: '0 0 12px', background: '#f8fafc' }}>
              <SummaryRow label="Total applicants"     value={stats.totalApplicants} />
              <SummaryRow label="Already in Round 1+"  value={stats.assignedToRound1} />
              <SummaryRow label="Will be assigned now" value={Math.max(0, stats.totalApplicants - stats.assignedToRound1)} highlight />
            </div>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, cursor: 'pointer', fontWeight: 600 }}>
            <input type="checkbox" checked={includeR1Form} onChange={(e) => setIncludeR1Form(e.target.checked)} />
            Schedule Round 1 interview details & send individual emails to students
          </label>

          <form onSubmit={confirmAssign1} className="form two" style={{ marginBottom: 0 }}>
            {includeR1Form && <InterviewDetailsFields form={r1Form} setForm={setR1Form} roundLabel="Round 1" />}
            <div className="full" style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
              <button type="button" className="btn ghost" onClick={() => setShowAssign1(false)} disabled={assign1Loading}>Cancel</button>
              <button type="submit" className="btn" disabled={assign1Loading}>
                {assign1Loading ? 'Assigning & Notifying…' : '✅ Confirm — Assign All to Round 1'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ══════════════════════════════════════════
          MODAL B: Excel Shortlist Import (3-step)
      ══════════════════════════════════════════ */}
      {showExcel && (
        <Modal
          title={excelStep === 3 ? '📅 Schedule Interview' : '📥 Import Shortlisted Students'}
          onClose={skipSchedule}
        >
          <Alert error={notif.error} />
          <StepBar step={excelStep} />

          {excelStep === 1 && (
            <form onSubmit={handlePreview} className="form" style={{ marginBottom: 0 }}>
              <label>
                Current Round
                <span style={{ color: 'var(--muted)', fontSize: '.8rem', marginLeft: 4 }}>
                  (students in this round will advance to the next; others in this round will be auto-rejected)
                </span>
                <input type="number" min="1" value={excelRound} onChange={(e) => setExcelRound(Number(e.target.value))} required />
              </label>
              <label>
                Excel / CSV File
                <input type="file" accept=".xlsx,.xls,.csv" ref={fileRef} required style={{ padding: '6px' }} />
              </label>
              <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 12px', fontSize: '.82rem', color: 'var(--muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span>Column labelled <strong>Roll Number</strong> containing student roll numbers.</span>
                <button type="button" className="btn ghost sm" onClick={() => downloadTemplate('shortlist')}>📄 Template</button>
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button className="btn ghost" type="button" onClick={skipSchedule} disabled={uploading}>Cancel</button>
                <button className="btn" type="submit" disabled={uploading}>{uploading ? 'Parsing…' : '🔍 Preview Matches'}</button>
              </div>
            </form>
          )}

          {excelStep === 2 && preview && (
            <div>
              <div className="preview-grid">
                {[
                  { label: 'In File',            value: preview.summary.totalInFile,       color: 'blue'   },
                  { label: 'Unique',             value: preview.summary.uniqueInFile,      color: 'blue'   },
                  { label: 'Duplicates',         value: preview.summary.duplicates,        color: 'yellow' },
                  { label: 'Matched in DB',      value: preview.summary.matched,           color: 'green'  },
                  { label: 'Not Found in DB',    value: preview.summary.notFound,          color: 'red'    },
                  { label: 'Did Not Apply',      value: preview.summary.didNotApply,       color: 'yellow' },
                  { label: 'Wrong Round',        value: preview.summary.wrongRound,        color: 'yellow' },
                  { label: 'Already Processed',  value: preview.summary.alreadyProcessed,  color: 'gray'   },
                  { label: `Advance Rnd ${preview.meta.nextRound}`, value: preview.summary.eligibleToAdvance, color: 'green' },
                  { label: 'Will Auto-Reject',   value: preview.summary.willBeRejected ?? 0, color: 'red'  },
                ].map(({ label, value, color }) => (
                  <div key={label} className="card preview-cell" style={{ margin: 0 }}>
                    <div className="pv" style={{
                      color: color === 'green' ? 'var(--ok)' : color === 'red' ? 'var(--danger)'
                           : color === 'yellow' ? 'var(--warn)' : color === 'blue' ? 'var(--primary)' : 'var(--muted)',
                    }}>{value}</div>
                    <div className="pl">{label}</div>
                  </div>
                ))}
              </div>

              {preview.details.eligible.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 8px', color: 'var(--ok)' }}>✅ Advance to Round {preview.meta.nextRound}</h4>
                  <div className="table-wrap" style={{ maxHeight: 170, overflowY: 'auto', marginBottom: 12 }}>
                    <table>
                      <thead><tr><th>#</th><th>Roll Number</th><th>Name</th><th>Round</th><th>Status</th></tr></thead>
                      <tbody>
                        {preview.details.eligible.map((s, i) => (
                          <tr key={s.applicationId}>
                            <td>{i + 1}</td><td><code>{s.rollNumber}</code></td><td>{s.name}</td>
                            <td>{s.currentRound}</td><td><Tag color="blue">{s.status}</Tag></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {(preview.summary.willBeRejected ?? 0) > 0 && (
                <>
                  <h4 style={{ margin: '0 0 6px', color: 'var(--danger)' }}>
                    ⚠ Not in Excel — will be Auto-Rejected ({preview.summary.willBeRejected})
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {preview.details.willBeRejected.map((s) => (
                      <Tag key={s.applicationId} color="red">{s.rollNumber} ({s.name})</Tag>
                    ))}
                  </div>
                </>
              )}

              {preview.details.notFound.length > 0 && (
                <p className="small" style={{ color: 'var(--danger)' }}>❌ Not in DB: {preview.details.notFound.join(', ')}</p>
              )}
              {preview.details.didNotApply.length > 0 && (
                <p className="small" style={{ color: 'var(--warn)' }}>⚠ Did not apply: {preview.details.didNotApply.map((s) => s.rollNumber).join(', ')}</p>
              )}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8, flexWrap: 'wrap' }}>
                <button className="btn ghost" onClick={() => setPreview(null)} disabled={confirming}>← Upload Different File</button>
                <button className="btn" onClick={handleConfirm} disabled={confirming || preview.details.eligible.length === 0}>
                  {confirming ? 'Saving…' : `✅ Confirm & Advance ${preview.details.eligible.length} Student(s)`}
                </button>
              </div>
            </div>
          )}

          {excelStep === 3 && (
            <div>
              <div className="card" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', marginBottom: 14 }}>
                <p style={{ margin: 0, color: '#166534', fontSize: '.9rem' }}>
                  <strong>✅ {advancedAppIds.length} student(s)</strong> advanced to Round {nextRoundInfo?.nextRound}. Fill interview details to notify them.
                </p>
              </div>
              <form onSubmit={handleScheduleInterview} className="form two" style={{ marginBottom: 0 }}>
                <InterviewDetailsFields form={ivForm} setForm={setIvForm} roundLabel={`Round ${nextRoundInfo?.nextRound}`} />
                <div className="full" style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 8 }}>
                  <button type="button" className="btn ghost" onClick={skipSchedule} disabled={scheduling}>Skip (notify later)</button>
                  <button type="submit" className="btn" disabled={scheduling}>
                    {scheduling ? 'Sending notifications…' : `📅 Schedule & Notify ${advancedAppIds.length} Student(s)`}
                  </button>
                </div>
              </form>
            </div>
          )}
        </Modal>
      )}

      {/* ══════════════════════════════════════════
          MODAL C: Declare Final Results (Company Excel)
      ══════════════════════════════════════════ */}
      {showFinal && (
        <Modal title="🏆 Declare Final Results — Upload Selected Students Excel" onClose={() => setShowFinal(false)}>
          <Alert error={notif.error} />
          <StepBar step={finalPreview ? 2 : 1} steps={['Upload Final Selected Excel', 'Preview & Declare Final Results']} />

          {!finalPreview ? (
            <form onSubmit={handleFinalPreview} className="form" style={{ marginBottom: 0 }}>
              <label>
                Company Final Selected Students Excel / CSV *
                <input type="file" accept=".xlsx,.xls,.csv" ref={finalFileRef} required style={{ padding: '6px' }} />
              </label>
              <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 12px', fontSize: '.82rem', color: 'var(--muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span>Upload Excel with column <strong>Roll Number</strong> containing the final selected students.</span>
                <button type="button" className="btn ghost sm" onClick={() => downloadTemplate('selection')}>📄 Template</button>
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" className="btn ghost" onClick={() => setShowFinal(false)} disabled={finalUploading}>Cancel</button>
                <button type="submit" className="btn" disabled={finalUploading}>{finalUploading ? 'Parsing…' : '🔍 Preview Final Results'}</button>
              </div>
            </form>
          ) : (
            <div>
              <div className="preview-grid">
                {[
                  { label: 'Total in Excel',   value: finalPreview.summary.totalInFile,       color: 'blue'   },
                  { label: 'Duplicates',       value: finalPreview.summary.duplicates,        color: 'yellow' },
                  { label: 'Matched in DB',    value: finalPreview.summary.matched,           color: 'green'  },
                  { label: 'Unmatched Rolls',  value: finalPreview.summary.notFound,          color: 'red'    },
                  { label: 'Did Not Apply',    value: finalPreview.summary.didNotApply,       color: 'yellow' },
                  { label: 'Already Selected', value: finalPreview.summary.alreadySelected,   color: 'gray'   },
                  { label: 'Will Mark Selected', value: finalPreview.summary.eligibleToSelect, color: 'green' },
                  { label: 'Will Mark Rejected', value: finalPreview.summary.willBeRejected,  color: 'red'    },
                ].map(({ label, value, color }) => (
                  <div key={label} className="card preview-cell" style={{ margin: 0 }}>
                    <div className="pv" style={{
                      color: color === 'green' ? 'var(--ok)' : color === 'red' ? 'var(--danger)'
                           : color === 'yellow' ? 'var(--warn)' : color === 'blue' ? 'var(--primary)' : 'var(--muted)',
                    }}>{value}</div>
                    <div className="pl">{label}</div>
                  </div>
                ))}
              </div>

              {finalPreview.details.eligible.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 6px', color: 'var(--ok)' }}>✅ Students to be Marked Selected ({finalPreview.details.eligible.length})</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {finalPreview.details.eligible.map((s) => <Tag key={s.applicationId} color="green">{s.rollNumber} ({s.name})</Tag>)}
                  </div>
                </>
              )}

              {finalPreview.details.willBeRejected?.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 6px', color: 'var(--danger)' }}>
                    ⚠ Remaining Applicants to be Marked Rejected ({finalPreview.details.willBeRejected.length})
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {finalPreview.details.willBeRejected.map((s) => <Tag key={s.applicationId} color="red">{s.rollNumber} ({s.name})</Tag>)}
                  </div>
                </>
              )}

              {finalPreview.details.notFound.length > 0 && (
                <p className="small" style={{ color: 'var(--danger)' }}>❌ Unmatched Roll Numbers (ignored): {finalPreview.details.notFound.join(', ')}</p>
              )}

              <label style={{ display: 'block', marginTop: 10, marginBottom: 12 }}>
                Additional Instructions / Joining Remarks for Selected Students (optional)
                <textarea rows="2" value={finalInstr} onChange={(e) => setFinalInstr(e.target.value)}
                  placeholder="e.g. Document verification on Monday at 10 AM in Placement Cell." style={{ width: '100%', marginTop: 4 }} />
              </label>

              <div className="alert" style={{ background: '#fef3c7', color: '#92400e', fontSize: '.85rem' }}>
                <strong>Final Confirmation:</strong> Declaring final results will mark matched students as <strong>Selected</strong>, remaining eligible applicants as <strong>Rejected</strong>, send individual emails, and <strong>lock this job</strong>.
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button className="btn ghost" onClick={() => setFinalPreview(null)} disabled={finalConfirming}>← Upload Different File</button>
                <button className="btn" onClick={handleFinalConfirm} disabled={finalConfirming || finalPreview.details.eligible.length === 0}
                  style={{ background: '#7c3aed', color: '#fff' }}>
                  {finalConfirming ? 'Declaring & Sending Emails…' : `🏆 Declare Final Results (${finalPreview.details.eligible.length} Selected)`}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
