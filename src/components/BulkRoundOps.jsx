/**
 * BulkRoundOps.jsx
 * Admin component for:
 *   1. Bulk Assign All Applied Students to Round 1
 *   2. Upload Excel to Shortlist / Advance students to the next round
 *
 * Usage: <BulkRoundOps jobId={selectedJobId} jobLabel="Company — Job Title" onDone={reloadFn} />
 */
import { useState, useRef } from 'react';
import api, { errMsg } from '../api';
import { Alert, Modal } from '../components/ui';

// ─── small internal helpers ───────────────────
function SummaryRow({ label, value, highlight }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid #f3f4f6' }}>
      <span style={{ color: 'var(--muted)', fontSize: '.85rem' }}>{label}</span>
      <strong style={{ color: highlight ? 'var(--primary)' : 'inherit' }}>{value}</strong>
    </div>
  );
}

function Tag({ children, color }) {
  const colors = {
    green:  { background: '#dcfce7', color: '#166534' },
    red:    { background: '#fee2e2', color: '#991b1b' },
    yellow: { background: '#fef3c7', color: '#92400e' },
    blue:   { background: '#dbeafe', color: '#1d4ed8' },
    gray:   { background: '#f3f4f6', color: '#4b5563' },
  };
  return (
    <span style={{ ...colors[color || 'gray'], borderRadius: 999, padding: '1px 8px', fontSize: '.75rem', fontWeight: 600 }}>
      {children}
    </span>
  );
}

