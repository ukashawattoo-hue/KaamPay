import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  generateId,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  INITIAL_CATEGORIES,
  type Announcement,
  type AppNotification,
  type AssignmentStatus,
  type AuditLogEntry,
  type CancellationRecord,
  type CancellationType,
  type ChatMessage,
  type ChatThread,
  type JobPosting,
  type JobStatus,
  type MarketplaceSettings,
  type MessageType,
  type NotificationType,
  type OperatingMode,
  type Quotation,
  type QuotationStatus,
  type ReportStatus,
  type RestrictionStatus,
  type ServiceCategory,
  type UserPrivateContact,
  type UserPublicProfile,
  type UserReport,
  type WorkerAssignment,
  type WorkerRating,
} from '../types/kaampay';

function sanitizeStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export async function ensureInitialCategories(): Promise<void> {
  const path = 'categories';
  try {
    const snap = await getDocs(query(collection(db, path), where('isActive', '==', true)));
    if (!snap.empty) return;
    const batch = writeBatch(db);
    for (const cat of INITIAL_CATEGORIES) {
      const ref = doc(db, path, cat.id);
      batch.set(ref, {
        id: cat.id,
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        isActive: true,
        sortOrder: cat.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    // Only ignore if already seeded by another concurrent client
    if (error instanceof Error && error.message.includes('permission')) {
      console.warn('Categories seed skipped or already exists.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getUserProfile(uid: string): Promise<UserPublicProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserPublicProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getUserPrivateContact(uid: string): Promise<UserPrivateContact | null> {
  const path = `users/${uid}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
    return snap.exists() ? (snap.data() as UserPrivateContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkIsAdmin(uid: string, email?: string | null, emailVerified?: boolean): Promise<boolean> {
  if (email === 'thermorod.pk@gmail.com' && emailVerified) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function createUserProfile(input: {
  uid: string;
  fullName: string;
  photoUrl?: string;
  locationArea: string;
  lat: number;
  lng: number;
  skills: string[];
  isAvailable: boolean;
  email?: string;
  phone?: string;
  address?: string;
}): Promise<void> {
  const path = `users/${input.uid}`;
  try {
    const batch = writeBatch(db);
    const pubRef = doc(db, 'users', input.uid);
    const pubPayload: Record<string, unknown> = {
      uid: input.uid,
      fullName: sanitizeStr(input.fullName, 80),
      locationArea: sanitizeStr(input.locationArea, 100),
      lat: Number(input.lat),
      lng: Number(input.lng),
      skills: input.skills.slice(0, 16),
      isAvailable: Boolean(input.isAvailable),
      ratingAvg: 0,
      ratingCount: 0,
      completedJobsCount: 0,
      warningCount: 0,
      noShowCount: 0,
      cancellationCount: 0,
      emergencyCancellationCount: 0,
      reliabilityStatus: 'Good Standing',
      restrictionStatus: 'Active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.photoUrl) {
      pubPayload.photoUrl = input.photoUrl.slice(0, 300000);
    }
    batch.set(pubRef, pubPayload);

    const privRef = doc(db, 'users', input.uid, 'private', 'contact');
    const privPayload: Record<string, unknown> = {
      uid: input.uid,
      updatedAt: serverTimestamp(),
    };
    if (input.email) privPayload.email = sanitizeStr(input.email, 160);
    if (input.phone) privPayload.phone = sanitizeStr(input.phone, 30);
    if (input.address) privPayload.address = sanitizeStr(input.address, 300);
    batch.set(privRef, privPayload);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    fullName?: string;
    photoUrl?: string;
    locationArea?: string;
    lat?: number;
    lng?: number;
    skills?: string[];
    isAvailable?: boolean;
    phone?: string;
    address?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const pubUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.fullName !== undefined) pubUpdates.fullName = sanitizeStr(updates.fullName, 80);
    if (updates.photoUrl !== undefined) pubUpdates.photoUrl = updates.photoUrl.slice(0, 300000);
    if (updates.locationArea !== undefined) pubUpdates.locationArea = sanitizeStr(updates.locationArea, 100);
    if (updates.lat !== undefined) pubUpdates.lat = Number(updates.lat);
    if (updates.lng !== undefined) pubUpdates.lng = Number(updates.lng);
    if (updates.skills !== undefined) pubUpdates.skills = updates.skills.slice(0, 16);
    if (updates.isAvailable !== undefined) pubUpdates.isAvailable = Boolean(updates.isAvailable);

    await updateDoc(doc(db, 'users', uid), pubUpdates);

    if (updates.phone !== undefined || updates.address !== undefined) {
      const privRef = doc(db, 'users', uid, 'private', 'contact');
      const existingPriv = await getDoc(privRef);
      const privPayload: Record<string, unknown> = {
        uid,
        updatedAt: serverTimestamp(),
      };
      if (updates.phone !== undefined) privPayload.phone = sanitizeStr(updates.phone, 30);
      if (updates.address !== undefined) privPayload.address = sanitizeStr(updates.address, 300);
      if (existingPriv.exists()) {
        await updateDoc(privRef, privPayload);
      } else {
        await setDoc(privRef, privPayload);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createNotification(params: {
  recipientId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkTab?: string;
  targetMode?: OperatingMode;
  referenceId?: string;
}): Promise<void> {
  if (params.recipientId === params.senderId) return;
  const id = generateId('notif');
  const path = `notifications/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      recipientId: params.recipientId,
      senderId: params.senderId,
      type: params.type,
      title: sanitizeStr(params.title, 120),
      body: sanitizeStr(params.body, 300),
      isRead: false,
      createdAt: serverTimestamp(),
    };
    if (params.linkTab) payload.linkTab = sanitizeStr(params.linkTab, 60);
    if (params.targetMode) payload.targetMode = params.targetMode;
    if (params.referenceId) payload.referenceId = sanitizeStr(params.referenceId, 128);
    await setDoc(doc(db, 'notifications', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createJobPosting(input: {
  employer: UserPublicProfile;
  title: string;
  category: ServiceCategory;
  description: string;
  photos: string[];
  duration: string;
  timing: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  workersNeeded: number;
}): Promise<string> {
  const id = generateId('job');
  const path = `jobs/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      employerId: input.employer.uid,
      employerName: sanitizeStr(input.employer.fullName, 80),
      title: sanitizeStr(input.title, 120),
      categoryId: input.category.id,
      categoryName: sanitizeStr(input.category.name, 60),
      description: sanitizeStr(input.description, 2000),
      photos: input.photos.slice(0, 4).map((p) => p.slice(0, 300000)),
      duration: sanitizeStr(input.duration, 80),
      timing: sanitizeStr(input.timing, 100),
      area: sanitizeStr(input.area, 100),
      address: sanitizeStr(input.address, 300),
      lat: Number(input.lat),
      lng: Number(input.lng),
      workersNeeded: Math.max(1, Math.min(50, Math.round(input.workersNeeded))),
      hiredCount: 0,
      quotationCount: 0,
      status: 'Open' satisfies JobStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.employer.photoUrl) {
      payload.employerPhoto = input.employer.photoUrl.slice(0, 300000);
    }
    await setDoc(doc(db, 'jobs', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitQuotation(input: {
  job: JobPosting;
  worker: UserPublicProfile;
  amount: number;
  message: string;
}): Promise<string> {
  const id = generateId('quot');
  const path = `quotations/${id}`;
  try {
    const batch = writeBatch(db);
    const qRef = doc(db, 'quotations', id);
    const qPayload: Record<string, unknown> = {
      id,
      jobId: input.job.id,
      jobTitle: sanitizeStr(input.job.title, 120),
      employerId: input.job.employerId,
      workerId: input.worker.uid,
      workerName: sanitizeStr(input.worker.fullName, 80),
      workerRating: input.worker.ratingAvg,
      workerLocation: sanitizeStr(input.worker.locationArea, 100),
      amount: Math.max(1, Math.round(input.amount)),
      message: sanitizeStr(input.message, 1000),
      status: 'Submitted' satisfies QuotationStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.worker.photoUrl) {
      qPayload.workerPhoto = input.worker.photoUrl.slice(0, 300000);
    }
    batch.set(qRef, qPayload);

    const jobUpdates: Record<string, unknown> = {
      quotationCount: (input.job.quotationCount || 0) + 1,
      updatedAt: serverTimestamp(),
    };
    if (input.job.status === 'Open') {
      jobUpdates.status = 'Receiving Quotations' satisfies JobStatus;
    }
    batch.update(doc(db, 'jobs', input.job.id), jobUpdates);

    await batch.commit();

    await createNotification({
      recipientId: input.job.employerId,
      senderId: input.worker.uid,
      type: 'quotation_received',
      title: 'New Quotation Received',
      body: `${input.worker.fullName} quoted PKR ${Math.round(input.amount).toLocaleString()} for "${input.job.title}"`,
      linkTab: 'quotations',
      targetMode: 'employer',
      referenceId: input.job.id,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function employerQuotationAction(params: {
  quotation: Quotation;
  job: JobPosting;
  employer: UserPublicProfile;
  action: 'accept' | 'reject' | 'request_revision' | 'counter_offer';
  counterOfferAmount?: number;
  note?: string;
}): Promise<void> {
  const { quotation, job, employer, action, counterOfferAmount, note } = params;
  const path = `quotations/${quotation.id}`;
  try {
    if (action === 'accept') {
      const assignmentId = generateId('asgn');
      const chatId = generateId('chat');
      const msgId = generateId('msg');
      const agreedAmount =
        quotation.status === 'Counter-offer Received' && quotation.counterOfferAmount
          ? quotation.counterOfferAmount
          : quotation.amount;

      const batch = writeBatch(db);
      batch.update(doc(db, 'quotations', quotation.id), {
        status: 'Accepted' satisfies QuotationStatus,
        employerNote: note ? sanitizeStr(note, 500) : 'Quotation accepted. Welcome aboard.',
        updatedAt: serverTimestamp(),
      });

      const asgnPayload: Record<string, unknown> = {
        id: assignmentId,
        jobId: job.id,
        jobTitle: sanitizeStr(job.title, 120),
        categoryName: sanitizeStr(job.categoryName, 60),
        quotationId: quotation.id,
        employerId: employer.uid,
        employerName: sanitizeStr(employer.fullName, 80),
        workerId: quotation.workerId,
        workerName: sanitizeStr(quotation.workerName, 80),
        agreedAmount,
        area: sanitizeStr(job.area, 100),
        timing: sanitizeStr(job.timing, 100),
        status: 'Hired/Accepted' satisfies AssignmentStatus,
        rated: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (quotation.workerPhoto) {
        asgnPayload.workerPhoto = quotation.workerPhoto.slice(0, 300000);
      }
      batch.set(doc(db, 'assignments', assignmentId), asgnPayload);

      const newHiredCount = (job.hiredCount || 0) + 1;
      const newJobStatus: JobStatus =
        newHiredCount >= job.workersNeeded ? 'Fully Staffed' : 'Partially Staffed';
      batch.update(doc(db, 'jobs', job.id), {
        hiredCount: newHiredCount,
        status: newJobStatus,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      await setDoc(doc(db, 'chats', chatId), {
        id: chatId,
        jobId: job.id,
        jobTitle: sanitizeStr(job.title, 120),
        assignmentId,
        quotationId: quotation.id,
        employerId: employer.uid,
        employerName: sanitizeStr(employer.fullName, 80),
        workerId: quotation.workerId,
        workerName: sanitizeStr(quotation.workerName, 80),
        agreedAmount,
        lastMessage: `Hired at PKR ${agreedAmount.toLocaleString()} (Direct payment)`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'chats', chatId, 'messages', msgId), {
        id: msgId,
        chatId,
        senderId: employer.uid,
        senderName: sanitizeStr(employer.fullName, 80),
        type: 'quotation_card' satisfies MessageType,
        text: `Quotation accepted for "${job.title}". You can now coordinate details here.`,
        quotationCard: {
          jobTitle: job.title,
          agreedAmount,
          originalAmount: quotation.amount,
          ...(quotation.counterOfferAmount ? { counterOfferAmount: quotation.counterOfferAmount } : {}),
          status: 'Accepted',
          paymentNote: 'Direct payment between employer and worker (Cash or agreed digital transfer). Zero platform fees.',
        },
        createdAt: serverTimestamp(),
      });

      await createNotification({
        recipientId: quotation.workerId,
        senderId: employer.uid,
        type: 'quotation_accepted',
        title: 'Quotation Accepted — You Are Hired!',
        body: `${employer.fullName} hired you for "${job.title}" at PKR ${agreedAmount.toLocaleString()}. Chat is now open.`,
        linkTab: 'work',
        targetMode: 'worker',
        referenceId: assignmentId,
      });
    } else if (action === 'reject') {
      await updateDoc(doc(db, 'quotations', quotation.id), {
        status: 'Rejected' satisfies QuotationStatus,
        employerNote: note ? sanitizeStr(note, 500) : 'Employer chose another option.',
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        recipientId: quotation.workerId,
        senderId: employer.uid,
        type: 'quotation_rejected',
        title: 'Quotation Not Selected',
        body: `Your quotation for "${job.title}" was declined.`,
        linkTab: 'quotations',
        targetMode: 'worker',
        referenceId: quotation.id,
      });
    } else if (action === 'request_revision') {
      await updateDoc(doc(db, 'quotations', quotation.id), {
        status: 'Revision Requested' satisfies QuotationStatus,
        employerNote: sanitizeStr(note || 'Please review the scope and submit a revised quotation.', 500),
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        recipientId: quotation.workerId,
        senderId: employer.uid,
        type: 'revision_requested',
        title: 'Quotation Revision Requested',
        body: `${employer.fullName} requested a revised quotation for "${job.title}".`,
        linkTab: 'quotations',
        targetMode: 'worker',
        referenceId: quotation.id,
      });
    } else if (action === 'counter_offer') {
      const offer = Math.max(1, Math.round(counterOfferAmount || quotation.amount));
      await updateDoc(doc(db, 'quotations', quotation.id), {
        status: 'Counter-offer Received' satisfies QuotationStatus,
        counterOfferAmount: offer,
        employerNote: sanitizeStr(note || `Counter-offer: PKR ${offer.toLocaleString()}`, 500),
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        recipientId: quotation.workerId,
        senderId: employer.uid,
        type: 'counter_offer_received',
        title: 'Counter-Offer Received',
        body: `${employer.fullName} sent a counter-offer of PKR ${offer.toLocaleString()} for "${job.title}".`,
        linkTab: 'quotations',
        targetMode: 'worker',
        referenceId: quotation.id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function workerQuotationAction(params: {
  quotation: Quotation;
  worker: UserPublicProfile;
  action: 'revise' | 'accept_counter' | 'withdraw';
  newAmount?: number;
  newMessage?: string;
}): Promise<void> {
  const { quotation, worker, action, newAmount, newMessage } = params;
  const path = `quotations/${quotation.id}`;
  try {
    if (action === 'withdraw') {
      await updateDoc(doc(db, 'quotations', quotation.id), {
        status: 'Withdrawn' satisfies QuotationStatus,
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'accept_counter') {
      const acceptedOffer = quotation.counterOfferAmount || quotation.amount;
      await updateDoc(doc(db, 'quotations', quotation.id), {
        amount: acceptedOffer,
        message: sanitizeStr(newMessage || `I accept your counter-offer of PKR ${acceptedOffer.toLocaleString()}.`, 1000),
        status: 'Submitted' satisfies QuotationStatus,
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        recipientId: quotation.employerId,
        senderId: worker.uid,
        type: 'quotation_received',
        title: 'Counter-Offer Agreed by Worker',
        body: `${worker.fullName} agreed to PKR ${acceptedOffer.toLocaleString()} for "${quotation.jobTitle}". Ready to hire.`,
        linkTab: 'quotations',
        targetMode: 'employer',
        referenceId: quotation.jobId,
      });
    } else if (action === 'revise') {
      const amount = Math.max(1, Math.round(newAmount || quotation.amount));
      await updateDoc(doc(db, 'quotations', quotation.id), {
        amount,
        message: sanitizeStr(newMessage || quotation.message, 1000),
        status: 'Submitted' satisfies QuotationStatus,
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        recipientId: quotation.employerId,
        senderId: worker.uid,
        type: 'quotation_received',
        title: 'Revised Quotation Submitted',
        body: `${worker.fullName} submitted a revised quotation of PKR ${amount.toLocaleString()} for "${quotation.jobTitle}".`,
        linkTab: 'quotations',
        targetMode: 'employer',
        referenceId: quotation.jobId,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAssignmentLifecycle(params: {
  assignment: WorkerAssignment;
  actor: UserPublicProfile;
  nextStatus: AssignmentStatus;
  disputeReason?: string;
}): Promise<void> {
  const { assignment, actor, nextStatus, disputeReason } = params;
  const path = `assignments/${assignment.id}`;
  try {
    const updates: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (disputeReason) {
      updates.disputeReason = sanitizeStr(disputeReason, 500);
    }
    await updateDoc(doc(db, 'assignments', assignment.id), updates);

    if (nextStatus === 'In Progress') {
      // Optionally move job from Fully/Partially Staffed to In Progress
      const jobSnap = await getDoc(doc(db, 'jobs', assignment.jobId));
      if (jobSnap.exists()) {
        const jData = jobSnap.data() as JobPosting;
        if (['Partially Staffed', 'Fully Staffed'].includes(jData.status) && jData.employerId === actor.uid) {
          await updateDoc(doc(db, 'jobs', assignment.jobId), {
            status: 'In Progress' satisfies JobStatus,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    if (nextStatus === 'Completion Requested') {
      await createNotification({
        recipientId: assignment.employerId,
        senderId: actor.uid,
        type: 'completion_requested',
        title: 'Work Completion Requested',
        body: `${assignment.workerName} marked their work on "${assignment.jobTitle}" as complete and awaits your confirmation.`,
        linkTab: 'my-jobs',
        targetMode: 'employer',
        referenceId: assignment.jobId,
      });
    } else if (nextStatus === 'Completed') {
      // Increment worker completedJobsCount
      const wSnap = await getDoc(doc(db, 'users', assignment.workerId));
      if (wSnap.exists()) {
        const wData = wSnap.data() as UserPublicProfile;
        await updateDoc(doc(db, 'users', assignment.workerId), {
          completedJobsCount: (wData.completedJobsCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }
      await createNotification({
        recipientId: assignment.workerId,
        senderId: actor.uid,
        type: 'completion_confirmed',
        title: 'Work Completion Confirmed',
        body: `${assignment.employerName} confirmed completion for "${assignment.jobTitle}". Direct payment can now be settled.`,
        linkTab: 'work',
        targetMode: 'worker',
        referenceId: assignment.id,
      });
    } else if (nextStatus === 'Disputed/Under Review') {
      const otherUid = actor.uid === assignment.employerId ? assignment.workerId : assignment.employerId;
      await createNotification({
        recipientId: otherUid,
        senderId: actor.uid,
        type: 'report_dispute_update',
        title: 'Assignment Under Dispute Review',
        body: `An issue was raised on "${assignment.jobTitle}". Admin will review the case.`,
        linkTab: actor.uid === assignment.employerId ? 'work' : 'my-jobs',
        targetMode: actor.uid === assignment.employerId ? 'worker' : 'employer',
        referenceId: assignment.id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOverallJobStatus(jobId: string, status: JobStatus): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    await updateDoc(doc(db, 'jobs', jobId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordCancellation(params: {
  targetType: 'job' | 'assignment';
  targetId: string;
  jobId: string;
  jobTitle: string;
  cancelledBy: UserPublicProfile;
  cancelledByRole: 'employer' | 'worker';
  affectedUserId?: string;
  cancellationType: CancellationType;
  reason: string;
}): Promise<void> {
  const cancelId = generateId('canc');
  const path = `cancellations/${cancelId}`;
  const isEmergency = params.cancellationType === 'Emergency';
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      id: cancelId,
      targetType: params.targetType,
      targetId: params.targetId,
      jobId: params.jobId,
      cancelledByUid: params.cancelledBy.uid,
      cancelledByRole: params.cancelledByRole,
      cancellationType: params.cancellationType,
      isEmergency,
      reason: sanitizeStr(params.reason, 500),
      createdAt: serverTimestamp(),
    };
    if (params.affectedUserId) {
      payload.affectedUserId = params.affectedUserId;
    }
    batch.set(doc(db, 'cancellations', cancelId), payload);

    if (params.targetType === 'job') {
      batch.update(doc(db, 'jobs', params.targetId), {
        status: 'Cancelled' satisfies JobStatus,
        cancellationReason: sanitizeStr(params.reason, 500),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'assignments', params.targetId), {
        status: 'Cancelled' satisfies AssignmentStatus,
        cancellationReason: sanitizeStr(params.reason, 500),
        updatedAt: serverTimestamp(),
      });
    }

    // Update reliability counters on the cancelling or no-show party
    const targetReliabilityUid =
      params.cancellationType === 'No-Show' && params.affectedUserId
        ? params.affectedUserId
        : params.cancelledBy.uid;
    const targetSnap = await getDoc(doc(db, 'users', targetReliabilityUid));
    if (targetSnap.exists()) {
      const u = targetSnap.data() as UserPublicProfile;
      const newCancelCount = (u.cancellationCount || 0) + (isEmergency ? 0 : 1);
      const newEmergencyCount = (u.emergencyCancellationCount || 0) + (isEmergency ? 1 : 0);
      const newNoShowCount = (u.noShowCount || 0) + (params.cancellationType === 'No-Show' ? 1 : 0);
      // First no-show generates a warning
      const newWarningCount =
        params.cancellationType === 'No-Show' && u.noShowCount === 0
          ? (u.warningCount || 0) + 1
          : u.warningCount || 0;
      let reliabilityStatus = u.reliabilityStatus;
      if (newNoShowCount >= 2 || newCancelCount >= 3) {
        reliabilityStatus = 'Under Review';
      } else if (newWarningCount >= 1 || newNoShowCount === 1) {
        reliabilityStatus = 'Warning Issued';
      }
      batch.update(doc(db, 'users', targetReliabilityUid), {
        cancellationCount: newCancelCount,
        emergencyCancellationCount: newEmergencyCount,
        noShowCount: newNoShowCount,
        warningCount: newWarningCount,
        reliabilityStatus,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    if (params.affectedUserId) {
      await createNotification({
        recipientId: params.affectedUserId,
        senderId: params.cancelledBy.uid,
        type: 'job_cancelled',
        title: params.cancellationType === 'No-Show' ? 'No-Show Recorded & Warning Issued' : 'Work Cancelled',
        body: `"${params.jobTitle}" was cancelled (${params.cancellationType}): ${sanitizeStr(params.reason, 120)}`,
        linkTab: params.cancelledByRole === 'employer' ? 'work' : 'my-jobs',
        targetMode: params.cancelledByRole === 'employer' ? 'worker' : 'employer',
        referenceId: params.jobId,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitEmployerRating(params: {
  assignment: WorkerAssignment;
  employer: UserPublicProfile;
  score: number;
  comment: string;
}): Promise<void> {
  const ratingId = generateId('rat');
  const path = `ratings/${ratingId}`;
  try {
    const cleanScore = Math.max(1, Math.min(5, Math.round(params.score)));
    const batch = writeBatch(db);
    batch.set(doc(db, 'ratings', ratingId), {
      id: ratingId,
      assignmentId: params.assignment.id,
      jobId: params.assignment.jobId,
      jobTitle: sanitizeStr(params.assignment.jobTitle, 120),
      employerId: params.employer.uid,
      employerName: sanitizeStr(params.employer.fullName, 80),
      workerId: params.assignment.workerId,
      workerName: sanitizeStr(params.assignment.workerName, 80),
      score: cleanScore,
      comment: sanitizeStr(params.comment, 800),
      moderationStatus: 'Visible',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'assignments', params.assignment.id), {
      rated: true,
      updatedAt: serverTimestamp(),
    });

    const wSnap = await getDoc(doc(db, 'users', params.assignment.workerId));
    if (wSnap.exists()) {
      const w = wSnap.data() as UserPublicProfile;
      const oldCount = w.ratingCount || 0;
      const oldAvg = w.ratingAvg || 0;
      const newCount = oldCount + 1;
      const newAvg = Math.round(((oldAvg * oldCount + cleanScore) / newCount) * 10) / 10;
      batch.update(doc(db, 'users', params.assignment.workerId), {
        ratingAvg: newAvg,
        ratingCount: newCount,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendChatMessage(params: {
  chat: ChatThread;
  sender: UserPublicProfile;
  type: MessageType;
  text?: string;
  mediaUrl?: string;
  quotationCard?: ChatMessage['quotationCard'];
}): Promise<void> {
  const msgId = generateId('msg');
  const path = `chats/${params.chat.id}/messages/${msgId}`;
  try {
    const batch = writeBatch(db);
    const msgPayload: Record<string, unknown> = {
      id: msgId,
      chatId: params.chat.id,
      senderId: params.sender.uid,
      senderName: sanitizeStr(params.sender.fullName, 80),
      type: params.type,
      createdAt: serverTimestamp(),
    };
    if (params.text) msgPayload.text = sanitizeStr(params.text, 2000);
    if (params.mediaUrl) msgPayload.mediaUrl = params.mediaUrl.slice(0, 450000);
    if (params.quotationCard) msgPayload.quotationCard = params.quotationCard;

    batch.set(doc(db, 'chats', params.chat.id, 'messages', msgId), msgPayload);

    const preview =
      params.type === 'text'
        ? sanitizeStr(params.text || '', 280)
        : params.type === 'image'
          ? 'Sent a photo'
          : params.type === 'voice'
            ? 'Sent a voice message'
            : `Quotation card · PKR ${params.chat.agreedAmount.toLocaleString()}`;

    batch.update(doc(db, 'chats', params.chat.id), {
      lastMessage: preview,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    const recipientId =
      params.sender.uid === params.chat.employerId ? params.chat.workerId : params.chat.employerId;
    const targetMode: OperatingMode =
      params.sender.uid === params.chat.employerId ? 'worker' : 'employer';

    await createNotification({
      recipientId,
      senderId: params.sender.uid,
      type: 'chat_message',
      title: `Message from ${params.sender.fullName}`,
      body: preview,
      linkTab: 'chat',
      targetMode,
      referenceId: params.chat.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitReport(params: {
  reporter: UserPublicProfile;
  targetType: 'user' | 'job' | 'assignment' | 'rating';
  targetId: string;
  reportedUserId?: string;
  category: string;
  description: string;
}): Promise<void> {
  const id = generateId('rep');
  const path = `reports/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      reporterId: params.reporter.uid,
      reporterName: sanitizeStr(params.reporter.fullName, 80),
      targetType: params.targetType,
      targetId: sanitizeStr(params.targetId, 128),
      category: sanitizeStr(params.category, 80),
      description: sanitizeStr(params.description, 1000),
      status: 'Open' satisfies ReportStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.reportedUserId) payload.reportedUserId = params.reportedUserId;
    await setDoc(doc(db, 'reports', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Admin Actions (with Audit Logging) ---
export async function logAdminAction(params: {
  adminUid: string;
  adminEmail?: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}): Promise<void> {
  const id = generateId('aud');
  const path = `auditLogs/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      adminId: params.adminUid,
      action: sanitizeStr(params.action, 100),
      targetType: sanitizeStr(params.targetType, 60),
      targetId: sanitizeStr(params.targetId, 128),
      details: sanitizeStr(params.details, 600),
      createdAt: serverTimestamp(),
    };
    if (params.adminEmail) payload.adminEmail = sanitizeStr(params.adminEmail, 160);
    await setDoc(doc(db, 'auditLogs', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminCreateCategory(params: {
  adminUid: string;
  adminEmail?: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
}): Promise<void> {
  const slug = params.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 50) || generateId('cat');
  const path = `categories/${slug}`;
  try {
    await setDoc(doc(db, 'categories', slug), {
      id: slug,
      name: sanitizeStr(params.name, 60),
      description: sanitizeStr(params.description, 200),
      icon: sanitizeStr(params.icon || 'Briefcase', 40),
      isActive: true,
      sortOrder: params.sortOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: 'Create Category',
      targetType: 'category',
      targetId: slug,
      details: `Added service category "${params.name}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminToggleCategory(params: {
  adminUid: string;
  adminEmail?: string;
  category: ServiceCategory;
  isActive: boolean;
}): Promise<void> {
  const path = `categories/${params.category.id}`;
  try {
    await updateDoc(doc(db, 'categories', params.category.id), {
      isActive: params.isActive,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: params.isActive ? 'Enable Category' : 'Disable Category',
      targetType: 'category',
      targetId: params.category.id,
      details: `${params.isActive ? 'Enabled' : 'Disabled'} category "${params.category.name}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetUserRestriction(params: {
  adminUid: string;
  adminEmail?: string;
  targetUser: UserPublicProfile;
  restrictionStatus: RestrictionStatus;
  reason: string;
}): Promise<void> {
  const path = `users/${params.targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', params.targetUser.uid), {
      restrictionStatus: params.restrictionStatus,
      restrictionReason: sanitizeStr(params.reason, 500),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: `User Restriction: ${params.restrictionStatus}`,
      targetType: 'user',
      targetId: params.targetUser.uid,
      details: `Set ${params.targetUser.fullName} to ${params.restrictionStatus}: ${params.reason}`,
    });
    await createNotification({
      recipientId: params.targetUser.uid,
      senderId: params.adminUid,
      type: 'report_dispute_update',
      title: `Account Standing: ${params.restrictionStatus}`,
      body: params.reason,
      linkTab: 'profile',
      targetMode: 'worker',
      referenceId: params.targetUser.uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateReport(params: {
  adminUid: string;
  adminEmail?: string;
  report: UserReport;
  status: ReportStatus;
  adminNotes: string;
}): Promise<void> {
  const path = `reports/${params.report.id}`;
  try {
    await updateDoc(doc(db, 'reports', params.report.id), {
      status: params.status,
      adminNotes: sanitizeStr(params.adminNotes, 800),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: `Report ${params.status}`,
      targetType: 'report',
      targetId: params.report.id,
      details: `Updated report (${params.report.category}) to ${params.status}: ${params.adminNotes}`,
    });
    await createNotification({
      recipientId: params.report.reporterId,
      senderId: params.adminUid,
      type: 'report_dispute_update',
      title: `Report Update: ${params.status}`,
      body: params.adminNotes || `Your report has been marked as ${params.status}.`,
      linkTab: 'profile',
      targetMode: 'employer',
      referenceId: params.report.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminResolveDispute(params: {
  adminUid: string;
  adminEmail?: string;
  assignment: WorkerAssignment;
  resolutionStatus: 'Completed' | 'Cancelled';
  disputeResolution: string;
}): Promise<void> {
  const path = `assignments/${params.assignment.id}`;
  try {
    await updateDoc(doc(db, 'assignments', params.assignment.id), {
      status: params.resolutionStatus,
      disputeResolution: sanitizeStr(params.disputeResolution, 500),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: `Resolve Dispute (${params.resolutionStatus})`,
      targetType: 'assignment',
      targetId: params.assignment.id,
      details: `Resolved dispute on "${params.assignment.jobTitle}": ${params.disputeResolution}`,
    });
    await Promise.all([
      createNotification({
        recipientId: params.assignment.employerId,
        senderId: params.adminUid,
        type: 'report_dispute_update',
        title: `Dispute Resolved: ${params.resolutionStatus}`,
        body: params.disputeResolution,
        linkTab: 'my-jobs',
        targetMode: 'employer',
        referenceId: params.assignment.jobId,
      }),
      createNotification({
        recipientId: params.assignment.workerId,
        senderId: params.adminUid,
        type: 'report_dispute_update',
        title: `Dispute Resolved: ${params.resolutionStatus}`,
        body: params.disputeResolution,
        linkTab: 'work',
        targetMode: 'worker',
        referenceId: params.assignment.id,
      }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminModerateRating(params: {
  adminUid: string;
  adminEmail?: string;
  rating: WorkerRating;
  moderationStatus: 'Visible' | 'Hidden' | 'Removed';
  moderationNote: string;
}): Promise<void> {
  const path = `ratings/${params.rating.id}`;
  try {
    await updateDoc(doc(db, 'ratings', params.rating.id), {
      moderationStatus: params.moderationStatus,
      moderationNote: sanitizeStr(params.moderationNote, 300),
      updatedAt: serverTimestamp(),
    });
    // Recalculate worker visible rating average
    const rSnap = await getDocs(
      query(
        collection(db, 'ratings'),
        where('workerId', '==', params.rating.workerId),
        where('moderationStatus', '==', 'Visible')
      )
    );
    const visibleRatings = rSnap.docs.map((d) => d.data() as WorkerRating);
    const count = visibleRatings.length;
    const avg = count > 0 ? Math.round((visibleRatings.reduce((acc, r) => acc + r.score, 0) / count) * 10) / 10 : 0;
    await updateDoc(doc(db, 'users', params.rating.workerId), {
      ratingAvg: avg,
      ratingCount: count,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: `Moderate Rating: ${params.moderationStatus}`,
      targetType: 'rating',
      targetId: params.rating.id,
      details: `Set rating by ${params.rating.employerName} to ${params.moderationStatus}: ${params.moderationNote}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminCreateAnnouncement(params: {
  adminUid: string;
  adminEmail?: string;
  title: string;
  body: string;
  audience: 'All' | 'Employers' | 'Workers';
}): Promise<void> {
  const id = generateId('ann');
  const path = `announcements/${id}`;
  try {
    await setDoc(doc(db, 'announcements', id), {
      id,
      title: sanitizeStr(params.title, 120),
      body: sanitizeStr(params.body, 1000),
      audience: params.audience,
      isActive: true,
      createdBy: params.adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: 'Publish Announcement',
      targetType: 'announcement',
      targetId: id,
      details: `Published "${params.title}" to ${params.audience}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminToggleAnnouncement(params: {
  adminUid: string;
  adminEmail?: string;
  announcement: Announcement;
  isActive: boolean;
}): Promise<void> {
  const path = `announcements/${params.announcement.id}`;
  try {
    await updateDoc(doc(db, 'announcements', params.announcement.id), {
      isActive: params.isActive,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: params.isActive ? 'Activate Announcement' : 'Archive Announcement',
      targetType: 'announcement',
      targetId: params.announcement.id,
      details: `${params.isActive ? 'Activated' : 'Archived'} "${params.announcement.title}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSaveSettings(params: {
  adminUid: string;
  adminEmail?: string;
  settings: Omit<MarketplaceSettings, 'updatedAt'>;
}): Promise<void> {
  const path = 'settings/marketplace';
  try {
    await setDoc(doc(db, 'settings', 'marketplace'), {
      ...params.settings,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: 'Update Marketplace Settings',
      targetType: 'settings',
      targetId: 'marketplace',
      details: `Updated city=${params.settings.defaultCity}, maxWorkers=${params.settings.maxWorkersPerJob}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminManageJobStatus(params: {
  adminUid: string;
  adminEmail?: string;
  job: JobPosting;
  status: JobStatus;
  reason?: string;
}): Promise<void> {
  const path = `jobs/${params.job.id}`;
  try {
    const updates: Record<string, unknown> = {
      status: params.status,
      updatedAt: serverTimestamp(),
    };
    if (params.reason) updates.cancellationReason = sanitizeStr(params.reason, 500);
    await updateDoc(doc(db, 'jobs', params.job.id), updates);
    await logAdminAction({
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: `Job Status -> ${params.status}`,
      targetType: 'job',
      targetId: params.job.id,
      details: `Changed job "${params.job.title}" to ${params.status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Real-Time Listeners ---
export function subscribeCategories(
  isAdmin: boolean,
  cb: (cats: ServiceCategory[]) => void
): Unsubscribe {
  const path = 'categories';
  const q = isAdmin
    ? query(collection(db, path), orderBy('sortOrder', 'asc'))
    : query(collection(db, path), where('isActive', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ServiceCategory);
      items.sort((a, b) => a.sortOrder - b.sortOrder);
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeDiscoveryJobs(cb: (jobs: JobPosting[]) => void): Unsubscribe {
  const path = 'jobs';
  const q = query(
    collection(db, path),
    where('status', 'in', ['Open', 'Receiving Quotations', 'Partially Staffed'])
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => d.data() as JobPosting));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeEmployerJobs(uid: string, cb: (jobs: JobPosting[]) => void): Unsubscribe {
  const path = 'jobs';
  const q = query(collection(db, path), where('employerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => d.data() as JobPosting));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeQuotationsByWorker(uid: string, cb: (qs: Quotation[]) => void): Unsubscribe {
  const path = 'quotations';
  const q = query(collection(db, path), where('workerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as Quotation)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeQuotationsByEmployer(uid: string, cb: (qs: Quotation[]) => void): Unsubscribe {
  const path = 'quotations';
  const q = query(collection(db, path), where('employerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as Quotation)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAssignmentsByUser(
  uid: string,
  role: 'employer' | 'worker',
  cb: (list: WorkerAssignment[]) => void
): Unsubscribe {
  const path = 'assignments';
  const field = role === 'employer' ? 'employerId' : 'workerId';
  const q = query(collection(db, path), where(field, '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as WorkerAssignment)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeChatsByUser(
  uid: string,
  role: 'employer' | 'worker',
  cb: (list: ChatThread[]) => void
): Unsubscribe {
  const path = 'chats';
  const field = role === 'employer' ? 'employerId' : 'workerId';
  const q = query(collection(db, path), where(field, '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as ChatThread)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeChatMessages(
  chatId: string,
  cb: (msgs: ChatMessage[]) => void
): Unsubscribe {
  const path = `chats/${chatId}/messages`;
  const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as ChatMessage)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeNotifications(
  uid: string,
  cb: (notifs: AppNotification[]) => void
): Unsubscribe {
  const path = 'notifications';
  const q = query(collection(db, path), where('recipientId', '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as AppNotification)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeActiveAnnouncements(cb: (list: Announcement[]) => void): Unsubscribe {
  const path = 'announcements';
  const q = query(collection(db, path), where('isActive', '==', true));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as Announcement)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAvailableWorkers(cb: (workers: UserPublicProfile[]) => void): Unsubscribe {
  const path = 'users';
  const q = query(collection(db, path), where('isAvailable', '==', true));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as UserPublicProfile)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeWorkerRatings(workerId: string, cb: (list: WorkerRating[]) => void): Unsubscribe {
  const path = 'ratings';
  const q = query(
    collection(db, path),
    where('workerId', '==', workerId),
    where('moderationStatus', '==', 'Visible')
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as WorkerRating)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}
