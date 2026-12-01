import React, { useEffect, useState } from 'react';
import { Flag, MapPin, ShieldAlert, Star, X } from 'lucide-react';
import {
  subscribeWorkerRatings,
  submitEmployerRating,
  submitReport,
  recordCancellation,
  getUserProfile,
} from '../lib/marketplaceService';
import { formatTimestamp } from '../lib/firebase';
import {
  GENERATED_ASSETS,
  type CancellationType,
  type UserPublicProfile,
  type WorkerAssignment,
  type WorkerRating,
} from '../types/kaampay';

export function CancelReasonModal({
  title,
  targetType,
  targetId,
  jobId,
  jobTitle,
  cancelledBy,
  cancelledByRole,
  affectedUserId,
  onClose,
}: {
  title: string;
  targetType: 'job' | 'assignment';
  targetId: string;
  jobId: string;
  jobTitle: string;
  cancelledBy: UserPublicProfile;
  cancelledByRole: 'employer' | 'worker';
  affectedUserId?: string;
  onClose: () => void;
}) {
  const [cancellationType, setCancellationType] = useState<CancellationType>('Regular');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setError('A clear cancellation reason is required.');
      return;
    }
    setSubmitting(true);
    try {
      await recordCancellation({
        targetType,
        targetId,
        jobId,
        jobTitle,
        cancelledBy,
        cancelledByRole,
        affectedUserId,
        cancellationType,
        reason: reason.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record cancellation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600">
          KaamPay requires a recorded reason for every cancellation. Emergency cancellations are tracked separately;
          a first no-show generates an automatic warning.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Cancellation Classification</label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
              {(['Regular', 'Emergency', 'No-Show'] as CancellationType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setCancellationType(type)}
                  className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    cancellationType === type ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Reason (Required)</label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this work or assignment is being cancelled..."
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Keep Active
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Recording...' : 'Confirm Cancellation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ReportModal({
  reporter,
  targetType,
  targetId,
  reportedUserId,
  subjectLabel,
  onClose,
}: {
  reporter: UserPublicProfile;
  targetType: 'user' | 'job' | 'assignment' | 'rating';
  targetId: string;
  reportedUserId?: string;
  subjectLabel: string;
  onClose: () => void;
}) {
  const [category, setCategory] = useState('Misconduct / Unprofessional');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 5) return;
    setSubmitting(true);
    try {
      await submitReport({
        reporter,
        targetType,
        targetId,
        reportedUserId,
        category,
        description: description.trim(),
      });
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-amber-600" />
            <h3 className="text-lg font-bold text-slate-900">Report Issue</h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              Your report regarding <strong>{subjectLabel}</strong> has been submitted for Admin review. Reports are
              always reviewed manually before any account action is taken.
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs text-slate-600">
              Reporting: <span className="font-medium text-slate-900">{subjectLabel}</span>
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Issue Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
              >
                <option value="Misconduct / Unprofessional">Misconduct / Unprofessional</option>
                <option value="No-Show / Abandoned Work">No-Show / Abandoned Work</option>
                <option value="Payment Disagreement">Payment Disagreement</option>
                <option value="Fake or Misleading Listing">Fake or Misleading Listing</option>
                <option value="Safety Concern">Safety Concern</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Details for Admin Review</label>
              <textarea
                required
                minLength={5}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened clearly..."
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function RateWorkerModal({
  assignment,
  employer,
  onClose,
}: {
  assignment: WorkerAssignment;
  employer: UserPublicProfile;
  onClose: () => void;
}) {
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitEmployerRating({
        assignment,
        employer,
        score,
        comment: comment.trim(),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Rate Worker</h3>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600">
          Confirmed completion for <strong>{assignment.workerName}</strong> on &ldquo;{assignment.jobTitle}&rdquo;.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setScore(star)}
                className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label={`Rate ${star} stars`}
              >
                <Star
                  className={`w-7 h-7 ${
                    star <= score ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
            <span className="ml-2 font-mono-num text-sm font-semibold text-slate-700">{score}/5</span>
          </div>

          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share feedback on punctuality, quality of work, and communication..."
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Later
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Submit Rating'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function WorkerProfileModal({
  workerId,
  onClose,
}: {
  workerId: string;
  onClose: () => void;
}) {
  const [worker, setWorker] = useState<UserPublicProfile | null>(null);
  const [ratings, setRatings] = useState<WorkerRating[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getUserProfile(workerId).then((p) => {
      if (active) {
        setWorker(p);
        setLoading(false);
      }
    });
    const unsub = subscribeWorkerRatings(workerId, setRatings);
    return () => {
      active = false;
      unsub();
    };
  }, [workerId]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Worker Profile</h3>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading profile...</p>
        ) : !worker ? (
          <p className="text-sm text-slate-500">Worker profile unavailable.</p>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <img
                src={worker.photoUrl || GENERATED_ASSETS.avatarCraftsman}
                alt={worker.fullName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border border-slate-200"
              />
              <div className="min-w-0">
                <h4 className="text-lg font-bold text-slate-900 truncate">{worker.fullName}</h4>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    {worker.locationArea}, Lahore
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{worker.isAvailable ? 'Available for work' : 'Currently unavailable'}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-700 mt-1 font-mono-num">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {worker.ratingCount > 0 ? worker.ratingAvg.toFixed(1) : 'New'} ({worker.ratingCount})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{worker.completedJobsCount} completed</span>
                  <span aria-hidden="true">·</span>
                  <span>{worker.reliabilityStatus}</span>
                </div>
              </div>
            </div>

            {worker.restrictionStatus !== 'Active' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Account Status: {worker.restrictionStatus}</span>
              </div>
            )}

            <div>
              <h5 className="text-xs font-semibold text-slate-500 mb-2">Skills</h5>
              <p className="text-sm text-slate-800">
                {worker.skills.length > 0 ? worker.skills.join(' · ') : 'General Services'}
              </p>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <h5 className="text-sm font-bold text-slate-900">Employer Ratings &amp; Reviews</h5>
              {ratings.length === 0 ? (
                <p className="text-xs text-slate-500">No completed work ratings yet.</p>
              ) : (
                <div className="space-y-3">
                  {ratings.map((r) => (
                    <div key={r.id} className="pb-3 border-b border-slate-100 last:border-b-0">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">{r.employerName}</span>
                        <span className="font-mono-num text-amber-700 font-semibold">{r.score}/5 ★</span>
                      </div>
                      {r.jobTitle && <p className="text-xs text-slate-500 mt-0.5">{r.jobTitle} · {formatTimestamp(r.createdAt)}</p>}
                      {r.comment && <p className="text-sm text-slate-700 mt-1">{r.comment}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
