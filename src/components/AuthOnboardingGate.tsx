import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  GraduationCap,
  Landmark,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { DEFAULT_INSTITUTIONAL_OFFICER, useWorkspace } from '../context/WorkspaceContext';

const ROLE_PRESETS = [
  'State Institutional Partnership & Placement Officer',
  'Directorate Program Nodal Officer',
  'University Skill Mission Coordinator',
  'Public Higher Education Research Analyst',
];

const DEPARTMENT_PRESETS = [
  'Directorate of Technical Education & Employability',
  'State Higher Education & Skill Council',
  'National Academic Partnership Cell',
  'AICTE / University Industry Liaison Division',
];

const ORG_PRESETS = [
  'National Higher Education Skill & Placement Mission',
  'State Council of Higher Education (Public SaaS)',
  'Centre for Institutional Employability & Analytics',
  'Public-Interest Technical Workforce Directorate',
];

export function AuthOnboardingGate() {
  const {
    sessionProfile,
    signInWithGoogleAccount,
    signInWithEmailProfile,
    completeOnboarding,
    oauthError,
    clearOAuthError,
    signOutSession,
  } = useWorkspace();

  const [fullName, setFullName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [emailError, setEmailError] = useState('');
  const [signingInGoogle, setSigningInGoogle] = useState(false);

  const [designation, setDesignation] = useState(
    sessionProfile?.designation || DEFAULT_INSTITUTIONAL_OFFICER.designation,
  );
  const [department, setDepartment] = useState(
    sessionProfile?.department || DEFAULT_INSTITUTIONAL_OFFICER.department,
  );
  const [organization, setOrganization] = useState(
    sessionProfile?.organization || DEFAULT_INSTITUTIONAL_OFFICER.organization,
  );
  const [careerFocus, setCareerFocus] = useState(
    sessionProfile?.careerFocus || DEFAULT_INSTITUTIONAL_OFFICER.careerFocus,
  );

  const handleGoogleSignIn = async () => {
    clearOAuthError();
    setSigningInGoogle(true);
    await signInWithGoogleAccount();
    setSigningInGoogle(false);
  };

  const handleEmailSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmail = emailInput.trim();
    if (!fullName.trim()) {
      setEmailError('Please enter your name.');
      return;
    }
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    setEmailError('');
    signInWithEmailProfile({
      displayName: fullName.trim(),
      email: cleanedEmail,
    });
  };

  const handleFinishOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    completeOnboarding({
      designation: designation.trim() || DEFAULT_INSTITUTIONAL_OFFICER.designation,
      department: department.trim() || DEFAULT_INSTITUTIONAL_OFFICER.department,
      organization: organization.trim() || DEFAULT_INSTITUTIONAL_OFFICER.organization,
      careerFocus: careerFocus.trim() || DEFAULT_INSTITUTIONAL_OFFICER.careerFocus,
    });
  };

  const handleUseDefaultProfile = () => {
    completeOnboarding({
      designation: DEFAULT_INSTITUTIONAL_OFFICER.designation,
      department: DEFAULT_INSTITUTIONAL_OFFICER.department,
      organization: DEFAULT_INSTITUTIONAL_OFFICER.organization,
      careerFocus: DEFAULT_INSTITUTIONAL_OFFICER.careerFocus,
      bio: DEFAULT_INSTITUTIONAL_OFFICER.bio,
    });
  };

  const isOnboardingStep = Boolean(sessionProfile?.signedIn && !sessionProfile.onboardingCompleted);
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isUnauthorizedDomain = Boolean(
    oauthError &&
      (oauthError.code.includes('unauthorized-domain') ||
        oauthError.message.toLowerCase().includes('unauthorized-domain')),
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col justify-between p-4 sm:p-8">
      <header className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 py-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-sm">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display text-lg font-bold tracking-tight text-slate-900">
              CampusIntel
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              Public-Interest Higher Education Institutional Intelligence SaaS
            </div>
          </div>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          Verified Institutional Records (2021–2025)
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold">
            <Landmark className="w-3.5 h-3.5 text-rose-400" />
            Government-Funded Academic Intelligence Portal
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
            {isOnboardingStep
              ? 'Confirm Your Officer Profile'
              : 'Evidence-Backed Campus Placement & Partnership Workspace'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isOnboardingStep
              ? 'Default officer details are pre-filled so you can enter immediately, or adjust your designation, directorate, and organization below.'
              : 'Access audited institutional dossiers across 19 engineering campuses, branch-level placement analytics, verifiable contacts, and two-way coordination logs.'}
          </p>

          <div className="space-y-3 pt-2">
            {[
              '19 Accredited Campuses across Set 1 (10) & Set 2 (9) with zero fabricated metrics',
              'Branch-mapped skill gap interventions & mathematical placement analytics',
              'Verified PDF contact directories & official institutional portal links',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-xs text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7">
          {!isOnboardingStep ? (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">Sign In to CampusIntel</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Sign in directly with your ordinary Google account, or enter your name and email below.
                </p>
              </div>

              <button
                type="button"
                disabled={signingInGoogle}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                </svg>
                {signingInGoogle ? 'Signing in with Google…' : 'Continue with Google'}
              </button>

              {oauthError && (
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-950 text-xs space-y-1">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    {isUnauthorizedDomain
                      ? `Host "${currentHostname}" needs Firebase domain authorization`
                      : oauthError.isPopupBlocked
                        ? 'Google Sign-In Popup Was Blocked'
                        : 'Google Sign-In Notice'}
                  </div>
                  <p className="text-amber-900">
                    {isUnauthorizedDomain
                      ? `Add "${currentHostname}" under Firebase Authentication → Settings → Authorized domains, or sign in with Email right below.`
                      : oauthError.message}
                  </p>
                </div>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Or Sign in with Email
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <form onSubmit={handleEmailSignIn} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Dr. Ananya Rao"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="name@organization.org"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                    />
                  </div>
                </div>
                {emailError && <p className="text-xs text-rose-600 font-medium">{emailError}</p>}
                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  Continue with Email
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          ) : (
            <form
              onSubmit={handleFinishOnboarding}
              className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Institutional Onboarding
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Signed in as <span className="font-semibold text-slate-700">{sessionProfile?.displayName}</span> ({sessionProfile?.email})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => signOutSession()}
                  className="text-xs font-medium text-slate-500 hover:text-rose-600"
                >
                  Switch Account
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-700">
                  <div className="font-semibold text-slate-900">Ready to Enter</div>
                  <div className="text-slate-500">Defaults are pre-filled; customize below or enter immediately.</div>
                </div>
                <button
                  type="button"
                  onClick={handleUseDefaultProfile}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Use Default Institutional Officer Profile
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Designation / Role
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Enter your official designation..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {ROLE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDesignation(preset)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                          designation === preset
                            ? 'bg-rose-50 border-rose-300 text-rose-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Department / Directorate
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Enter department or directorate..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {DEPARTMENT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDepartment(preset)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                          department === preset
                            ? 'bg-rose-50 border-rose-300 text-rose-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Organization / Agency
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Enter sponsoring council, agency, or organization..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {ORG_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setOrganization(preset)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                          organization === preset
                            ? 'bg-rose-50 border-rose-300 text-rose-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Academic / Career Focus Track
                  </label>
                  <input
                    type="text"
                    value={careerFocus}
                    onChange={(e) => setCareerFocus(e.target.value)}
                    placeholder="e.g., Core & Emerging Engineering Placements"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <Building2 className="w-4 h-4" />
                Enter CampusIntel Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>CampusIntel · Government-Funded Institutional Intelligence & Placement Analytics</span>
        <span>Zero fabricated metrics · Verified 2021–2025 PDF source archives</span>
      </footer>
    </div>
  );
}