// ─────────────────────────────────────────────────
export default function BulkRoundOps({ jobId, jobLabel, onDone }) {
  // --- shared state ---
  const [stats, setStats]           = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [notification, setNotif]    = useState({ error: '', success: '' });

  // --- modal visibility ---
  const [showAssign1, setShowAssign1] = useState(false);  // confirm dialog for Round 1
  const [showExcel,   setShowExcel]   = useState(false);  // Excel import modal

  // --- assign-round1 state ---
  const [assign1Loading, setAssign1Loading] = useState(false);

  // --- Excel import state ---
  const fileRef                       = useRef();
  const [excelRound, setExcelRound]   = useState(1);
  const [uploading, setUploading]     = useState(false);
  const [preview,   setPreview]       = useState(null);  // null | preview object from API
  const [confirming, setConfirming]   = useState(false);

  const notify  = (success) => { setNotif({ success, error: '' }); setTimeout(() => setNotif({ success: '', error: '' }), 4000); };
  const notifyE = (error)   => setNotif({ success: '', error });

  // ── Load stats for the selected job ──────────
  const loadStats = async () => {
    if (!jobId) return;
    setStatsLoading(true);
    try {
      const r = await api.get(`/bulk/stats/${jobId}`);
      setStats(r.data);
    } catch (e) {
      notifyE(errMsg(e));
    } finally {
      setStatsLoading(false);
    }
  };

  // ── Open Assign-Round-1 dialog ───────────────
  const openAssign1 = async () => {
    await loadStats();
    setShowAssign1(true);
  };

  // ── Confirm bulk assign to Round 1 ──────────
  const confirmAssign1 = async () => {
    setAssign1Loading(true);
    try {
      const r = await api.post('/bulk/assign-round1', { jobId });
      setShowAssign1(false);
      notify(r.data.message);
      onDone && onDone();
      await loadStats();
    } catch (e) {
      notifyE(errMsg(e));
    } finally {
      setAssign1Loading(false);
    }
  };

  // ── Open Excel import modal ───────────────────
  const openExcel = () => {
    setPreview(null);
    setExcelRound(stats?.maxRound >= 1 ? stats.maxRound : 1);
    setShowExcel(true);
  };

  // ── Upload + preview ─────────────────────────
  const handlePreview = async (e) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return notifyE('Please select a file');

    const fd = new FormData();
    fd.append('file', file);
    fd.append('jobId', jobId);
    fd.append('currentRound', excelRound);

    setUploading(true);
    setPreview(null);
    try {
      const r = await api.post('/bulk/preview-shortlist', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreview(r.data);
    } catch (e) {
      notifyE(errMsg(e));
    } finally {
      setUploading(false);
    }
  };

  // ── Confirm shortlist advancement ─────────────
  const handleConfirm = async () => {
    if (!preview || !preview.details?.eligible?.length) return;
    const applicationIds = preview.details.eligible.map((e) => e.applicationId);

    setConfirming(true);
    try {
      const r = await api.post('/bulk/confirm-shortlist', {
        jobId,
        currentRound: excelRound,
        applicationIds,
      });
      setShowExcel(false);
      setPreview(null);
      notify(r.data.message);
      onDone && onDone();
    } catch (e) {
      notifyE(errMsg(e));
    } finally {
      setConfirming(false);
    }
  };

  if (!jobId) return null;

  return (
    <>
      <Alert error={!showAssign1 && !showExcel && notification.error} success={notification.success} />

      {/* ── Action buttons ── */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <button className="btn" onClick={openAssign1} title="Assign all applied students to Round 1 in bulk">
          ⚡ Assign All to Round 1
        </button>
        <button className="btn ghost" onClick={() => { loadStats(); openExcel(); }} title="Upload Excel file to shortlist students for next round">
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

      {/* ══════════════════════════════════════════════
          MODAL 1: Confirm Assign All to Round 1
      ══════════════════════════════════════════════ */}
      {showAssign1 && (
        <Modal title="Assign All to Round 1" onClose={() => setShowAssign1(false)}>
          <Alert error={notification.error} />
          <p style={{ margin: '0 0 12px', lineHeight: 1.6 }}>
            You are about to bulk-assign <strong>all eligible applied students</strong> for{' '}
            <strong>{jobLabel}</strong> to <strong>Round 1</strong>.
          </p>

          {stats && (
            <div className="card" style={{ margin: '0 0 16px', background: '#f8fafc' }}>
              <SummaryRow label="Total applicants"      value={stats.totalApplicants} />
              <SummaryRow label="Already in Round 1+"   value={stats.assignedToRound1} />
              <SummaryRow
                label="Will be assigned to Round 1"
                value={stats.totalApplicants - stats.assignedToRound1}
                highlight
              />
            </div>
          )}

          <p style={{ margin: '0 0 16px', fontSize: '.85rem', color: 'var(--muted)' }}>
            ⚠ Only students with status <em>Applied</em> or <em>Under Review</em> who are not yet
            assigned to any round will be updated. Existing assignments are preserved.
          </p>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="btn ghost" onClick={() => setShowAssign1(false)} disabled={assign1Loading}>
              Cancel
            </button>
            <button className="btn" onClick={confirmAssign1} disabled={assign1Loading}>
              {assign1Loading ? 'Assigning…' : 'Confirm — Assign All to Round 1'}
            </button>
          </div>
        </Modal>
      )}

      {/* ══════════════════════════════════════════════
          MODAL 2: Excel Import & Preview
      ══════════════════════════════════════════════ */}
      {showExcel && (
        <Modal
          title="Import Shortlisted Students via Excel"
          onClose={() => { setShowExcel(false); setPreview(null); }}
        >
          <Alert error={notification.error} />

          {/* Step 1: Upload form */}
          {!preview && (
            <form onSubmit={handlePreview} className="form" style={{ marginBottom: 0 }}>
              <label>
                Current Round (students in this round will advance to the next)
                <input
                  type="number"
                  min="1"
                  value={excelRound}
                  onChange={(e) => setExcelRound(Number(e.target.value))}
                  required
                />
              </label>

              <label>
                Excel / CSV File (.xlsx, .xls, .csv)
                <input type="file" accept=".xlsx,.xls,.csv" ref={fileRef} required style={{ padding: '6px' }} />
              </label>

              <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 12px', fontSize: '.82rem', color: 'var(--muted)' }}>
                <strong style={{ color: 'var(--text)' }}>File format tip:</strong><br />
                The first column (or any column labelled <em>Roll No / Roll Number / Roll</em>) should
                contain 11-digit student roll numbers. One roll number per row.
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button className="btn ghost" type="button" onClick={() => setShowExcel(false)} disabled={uploading}>
                  Cancel
                </button>
                <button className="btn" type="submit" disabled={uploading}>
                  {uploading ? 'Parsing file…' : '🔍 Preview Matches'}
                </button>
              </div>
            </form>
          )}

          {/* Step 2: Preview */}
          {preview && (
            <div>
              {/* Summary cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px,1fr))', gap: 8, marginBottom: 16 }}>
                {[
                  { label: 'In File',          value: preview.summary.totalInFile,       color: 'blue'   },
                  { label: 'Unique',            value: preview.summary.uniqueInFile,      color: 'blue'   },
                  { label: 'Duplicates',        value: preview.summary.duplicates,        color: 'yellow' },
                  { label: 'Matched in DB',     value: preview.summary.matched,           color: 'green'  },
                  { label: 'Not Found in DB',   value: preview.summary.notFound,          color: 'red'    },
                  { label: 'Did Not Apply',     value: preview.summary.didNotApply,       color: 'yellow' },
                  { label: 'Wrong Round',       value: preview.summary.wrongRound,        color: 'yellow' },
                  { label: 'Already Processed', value: preview.summary.alreadyProcessed,  color: 'gray'   },
                  { label: `→ Advance to Rnd ${preview.meta.nextRound}`, value: preview.summary.eligibleToAdvance, color: 'green' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="card" style={{ margin: 0, textAlign: 'center', padding: '10px 8px' }}>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: color === 'green' ? 'var(--ok)' : color === 'red' ? 'var(--danger)' : color === 'yellow' ? 'var(--warn)' : color === 'blue' ? 'var(--primary)' : 'var(--muted)' }}>{value}</div>
                    <div style={{ fontSize: '.72rem', color: 'var(--muted)', marginTop: 2 }}>{label}</div>
                  </div>
                ))}
              </div>

              {/* Eligible students table */}
              {preview.details.eligible.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 8px', color: 'var(--ok)' }}>
                    ✅ Students eligible to advance to Round {preview.meta.nextRound}
                  </h4>
                  <div className="table-wrap" style={{ maxHeight: 220, overflowY: 'auto', marginBottom: 12 }}>
                    <table>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Roll Number</th>
                          <th>Name</th>
                          <th>Current Round</th>
                          <th>Status</th>
                        </tr>
                      </thead>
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
                    ❌ Roll numbers not found in database ({preview.details.notFound.length})
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                    {preview.details.notFound.map((r) => <Tag key={r} color="red">{r}</Tag>)}
                  </div>
                </>
              )}

              {/* Did not apply */}
              {preview.details.didNotApply.length > 0 && (
                <>
                  <h4 style={{ margin: '0 0 6px', color: 'var(--warn)' }}>
                    ⚠ Found in DB but did not apply for this job ({preview.details.didNotApply.length})
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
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
                  <div className="table-wrap" style={{ maxHeight: 150, overflowY: 'auto', marginBottom: 12 }}>
                    <table>
                      <thead><tr><th>Roll Number</th><th>Name</th><th>Current Round</th></tr></thead>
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

              {/* Duplicates in file */}
              {preview.details.duplicates.length > 0 && (
                <p style={{ fontSize: '.82rem', color: 'var(--muted)', marginBottom: 12 }}>
                  Duplicate entries in file (ignored): {preview.details.duplicates.join(', ')}
                </p>
              )}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
                <button
                  className="btn ghost"
                  onClick={() => setPreview(null)}
                  disabled={confirming}
                >
                  ← Upload Different File
                </button>
                <button
                  className="btn"
                  onClick={handleConfirm}
                  disabled={confirming || preview.details.eligible.length === 0}
                  title={preview.details.eligible.length === 0 ? 'No eligible students to advance' : ''}
                >
                  {confirming
                    ? 'Saving…'
                    : `✅ Confirm & Assign ${preview.details.eligible.length} Student${preview.details.eligible.length !== 1 ? 's' : ''} to Round ${preview.meta.nextRound}`}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
