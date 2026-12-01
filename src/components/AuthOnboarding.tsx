import React, { useEffect, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  ArrowRight,
  Check,
  MapPin,
  Phone,
  ShieldCheck,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import { auth, compressImageToDataUrl, googleProvider } from '../lib/firebase';
import { createUserProfile } from '../lib/marketplaceService';
import {
  GENERATED_ASSETS,
  INITIAL_CATEGORIES,
  LAHORE_AREAS,
  type OperatingMode,
} from '../types/kaampay';
import { LahoreMapPicker } from './LahoreMapPicker';

interface AuthOnboardingProps {
  firebaseUser: User | null;
  needsProfile: boolean;
  onProfileCreated: (preferredMode: OperatingMode) => void;
}

export function AuthOnboarding({
  firebaseUser,
  needsProfile,
  onProfileCreated,
}: AuthOnboardingProps) {
  const [authMethod, setAuthMethod] = useState<'choice' | 'phone'>('choice');
  const [phoneInput, setPhoneInput] = useState('+92 300 1234567');
  const [otpInput, setOtpInput] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [phoneSetupHint, setPhoneSetupHint] = useState(false);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  // Profile creation state
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [photoUrl, setPhotoUrl] = useState(firebaseUser?.photoURL || GENERATED_ASSETS.avatarCraftsman);
  const [areaName, setAreaName] = useState(LAHORE_AREAS[0].name);
  const [lat, setLat] = useState(LAHORE_AREAS[0].lat);
  const [lng, setLng] = useState(LAHORE_AREAS[0].lng);
  const [address, setAddress] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>(['Plumbing']);
  const [initialMode, setInitialMode] = useState<OperatingMode>('employer');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (firebaseUser?.displayName && !fullName) {
      setFullName(firebaseUser.displayName);
    }
    if (firebaseUser?.photoURL) {
      setPhotoUrl(firebaseUser.photoURL);
    }
  }, [firebaseUser, fullName]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setPhoneSetupHint(false);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setPhoneSetupHint(false);
    const cleaned = phoneInput.replace(/[\s\-()]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
      setAuthError('Enter a valid phone number in international format, e.g. +923001234567.');
      return;
    }
    setAuthLoading(true);
    try {
      if (!recaptchaVerifierRef.current && recaptchaContainerRef.current) {
        recaptchaVerifierRef.current = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
          size: 'invisible',
        });
      }
      const verifier = recaptchaVerifierRef.current;
      if (!verifier) throw new Error('Verification widget failed to initialize.');
      const res = await signInWithPhoneNumber(auth, cleaned, verifier);
      setConfirmation(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('operation-not-allowed') ||
        msg.includes('configuration-not-found') ||
        msg.includes('auth/invalid-app-credential')
      ) {
        setPhoneSetupHint(true);
        setAuthError(
          'Phone OTP sign-in requires enabling the Phone provider in your Firebase Console (Authentication -> Sign-in method -> Phone).'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      await confirmation.confirm(otpInput.trim());
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid OTP code.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 400, 0.72);
      setPhotoUrl(compressed);
    } catch {
      setProfileError('Could not process that photo. Please try a JPG or PNG image.');
    }
  };

  const toggleSkill = (skillName: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skillName) ? prev.filter((s) => s !== skillName) : [...prev, skillName]
    );
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (fullName.trim().length < 2) {
      setProfileError('Please enter your full name (at least 2 characters).');
      return;
    }
    setProfileError(null);
    setSavingProfile(true);
    try {
      await createUserProfile({
        uid: firebaseUser.uid,
        fullName: fullName.trim(),
        photoUrl,
        locationArea: areaName,
        lat,
        lng,
        skills: selectedSkills,
        isAvailable: true,
        email: firebaseUser.email || undefined,
        phone: firebaseUser.phoneNumber || undefined,
        address: address.trim() || undefined,
      });
      onProfileCreated(initialMode);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to create profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  // Step 2: Profile Creation after sign-in
  if (firebaseUser && needsProfile) {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="mb-6">
            <p className="text-xs font-medium text-emerald-700 mb-1">One Account · Employer &amp; Worker Modes</p>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Complete your KaamPay profile</h1>
            <p className="text-sm text-slate-600 mt-1">
              Keep it simple. You can hire workers and quote for jobs from this single account anytime.
            </p>
          </div>

          <form onSubmit={handleProfileSubmit} className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-100">
              <img
                src={photoUrl}
                alt="Profile preview"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100"
              />
              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-emerald-600" />
                  Upload Profile Photo
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                <p className="text-xs text-slate-500">Shown to employers when you submit quotations.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Usman Tariq"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">Start in Mode</label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setInitialMode('employer')}
                    className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      initialMode === 'employer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Employer Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => setInitialMode('worker')}
                    className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      initialMode === 'worker' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Worker Mode
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Lahore Location &amp; Map Pin
              </label>
              <LahoreMapPicker
                mode="picker"
                lat={lat}
                lng={lng}
                areaName={areaName}
                heightClass="h-52"
                onSelectLocation={(newLat, newLng, newArea) => {
                  setLat(newLat);
                  setLng(newLng);
                  if (newArea) setAreaName(newArea);
                }}
              />
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Optional street / house or block reference (kept private)"
                className="mt-2.5 w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-slate-800">
                  Worker Skills <span className="text-slate-400 font-normal">(for Worker Mode)</span>
                </label>
                <span className="text-xs text-slate-500">{selectedSkills.length} selected</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {INITIAL_CATEGORIES.map((cat) => {
                  const active = selectedSkills.includes(cat.name);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleSkill(cat.name)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-medium'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate pr-1">{cat.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {profileError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {profileError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-3 px-5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Creating Profile...' : 'Enter KaamPay Lahore'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Step 1: Marketplace Landing + Auth
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            KaamPay
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#categories" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Categories
            </a>
            <a href="#direct-payment" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Direct Pay
            </a>
            <a href="#auth-card" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Lahore Launch
            </a>
          </nav>
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authLoading}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-3">
                <p className="text-sm font-medium text-emerald-700">
                  Lahore, Pakistan · Local Jobs &amp; Services Marketplace
                </p>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight [text-wrap:balance]">
                  Hire skilled workers in Lahore through direct quotations.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Post your work without guessing a fixed price. Nearby plumbers, electricians, movers,
                  and technicians send their own quotations. Compare profiles, hire one or multiple workers,
                  chat in-app, and pay directly with zero commission.
                </p>
              </div>

              {/* Auth Card */}
              <div id="auth-card" className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">Get started with one account</h2>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMethod('choice');
                        setAuthError(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        authMethod === 'choice' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Google
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMethod('phone');
                        setAuthError(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        authMethod === 'phone' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Phone OTP
                    </button>
                  </div>
                </div>

                {authMethod === 'choice' ? (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={authLoading}
                      className="w-full py-3 px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.1-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.9z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.9C3.5 21.4 7.4 24 12 24z"
                        />
                      </svg>
                      {authLoading ? 'Signing in...' : 'Continue with Google'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMethod('phone')}
                      className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Phone className="w-4 h-4 text-emerald-600" />
                      Register or Sign In with Phone OTP
                    </button>
                  </div>
                ) : !confirmation ? (
                  <form onSubmit={handleSendOtp} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Pakistan Mobile Number (E.164 format)
                      </label>
                      <input
                        type="tel"
                        required
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+92 300 1234567"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {authLoading ? 'Sending OTP...' : 'Send Verification OTP'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Enter 6-digit OTP sent to {phoneInput}
                      </label>
                      <input
                        type="text"
                        required
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="123456"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono-num tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors cursor-pointer"
                      >
                        {authLoading ? 'Verifying...' : 'Verify OTP'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmation(null)}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  </form>
                )}

                <div ref={recaptchaContainerRef} />

                {authError && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                    <p>{authError}</p>
                    {phoneSetupHint && (
                      <p className="text-amber-800">
                        Tip: You can also sign in right now with Google above, or enable Phone Sign-In in Firebase Console.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-200 min-h-[320px] lg:min-h-full">
                <img
                  src={GENERATED_ASSETS.heroLahore}
                  alt="Skilled electricians and home technicians collaborating in Lahore"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex items-end p-6">
                  <div className="text-white space-y-1">
                    <p className="text-xs font-medium text-emerald-300">Lahore Marketplace</p>
                    <p className="text-lg font-bold">Direct hiring, transparent quotations, zero middlemen.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-column Strip below Hero */}
        <section id="how-it-works" className="border-y border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MapPin className="w-4 h-4 text-emerald-600" />
                <span>Pin Anywhere in Lahore</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Employers drop a map pin and add timing, duration, and photos—no fixed price needed.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Wrench className="w-4 h-4 text-emerald-600" />
                <span>Compare Worker Quotes</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Multiple workers quote their own PKR price. Request revisions or send counter-offers.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>Multi-Worker Hiring</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Hire one or several workers for a job. Each worker has an independent assignment lifecycle.
              </p>
            </div>
            <div id="direct-payment" className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Direct Payment, Zero Fees</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Pay in cash or agreed direct transfer after completion. KaamPay takes zero commission.
              </p>
            </div>
          </div>
        </section>

        {/* Featured Services & 16 Categories */}
        <section id="categories" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">16 Local Service Categories</h2>
              <p className="text-sm text-slate-600 mt-1">
                From quick home repairs to multi-worker house shifting across Lahore.
              </p>
            </div>
            <span className="font-mono-num text-xs text-slate-500">16 Launch Categories</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={GENERATED_ASSETS.plumbingTools}
                  alt="Plumbing and electrical toolkit"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <h3 className="text-base font-semibold text-slate-900">Plumbing, Electrical &amp; Carpentry</h3>
                <p className="text-xs text-slate-600 mt-1">Pipe repairs, wiring, UPS setup, doors, and woodwork.</p>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={GENERATED_ASSETS.homeShifting}
                  alt="House shifting and loading boxes"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <h3 className="text-base font-semibold text-slate-900">House Shifting &amp; Loading</h3>
                <p className="text-xs text-slate-600 mt-1">Hire multiple helpers together with independent assignments.</p>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={GENERATED_ASSETS.acRepair}
                  alt="AC technician servicing split AC unit"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <h3 className="text-base font-semibold text-slate-900">AC Repair, Cleaning &amp; Daily Help</h3>
                <p className="text-xs text-slate-600 mt-1">Seasonal AC servicing, car wash, gardening, and domestic helpers.</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {INITIAL_CATEGORIES.map((cat) => (
              <div key={cat.id} className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-sm font-semibold text-slate-900">{cat.name}</div>
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{cat.description}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-6 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>KaamPay · Local Jobs &amp; Services Marketplace · Lahore, Pakistan</span>
          <span>Direct payment agreed between employer and worker</span>
        </div>
      </footer>
    </div>
  );
}
