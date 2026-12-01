import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  LayoutDashboard,
  Megaphone,
  Scale,
  Settings as SettingsIcon,
  ShieldBan,
  Star,
  Users,
} from 'lucide-react';
import { db, formatPKR, formatTimestamp, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  adminCreateAnnouncement,
  adminCreateCategory,
  adminManageJobStatus,
  adminModerateRating,
  adminResolveDispute,
  adminSaveSettings,
  adminSetUserRestriction,
  adminToggleAnnouncement,
  adminToggleCategory,
  adminUpdateReport,
} from '../lib/marketplaceService';
import type {
  Announcement,
  AuditLogEntry,
  JobPosting,
  JobStatus,
  MarketplaceSettings,
  ReportStatus,
  RestrictionStatus,
  ServiceCategory,
  UserPublicProfile,
  UserReport,
  WorkerAssignment,
  WorkerRating,
} from '../types/kaampay';

export type AdminSection =
  | 'overview'
  | 'users'
  | 'jobs'
  | 'categories'
  | 'reports'
  | 'disputes'
  | 'ratings'
  | 'restrictions'
  | 'announcements'
  | 'settings'
  | 'audit';

interface AdminDashboardProps {
  adminUid: string;
  adminEmail?: string | null;
  categories: ServiceCategory[];
}

