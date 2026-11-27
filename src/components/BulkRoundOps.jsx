/**
 * BulkRoundOps.jsx
 *
 * Three features in one component:
 *   1. Bulk Assign All Applied Students to Round 1
 *   2. Upload Excel → Preview → Confirm shortlist advancement
 *   3. (after step 2) Schedule Interview for the advanced students
 *      with dynamic Online / Offline mode fields + bulk email notification
 */
import { useState, useRef } from 'react';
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

function StepBar({ step }) {
  const steps = ['Upload & Preview', 'Confirm Shortlist', 'Schedule Interview'];
  return (
    <div style={{ display: 'flex', gap: 0, marginBottom: 20 }}>
      {steps.map((s, i) => {
        const done    = i + 1 < step;
        const active  = i + 1 === step;
        return (
          <div key={s} style={{ flex: 1, textAlign: 'center', position: 'relative' }}>
            {/* connector line */}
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
            {/* circle */}
            <div style={{
              width: 28, height: 28, borderRadius: '50%', margin: '0 auto 4px',
              background: done ? '#4f46e5' : active ? '#4f46e5' : '#e5e7eb',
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

// ─────────────────────────────────────────────────────────────────────────────
export default function BulkRoundOps({ jobId, jobLabel, onDone }) {
  // ── Shared ──
  const [stats,        setStats]        = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [notif,        setNotif]        = useState({ error: '', success: '' });

  // ── Modals ──
  const [showAssign1, setShowAssign1] = useState(false);
  const [showExcel,   setShowExcel]   = useState(false);

  // ── Assign-Round-1 ──
  const [assign1Loading, setAssign1Loading] = useState(false);

  // ── Excel import — step 1 & 2 ──
  const fileRef                       = useRef();
  const [excelRound,   setExcelRound] = useState(1);
  const [uploading,    setUploading]  = useState(false);
  const [preview,      setPreview]    = useState(null);
  const [confirming,   setConfirming] = useState(false);

  // ── Interview form — step 3 ──
  // advancedAppIds: IDs returned after confirm, to pass to schedule-interviews
  const [advancedAppIds, setAdvancedAppIds] = useState([]);
  const [nextRoundInfo,  setNextRoundInfo]  = useState(null); // { nextRound, jobTitle, company }
  const [showInterview,  setShowInterview]  = useState(false);
  const defaultInterview = {
    roundName  : '',   // e.g. "Technical Interview – Round 1"
    date       : '',
    time       : '10:00',
    mode       : 'Online',
    meetingLink: '',
    venue      : '',
  };
  const [ivForm,       setIvForm]       = useState(defaultInterview);
  const [scheduling,   setScheduling]   = useState(false);

  // ── Helpers ──
  const flash  = (success) => { setNotif({ success, error: '' }); setTimeout(() => setNotif({ success: '', error: '' }), 5000); };
  const flashE = (error)   => setNotif({ success: '', error });
  const setF   = (k) => (e) => setIvForm((p) => ({ ...p, [k]: e.target.value }));

  // ── Load job stats ──
  const loadStats = async () => {
    if (!jobId) return;
    setStatsLoading(true);
    try { const r = await api.get(`/bulk/stats/${jobId}`); setStats(r.data); }
    catch (e) { flashE(errMsg(e)); }
    finally   { setStatsLoading(false); }
  };

  // ═══════════════════════════════════════════════
  // FEATURE 1: Assign All to Round 1
  // ═══════════════════════════════════════════════
  const openAssign1   = async () => { await loadStats(); setShowAssign1(true); };
  const confirmAssign1 = async () => {
    setAssign1Loading(true);
    try {
      const r = await api.post('/bulk/assign-round1', { jobId });
      setShowAssign1(false);
      flash(r.data.message);
      onDone && onDone();
      await loadStats();
    } catch (e) { flashE(errMsg(e)); }
    finally     { setAssign1Loading(false); }
  };

  // ═══════════════════════════════════════════════
  // FEATURE 2: Excel Import — Step 1: Upload & Preview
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
    } catch (e) { flashE(errMsg(e)); }
    finally     { setUploading(false); }
  };

  // ═══════════════════════════════════════════════
  // FEATURE 2: Excel Import — Step 2: Confirm Shortlist
  // ═══════════════════════════════════════════════
  const handleConfirm = async () => {
    if (!preview?.details?.eligible?.length) return;
    const applicationIds = preview.details.eligible.map((e) => e.applicationId);
    setConfirming(true);
    try {
      const r = await api.post('/bulk/confirm-shortlist', {
        jobId, currentRound: excelRound, applicationIds,
      });
      // Store the advanced IDs and round info for step 3
      setAdvancedAppIds(applicationIds);
      setNextRoundInfo({
        nextRound: preview.meta.nextRound,
        jobTitle : preview.meta.jobTitle,
        company  : preview.meta.company,
      });
      // Pre-fill the round name
      setIvForm({
        ...defaultInterview,
        roundName: `Technical Interview – Round ${preview.meta.nextRound}`,
      });
      setPreview(null);
      setShowInterview(true); // proceed to step 3
      flash(r.data.message);
      onDone && onDone();
    } catch (e) { flashE(errMsg(e)); }
    finally     { setConfirming(false); }
  };

  // ═══════════════════════════════════════════════
  // FEATURE 3: Schedule Interview (Step 3 of Excel flow)
  // ═══════════════════════════════════════════════
  const handleScheduleInterview = async (e) => {
    e.preventDefault();
    if (ivForm.mode === 'Online' && !ivForm.meetingLink.trim()) return flashE('Meeting link is required for Online mode');
    if (ivForm.mode === 'Offline' && !ivForm.venue.trim())       return flashE('Venue is required for Offline mode');

    setScheduling(true);
    try {
      const r = await api.post('/bulk/schedule-interviews', {
        jobId,
        roundNumber  : nextRoundInfo?.nextRound,
        roundName    : ivForm.roundName,
        date         : ivForm.date,
        time         : ivForm.time,
        mode         : ivForm.mode,
        meetingLink  : ivForm.meetingLink,
        venue        : ivForm.venue,
        applicationIds: advancedAppIds,
      });
      setShowExcel(false);
      setShowInterview(false);
      setAdvancedAppIds([]);
      flash(r.data.message);
      onDone && onDone();
    } catch (e) { flashE(errMsg(e)); }
    finally     { setScheduling(false); }
  };

  const skipSchedule = () => {
    setShowExcel(false);
    setShowInterview(false);
    setAdvancedAppIds([]);
  };

  if (!jobId) return null;

  // ── Decide which step of the Excel modal to show ──
  const excelStep = showInterview ? 3 : preview ? 2 : 1;

  return (
    <>
      <Alert error={!showAssign1 && !showExcel && notif.error} success={notif.success} />

      {/* ── Action bar ── */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <button className="btn" onClick={openAssign1} title="Assign all applied students to Round 1 in bulk">
          ⚡ Assign All to Round 1
        </button>
        <button className="btn ghost" onClick={() => { loadStats(); openExcel(); }} title="Upload Excel to shortlist & schedule interviews">
          📥 Import Shortlisted Students
        </button>
        {statsLoading && <span style={{ color: 'var(--muted)', alignSelf: 'center', fontSize: '.85rem' }}>Loading…</span>}
        {stats && !statsLoading && (
          <span style={{ color: 'var(--muted)', alignSelf: 'center', fontSize: '.85rem' }}>
            {stats.totalApplicants} applicant{stats.totalApplicants !== 1 ? 's' : ''} •{' '}
            {stats.assignedToRound1} in Round 1+
            {stats.maxRound > 0 && ` • Current max round: ${stats.maxRound}`}
          </span>
        )}
      </div>

      {/* ══════════════════════════════════════════
          MODAL A: Confirm Assign All to Round 1
      ══════════════════════════════════════════ */}
      {showAssign1 && (
        <Modal title="Assign All to Round 1" onClose={() => setShowAssign1(false)}>
          <Alert error={notif.error} />
          <p style={{ margin: '0 0 12px', lineHeight: 1.6 }}>
            Bulk-assign <strong>all eligible applied students</strong> for <strong>{jobLabel}</strong> to <strong>Round 1</strong>.
          </p>
          {stats && (
            <div className="card" style={{ margin: '0 0 16px', background: '#f8fafc' }}>
              <SummaryRow label="Total applicants"      value={stats.totalApplicants} />
              <SummaryRow label="Already in Round 1+"   value={stats.assignedToRound1} />
              <SummaryRow label="Will be assigned now"  value={stats.totalApplicants - stats.assignedToRound1} highlight />
            </div>
          )}
          <p style={{ margin: '0 0 16px', fontSize: '.85rem', color: 'var(--muted)' }}>
            ⚠ Only <em>Applied</em> / <em>Under Review</em> students not yet in any round will be updated.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="btn ghost" onClick={() => setShowAssign1(false)} disabled={assign1Loading}>Cancel</button>
            <button className="btn" onClick={confirmAssign1} disabled={assign1Loading}>
              {assign1Loading ? 'Assigning…' : '✅ Confirm — Assign All to Round 1'}
            </button>
          </div>
        </Modal>
      )}

      {/* ══════════════════════════════════════════
          MODAL B: Excel Import (3-step)
      ══════════════════════════════════════════ */}
      {showExcel && (
        <Modal
          title={excelStep === 3 ? '📅 Schedule Interview' : '📥 Import Shortlisted Students'}
          onClose={skipSchedule}
        >
          <Alert error={notif.error} />
          <StepBar step={excelStep} />

          {/* ── STEP 1: Upload form ── */}
          {excelStep === 1 && (
            <form onSubmit={handlePreview} className="form" style={{ marginBottom: 0 }}>
              <label>
                Current Round
                <span style={{ color: 'var(--muted)', fontSize: '.8rem', marginLeft: 4 }}>
                  (students in this round will advance to the next)
                </span>
                <input type="number" min="1" value={excelRound}
                  onChange={(e) => setExcelRound(Number(e.target.value))} required />
              </label>
              <label>
                Excel / CSV File
                <input type="file" accept=".xlsx,.xls,.csv" ref={fileRef} required style={{ padding: '6px' }} />
              </label>
              <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 12px', fontSize: '.82rem', color: 'var(--muted)' }}>
                <strong style={{ color: 'var(--text)' }}>File format:</strong> First column (or any column
                labelled <em>Roll No / Roll Number</em>) should contain 11-digit roll numbers, one per row.
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button className="btn ghost" type="button" onClick={skipSchedule} disabled={uploading}>Cancel</button>
                <button className="btn" type="submit" disabled={uploading}>
                  {uploading ? 'Parsing…' : '🔍 Preview Matches'}
                </button>
              </div>
            </form>
          )}

          {/* ── STEP 2: Preview & Confirm ── */}
          {excelStep === 2 && preview && (
            <div>
              {/* Stats grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 8, marginBottom: 16 }}>
                {[
                  { label: 'In File',            value: preview.summary.totalInFile,       color: 'blue'   },
                  { label: 'Unique',              value: preview.summary.uniqueInFile,      color: 'blue'   },
                  { label: 'Duplicates',          value: preview.summary.duplicates,        color: 'yellow' },
                  { label: 'Matched in DB',       value: preview.summary.matched,           color: 'green'  },
                  { label: 'Not Found in DB',     value: preview.summary.notFound,          color: 'red'    },
                  { label: 'Did Not Apply',       value: preview.summary.didNotApply,       color: 'yellow' },
                  { label: 'Wrong Round',         value: preview.summary.wrongRound,        color: 'yellow' },
                  { label: 'Already Processed',   value: preview.summary.alreadyProcessed,  color: 'gray'   },
                  { label: `→ Advance to Rnd ${preview.meta.nextRound}`, value: preview.summary.eligibleToAdvance, color: 'green' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="card" style={{ margin: 0, textAlign: 'center', padding: '10px 8px' }}>
                    <div style={{
                      fontSize: '1.4rem', fontWeight: 700,
                      color: color === 'green' ? 'var(--ok)' : color === 'red' ? 'var(--danger)'
                           : color === 'yellow' ? 'var(--warn)' : color === 'blue' ? 'var(--primary)' : 'var(--muted)',
                    }}>{value}</div>
                    <div style={{ fontSize: '.72rem', color: 'var(--muted)', marginTop: 2 }}>{label}</div>
                  </div>
                ))}
              </div>

              {/* Eligible table */}
              {preview.details.eligible.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 8px', color: 'var(--ok)' }}>
                    ✅ Students who will advance to Round {preview.meta.nextRound}
                  </h4>
                  <div className="table-wrap" style={{ maxHeight: 200, overflowY: 'auto', marginBottom: 12 }}>
                    <table>
                      <thead><tr><th>#</th><th>Roll Number</th><th>Name</th><th>Round</th><th>Status</th></tr></thead>
                      <tbody>
                        {preview.details.eligible.map((s, i) => (
                          <tr key={s.applicationId}>
                            <td>{i + 1}</td>
                            <td><code>{s.rollNumber}</code></td>
                            <td>{s.name}</td>
                            <td style={{ textAlign: 'center' }}>{s.currentRound}</td>
                            <td><Tag color="blue">{s.status}</Tag></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* Not found */}
              {preview.details.notFound.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 6px', color: 'var(--danger)' }}>
                    ❌ Not found in DB ({preview.details.notFound.length})
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {preview.details.notFound.map((r) => <Tag key={r} color="red">{r}</Tag>)}
                  </div>
                </>
              )}

              {/* Did not apply */}
              {preview.details.didNotApply.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 6px', color: 'var(--warn)' }}>
                    ⚠ Did not apply for this job ({preview.details.didNotApply.length})
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {preview.details.didNotApply.map((s) => (
                      <Tag key={s.rollNumber} color="yellow">{s.rollNumber} ({s.name})</Tag>
                    ))}
                  </div>
                </>
              )}

              {/* Wrong round */}
              {preview.details.wrongRound.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 6px', color: 'var(--warn)' }}>
                    ⚠ Not in Round {preview.meta.currentRound} — skipped ({preview.details.wrongRound.length})
                  </h4>
                  <div className="table-wrap" style={{ maxHeight: 130, overflowY: 'auto', marginBottom: 10 }}>
                    <table>
                      <thead><tr><th>Roll No</th><th>Name</th><th>Current Round</th></tr></thead>
                      <tbody>
                        {preview.details.wrongRound.map((s) => (
                          <tr key={s.rollNumber}>
                            <td><code>{s.rollNumber}</code></td>
                            <td>{s.name}</td>
                            <td style={{ textAlign: 'center' }}><Tag color="yellow">{s.currentRound}</Tag></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {preview.details.duplicates.length > 0 && (
                <p style={{ fontSize: '.82rem', color: 'var(--muted)', marginBottom: 10 }}>
                  Duplicate entries in file (ignored): {preview.details.duplicates.join(', ')}
                </p>
              )}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8, flexWrap: 'wrap' }}>
                <button className="btn ghost" onClick={() => setPreview(null)} disabled={confirming}>
                  ← Upload Different File
                </button>
                <button
                  className="btn"
                  onClick={handleConfirm}
                  disabled={confirming || preview.details.eligible.length === 0}
                  title={preview.details.eligible.length === 0 ? 'No eligible students' : ''}
                >
                  {confirming
                    ? 'Saving…'
                    : `✅ Confirm & Advance ${preview.details.eligible.length} Student${preview.details.eligible.length !== 1 ? 's' : ''} → Round ${preview.meta.nextRound}`}
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 3: Interview Scheduling Form ── */}
          {excelStep === 3 && (
            <div>
              <div className="card" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', marginBottom: 16 }}>
                <p style={{ margin: 0, color: '#166534', fontSize: '.9rem' }}>
                  <strong>✅ {advancedAppIds.length} student{advancedAppIds.length !== 1 ? 's' : ''}</strong> advanced to Round {nextRoundInfo?.nextRound}.
                  Now fill in the interview details to notify them.
                </p>
              </div>

              <form onSubmit={handleScheduleInterview} className="form two" style={{ marginBottom: 0 }}>
                {/* Round Name */}
                <label className="full">
                  Interview Round Name *
                  <input
                    value={ivForm.roundName}
                    onChange={setF('roundName')}
                    placeholder="e.g. Technical Interview – Round 1"
                    required
                  />
                </label>

                {/* Date */}
                <label>
                  Interview Date *
                  <input type="date" value={ivForm.date} onChange={setF('date')} required />
                </label>

                {/* Time */}
                <label>
                  Interview Time *
                  <input type="time" value={ivForm.time} onChange={setF('time')} required />
                </label>

                {/* Mode — pill selector */}
                <label className="full">
                  Interview Mode *
                  <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                    {['Online', 'Offline'].map((m) => (
                      <label key={m} style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '8px 18px', border: `2px solid ${ivForm.mode === m ? 'var(--primary)' : 'var(--border)'}`,
                        borderRadius: 8, cursor: 'pointer', flex: 1, justifyContent: 'center',
                        background: ivForm.mode === m ? '#eef2ff' : '#fff',
                        fontWeight: ivForm.mode === m ? 700 : 400,
                        color: ivForm.mode === m ? 'var(--primary)' : 'var(--text)',
                        transition: 'all .15s',
                      }}>
                        <input
                          type="radio"
                          name="mode"
                          value={m}
                          checked={ivForm.mode === m}
                          onChange={setF('mode')}
                          style={{ display: 'none' }}
                        />
                        {m === 'Online' ? '🌐' : '🏢'} {m}
                      </label>
                    ))}
                  </div>
                </label>

                {/* Dynamic field based on mode */}
                {ivForm.mode === 'Online' && (
                  <label className="full">
                    Meeting Link *
                    <input
                      type="url"
                      value={ivForm.meetingLink}
                      onChange={setF('meetingLink')}
                      placeholder="https://meet.google.com/xxx-xxxx-xxx"
                      required
                    />
                  </label>
                )}
                {ivForm.mode === 'Offline' && (
                  <label className="full">
                    Interview Venue *
                    <input
                      value={ivForm.venue}
                      onChange={setF('venue')}
                      placeholder="e.g. College Seminar Hall, Techno Main Salt Lake"
                      required
                    />
                  </label>
                )}

                {/* Info box */}
                <div className="full" style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 14px', fontSize: '.82rem', color: 'var(--muted)' }}>
                  📧 An interview notification email will be sent to all <strong style={{ color: 'var(--text)' }}>{advancedAppIds.length} student{advancedAppIds.length !== 1 ? 's' : ''}</strong> with the details filled above.
                  {ivForm.mode === 'Online'
                    ? ' Students will be instructed to join 10 minutes early.'
                    : ' Students will be instructed to bring their resume and college ID.'}
                </div>

                <div className="full" style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <button type="button" className="btn ghost" onClick={skipSchedule} disabled={scheduling}>
                    Skip (notify later)
                  </button>
                  <button type="submit" className="btn" disabled={scheduling}>
                    {scheduling
                      ? 'Sending notifications…'
                      : `📅 Schedule & Notify ${advancedAppIds.length} Student${advancedAppIds.length !== 1 ? 's' : ''}`}
                  </button>
                </div>
              </form>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
