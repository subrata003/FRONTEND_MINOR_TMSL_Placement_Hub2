import { useEffect, useState } from 'react';
import api, { errMsg, fmtDate } from '../../api';
import { Alert, Modal } from '../../components/ui';

export default function Interviews() {
  const [items,     setItems]     = useState([]);
  const [error,     setError]     = useState('');
  const [success,   setSuccess]   = useState('');
  const [cancelModal, setCancelModal] = useState(null); // interview object
  const [reason,    setReason]    = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [filterStatus, setFilterStatus] = useState(''); // '' | 'Scheduled' | 'Cancelled'

  const load = () => api.get('/interviews').then((r) => setItems(r.data));
  useEffect(() => { load(); }, []);

  const flash  = (msg) => { setSuccess(msg); setError('');  setTimeout(() => setSuccess(''), 4000); };
  const flashE = (msg) => { setError(msg);   setSuccess(''); };

  const openCancel = (i) => { setCancelModal(i); setReason(''); setError(''); };

  const confirmCancel = async () => {
    if (!reason.trim()) return flashE('Please provide a cancellation reason.');
    setCancelling(true);
    try {
      const r = await api.patch(`/interviews/${cancelModal._id}/cancel`, { reason });
      setCancelModal(null);
      flash(r.data.message || 'Interview cancelled and students notified.');
      load();
    } catch (e) { flashE(errMsg(e)); }
    finally     { setCancelling(false); }
  };

  const shown = filterStatus
    ? items.filter((i) => (i.status || 'Scheduled') === filterStatus)
    : items;

  return (
    <>
      <h1>Interview Schedule</h1>
      <Alert error={!cancelModal && error} success={success} />
      <p className="muted">Schedule new rounds from the Applications page (shortlisted candidates only).</p>

      {/* Filter bar */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        {[['', 'All'], ['Scheduled', 'Scheduled'], ['Cancelled', 'Cancelled']].map(([v, label]) => (
          <button key={v} className={`btn ${filterStatus === v ? '' : 'ghost'} sm`} onClick={() => setFilterStatus(v)}>{label}</button>
        ))}
        <span className="muted" style={{ alignSelf: 'center', fontSize: '.82rem' }}>
          {items.filter((i) => (i.status || 'Scheduled') === 'Scheduled').length} scheduled ·{' '}
          {items.filter((i) => i.status === 'Cancelled').length} cancelled
        </span>
      </div>

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th><th>Time</th><th>Student</th><th>Company / Role</th>
              <th>Round</th><th>Mode</th><th>Venue / Link</th><th>Status</th><th />
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => {
              const isCancelled = i.status === 'Cancelled';
              return (
                <tr key={i._id} style={isCancelled ? { opacity: 0.6 } : {}}>
                  <td>{fmtDate(i.date)}</td>
                  <td>{i.time}</td>
                  <td>
                    {i.student?.name}
                    <div className="muted small">{i.student?.rollNumber || i.student?.rollNo}</div>
                  </td>
                  <td>{i.job?.company?.name}<div className="muted small">{i.job?.title}</div></td>
                  <td>#{i.roundNumber} {i.roundName}</td>
                  <td>{i.mode}</td>
                  <td>
                    {i.mode === 'Online' && i.meetingLink
                      ? <a href={i.meetingLink} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>{i.meetingLink}</a>
                      : (i.venue || '—')}
                  </td>
                  <td>
                    <span className={`status ${isCancelled ? 'cancelled' : 'interview-scheduled'}`}>
                      {isCancelled ? 'Cancelled' : 'Scheduled'}
                    </span>
                    {isCancelled && i.cancellationReason && (
                      <div className="muted small" style={{ marginTop: 2 }}>{i.cancellationReason}</div>
                    )}
                  </td>
                  <td>
                    {!isCancelled && (
                      <button className="btn danger sm" onClick={() => openCancel(i)}>Cancel</button>
                    )}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && <tr><td colSpan="9" className="muted">No interviews to show.</td></tr>}
          </tbody>
        </table>
      </div>

      {/* Cancel Modal */}
      {cancelModal && (
        <Modal title={`Cancel Interview — ${cancelModal.student?.name}`} onClose={() => setCancelModal(null)}>
          <Alert error={error} />
          <p style={{ margin: '0 0 10px', lineHeight: 1.6, fontSize: '.9rem' }}>
            You are about to cancel the <strong>Round {cancelModal.roundNumber} — {cancelModal.roundName}</strong> interview
            scheduled on <strong>{fmtDate(cancelModal.date)}</strong> at <strong>{cancelModal.time}</strong>.
          </p>
          <p className="muted small" style={{ marginBottom: 14 }}>
            The student's application will revert to <em>Shortlisted</em> and they will receive a cancellation email.
          </p>
          <label style={{ display: 'block', marginBottom: 14 }}>
            Reason for cancellation *
            <textarea
              rows="3"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Interview rescheduled, venue changed, etc."
              style={{ width: '100%', marginTop: 6 }}
            />
          </label>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="btn ghost" onClick={() => setCancelModal(null)} disabled={cancelling}>Keep</button>
            <button className="btn danger" onClick={confirmCancel} disabled={cancelling}>
              {cancelling ? 'Cancelling…' : '✕ Confirm Cancellation'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
