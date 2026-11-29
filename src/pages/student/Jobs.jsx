import { useEffect, useState } from 'react';
import api, { errMsg, fmtDate } from '../../api';
import { Alert, StatusBadge } from '../../components/ui';

export default function Jobs() {
  const [jobs, setJobs] = useState([]);
  const [tab, setTab] = useState('all');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = () => api.get('/jobs').then((r) => setJobs(r.data));
  useEffect(() => { load(); }, []);

  const apply = async (job) => {
    try {
      await api.post('/applications', { jobId: job._id });
      setSuccess(`Applied to ${job.title}`); setError(''); load();
    } catch (e) { setError(errMsg(e)); setSuccess(''); }
  };

  // Filter logic: expired jobs go to 'all' but have no apply button; eligible = not expired/closed + eligible
  const shown = jobs.filter((j) => {
    if (tab === 'all') return true;
    if (tab === 'eligible') return j.eligible && !j.isExpired && j.status === 'Open';
    if (tab === 'ineligible') return !j.eligible;
    return true;
  });

  return (
    <>
      <h1>Job Opportunities</h1>
      <Alert error={error} success={success} />
      <div className="row">
        {[['all', 'All'], ['eligible', 'Eligible'], ['ineligible', 'Not eligible']].map(([k, label]) => (
          <button key={k} className={`btn ${tab === k ? '' : 'ghost'}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {shown.map((j) => {
        const e = j.eligibility || {};
        const isExpired = j.isExpired || j.status === 'Expired';
        const isClosed  = j.status === 'Closed';
        const isLocked  = !!j.resultDeclared;
        const canApply  = !j.applicationStatus && j.eligible && !isExpired && !isClosed && !isLocked;

        return (
          <div key={j._id} className="card job">
            <div className="row between">
              <div>
                <h3>{j.title}</h3>
                <div className="muted">{j.company?.name}{j.location ? ` · ${j.location}` : ''} · {j.jobType}{j.package ? ` · ${j.package} LPA` : ''}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {j.applicationStatus
                  ? <StatusBadge status={j.applicationStatus} />
                  : j.eligible
                    ? <span className="status selected">Eligible</span>
                    : <span className="status rejected">Not eligible</span>}
                {isExpired && <span className="status expired">Deadline Expired</span>}
                {isClosed  && !isExpired && <span className="status closed">Closed</span>}
                {isLocked  && <span className="status locked">🔒 Results Declared</span>}
              </div>
            </div>
            {j.description && <p>{j.description}</p>}
            <div className="small muted">
              Criteria: CGPA ≥ {e.minCgpa} · {e.minPercentage}%+ · backlogs ≤ {e.maxBacklogs}
              {e.degrees?.length ? ` · ${e.degrees.join('/')}` : ''}{e.branches?.length ? ` · ${e.branches.join('/')}` : ''}{e.passingYear ? ` · ${e.passingYear} batch` : ''}
            </div>
            {!j.eligible && <div className="small danger-text">{j.reasons?.join(' · ')}</div>}
            <div className="row between">
              <span className={`small ${isExpired ? 'danger-text' : 'muted'}`}>
                Deadline: {fmtDate(j.deadline)}{isExpired ? ' — Application Deadline Expired' : ''}
              </span>
              {isExpired ? (
                <span className="status expired">Application Closed</span>
              ) : (
                <button className="btn" disabled={!canApply} onClick={() => apply(j)}>
                  {j.applicationStatus ? 'Applied' : 'Apply'}
                </button>
              )}
            </div>
          </div>
        );
      })}
      {shown.length === 0 && <p className="muted">No drives to show.</p>}
    </>
  );
}
