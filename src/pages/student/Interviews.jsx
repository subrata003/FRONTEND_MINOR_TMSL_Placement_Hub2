import { useEffect, useState } from 'react';
import api, { fmtDate } from '../../api';
import { StatusBadge } from '../../components/ui';

export default function Interviews() {
  const [interviews, setInterviews] = useState([]);
  const [results, setResults] = useState([]);

  useEffect(() => {
    api.get('/interviews/my').then((r) => setInterviews(r.data));
    api.get('/results/my').then((r) => setResults(r.data));
  }, []);

  return (
    <>
      <h1>Interview Details</h1>
      {interviews.length === 0 && <p className="muted">No interviews scheduled yet.</p>}
      {interviews.map((i) => {
        const isCancelled = i.status === 'Cancelled';
        return (
          <div key={i._id} className="card" style={isCancelled ? { opacity: 0.75, borderLeft: '4px solid var(--danger)' } : { borderLeft: '4px solid var(--primary)' }}>
            <div className="row between">
              <h3>{i.job?.company?.name} — {i.job?.title}</h3>
              <div style={{ display: 'flex', gap: 6 }}>
                <span className="status interview-scheduled">Round {i.roundNumber}</span>
                {isCancelled && <span className="status cancelled">Cancelled</span>}
              </div>
            </div>
            <div><strong>{i.roundName}</strong></div>
            {!isCancelled ? (
              <>
                <div className="muted">
                  📅 {fmtDate(i.date)} at {i.time}{i.endTime ? ` – ${i.endTime}` : ''} · {i.mode}
                  {i.mode === 'Online' && i.meetingPlatform ? ` (${i.meetingPlatform})` : ''}
                </div>
                {i.whatWillHappen && <div style={{ marginTop: 6, fontSize: '.9rem' }}><strong>What will happen:</strong> {i.whatWillHappen}</div>}
                {i.description && <div className="muted small" style={{ marginTop: 4 }}>{i.description}</div>}
                {i.topics && <div className="small" style={{ marginTop: 4 }}><strong>Topics:</strong> {i.topics}</div>}
                {i.mode === 'Online' && (i.meetingLink || i.venue) && (
                  <div style={{ marginTop: 8 }}>
                    <a className="btn sm" href={i.meetingLink || i.venue} target="_blank" rel="noreferrer">🔗 Join Meeting</a>
                    {i.meetingInstructions && <span className="muted small" style={{ marginLeft: 10 }}>{i.meetingInstructions}</span>}
                  </div>
                )}
                {i.mode === 'Offline' && i.venue && (
                  <div style={{ marginTop: 6, fontSize: '.9rem' }}>
                    <div>🏢 Venue: {i.venue}{i.buildingRoom ? `, ${i.buildingRoom}` : ''}</div>
                    {i.completeAddress && <div className="muted small">{i.completeAddress}</div>}
                    {i.reportingTime && <div className="small">⏰ Reporting Time: {i.reportingTime}</div>}
                    {i.venueInstructions && <div className="muted small">{i.venueInstructions}</div>}
                  </div>
                )}
                {i.additionalInstructions && (
                  <div className="muted small" style={{ marginTop: 6 }}>📝 {i.additionalInstructions}</div>
                )}
              </>
            ) : (
              <div className="muted" style={{ color: 'var(--danger)' }}>
                ✕ This interview has been cancelled.
                {i.cancellationReason && <span> Reason: {i.cancellationReason}</span>}
              </div>
            )}
          </div>
        );
      })}

      <h1>Placement Results</h1>
      {results.length === 0 && <p className="muted">No results declared yet.</p>}
      {results.map((r) => (
        <div key={r._id} className="card">
          <div className="row between">
            <h3>{r.job?.company?.name} — {r.job?.title}</h3>
            <StatusBadge status={r.status} />
          </div>
          {r.status === 'Selected' && r.package && <div>Package: <strong>{r.package} LPA</strong></div>}
          {r.remarks && <div className="muted">{r.remarks}</div>}
        </div>
      ))}
    </>
  );
}
