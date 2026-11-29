import { useEffect, useState } from 'react';
import api from '../../api';
import { Stat } from '../../components/ui';

export default function Dashboard() {
  const [s, setS] = useState(null);
  useEffect(() => { api.get('/dashboard/admin').then((r) => setS(r.data)); }, []);
  if (!s) return <p className="muted">Loading…</p>;

  return (
    <>
      <h1>Admin Dashboard</h1>

      <h3 style={{ margin: '0 0 10px', color: 'var(--muted)', fontWeight: 600, fontSize: '.85rem', textTransform: 'uppercase', letterSpacing: '.05em' }}>Overview</h3>
      <div className="grid">
        <Stat label="Total students"      value={s.students} />
        <Stat label="Companies"           value={s.companies} />
        <Stat label="Jobs posted"         value={s.jobs} hint={`${s.openJobs ?? s.activeJobs ?? 0} active`} />
        <Stat label="Applications"        value={s.applications} />
        <Stat label="Placed students"     value={s.placed} hint={`${s.placementRate}% placement rate`} />
        <Stat label="Upcoming interviews" value={s.upcomingInterviews} />
      </div>

      <h3 style={{ margin: '20px 0 10px', color: 'var(--muted)', fontWeight: 600, fontSize: '.85rem', textTransform: 'uppercase', letterSpacing: '.05em' }}>Job Status Breakdown</h3>
      <div className="grid">
        <Stat label="Active jobs"    value={s.activeJobs  ?? s.openJobs ?? '—'} />
        <Stat label="Expired jobs"   value={s.expiredJobs ?? '—'} />
        <Stat label="Closed jobs"    value={s.closedJobs  ?? '—'} />
        <Stat label="Results declared" value={s.resultsDeclared ?? '—'} />
      </div>

      <h3 style={{ margin: '20px 0 10px', color: 'var(--muted)', fontWeight: 600, fontSize: '.85rem', textTransform: 'uppercase', letterSpacing: '.05em' }}>Round Progress</h3>
      <div className="grid">
        <Stat label="Round 1 shortlisted" value={s.round1Shortlisted ?? '—'} hint="assigned to Round 1+" />
        <Stat label="Round 2 shortlisted" value={s.round2Shortlisted ?? '—'} hint="advanced to Round 2+" />
        <Stat label="Total selected"      value={s.totalSelected ?? s.placed ?? '—'} />
        <Stat label="Total rejected"      value={s.totalRejected ?? '—'} />
      </div>
    </>
  );
}