export function AdminDashboard({ adminUid, adminEmail, categories }: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [users, setUsers] = useState<UserPublicProfile[]>([]);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [assignments, setAssignments] = useState<WorkerAssignment[]>([]);
  const [reports, setReports] = useState<UserReport[]>([]);
  const [ratings, setRatings] = useState<WorkerRating[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<'All' | 'Employers' | 'Workers'>('All');

  // Restriction form
  const [restrictUid, setRestrictUid] = useState('');
  const [restrictStatus, setRestrictStatus] = useState<RestrictionStatus>('Warned');
  const [restrictReason, setRestrictReason] = useState('');

  // Report notes draft
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});

  // Dispute resolution draft
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});

  // Settings state
  const [settings, setSettings] = useState<Omit<MarketplaceSettings, 'updatedAt'>>({
    defaultCity: 'Lahore, Pakistan',
    maxPhotosPerJob: 4,
    maxWorkersPerJob: 20,
    noShowWarningThreshold: 1,
    directPaymentNotice:
      'Employer and worker agree on payment directly (cash or agreed digital transfer). KaamPay does not collect fees or hold funds.',
  });
  const [settingsSaved, setSettingsSaved] = useState(false);

  useEffect(() => {
    const unsubs = [
      onSnapshot(
        collection(db, 'users'),
        (s) => setUsers(s.docs.map((d) => d.data() as UserPublicProfile)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'users')
      ),
      onSnapshot(
        collection(db, 'jobs'),
        (s) => setJobs(s.docs.map((d) => d.data() as JobPosting)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'jobs')
      ),
      onSnapshot(
        collection(db, 'assignments'),
        (s) => setAssignments(s.docs.map((d) => d.data() as WorkerAssignment)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'assignments')
      ),
      onSnapshot(
        collection(db, 'reports'),
        (s) => setReports(s.docs.map((d) => d.data() as UserReport)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'reports')
      ),
      onSnapshot(
        collection(db, 'ratings'),
        (s) => setRatings(s.docs.map((d) => d.data() as WorkerRating)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'ratings')
      ),
      onSnapshot(
        collection(db, 'announcements'),
        (s) => setAnnouncements(s.docs.map((d) => d.data() as Announcement)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'announcements')
      ),
      onSnapshot(
        query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc')),
        (s) => setAuditLogs(s.docs.map((d) => d.data() as AuditLogEntry)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'auditLogs')
      ),
    ];

    getDoc(doc(db, 'settings', 'marketplace')).then((snap) => {
      if (snap.exists()) {
        const d = snap.data() as MarketplaceSettings;
        setSettings({
          defaultCity: d.defaultCity,
          maxPhotosPerJob: d.maxPhotosPerJob,
          maxWorkersPerJob: d.maxWorkersPerJob,
          noShowWarningThreshold: d.noShowWarningThreshold,
          directPaymentNotice: d.directPaymentNotice,
        });
      }
    });

    return () => unsubs.forEach((u) => u());
  }, []);

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
    { id: 'jobs', label: 'Jobs', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'reports', label: 'Reports', icon: <AlertTriangle className="w-4 h-4" /> },
    { id: 'disputes', label: 'Disputes', icon: <Scale className="w-4 h-4" /> },
    { id: 'ratings', label: 'Rating Moderation', icon: <Star className="w-4 h-4" /> },
    { id: 'restrictions', label: 'Restrictions', icon: <ShieldBan className="w-4 h-4" /> },
    { id: 'announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <SettingsIcon className="w-4 h-4" /> },
    { id: 'audit', label: 'Audit Log', icon: <ClipboardList className="w-4 h-4" /> },
  ];

  const openReportsCount = reports.filter((r) => r.status === 'Open' || r.status === 'Under Investigation').length;
  const openDisputes = assignments.filter((a) => a.status === 'Disputed/Under Review');
  const restrictedUsers = users.filter((u) => u.restrictionStatus !== 'Active');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Admin Left Rail */}
      <aside className="lg:col-span-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-2 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <section className="lg:col-span-9 space-y-5">
        {section === 'overview' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Marketplace Overview</h2>
              <p className="text-xs text-slate-500">Live Lahore marketplace metrics across users, jobs, reports, and disputes.</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Registered Accounts</div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">{users.length}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Total Jobs Posted</div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">{jobs.length}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Worker Assignments</div>
                <div className="font-mono-num text-2xl font-bold text-emerald-700 mt-1">{assignments.length}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Active Categories</div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
                  {categories.filter((c) => c.isActive).length}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Open Reports</div>
                <div className="font-mono-num text-2xl font-bold text-amber-700 mt-1">{openReportsCount}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Active Disputes</div>
                <div className="font-mono-num text-2xl font-bold text-red-700 mt-1">{openDisputes.length}</div>
              </div>
            </div>
          </div>
        )}

        {section === 'users' && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">User Management ({users.length})</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">User</th>
                    <th className="py-3 px-4 font-semibold">Lahore Area</th>
                    <th className="py-3 px-4 font-semibold">Rating / Done</th>
                    <th className="py-3 px-4 font-semibold">Reliability</th>
                    <th className="py-3 px-4 font-semibold">Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">{u.fullName}</td>
                      <td className="py-3 px-4 text-slate-600">{u.locationArea}</td>
                      <td className="py-3 px-4 font-mono-num text-slate-700">
                        {u.ratingCount > 0 ? `${u.ratingAvg.toFixed(1)} ★` : 'New'} · {u.completedJobsCount}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-600">
                        {u.reliabilityStatus} ({u.noShowCount} no-show, {u.cancellationCount} cancel)
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{u.restrictionStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'jobs' && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">Job Management ({jobs.length})</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {jobs.map((j) => (
                <div key={j.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">{j.title}</div>
                    <div className="text-xs text-slate-500">
                      {j.categoryName} · {j.area} · Employer: {j.employerName} ·{' '}
                      <span className="font-mono-num">{j.hiredCount}/{j.workersNeeded} hired</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-semibold text-emerald-700">{j.status}</span>
                    {!['Closed', 'Cancelled', 'Completed'].includes(j.status) && (
                      <button
                        type="button"
                        onClick={() =>
                          adminManageJobStatus({
                            adminUid,
                            adminEmail: adminEmail || undefined,
                            job: j,
                            status: 'Closed' satisfies JobStatus,
                            reason: 'Closed by Admin',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Close Job
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'categories' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Add Service Category</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCatName.trim()) return;
                  await adminCreateCategory({
                    adminUid,
                    adminEmail: adminEmail || undefined,
                    name: newCatName.trim(),
                    description: newCatDesc.trim(),
                    icon: 'Briefcase',
                    sortOrder: categories.length + 1,
                  });
                  setNewCatName('');
                  setNewCatDesc('');
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category name (e.g. Solar Technician)"
                  className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Short description"
                  className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
                >
                  Add Category
                </button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {categories.map((cat) => (
                <div key={cat.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{cat.name}</div>
                    <div className="text-xs text-slate-500">{cat.description || cat.id}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      adminToggleCategory({
                        adminUid,
                        adminEmail: adminEmail || undefined,
                        category: cat,
                        isActive: !cat.isActive,
                      })
                    }
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      cat.isActive
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {cat.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'reports' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Reports Management ({reports.length})</h2>
              <p className="text-xs text-slate-500">
                Reports never auto-suspend users. Review details and document your decision below.
              </p>
            </div>
            {reports.length === 0 ? (
              <p className="text-xs text-slate-500">No reports filed yet.</p>
            ) : (
              <div className="space-y-3">
                {reports.map((r) => (
                  <div key={r.id} className="p-4 border border-slate-200 rounded-xl space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">
                        {r.category} ({r.targetType})
                      </span>
                      <span className="font-semibold text-amber-800">{r.status}</span>
                    </div>
                    <p className="text-sm text-slate-700">{r.description}</p>
                    <p className="text-xs text-slate-500">
                      Reported by {r.reporterName} · {formatTimestamp(r.createdAt)}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <input
                        type="text"
                        value={reportNotes[r.id] ?? r.adminNotes ?? ''}
                        onChange={(e) => setReportNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                        placeholder="Investigation notes..."
                        className="flex-1 min-w-[200px] px-3 py-2 border border-slate-200 rounded-lg text-xs"
                      />
                      {(['Under Investigation', 'Resolved', 'Dismissed'] as ReportStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            adminUpdateReport({
                              adminUid,
                              adminEmail: adminEmail || undefined,
                              report: r,
                              status: st,
                              adminNotes: reportNotes[r.id] ?? r.adminNotes ?? `Marked ${st}`,
                            })
                          }
                          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'disputes' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Dispute Management ({openDisputes.length})</h2>
            {openDisputes.length === 0 ? (
              <p className="text-xs text-slate-500">No disputed assignments under review.</p>
            ) : (
              <div className="space-y-3">
                {openDisputes.map((d) => (
                  <div key={d.id} className="p-4 border border-slate-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">{d.jobTitle}</span>
                      <span className="font-mono-num text-emerald-700">{formatPKR(d.agreedAmount)}</span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Employer: {d.employerName} · Worker: {d.workerName}
                    </p>
                    {d.disputeReason && <p className="text-sm text-slate-800">{d.disputeReason}</p>}
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={disputeNotes[d.id] || ''}
                        onChange={(e) => setDisputeNotes((p) => ({ ...p, [d.id]: e.target.value }))}
                        placeholder="Resolution decision..."
                        className="flex-1 min-w-[200px] px-3 py-2 border border-slate-200 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          adminResolveDispute({
                            adminUid,
                            adminEmail: adminEmail || undefined,
                            assignment: d,
                            resolutionStatus: 'Completed',
                            disputeResolution: disputeNotes[d.id] || 'Resolved as Completed by Admin',
                          })
                        }
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Resolve Completed
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adminResolveDispute({
                            adminUid,
                            adminEmail: adminEmail || undefined,
                            assignment: d,
                            resolutionStatus: 'Cancelled',
                            disputeResolution: disputeNotes[d.id] || 'Resolved as Cancelled by Admin',
                          })
                        }
                        className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Cancel Assignment
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'ratings' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Rating Moderation ({ratings.length})</h2>
            {ratings.length === 0 ? (
              <p className="text-xs text-slate-500">No employer ratings recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {ratings.map((r) => (
                  <div key={r.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {r.employerName} → {r.workerName || r.workerId} ·{' '}
                        <span className="font-mono-num text-amber-700">{r.score}/5 ★</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{r.comment || 'No written review'}</p>
                      <div className="text-[11px] text-slate-400 mt-0.5">Status: {r.moderationStatus}</div>
                    </div>
                    <div className="flex gap-1.5">
                      {(['Visible', 'Hidden', 'Removed'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            adminModerateRating({
                              adminUid,
                              adminEmail: adminEmail || undefined,
                              rating: r,
                              moderationStatus: st,
                              moderationNote: `Moderated to ${st}`,
                            })
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer ${
                            r.moderationStatus === st
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'restrictions' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Apply or Lift User Restriction</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const target = users.find((u) => u.uid === restrictUid);
                  if (!target || !restrictReason.trim()) return;
                  await adminSetUserRestriction({
                    adminUid,
                    adminEmail: adminEmail || undefined,
                    targetUser: target,
                    restrictionStatus: restrictStatus,
                    reason: restrictReason.trim(),
                  });
                  setRestrictReason('');
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <select
                  required
                  value={restrictUid}
                  onChange={(e) => setRestrictUid(e.target.value)}
                  className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                >
                  <option value="">Select user...</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.fullName} ({u.restrictionStatus})
                    </option>
                  ))}
                </select>
                <select
                  value={restrictStatus}
                  onChange={(e) => setRestrictStatus(e.target.value as RestrictionStatus)}
                  className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                >
                  <option value="Active">Active (Clear Restriction)</option>
                  <option value="Warned">Warned</option>
                  <option value="Restricted">Restricted</option>
                  <option value="Suspended">Suspended</option>
                </select>
                <input
                  type="text"
                  required
                  value={restrictReason}
                  onChange={(e) => setRestrictReason(e.target.value)}
                  placeholder="Case reason..."
                  className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-3 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
                >
                  Apply Account Action
                </button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
              <h3 className="text-sm font-bold text-slate-900">Restricted / Warned Accounts ({restrictedUsers.length})</h3>
              {restrictedUsers.length === 0 ? (
                <p className="text-xs text-slate-500">All users are currently in Active standing.</p>
              ) : (
                restrictedUsers.map((u) => (
                  <div key={u.uid} className="p-3 bg-slate-50 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{u.fullName}</span> · {u.restrictionStatus}
                      {u.restrictionReason && <p className="text-slate-600">{u.restrictionReason}</p>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {section === 'announcements' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Publish Announcement</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!annTitle.trim() || !annBody.trim()) return;
                  await adminCreateAnnouncement({
                    adminUid,
                    adminEmail: adminEmail || undefined,
                    title: annTitle.trim(),
                    body: annBody.trim(),
                    audience: annAudience,
                  });
                  setAnnTitle('');
                  setAnnBody('');
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Announcement title"
                    className="sm:col-span-2 px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                  />
                  <select
                    value={annAudience}
                    onChange={(e) => setAnnAudience(e.target.value as 'All' | 'Employers' | 'Workers')}
                    className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                  >
                    <option value="All">All Users</option>
                    <option value="Employers">Employers Only</option>
                    <option value="Workers">Workers Only</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Announcement message for Lahore users..."
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
                >
                  Publish Announcement
                </button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {announcements.map((a) => (
                <div key={a.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{a.title}</div>
                    <p className="text-xs text-slate-600">{a.body}</p>
                    <span className="text-[11px] text-slate-400">Audience: {a.audience}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      adminToggleAnnouncement({
                        adminUid,
                        adminEmail: adminEmail || undefined,
                        announcement: a,
                        isActive: !a.isActive,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
                  >
                    {a.isActive ? 'Archive' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'settings' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Marketplace Settings</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminSaveSettings({
                  adminUid,
                  adminEmail: adminEmail || undefined,
                  settings,
                });
                setSettingsSaved(true);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Default Launch Market</label>
                  <input
                    type="text"
                    value={settings.defaultCity}
                    onChange={(e) => setSettings((s) => ({ ...s, defaultCity: e.target.value }))}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">No-Show Warning Threshold</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={settings.noShowWarningThreshold}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, noShowWarningThreshold: Number(e.target.value) || 1 }))
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Max Photos Per Job</label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={settings.maxPhotosPerJob}
                    onChange={(e) => setSettings((s) => ({ ...s, maxPhotosPerJob: Number(e.target.value) || 4 }))}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Max Workers Per Job</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={settings.maxWorkersPerJob}
                    onChange={(e) => setSettings((s) => ({ ...s, maxWorkersPerJob: Number(e.target.value) || 20 }))}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono-num"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Direct Payment Notice</label>
                <textarea
                  rows={2}
                  value={settings.directPaymentNotice}
                  onChange={(e) => setSettings((s) => ({ ...s, directPaymentNotice: e.target.value }))}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              {settingsSaved && (
                <p className="text-xs text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  Marketplace settings saved.
                </p>
              )}

              <div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        )}

        {section === 'audit' && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">Admin Audit Log ({auditLogs.length})</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No admin actions logged yet.</div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{log.action}</span> · {log.details}
                      <div className="text-slate-400 mt-0.5">
                        Actor: {log.adminEmail || log.adminId} · Target: {log.targetType}/{log.targetId}
                      </div>
                    </div>
                    <span className="font-mono-num text-slate-400">{formatTimestamp(log.createdAt)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
