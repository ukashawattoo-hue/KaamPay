import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flag,
  MapPin,
  MessageSquare,
  Star,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  employerQuotationAction,
  submitQuotation,
  updateAssignmentLifecycle,
  updateOverallJobStatus,
  workerQuotationAction,
} from '../lib/marketplaceService';
import { formatPKR, formatTimestamp, haversineDistanceKm } from '../lib/firebase';
import type {
  JobPosting,
  JobStatus,
  OperatingMode,
  Quotation,
  UserPublicProfile,
  WorkerAssignment,
} from '../types/kaampay';
import {
  CancelReasonModal,
  RateWorkerModal,
  ReportModal,
  WorkerProfileModal,
} from './ReportCancelModals';

interface JobDetailModalProps {
  job: JobPosting;
  currentUser: UserPublicProfile;
  mode: OperatingMode;
  quotations: Quotation[];
  assignments: WorkerAssignment[];
  onOpenChatForAssignment: (assignmentId: string) => void;
  onClose: () => void;
}

export function JobDetailModal({
  job,
  currentUser,
  mode,
  quotations,
  assignments,
  onOpenChatForAssignment,
  onClose,
}: JobDetailModalProps) {
  const isOwner = job.employerId === currentUser.uid;
  const jobQuotations = quotations.filter((q) => q.jobId === job.id);
  const jobAssignments = assignments.filter((a) => a.jobId === job.id);
  const myQuotation = jobQuotations.find((q) => q.workerId === currentUser.uid);

  // Worker quote submission form
  const [quoteAmount, setQuoteAmount] = useState(myQuotation ? String(myQuotation.amount) : '');
  const [quoteMessage, setQuoteMessage] = useState(myQuotation ? myQuotation.message : '');
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Employer counter-offer / revision state
  const [actionQuoteId, setActionQuoteId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'counter' | 'revision' | null>(null);
  const [counterAmount, setCounterAmount] = useState('');
  const [employerNote, setEmployerNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Sub-modals
  const [inspectWorkerId, setInspectWorkerId] = useState<string | null>(null);
  const [ratingAssignment, setRatingAssignment] = useState<WorkerAssignment | null>(null);
  const [cancelConfig, setCancelConfig] = useState<{
    title: string;
    targetType: 'job' | 'assignment';
    targetId: string;
    affectedUserId?: string;
    role: 'employer' | 'worker';
  } | null>(null);
  const [reportConfig, setReportConfig] = useState<{
    targetType: 'user' | 'job' | 'assignment';
    targetId: string;
    reportedUserId?: string;
    label: string;
  } | null>(null);

  const distKm = haversineDistanceKm(currentUser.lat, currentUser.lng, job.lat, job.lng);

  const handleWorkerSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(quoteAmount);
    if (!num || num <= 0) {
      setQuoteError('Enter a valid quotation amount in PKR.');
      return;
    }
    if (quoteMessage.trim().length < 2) {
      setQuoteError('Include a short message explaining your quotation.');
      return;
    }
    setQuoteError(null);
    setSubmittingQuote(true);
    try {
      if (myQuotation) {
        await workerQuotationAction({
          quotation: myQuotation,
          worker: currentUser,
          action: 'revise',
          newAmount: num,
          newMessage: quoteMessage.trim(),
        });
      } else {
        await submitQuotation({
          job,
          worker: currentUser,
          amount: num,
          message: quoteMessage.trim(),
        });
      }
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : 'Failed to submit quotation.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleEmployerAction = async (
    q: Quotation,
    action: 'accept' | 'reject' | 'request_revision' | 'counter_offer'
  ) => {
    setBusyId(q.id);
    try {
      await employerQuotationAction({
        quotation: q,
        job,
        employer: currentUser,
        action,
        counterOfferAmount: action === 'counter_offer' ? Number(counterAmount) : undefined,
        note: employerNote.trim() || undefined,
      });
      setActionQuoteId(null);
      setActionType(null);
      setCounterAmount('');
      setEmployerNote('');
    } finally {
      setBusyId(null);
    }
  };

  const allAssignmentsDone =
    jobAssignments.length > 0 && jobAssignments.every((a) => a.status === 'Completed');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-emerald-700">{job.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span>{job.status}</span>
              <span aria-hidden="true">·</span>
              <span>Posted {formatTimestamp(job.createdAt)}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{job.title}</h2>
            <p className="text-xs text-slate-600">
              Posted by {job.employerName} · {job.area}, Lahore ({distKm} km away)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Close job details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Key Facts Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs">
          <div>
            <span className="text-slate-500 block">Timing</span>
            <span className="font-semibold text-slate-900 mt-0.5 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              {job.timing}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Expected Duration</span>
            <span className="font-semibold text-slate-900 mt-0.5 block">{job.duration}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Workers Needed</span>
            <span className="font-mono-num font-semibold text-slate-900 mt-0.5 inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-emerald-600" />
              {job.hiredCount} / {job.workersNeeded} hired
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Pricing Model</span>
            <span className="font-semibold text-emerald-700 mt-0.5 block">Open Quotations (Direct Pay)</span>
          </div>
        </div>

        {/* Description & Address */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Work Requirements</h3>
          <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{job.description}</p>
          <div className="flex items-start gap-2 text-xs text-slate-600 pt-1">
            <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              {job.address}, {job.area}, Lahore (Pin: <span className="font-mono-num">{job.lat.toFixed(4)}, {job.lng.toFixed(4)}</span>)
            </span>
          </div>
        </div>

        {/* Job Photos */}
        {job.photos && job.photos.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Attached Photos</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {job.photos.map((photo, idx) => (
                <img
                  key={idx}
                  src={photo}
                  alt={`${job.title} photo ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full aspect-square object-cover rounded-xl border border-slate-200 bg-slate-100"
                />
              ))}
            </div>
          </div>
        )}

        {/* Direct Payment Reminder */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
          Direct Payment: Employer and worker arrange payment directly (cash or agreed digital transfer).
          KaamPay does not collect fees, hold funds, or operate a wallet.
        </div>

        {/* WORKER MODE: Submit / Manage Quotation */}
        {mode === 'worker' && !isOwner && (
          <div className="border-t border-slate-200 pt-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {myQuotation ? `Your Quotation (${myQuotation.status})` : 'Submit Your Quotation'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setReportConfig({
                    targetType: 'job',
                    targetId: job.id,
                    reportedUserId: job.employerId,
                    label: job.title,
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-amber-700 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                Report Job
              </button>
            </div>

            {myQuotation?.status === 'Counter-offer Received' && myQuotation.counterOfferAmount && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-amber-950">
                    Employer Counter-Offer: {formatPKR(myQuotation.counterOfferAmount)}
                  </span>
                </div>
                {myQuotation.employerNote && (
                  <p className="text-xs text-amber-900">{myQuotation.employerNote}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      workerQuotationAction({
                        quotation: myQuotation,
                        worker: currentUser,
                        action: 'accept_counter',
                      })
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                  >
                    Agree to {formatPKR(myQuotation.counterOfferAmount)}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      workerQuotationAction({
                        quotation: myQuotation,
                        worker: currentUser,
                        action: 'withdraw',
                      })
                    }
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Withdraw Quotation
                  </button>
                </div>
              </div>
            )}

            {(!myQuotation ||
              myQuotation.status === 'Submitted' ||
              myQuotation.status === 'Revision Requested') && (
              <form onSubmit={handleWorkerSubmitQuote} className="space-y-3">
                {myQuotation?.status === 'Revision Requested' && myQuotation.employerNote && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Revision requested: {myQuotation.employerNote}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Proposed Amount (PKR)
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={quoteAmount}
                      onChange={(e) => setQuoteAmount(e.target.value)}
                      placeholder="e.g. 2500"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono-num"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Message Explaining Your Quotation
                    </label>
                    <input
                      type="text"
                      required
                      value={quoteMessage}
                      onChange={(e) => setQuoteMessage(e.target.value)}
                      placeholder="Tools included, experience, or availability notes..."
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>
                {quoteError && <p className="text-xs text-red-600">{quoteError}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="submit"
                    disabled={submittingQuote}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                  >
                    {submittingQuote
                      ? 'Submitting...'
                      : myQuotation
                        ? 'Update Quotation'
                        : 'Submit Quotation'}
                  </button>
                  {myQuotation && (
                    <button
                      type="button"
                      onClick={() =>
                        workerQuotationAction({
                          quotation: myQuotation,
                          worker: currentUser,
                          action: 'withdraw',
                        })
                      }
                      className="px-4 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-xl cursor-pointer"
                    >
                      Withdraw Quotation
                    </button>
                  )}
                </div>
              </form>
            )}

            {myQuotation && !['Submitted', 'Revision Requested', 'Counter-offer Received'].includes(myQuotation.status) && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
                Quotation status: <strong>{myQuotation.status}</strong> · {formatPKR(myQuotation.amount)}
              </div>
            )}
          </div>
        )}

        {/* EMPLOYER MODE: Manage Quotations, Hired Assignments & Job Status */}
        {isOwner && (
          <div className="border-t border-slate-200 pt-5 space-y-6">
            {/* Overall Job Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">Employer Job Management</h3>
              <div className="flex flex-wrap items-center gap-2">
                {allAssignmentsDone && job.status !== 'Completed' && (
                  <button
                    type="button"
                    onClick={() => updateOverallJobStatus(job.id, 'Completed' satisfies JobStatus)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                  >
                    Mark Overall Job Completed
                  </button>
                )}
                {!['Completed', 'Cancelled', 'Closed'].includes(job.status) && (
                  <>
                    <button
                      type="button"
                      onClick={() => updateOverallJobStatus(job.id, 'Closed')}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Close Job
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCancelConfig({
                          title: `Cancel "${job.title}"`,
                          targetType: 'job',
                          targetId: job.id,
                          role: 'employer',
                        })
                      }
                      className="px-3.5 py-2 rounded-xl border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Cancel Job
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Individual Worker Assignments */}
            {jobAssignments.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-slate-900">
                  Hired Worker Assignments ({jobAssignments.length})
                </h4>
                <p className="text-xs text-slate-500">
                  Each hired worker has an independent lifecycle. Confirming one worker&apos;s completion does not close others.
                </p>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {jobAssignments.map((asgn) => (
                    <div key={asgn.id} className="p-4 bg-white space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setInspectWorkerId(asgn.workerId)}
                            className="text-sm font-bold text-slate-900 hover:text-emerald-700 underline-offset-2 hover:underline cursor-pointer"
                          >
                            {asgn.workerName}
                          </button>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="font-mono-num text-xs font-semibold text-emerald-700">
                            {formatPKR(asgn.agreedAmount)}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-slate-700">{asgn.status}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenChatForAssignment(asgn.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                          Open Chat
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
                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
                          >
                            Start Work
                          </button>
                        )}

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
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirm Worker Completion
                          </button>
                        )}

                        {asgn.status === 'Completed' && !asgn.rated && (
                          <button
                            type="button"
                            onClick={() => setRatingAssignment(asgn)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5" />
                            Rate Worker
                          </button>
                        )}

                        {asgn.status === 'Completed' && asgn.rated && (
                          <span className="text-xs text-emerald-700 font-medium">Rated</span>
                        )}

                        {['Hired/Accepted', 'In Progress', 'Completion Requested'].includes(asgn.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                updateAssignmentLifecycle({
                                  assignment: asgn,
                                  actor: currentUser,
                                  nextStatus: 'Disputed/Under Review',
                                  disputeReason: 'Employer flagged an assignment dispute for Admin review.',
                                })
                              }
                              className="px-3 py-1.5 rounded-lg border border-amber-200 text-xs text-amber-800 hover:bg-amber-50 cursor-pointer"
                            >
                              Raise Dispute
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCancelConfig({
                                  title: `Cancel assignment for ${asgn.workerName}`,
                                  targetType: 'assignment',
                                  targetId: asgn.id,
                                  affectedUserId: asgn.workerId,
                                  role: 'employer',
                                })
                              }
                              className="px-3 py-1.5 rounded-lg border border-red-200 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              Cancel Worker
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Received Quotations Comparison */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900">
                Received Quotations ({jobQuotations.length})
              </h4>
              {jobQuotations.length === 0 ? (
                <p className="text-xs text-slate-500 p-4 bg-slate-50 rounded-xl border border-slate-200">
                  No worker quotations received yet. Nearby workers in Lahore can discover this job and submit quotations.
                </p>
              ) : (
                <div className="space-y-3">
                  {jobQuotations.map((q) => (
                    <div key={q.id} className="p-4 border border-slate-200 rounded-xl bg-white space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInspectWorkerId(q.workerId)}
                              className="text-sm font-bold text-slate-900 hover:text-emerald-700 hover:underline cursor-pointer"
                            >
                              {q.workerName}
                            </button>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs text-slate-600">{q.workerLocation || 'Lahore'}</span>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="font-mono-num text-xs text-amber-700 font-semibold">
                              {q.workerRating ? `${q.workerRating.toFixed(1)} ★` : 'New'}
                            </span>
                          </div>
                          <p className="text-sm text-slate-700 mt-1">{q.message}</p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-base font-bold text-slate-900">
                            {formatPKR(q.amount)}
                          </div>
                          <div className="text-xs font-medium text-emerald-700">{q.status}</div>
                        </div>
                      </div>

                      {['Submitted', 'Revision Requested', 'Counter-offer Received'].includes(q.status) && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={busyId === q.id}
                            onClick={() => handleEmployerAction(q, 'accept')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Accept &amp; Hire
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionQuoteId(q.id);
                              setActionType('counter');
                              setCounterAmount(String(q.amount));
                            }}
                            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Counter-Offer
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionQuoteId(q.id);
                              setActionType('revision');
                            }}
                            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Request Revision
                          </button>
                          <button
                            type="button"
                            disabled={busyId === q.id}
                            onClick={() => handleEmployerAction(q, 'reject')}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      )}

                      {actionQuoteId === q.id && actionType && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                          {actionType === 'counter' && (
                            <input
                              type="number"
                              min={1}
                              value={counterAmount}
                              onChange={(e) => setCounterAmount(e.target.value)}
                              placeholder="Counter-offer amount in PKR"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono-num"
                            />
                          )}
                          <input
                            type="text"
                            value={employerNote}
                            onChange={(e) => setEmployerNote(e.target.value)}
                            placeholder={
                              actionType === 'counter'
                                ? 'Optional note for worker...'
                                : 'Explain what to revise in the quotation...'
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busyId === q.id}
                              onClick={() =>
                                handleEmployerAction(
                                  q,
                                  actionType === 'counter' ? 'counter_offer' : 'request_revision'
                                )
                              }
                              className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                            >
                              Send
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionQuoteId(null);
                                setActionType(null);
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {inspectWorkerId && (
        <WorkerProfileModal workerId={inspectWorkerId} onClose={() => setInspectWorkerId(null)} />
      )}
      {ratingAssignment && (
        <RateWorkerModal
          assignment={ratingAssignment}
          employer={currentUser}
          onClose={() => setRatingAssignment(null)}
        />
      )}
      {cancelConfig && (
        <CancelReasonModal
          title={cancelConfig.title}
          targetType={cancelConfig.targetType}
          targetId={cancelConfig.targetId}
          jobId={job.id}
          jobTitle={job.title}
          cancelledBy={currentUser}
          cancelledByRole={cancelConfig.role}
          affectedUserId={cancelConfig.affectedUserId}
          onClose={() => setCancelConfig(null)}
        />
      )}
      {reportConfig && (
        <ReportModal
          reporter={currentUser}
          targetType={reportConfig.targetType}
          targetId={reportConfig.targetId}
          reportedUserId={reportConfig.reportedUserId}
          subjectLabel={reportConfig.label}
          onClose={() => setReportConfig(null)}
        />
      )}
    </div>
  );
}
