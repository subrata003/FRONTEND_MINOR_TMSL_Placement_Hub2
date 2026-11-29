import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { fmtDate } from '../../api';
import { Stat, StatusBadge } from '../../components/ui';

export default function Dashboard() {
  const [s, setS] = useState(null);
  useEffect(() => { api.get('/dashboard/student').then((r) => setS(r.data)); }, []);
  if (!s) return <p className="muted">Loading…</p>;

  const interviews = s.scheduledInterviews || [];

  return (
    <>
      <h1>Student Dashboard</h1>
      {s.placementStatus === 'Placed' && (
        <div className="alert success">🎉 You are placed{s.placedCompany ? ` at ${s.placedCompany}` : ''}. Congratulations!</div>
      )}
      <div className="card">
        <div className="row between"><strong>Profile completion</strong><span>{s.profileCompletion}%</span></div>
        <div className="progress"><div style={{ width: `${s.profileCompletion}%` }} /></div>
        {s.profileCompletion < 100 && <p className="muted small">Complete your <Link to="/student/profile">profile and upload your resume</Link> to apply for jobs.</p>}
      </div>
      <div className="grid">
        <Stat label="Open drives" value={s.openJobs} />
        <Stat label="Eligible for" value={s.eligibleJobs} hint={`${s.notAppliedEligible} not applied yet`} />
        <Stat label="My applications" value={s.applications} />
        <Stat label="Upcoming interviews" value={s.upcomingInterviews} />
      </div>

      {interviews.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <h3 style={{ margin: '0 0 10px' }}>📅 Scheduled Interviews (Round Details)</h3>
          {interviews.map((iv) => (
            <div key={iv._id} className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
              <div className="row between">
                <div>
                  <strong>{iv.job?.company?.name} — {iv.job?.title}</strong>
                  <div className="muted small">Round {iv.roundNumber}: {iv.roundName}</div>
                </div>
                <span className="status interview-scheduled">{iv.status || 'Scheduled'}</span>
              </div>

              <div style={{ marginTop: 8, fontSize: '.9rem' }}>
                <strong>📅 {fmtDate(iv.date)}</strong> at <strong>{iv.time}{iv.endTime ? ` – ${iv.endTime}` : ''}</strong> · <strong>{iv.mode}</strong>
                {iv.mode === 'Online' && iv.meetingPlatform && <span> ({iv.meetingPlatform})</span>}
              </div>

              {iv.whatWillHappen && (
                <div style={{ marginTop: 8, fontSize: '.88rem' }}>
                  <strong>What will happen:</strong> {iv.whatWillHappen}
                </div>
              )}
              {iv.description && (
                <div className="muted small" style={{ marginTop: 4 }}>{iv.description}</div>
              )}
              {iv.topics && (
                <div className="small" style={{ marginTop: 4 }}><strong>Topics:</strong> {iv.topics}</div>
              )}

              {iv.mode === 'Online' ? (
                <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  {(iv.meetingLink || iv.venue) && (
                    <a className="btn sm" href={iv.meetingLink || iv.venue} target="_blank" rel="noreferrer">
                      🔗 Join Meeting
                    </a>
                  )}
                  {iv.meetingInstructions && <span className="muted small">{iv.meetingInstructions}</span>}
                </div>
              ) : (
                <div style={{ marginTop: 8, fontSize: '.88rem', background: '#f8fafc', padding: '8px 10px', borderRadius: 6 }}>
                  <div><strong>🏢 Venue:</strong> {iv.venue}{iv.buildingRoom ? `, ${iv.buildingRoom}` : ''}</div>
                  {iv.completeAddress && <div className="muted small">{iv.completeAddress}</div>}
                  {iv.reportingTime && <div className="small"><strong>⏰ Reporting Time:</strong> {iv.reportingTime}</div>}
                  {iv.venueInstructions && <div className="muted small">{iv.venueInstructions}</div>}
                </div>
              )}

              {iv.additionalInstructions && (
                <div className="muted small" style={{ marginTop: 6 }}>
                  <strong>📝 Instructions:</strong> {iv.additionalInstructions}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {Object.keys(s.byStatus).length > 0 && (
        <div className="card">
          <strong>Application status</strong>
          <div className="row wrap" style={{ marginTop: 8 }}>
            {Object.entries(s.byStatus).map(([k, v]) => <span key={k}><StatusBadge status={k} /> × {v}</span>)}
          </div>
        </div>
      )}
    </>
  );
}
