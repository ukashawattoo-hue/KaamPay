import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  LayoutGrid,
  List,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Search,
  Star,
} from 'lucide-react';
import {
  subscribeWorkerRatings,
  updateAssignmentLifecycle,
  updateUserProfile,
  workerQuotationAction,
} from '../lib/marketplaceService';
import {
  formatPKR,
  formatTimestamp,
  haversineDistanceKm,
} from '../lib/firebase';
import {
  GENERATED_ASSETS,
  type Announcement,
  type JobPosting,
  type OperatingMode,
  type Quotation,
  type ServiceCategory,
  type UserPrivateContact,
  type UserPublicProfile,
  type WorkerAssignment,
  type WorkerRating,
} from '../types/kaampay';
import { LahoreMapPicker } from './LahoreMapPicker';
import { CancelReasonModal, ReportModal } from './ReportCancelModals';

interface WorkerViewsProps {
  activeTab: string;
  currentUser: UserPublicProfile;
  privateContact: UserPrivateContact | null;
  categories: ServiceCategory[];
  discoveryJobs: JobPosting[];
  myQuotations: Quotation[];
  myAssignments: WorkerAssignment[];
  announcements: Announcement[];
  onSelectJob: (job: JobPosting) => void;
  onOpenChatForAssignment: (assignmentId: string) => void;
  onSwitchMode: (mode: OperatingMode) => void;
  onSignOut: () => void;
}

