import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ImagePlus,
  LogOut,
  MapPin,
  MessageSquare,
  PlusCircle,
  Search,
  Star,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  createJobPosting,
  employerQuotationAction,
  updateAssignmentLifecycle,
  updateUserProfile,
} from '../lib/marketplaceService';
import {
  compressImageToDataUrl,
  formatPKR,
  formatTimestamp,
  haversineDistanceKm,
} from '../lib/firebase';
import {
  GENERATED_ASSETS,
  LAHORE_AREAS,
  type Announcement,
  type JobPosting,
  type OperatingMode,
  type Quotation,
  type ServiceCategory,
  type UserPrivateContact,
  type UserPublicProfile,
  type WorkerAssignment,
} from '../types/kaampay';
import { LahoreMapPicker } from './LahoreMapPicker';
import {
  CancelReasonModal,
  RateWorkerModal,
  WorkerProfileModal,
} from './ReportCancelModals';

interface EmployerViewsProps {
  activeTab: string;
  onChangeTab: (tab: string) => void;
  currentUser: UserPublicProfile;
  privateContact: UserPrivateContact | null;
  categories: ServiceCategory[];
  availableWorkers: UserPublicProfile[];
  myJobs: JobPosting[];
  quotations: Quotation[];
  assignments: WorkerAssignment[];
  announcements: Announcement[];
  onSelectJob: (job: JobPosting) => void;
  onOpenChatForAssignment: (assignmentId: string) => void;
  onSwitchMode: (mode: OperatingMode) => void;
  onSignOut: () => void;
}

