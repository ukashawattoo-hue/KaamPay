import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  Briefcase,
  Compass,
  FileText,
  MessageSquare,
  PlusCircle,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType, testConnection } from './lib/firebase';
import {
  checkIsAdmin,
  ensureInitialCategories,
  getUserPrivateContact,
  subscribeActiveAnnouncements,
  subscribeAssignmentsByUser,
  subscribeAvailableWorkers,
  subscribeCategories,
  subscribeChatsByUser,
  subscribeDiscoveryJobs,
  subscribeEmployerJobs,
  subscribeNotifications,
  subscribeQuotationsByEmployer,
  subscribeQuotationsByWorker,
} from './lib/marketplaceService';
import type {
  Announcement,
  AppNotification,
  ChatThread,
  JobPosting,
  OperatingMode,
  Quotation,
  ServiceCategory,
  UserPrivateContact,
  UserPublicProfile,
  WorkerAssignment,
} from './types/kaampay';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthOnboarding } from './components/AuthOnboarding';
import { EmployerViews } from './components/EmployerViews';
import { WorkerViews } from './components/WorkerViews';
import { ChatWorkspace } from './components/ChatWorkspace';
import { AdminDashboard } from './components/AdminDashboard';
import { NotificationCenter } from './components/NotificationCenter';
import { JobDetailModal } from './components/JobDetailModal';

function KaamPayApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserPublicProfile | null>(null);
  const [privateContact, setPrivateContact] = useState<UserPrivateContact | null>(null);
  const [profileChecked, setProfileChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [mode, setMode] = useState<OperatingMode>('employer');
  const [activeTab, setActiveTab] = useState<string>('discovery');

  // Shared Firestore state
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [discoveryJobs, setDiscoveryJobs] = useState<JobPosting[]>([]);
  const [employerJobs, setEmployerJobs] = useState<JobPosting[]>([]);
  const [employerQuotations, setEmployerQuotations] = useState<Quotation[]>([]);
  const [workerQuotations, setWorkerQuotations] = useState<Quotation[]>([]);
  const [employerAssignments, setEmployerAssignments] = useState<WorkerAssignment[]>([]);
  const [workerAssignments, setWorkerAssignments] = useState<WorkerAssignment[]>([]);
  const [employerChats, setEmployerChats] = useState<ChatThread[]>([]);
  const [workerChats, setWorkerChats] = useState<ChatThread[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [availableWorkers, setAvailableWorkers] = useState<UserPublicProfile[]>([]);

  // Modal & Deep-link state
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    testConnection();
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setUserProfile(null);
        setPrivateContact(null);
        setProfileChecked(true);
        setIsAdmin(false);
        return;
      }
      setProfileChecked(false);
      const adminFlag = await checkIsAdmin(user.uid, user.email, user.emailVerified);
      setIsAdmin(adminFlag);
      await ensureInitialCategories();
      const priv = await getUserPrivateContact(user.uid);
      setPrivateContact(priv);
    });
    return () => unsub();
  }, []);

  // Subscribe to current user's public profile
  useEffect(() => {
    if (!firebaseUser) return;
    const path = `users/${firebaseUser.uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        setUserProfile(snap.exists() ? (snap.data() as UserPublicProfile) : null);
        setProfileChecked(true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, path)
    );
    return () => unsub();
  }, [firebaseUser]);

  // Subscribe to marketplace data once authenticated and profiled
  useEffect(() => {
    if (!firebaseUser || !userProfile) return;
    const uid = firebaseUser.uid;
    const unsubs = [
      subscribeCategories(isAdmin, setCategories),
      subscribeDiscoveryJobs(setDiscoveryJobs),
      subscribeEmployerJobs(uid, setEmployerJobs),
      subscribeQuotationsByEmployer(uid, setEmployerQuotations),
      subscribeQuotationsByWorker(uid, setWorkerQuotations),
      subscribeAssignmentsByUser(uid, 'employer', setEmployerAssignments),
      subscribeAssignmentsByUser(uid, 'worker', setWorkerAssignments),
      subscribeChatsByUser(uid, 'employer', setEmployerChats),
      subscribeChatsByUser(uid, 'worker', setWorkerChats),
      subscribeNotifications(uid, (list) => {
        const sorted = [...list].sort((a, b) => {
          const aT = (a.createdAt as { seconds?: number })?.seconds || 0;
          const bT = (b.createdAt as { seconds?: number })?.seconds || 0;
          return bT - aT;
        });
        setNotifications(sorted);
      }),
      subscribeActiveAnnouncements(setAnnouncements),
      subscribeAvailableWorkers(setAvailableWorkers),
    ];
    return () => unsubs.forEach((u) => u());
  }, [firebaseUser, userProfile, isAdmin]);

  const switchMode = (nextMode: OperatingMode) => {
    setMode(nextMode);
    setActiveTab(nextMode === 'admin' ? 'overview' : 'discovery');
    setSelectedJobId(null);
  };

  const handleOpenChatForAssignment = (assignmentId: string) => {
    const allChats = mode === 'employer' ? employerChats : workerChats;
    const match = allChats.find((c) => c.assignmentId === assignmentId);
    if (match) {
      setSelectedChatId(match.id);
    }
    setSelectedJobId(null);
    setActiveTab('chat');
  };

  const handleNotificationNavigate = (
    targetMode: OperatingMode | undefined,
    linkTab: string | undefined
  ) => {
    if (targetMode && (targetMode !== 'admin' || isAdmin)) {
      setMode(targetMode);
    }
    if (linkTab) {
      setActiveTab(linkTab);
    }
  };

  const quotaBanner = gmpQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (!authReady || (firebaseUser && !profileChecked)) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {quotaBanner}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-sm font-medium text-slate-500">Loading KaamPay...</div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !userProfile) {
    return (
      <>
        {quotaBanner}
        <AuthOnboarding
          firebaseUser={firebaseUser}
          needsProfile={Boolean(firebaseUser && !userProfile)}
          onProfileCreated={(preferredMode) => {
            setMode(preferredMode);
            setActiveTab('discovery');
          }}
        />
      </>
    );
  }

  const employerNav = [
    { id: 'discovery', label: 'Marketplace', icon: <Compass className="w-4 h-4" /> },
    { id: 'post-job', label: 'Post Job', icon: <PlusCircle className="w-4 h-4" /> },
    { id: 'my-jobs', label: 'My Jobs', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'quotations', label: 'Quotations', icon: <FileText className="w-4 h-4" /> },
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" /> },
  ];

  const workerNav = [
    { id: 'discovery', label: 'Find Jobs', icon: <Compass className="w-4 h-4" /> },
    { id: 'quotations', label: 'My Quotes', icon: <FileText className="w-4 h-4" /> },
    { id: 'work', label: 'My Work', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" /> },
  ];

  const currentNav = mode === 'employer' ? employerNav : workerNav;
  const mobileBottomNav = currentNav.slice(0, 5);

  const selectedJob =
    [...discoveryJobs, ...employerJobs].find((j) => j.id === selectedJobId) || null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-20 md:pb-8">
      {quotaBanner}

      {/* Top Bar (3-zone contract: Wordmark | Nav Links | Primary Action + Notifications) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 h-14 md:h-16">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('discovery')}
            className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            KaamPay
          </button>

          {mode !== 'admin' ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              {currentNav.slice(0, 5).map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-emerald-700 font-semibold border-b-2 border-emerald-600'
                        : 'hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <span className="text-slate-900 font-semibold whitespace-nowrap shrink-0">Admin Console</span>
            </nav>
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationCenter
              notifications={notifications}
              onNavigate={handleNotificationNavigate}
            />
            {mode === 'employer' ? (
              <button
                type="button"
                onClick={() => setActiveTab('post-job')}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Post a Job
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {userProfile.fullName.split(' ')[0]}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Mode Switcher Toolbar (below header) */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => switchMode('employer')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'employer' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Employer Mode
            </button>
            <button
              type="button"
              onClick={() => switchMode('worker')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'worker' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Worker Mode
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => switchMode('admin')}
                className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'admin' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Admin
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="truncate max-w-[200px]">
              Lahore · {userProfile.locationArea}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="hidden md:inline text-emerald-700 font-medium hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Profile &amp; Settings
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {userProfile.restrictionStatus === 'Suspended' && mode !== 'admin' && (
          <div className="mb-5 p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900">
            Your account is currently suspended by Admin review
            {userProfile.restrictionReason ? `: ${userProfile.restrictionReason}` : '.'}
          </div>
        )}

        {mode === 'admin' && isAdmin ? (
          <AdminDashboard
            adminUid={firebaseUser.uid}
            adminEmail={firebaseUser.email}
            categories={categories}
          />
        ) : activeTab === 'chat' ? (
          <ChatWorkspace
            currentUser={userProfile}
            role={mode === 'employer' ? 'employer' : 'worker'}
            chats={mode === 'employer' ? employerChats : workerChats}
            initialChatId={selectedChatId}
          />
        ) : mode === 'employer' ? (
          <EmployerViews
            activeTab={activeTab}
            onChangeTab={setActiveTab}
            currentUser={userProfile}
            privateContact={privateContact}
            categories={categories}
            availableWorkers={availableWorkers}
            myJobs={employerJobs}
            quotations={employerQuotations}
            assignments={employerAssignments}
            announcements={announcements}
            onSelectJob={(job) => setSelectedJobId(job.id)}
            onOpenChatForAssignment={handleOpenChatForAssignment}
            onSwitchMode={switchMode}
            onSignOut={() => signOut(auth)}
          />
        ) : (
          <WorkerViews
            activeTab={activeTab}
            currentUser={userProfile}
            privateContact={privateContact}
            categories={categories}
            discoveryJobs={discoveryJobs}
            myQuotations={workerQuotations}
            myAssignments={workerAssignments}
            announcements={announcements}
            onSelectJob={(job) => setSelectedJobId(job.id)}
            onOpenChatForAssignment={handleOpenChatForAssignment}
            onSwitchMode={switchMode}
            onSignOut={() => signOut(auth)}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (compact <= 64px) */}
      {mode !== 'admin' && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 h-16 grid grid-cols-5 items-center px-1">
          {mobileBottomNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium tracking-tight cursor-pointer ${
                  active ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                }`}
              >
                {item.icon}
                <span className="mt-1 truncate max-w-[64px]">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {selectedJob && (
        <JobDetailModal
          job={selectedJob}
          currentUser={userProfile}
          mode={mode}
          quotations={mode === 'employer' ? employerQuotations : workerQuotations}
          assignments={mode === 'employer' ? employerAssignments : workerAssignments}
          onOpenChatForAssignment={handleOpenChatForAssignment}
          onClose={() => setSelectedJobId(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KaamPayApp />
    </ErrorBoundary>
  );
}