export function WorkerViews({
  activeTab,
  currentUser,
  privateContact,
  categories,
  discoveryJobs,
  myQuotations,
  myAssignments,
  announcements,
  onSelectJob,
  onOpenChatForAssignment,
  onSwitchMode,
  onSignOut,
}: WorkerViewsProps) {
  // Discovery filters
  const [viewMode, setViewMode] = useState<'card' | 'list' | 'map'>('card');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [locationScope, setLocationScope] = useState<'nearby' | 'lahore'>('lahore');
  const [sortBy, setSortBy] = useState<'newest' | 'nearest'>('newest');
  const [selectedMapJobId, setSelectedMapJobId] = useState<string | null>(null);

  // Quotation revision state
  const [revisingId, setRevisingId] = useState<string | null>(null);
  const [reviseAmount, setReviseAmount] = useState('');
  const [reviseMessage, setReviseMessage] = useState('');

  // Assignment modals
  const [cancelAssignment, setCancelAssignment] = useState<WorkerAssignment | null>(null);
  const [reportAssignment, setReportAssignment] = useState<WorkerAssignment | null>(null);

  // Worker profile state
  const [editName, setEditName] = useState(currentUser.fullName);
  const [editArea, setEditArea] = useState(currentUser.locationArea);
  const [editLat, setEditLat] = useState(currentUser.lat);
  const [editLng, setEditLng] = useState(currentUser.lng);
  const [editSkills, setEditSkills] = useState<string[]>(currentUser.skills);
  const [editPhone, setEditPhone] = useState(privateContact?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [myRatings, setMyRatings] = useState<WorkerRating[]>([]);

  React.useEffect(() => {
    if (activeTab !== 'profile') return;
    const unsub = subscribeWorkerRatings(currentUser.uid, setMyRatings);
    return () => unsub();
  }, [activeTab, currentUser.uid]);

  const visibleAnnouncements = announcements.filter(
    (a) => a.audience === 'All' || a.audience === 'Workers'
  );

  const filteredJobs = useMemo(() => {
    const list = discoveryJobs
      .filter((job) => job.employerId !== currentUser.uid)
      .map((job) => ({
        job,
        distanceKm: haversineDistanceKm(currentUser.lat, currentUser.lng, job.lat, job.lng),
      }))
      .filter(({ job, distanceKm }) => {
        if (categoryFilter !== 'all' && job.categoryId !== categoryFilter) return false;
        if (locationScope === 'nearby' && distanceKm > 10) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            job.title.toLowerCase().includes(q) ||
            job.description.toLowerCase().includes(q) ||
            job.area.toLowerCase().includes(q) ||
            job.categoryName.toLowerCase().includes(q)
          );
        }
        return true;
      });

    list.sort((a, b) => {
      if (sortBy === 'nearest') {
        return a.distanceKm - b.distanceKm;
      }
      const aTime = (a.job.createdAt as { seconds?: number })?.seconds || 0;
      const bTime = (b.job.createdAt as { seconds?: number })?.seconds || 0;
      return bTime - aTime;
    });

    return list;
  }, [discoveryJobs, currentUser, categoryFilter, locationScope, searchQuery, sortBy]);

  const toggleAvailability = async () => {
    await updateUserProfile(currentUser.uid, { isAvailable: !currentUser.isAvailable });
  };

  const handleSaveWorkerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setSavedNotice(null);
    try {
      await updateUserProfile(currentUser.uid, {
        fullName: editName,
        locationArea: editArea,
        lat: editLat,
        lng: editLng,
        skills: editSkills,
        phone: editPhone,
      });
      setSavedNotice('Worker profile updated.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (activeTab === 'quotations') {
    const sorted = [...myQuotations].sort((a, b) => {
      const aTime = (a.createdAt as { seconds?: number })?.seconds || 0;
      const bTime = (b.createdAt as { seconds?: number })?.seconds || 0;
      return bTime - aTime;
    });

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Submitted Quotations ({sorted.length})</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Track status updates, respond to counter-offers or revision requests, or withdraw quotations.
          </p>
        </div>

        {sorted.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
            You have not submitted any quotations yet. Explore open jobs in Lahore to submit your first quote.
          </div>
        ) : (
          <div className="space-y-3">
            {sorted.map((q) => (
              <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">Submitted {formatTimestamp(q.createdAt)}</div>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">{q.jobTitle}</h3>
                    <p className="text-sm text-slate-700 mt-1">{q.message}</p>
                    {q.employerNote && (
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
                        Employer note: {q.employerNote}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-lg font-bold text-slate-900">{formatPKR(q.amount)}</div>
                    <div className="text-xs font-semibold text-emerald-700">{q.status}</div>
                    {q.status === 'Counter-offer Received' && q.counterOfferAmount && (
                      <div className="font-mono-num text-xs font-bold text-amber-700 mt-0.5">
                        Counter: {formatPKR(q.counterOfferAmount)}
                      </div>
                    )}
                  </div>
                </div>

                {q.status === 'Counter-offer Received' && q.counterOfferAmount && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() =>
                        workerQuotationAction({
                          quotation: q,
                          worker: currentUser,
                          action: 'accept_counter',
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                    >
                      Accept Counter-Offer ({formatPKR(q.counterOfferAmount)})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        workerQuotationAction({
                          quotation: q,
                          worker: currentUser,
                          action: 'withdraw',
                        })
                      }
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      Withdraw
                    </button>
                  </div>
                )}

                {(q.status === 'Submitted' || q.status === 'Revision Requested') && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setRevisingId(q.id);
                        setReviseAmount(String(q.amount));
                        setReviseMessage(q.message);
                      }}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Revise Quotation
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        workerQuotationAction({
                          quotation: q,
                          worker: currentUser,
                          action: 'withdraw',
                        })
                      }
                      className="px-3.5 py-2 rounded-xl border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Withdraw
                    </button>
                  </div>
                )}

                {revisingId === q.id && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap gap-2">
                    <input
                      type="number"
                      min={1}
                      value={reviseAmount}
                      onChange={(e) => setReviseAmount(e.target.value)}
                      className="w-32 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono-num"
                    />
                    <input
                      type="text"
                      value={reviseMessage}
                      onChange={(e) => setReviseMessage(e.target.value)}
                      className="flex-1 min-w-[180px] px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await workerQuotationAction({
                          quotation: q,
                          worker: currentUser,
                          action: 'revise',
                          newAmount: Number(reviseAmount),
                          newMessage: reviseMessage,
                        });
                        setRevisingId(null);
                      }}
                      className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Save Revision
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'work') {
    const sorted = [...myAssignments].sort((a, b) => {
      const aTime = (a.createdAt as { seconds?: number })?.seconds || 0;
      const bTime = (b.createdAt as { seconds?: number })?.seconds || 0;
      return bTime - aTime;
    });

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Hired Work ({sorted.length})</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Manage your individual assignments, update progress, request completion confirmation, and chat with employers.
          </p>
        </div>

        {sorted.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
            No hired assignments yet. Submit quotations on open jobs to get hired directly by employers.
          </div>
        ) : (
          <div className="space-y-3">
            {sorted.map((asgn) => (
              <div key={asgn.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      Employer: <strong>{asgn.employerName}</strong> · {asgn.area || 'Lahore'} · {asgn.timing || 'Scheduled'}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">{asgn.jobTitle}</h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-base font-bold text-emerald-700">
                      {formatPKR(asgn.agreedAmount)}
                    </div>
                    <div className="text-xs font-semibold text-slate-700">{asgn.status}</div>
                  </div>
                </div>

                <p className="text-xs text-slate-500">
                  Direct payment arranged directly with employer upon completion.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onOpenChatForAssignment(asgn.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                    Chat with Employer
                  </button>

                  {asgn.status === 'Hired/Accepted' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateAssignmentLifecycle({
                          assignment: asgn,
                          actor: currentUser,
                          nextStatus: 'In Progress',
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                    >
                      Mark In Progress
                    </button>
                  )}

                  {(asgn.status === 'Hired/Accepted' || asgn.status === 'In Progress') && (
                    <button
                      type="button"
                      onClick={() =>
                        updateAssignmentLifecycle({
                          assignment: asgn,
                          actor: currentUser,
                          nextStatus: 'Completion Requested',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Request Completion Confirmation
                    </button>
                  )}

                  {['Hired/Accepted', 'In Progress', 'Completion Requested'].includes(asgn.status) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCancelAssignment(asgn)}
                        className="px-3.5 py-2 rounded-xl border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        Cancel with Reason
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportAssignment(asgn)}
                        className="px-3.5 py-2 rounded-xl border border-amber-200 text-xs font-medium text-amber-800 hover:bg-amber-50 cursor-pointer"
                      >
                        Report Issue
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {cancelAssignment && (
          <CancelReasonModal
            title={`Cancel "${cancelAssignment.jobTitle}"`}
            targetType="assignment"
            targetId={cancelAssignment.id}
            jobId={cancelAssignment.jobId}
            jobTitle={cancelAssignment.jobTitle}
            cancelledBy={currentUser}
            cancelledByRole="worker"
            affectedUserId={cancelAssignment.employerId}
            onClose={() => setCancelAssignment(null)}
          />
        )}
        {reportAssignment && (
          <ReportModal
            reporter={currentUser}
            targetType="assignment"
            targetId={reportAssignment.id}
            reportedUserId={reportAssignment.employerId}
            subjectLabel={reportAssignment.jobTitle}
            onClose={() => setReportAssignment(null)}
          />
        )}
      </div>
    );
  }

  if (activeTab === 'profile') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div className="flex items-center gap-4">
              <img
                src={currentUser.photoUrl || GENERATED_ASSETS.avatarCraftsman}
                alt={currentUser.fullName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border border-slate-200"
              />
              <div>
                <h2 className="text-lg font-bold text-slate-900">{currentUser.fullName}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-0.5 font-mono-num">
                  <span className="inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {currentUser.ratingCount > 0 ? currentUser.ratingAvg.toFixed(1) : 'New'} ({currentUser.ratingCount})
                  </span>
                  <span>·</span>
                  <span>{currentUser.completedJobsCount} completed</span>
                  <span>·</span>
                  <span>{currentUser.reliabilityStatus}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleAvailability}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                  currentUser.isAvailable
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {currentUser.isAvailable ? 'Available for Work (Manual)' : 'Unavailable (Manual)'}
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('employer')}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Switch to Employer Mode
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveWorkerProfile} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Private Phone</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Worker Skills</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {categories.map((cat) => {
                  const active = editSkills.includes(cat.name);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setEditSkills((prev) =>
                          prev.includes(cat.name) ? prev.filter((s) => s !== cat.name) : [...prev, cat.name]
                        )
                      }
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                        active
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-medium'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <span className="truncate pr-1">{cat.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Base Location in Lahore</label>
              <LahoreMapPicker
                mode="picker"
                lat={editLat}
                lng={editLng}
                areaName={editArea}
                heightClass="h-48"
                onSelectLocation={(newLat, newLng, newArea) => {
                  setEditLat(newLat);
                  setEditLng(newLng);
                  if (newArea) setEditArea(newArea);
                }}
              />
            </div>

            {savedNotice && <p className="text-xs text-emerald-700 font-medium">{savedNotice}</p>}

            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save Worker Profile'}
            </button>
          </form>
        </div>

        {/* Ratings Received */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="text-base font-bold text-slate-900">Employer Ratings ({myRatings.length})</h3>
          {myRatings.length === 0 ? (
            <p className="text-xs text-slate-500">Completed jobs rated by employers will appear here.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {myRatings.map((r) => (
                <div key={r.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{r.employerName}</span>
                    <span className="font-mono-num text-amber-700 font-bold">{r.score}/5 ★</span>
                  </div>
                  {r.jobTitle && <p className="text-xs text-slate-500">{r.jobTitle}</p>}
                  {r.comment && <p className="text-sm text-slate-700 mt-1">{r.comment}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Default: Worker Job Discovery / Marketplace
  return (
    <div className="space-y-5">
      {visibleAnnouncements.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-1">
          <div className="text-xs font-bold text-emerald-900">{visibleAnnouncements[0].title}</div>
          <p className="text-xs text-emerald-800">{visibleAnnouncements[0].body}</p>
        </div>
      )}

      {/* Availability & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Discover Jobs in Lahore</h2>
            <p className="text-xs text-slate-500">
              Open jobs ready for your quotation · Base: {currentUser.locationArea}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleAvailability}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              currentUser.isAvailable
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {currentUser.isAvailable ? 'Available for Work' : 'Set Available'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search jobs, skills, or Lahore area..."
              className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              value={locationScope}
              onChange={(e) => setLocationScope(e.target.value as 'nearby' | 'lahore')}
              aria-label="Filter by location scope"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
            >
              <option value="lahore">All Lahore</option>
              <option value="nearby">Nearby (≤ 10 km)</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'nearest')}
              aria-label="Sort jobs"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
            >
              <option value="newest">Sort: Newest</option>
              <option value="nearest">Sort: Nearest</option>
            </select>
          </div>
        </div>

        {/* View Toggle (Card / List / Map) */}
        <div className="flex items-center justify-between pt-1">
          <span className="font-mono-num text-xs text-slate-500">
            {filteredJobs.length} job{filteredJobs.length === 1 ? '' : 's'} available
          </span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                viewMode === 'card' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                viewMode === 'map' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Map
            </button>
          </div>
        </div>
      </div>

      {/* Results */}
      {viewMode === 'map' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <LahoreMapPicker
            mode="discovery"
            jobs={filteredJobs.map((item) => item.job)}
            centerLat={currentUser.lat}
            centerLng={currentUser.lng}
            selectedJobId={selectedMapJobId}
            heightClass="h-96"
            onSelectJob={(job) => {
              setSelectedMapJobId(job.id);
              onSelectJob(job);
            }}
          />
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
          No open jobs match your current filters. Try switching to All Lahore or clearing search.
        </div>
      ) : viewMode === 'card' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredJobs.map(({ job, distanceKm }) => {
            const existingQuote = myQuotations.find((q) => q.jobId === job.id);
            return (
              <div
                key={job.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {job.photos && job.photos.length > 0 && (
                    <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                      <img
                        src={job.photos[0]}
                        alt={job.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-emerald-700 truncate">{job.categoryName}</span>
                      <span className="font-mono-num shrink-0">{formatTimestamp(job.createdAt)}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 line-clamp-1">{job.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{job.description}</p>
                    <div className="text-xs text-slate-500 space-y-1 pt-1">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">
                          {job.area} · <span className="font-mono-num">{distanceKm} km away</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{job.timing} · {job.duration}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/50">
                  <span className="text-xs font-medium text-slate-700">
                    {existingQuote ? `Quoted: ${existingQuote.status}` : job.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectJob(job)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {existingQuote ? 'View Quote' : 'Submit Quotation'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filteredJobs.map(({ job, distanceKm }) => {
            const existingQuote = myQuotations.find((q) => q.jobId === job.id);
            return (
              <div
                key={job.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  {job.photos && job.photos.length > 0 && (
                    <img
                      src={job.photos[0]}
                      alt={job.title}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs text-slate-500">
                      <span className="font-semibold text-emerald-700">{job.categoryName}</span> · {job.area} (
                      <span className="font-mono-num">{distanceKm} km</span>) · {formatTimestamp(job.createdAt)}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">{job.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-1">{job.description}</p>
                    <div className="text-xs text-slate-500">
                      {job.timing} · {job.duration} · {existingQuote ? `Your quote: ${existingQuote.status}` : `${job.quotationCount} quotes`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectJob(job)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {existingQuote ? 'View Quote' : 'Open & Quote'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