export function EmployerViews({
  activeTab,
  onChangeTab,
  currentUser,
  privateContact,
  categories,
  availableWorkers,
  myJobs,
  quotations,
  assignments,
  announcements,
  onSelectJob,
  onOpenChatForAssignment,
  onSwitchMode,
  onSignOut,
}: EmployerViewsProps) {
  // Worker discovery filters
  const [workerSearch, setWorkerSearch] = useState('');
  const [workerSkillFilter, setWorkerSkillFilter] = useState('all');
  const [inspectWorkerId, setInspectWorkerId] = useState<string | null>(null);

  // Post a Job state
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'plumbing');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState('2-3 hours');
  const [timing, setTiming] = useState('Today, 4:00 PM');
  const [area, setArea] = useState(currentUser.locationArea || LAHORE_AREAS[0].name);
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(currentUser.lat || LAHORE_AREAS[0].lat);
  const [lng, setLng] = useState(currentUser.lng || LAHORE_AREAS[0].lng);
  const [workersNeeded, setWorkersNeeded] = useState(1);
  const [photos, setPhotos] = useState<string[]>([]);
  const [postingJob, setPostingJob] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [postSuccess, setPostSuccess] = useState<string | null>(null);

  // Quotation action helpers
  const [counterQuoteId, setCounterQuoteId] = useState<string | null>(null);
  const [counterAmount, setCounterAmount] = useState('');
  const [counterNote, setCounterNote] = useState('');
  const [ratingAsgn, setRatingAsgn] = useState<WorkerAssignment | null>(null);
  const [cancelAsgn, setCancelAsgn] = useState<WorkerAssignment | null>(null);

  // Profile editing state
  const [editName, setEditName] = useState(currentUser.fullName);
  const [editArea, setEditArea] = useState(currentUser.locationArea);
  const [editLat, setEditLat] = useState(currentUser.lat);
  const [editLng, setEditLng] = useState(currentUser.lng);
  const [editPhone, setEditPhone] = useState(privateContact?.phone || '');
  const [editAddress, setEditAddress] = useState(privateContact?.address || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  const visibleAnnouncements = announcements.filter(
    (a) => a.audience === 'All' || a.audience === 'Employers'
  );

  const filteredWorkers = useMemo(() => {
    return availableWorkers
      .filter((w) => w.uid !== currentUser.uid)
      .filter((w) => {
        if (workerSkillFilter !== 'all' && !w.skills.includes(workerSkillFilter)) {
          return false;
        }
        if (workerSearch.trim()) {
          const q = workerSearch.toLowerCase();
          return (
            w.fullName.toLowerCase().includes(q) ||
            w.locationArea.toLowerCase().includes(q) ||
            w.skills.some((s) => s.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => {
        const dA = haversineDistanceKm(currentUser.lat, currentUser.lng, a.lat, a.lng);
        const dB = haversineDistanceKm(currentUser.lat, currentUser.lng, b.lat, b.lng);
        return dA - dB;
      });
  }, [availableWorkers, currentUser, workerSearch, workerSkillFilter]);

  const handleJobPhotoAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remaining = 4 - photos.length;
    const picked = files.slice(0, remaining);
    const converted = await Promise.all(picked.map((f) => compressImageToDataUrl(f, 720, 0.7)));
    setPhotos((prev) => [...prev, ...converted].slice(0, 4));
    e.target.value = '';
  };

  const handlePostJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostError(null);
    setPostSuccess(null);
    const cat = categories.find((c) => c.id === categoryId) || categories[0];
    if (!cat) {
      setPostError('Service category is required.');
      return;
    }
    if (title.trim().length < 3 || description.trim().length < 10) {
      setPostError('Please enter a descriptive title and at least 10 characters of job details.');
      return;
    }
    setPostingJob(true);
    try {
      await createJobPosting({
        employer: currentUser,
        title: title.trim(),
        category: cat,
        description: description.trim(),
        photos,
        duration: duration.trim(),
        timing: timing.trim(),
        area,
        address: address.trim() || `${area}, Lahore`,
        lat,
        lng,
        workersNeeded,
      });
      setTitle('');
      setDescription('');
      setAddress('');
      setPhotos([]);
      setWorkersNeeded(1);
      setPostSuccess('Job published! Nearby workers in Lahore can now discover it and submit quotations.');
      onChangeTab('my-jobs');
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Failed to publish job.');
    } finally {
      setPostingJob(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    try {
      await updateUserProfile(currentUser.uid, {
        fullName: editName,
        locationArea: editArea,
        lat: editLat,
        lng: editLng,
        phone: editPhone,
        address: editAddress,
      });
      setProfileSavedMsg('Profile saved.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (activeTab === 'post-job') {
    return (
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Post a Job in Lahore</h2>
          <p className="text-sm text-slate-600 mt-1">
            No fixed price is required. Describe the work and nearby workers will send their own quotations.
          </p>
        </div>

        <form onSubmit={handlePostJob} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Job Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Fix kitchen sink water pipe leak"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Service Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Work Description</label>
            <textarea
              required
              minLength={10}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what needs to be done, tools or materials needed, and site details..."
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Expected Duration</label>
              <input
                type="text"
                required
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. 2-3 hours"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Timing</label>
              <input
                type="text"
                required
                value={timing}
                onChange={(e) => setTiming(e.target.value)}
                placeholder="e.g. Tomorrow 10:00 AM"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Workers Needed</label>
              <input
                type="number"
                min={1}
                max={20}
                value={workersNeeded}
                onChange={(e) => setWorkersNeeded(Number(e.target.value) || 1)}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono-num"
              />
            </div>
          </div>

          {/* Photos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Photos (Optional, up to 4)</label>
              <span className="font-mono-num text-xs text-slate-500">{photos.length}/4</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {photos.map((src, i) => (
                <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200">
                  <img src={src} alt="Job upload" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}
                    className="absolute top-1 right-1 p-1 rounded-full bg-slate-900/70 text-white cursor-pointer"
                    aria-label="Remove photo"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {photos.length < 4 && (
                <label className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 flex flex-col items-center justify-center text-xs text-slate-500 cursor-pointer">
                  <ImagePlus className="w-5 h-5 mb-1 text-emerald-600" />
                  Add
                  <input type="file" accept="image/*" multiple onChange={handleJobPhotoAdd} className="hidden" />
                </label>
              )}
            </div>
          </div>

          {/* Location Map Pin & Written Address */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">
              Job Location (Lahore Map Pin &amp; Written Address)
            </label>
            <LahoreMapPicker
              mode="picker"
              lat={lat}
              lng={lng}
              areaName={area}
              heightClass="h-56"
              onSelectLocation={(newLat, newLng, newArea) => {
                setLat(newLat);
                setLng(newLng);
                if (newArea) setArea(newArea);
              }}
            />
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House / Street / Block / Nearby Landmark (e.g. Street 4, Block K, Gulberg III)"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            Pricing Rule: You do not need to enter a fixed price. Workers will quote their rates, and you pay
            hired workers directly (cash or agreed transfer) with zero commission.
          </div>

          {postError && <p className="text-xs text-red-600">{postError}</p>}
          {postSuccess && <p className="text-xs text-emerald-700">{postSuccess}</p>}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => onChangeTab('discovery')}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={postingJob}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              {postingJob ? 'Publishing...' : 'Publish Job'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (activeTab === 'my-jobs') {
    const sortedJobs = [...myJobs].sort((a, b) => {
      const aTime = (a.createdAt as { seconds?: number })?.seconds || 0;
      const bTime = (b.createdAt as { seconds?: number })?.seconds || 0;
      return bTime - aTime;
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">My Posted Jobs ({sortedJobs.length})</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Compare quotations, hire multiple workers, and manage individual worker assignments.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeTab('post-job')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Post a Job
          </button>
        </div>

        {sortedJobs.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">You have not posted any jobs yet.</p>
            <button
              type="button"
              onClick={() => onChangeTab('post-job')}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
            >
              Post Your First Job
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {sortedJobs.map((job) => {
              const jobAsgns = assignments.filter((a) => a.jobId === job.id);
              const pendingQuotes = quotations.filter(
                (q) => q.jobId === job.id && ['Submitted', 'Revision Requested', 'Counter-offer Received'].includes(q.status)
              ).length;

              return (
                <div key={job.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">
                        {job.categoryName} · {job.area} · {formatTimestamp(job.createdAt)}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-0.5 truncate">{job.title}</h3>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 shrink-0">{job.status}</span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">{job.description}</p>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 font-mono-num">
                    <span>{job.hiredCount}/{job.workersNeeded} hired</span>
                    <span>{job.quotationCount} total quotes ({pendingQuotes} pending)</span>
                  </div>

                  {jobAsgns.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="text-xs font-semibold text-slate-600">Hired Workers</div>
                      {jobAsgns.map((asgn) => (
                        <div key={asgn.id} className="flex items-center justify-between gap-2 text-xs bg-slate-50 p-2.5 rounded-xl">
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900">{asgn.workerName}</span>
                            <span className="text-slate-400 mx-1.5">·</span>
                            <span className="font-mono-num text-emerald-700">{formatPKR(asgn.agreedAmount)}</span>
                            <span className="text-slate-400 mx-1.5">·</span>
                            <span className="text-slate-600">{asgn.status}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {asgn.status === 'Completion Requested' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateAssignmentLifecycle({
                                    assignment: asgn,
                                    actor: currentUser,
                                    nextStatus: 'Completed',
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                            )}
                            {asgn.status === 'Completed' && !asgn.rated && (
                              <button
                                type="button"
                                onClick={() => setRatingAsgn(asgn)}
                                className="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-semibold cursor-pointer"
                              >
                                Rate
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenChatForAssignment(asgn.id)}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 cursor-pointer"
                              title="Open chat"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-xs text-slate-500">{job.timing} · {job.duration}</span>
                    <button
                      type="button"
                      onClick={() => onSelectJob(job)}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                    >
                      Manage &amp; Review Quotes
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {ratingAsgn && (
          <RateWorkerModal assignment={ratingAsgn} employer={currentUser} onClose={() => setRatingAsgn(null)} />
        )}
        {cancelAsgn && (
          <CancelReasonModal
            title={`Cancel assignment for ${cancelAsgn.workerName}`}
            targetType="assignment"
            targetId={cancelAsgn.id}
            jobId={cancelAsgn.jobId}
            jobTitle={cancelAsgn.jobTitle}
            cancelledBy={currentUser}
            cancelledByRole="employer"
            affectedUserId={cancelAsgn.workerId}
            onClose={() => setCancelAsgn(null)}
          />
        )}
      </div>
    );
  }

  if (activeTab === 'quotations') {
    const sortedQuotes = [...quotations].sort((a, b) => {
      const aTime = (a.createdAt as { seconds?: number })?.seconds || 0;
      const bTime = (b.createdAt as { seconds?: number })?.seconds || 0;
      return bTime - aTime;
    });

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Incoming Quotations ({sortedQuotes.length})</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Review each worker independently. Hiring one worker never automatically rejects others.
          </p>
        </div>

        {sortedQuotes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
            No quotations received yet. Post a job to start receiving worker quotes across Lahore.
          </div>
        ) : (
          <div className="space-y-3">
            {sortedQuotes.map((q) => {
              const parentJob = myJobs.find((j) => j.id === q.jobId);
              return (
                <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">
                        For <strong>{q.jobTitle}</strong> · {formatTimestamp(q.createdAt)}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => setInspectWorkerId(q.workerId)}
                          className="text-base font-bold text-slate-900 hover:text-emerald-700 hover:underline cursor-pointer"
                        >
                          {q.workerName}
                        </button>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-600">{q.workerLocation || 'Lahore'}</span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="font-mono-num text-xs font-semibold text-amber-700">
                          {q.workerRating ? `${q.workerRating.toFixed(1)} ★` : 'New worker'}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 mt-1.5">{q.message}</p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-lg font-bold text-slate-900">{formatPKR(q.amount)}</div>
                      <div className="text-xs font-semibold text-emerald-700">{q.status}</div>
                    </div>
                  </div>

                  {parentJob && ['Submitted', 'Revision Requested', 'Counter-offer Received'].includes(q.status) && (
                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() =>
                          employerQuotationAction({
                            quotation: q,
                            job: parentJob,
                            employer: currentUser,
                            action: 'accept',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Accept &amp; Hire
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCounterQuoteId(q.id);
                          setCounterAmount(String(q.amount));
                        }}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Counter-Offer
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          employerQuotationAction({
                            quotation: q,
                            job: parentJob,
                            employer: currentUser,
                            action: 'request_revision',
                            note: 'Please review the job scope and submit a revised quotation.',
                          })
                        }
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Request Revision
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          employerQuotationAction({
                            quotation: q,
                            job: parentJob,
                            employer: currentUser,
                            action: 'reject',
                          })
                        }
                        className="px-3.5 py-2 rounded-xl border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}

                  {parentJob && counterQuoteId === q.id && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap gap-2">
                      <input
                        type="number"
                        min={1}
                        value={counterAmount}
                        onChange={(e) => setCounterAmount(e.target.value)}
                        placeholder="PKR amount"
                        className="w-36 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono-num"
                      />
                      <input
                        type="text"
                        value={counterNote}
                        onChange={(e) => setCounterNote(e.target.value)}
                        placeholder="Optional message..."
                        className="flex-1 min-w-[160px] px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await employerQuotationAction({
                            quotation: q,
                            job: parentJob,
                            employer: currentUser,
                            action: 'counter_offer',
                            counterOfferAmount: Number(counterAmount),
                            note: counterNote,
                          });
                          setCounterQuoteId(null);
                          setCounterNote('');
                        }}
                        className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                      >
                        Send Offer
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {inspectWorkerId && (
          <WorkerProfileModal workerId={inspectWorkerId} onClose={() => setInspectWorkerId(null)} />
        )}
      </div>
    );
  }

  if (activeTab === 'profile') {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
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
                <p className="text-xs text-slate-500">
                  Employer Mode · {currentUser.locationArea}, Lahore
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reliability: {currentUser.reliabilityStatus} · {currentUser.restrictionStatus}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSwitchMode('worker')}
                className="px-4 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
              >
                Switch to Worker Mode
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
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
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Default Lahore Location</label>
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
              <input
                type="text"
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                placeholder="Private street address"
                className="mt-2.5 w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
              />
            </div>

            {profileSavedMsg && <p className="text-xs text-emerald-700 font-medium">{profileSavedMsg}</p>}

            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Default: Employer Job Discovery / Marketplace
  return (
    <div className="space-y-6">
      {visibleAnnouncements.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-1">
          <div className="text-xs font-bold text-emerald-900">{visibleAnnouncements[0].title}</div>
          <p className="text-xs text-emerald-800">{visibleAnnouncements[0].body}</p>
        </div>
      )}

      {/* Quick Action Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Need work done in Lahore?</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Post your job requirements without setting a fixed price and compare quotations from local workers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChangeTab('post-job')}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          Post a Job
        </button>
      </div>

      {/* Employer Quick Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Jobs</div>
          <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
            {myJobs.filter((j) => !['Completed', 'Cancelled', 'Closed'].includes(j.status)).length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Quotes</div>
          <div className="font-mono-num text-2xl font-bold text-emerald-700 mt-1">
            {quotations.filter((q) => ['Submitted', 'Revision Requested', 'Counter-offer Received'].includes(q.status)).length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Hired Workers</div>
          <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
            {assignments.filter((a) => ['Hired/Accepted', 'In Progress', 'Completion Requested'].includes(a.status)).length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Available in Lahore</div>
          <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">{filteredWorkers.length}</div>
        </div>
      </div>

      {/* Browse Available Workers in Lahore */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Available Workers in Lahore</h3>
            <p className="text-xs text-slate-500">Post a job to receive direct quotations from nearby professionals.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
                placeholder="Search skill or area..."
                className="pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs w-48 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
            <select
              value={workerSkillFilter}
              onChange={(e) => setWorkerSkillFilter(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
            >
              <option value="all">All Skills</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredWorkers.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            No matching available workers right now. Post a job and workers across Lahore will send quotations.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredWorkers.map((w) => {
              const dist = haversineDistanceKm(currentUser.lat, currentUser.lng, w.lat, w.lng);
              return (
                <div key={w.uid} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={w.photoUrl || GENERATED_ASSETS.avatarCraftsman}
                      alt={w.fullName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 truncate">{w.fullName}</h4>
                      <div className="text-xs text-slate-500 truncate">
                        {w.locationArea} · <span className="font-mono-num">{dist} km</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {w.skills.length > 0 ? w.skills.join(' · ') : 'General Services'}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="font-mono-num text-slate-700 inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                      {w.ratingCount > 0 ? w.ratingAvg.toFixed(1) : 'New'} ({w.completedJobsCount} done)
                    </span>
                    <button
                      type="button"
                      onClick={() => setInspectWorkerId(w.uid)}
                      className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                    >
                      View Profile
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {inspectWorkerId && (
        <WorkerProfileModal workerId={inspectWorkerId} onClose={() => setInspectWorkerId(null)} />
      )}
    </div>
  );
}
