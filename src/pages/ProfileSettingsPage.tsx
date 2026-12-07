import { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Eye,
  FileCheck2,
  Globe2,
  Info,
  LogOut,
  Palette,
  Save,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import { DEFAULT_INSTITUTIONAL_OFFICER, useWorkspace } from '../context/WorkspaceContext';
import type { ThemeMode } from '../types/campus';

export function ProfileSettingsPage() {
  const {
    sessionProfile,
    updateSessionProfile,
    signOutSession,
    theme,
    setTheme,
    accessibility,
    setAccessibility,
    languageRegion,
    setLanguageRegion,
    announce,
  } = useWorkspace();

  const [displayName, setDisplayName] = useState(
    sessionProfile?.displayName || DEFAULT_INSTITUTIONAL_OFFICER.displayName,
  );
  const [email, setEmail] = useState(sessionProfile?.email || DEFAULT_INSTITUTIONAL_OFFICER.email);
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
  const [bio, setBio] = useState(sessionProfile?.bio || DEFAULT_INSTITUTIONAL_OFFICER.bio);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSessionProfile({
      displayName: displayName.trim() || DEFAULT_INSTITUTIONAL_OFFICER.displayName,
      email: email.trim() || DEFAULT_INSTITUTIONAL_OFFICER.email,
      designation: designation.trim(),
      department: department.trim(),
      organization: organization.trim(),
      careerFocus: careerFocus.trim(),
      bio: bio.trim(),
    });
    const msg = 'Institutional officer profile saved.';
    setSavedNotice(msg);
    announce(msg);
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setSavedNotice('Please select an image under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSessionProfile({ photoDataUrl: reader.result });
        announce('Profile avatar updated.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleThemeSelect = (mode: ThemeMode) => {
    setTheme(mode);
    announce(`Appearance changed to ${mode === 'light' ? 'Light Clean' : 'Default Slate'} theme.`);
  };

  const initials = (displayName || 'IO')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Officer Profile, Workspace Settings & Governance
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage your institutional identity, appearance theme, regional preferences, accessibility controls, and platform governance records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOutSession()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out of Session
        </button>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {savedNotice}
        </div>
      )}

      {/* User Profile Card */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className="relative w-16 h-16 rounded-2xl bg-slate-900 text-white flex items-center justify-center overflow-hidden border border-slate-200 shrink-0">
              {sessionProfile?.photoDataUrl ? (
                <img
                  src={sessionProfile.photoDataUrl}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-xl font-bold">{initials}</span>
              )}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <User className="w-4 h-4 text-rose-600" />
                Institutional Officer Profile
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Used to populate authored partnership proposals and official placement outreach communications.
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  Upload Profile Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
                {sessionProfile?.photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateSessionProfile({ photoDataUrl: null })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Photo
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Save className="w-4 h-4" />
            Save Profile
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Official Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Designation / Role</label>
            <input
              type="text"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Department / Directorate</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Organization / Agency</label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Program & Career Track Focus</label>
            <input
              type="text"
              value={careerFocus}
              onChange={(e) => setCareerFocus(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Officer Mandate / Bio</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>
        </div>
      </form>

      {/* Theme, Language/Region & Accessibility Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Theme Selector (Default and Light ONLY) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-rose-600" />
            <h3 className="font-display text-sm font-bold text-slate-900">Workspace Appearance</h3>
          </div>
          <p className="text-xs text-slate-500">
            Select between Default institutional slate surface and high-clarity Light paper surface.
          </p>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => handleThemeSelect('default')}
              className={`w-full p-3 rounded-xl border text-left transition-colors ${
                theme === 'default'
                  ? 'border-rose-500 bg-rose-50/50'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">Default Theme</span>
                {theme === 'default' && (
                  <span className="text-[11px] font-semibold text-rose-700">Active</span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Cool institutional slate canvas (#F8FAFC) with crisp white analytical cards.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleThemeSelect('light')}
              className={`w-full p-3 rounded-xl border text-left transition-colors ${
                theme === 'light'
                  ? 'border-rose-500 bg-rose-50/50'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">Light Theme</span>
                {theme === 'light' && (
                  <span className="text-[11px] font-semibold text-rose-700">Active</span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Bright white surface (#FFFFFF) optimized for printed review and high-ambient rooms.
              </p>
            </button>
          </div>
        </div>

        {/* Language & Region */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-rose-600" />
            <h3 className="font-display text-sm font-bold text-slate-900">Language & Region</h3>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Display Language</label>
              <select
                value={languageRegion.language}
                onChange={(e) => setLanguageRegion({ ...languageRegion, language: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="English (India)">English (India)</option>
                <option value="English (United States)">English (United States)</option>
                <option value="English (United Kingdom)">English (United Kingdom)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Administrative Region & Timezone</label>
              <select
                value={languageRegion.region}
                onChange={(e) => setLanguageRegion({ ...languageRegion, region: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="India (IST · UTC+05:30)">India (IST · UTC+05:30)</option>
                <option value="South Asia Regional Hub">South Asia Regional Hub</option>
                <option value="Global Academic Standard (UTC)">Global Academic Standard (UTC)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date Format</label>
              <select
                value={languageRegion.dateFormat}
                onChange={(e) => setLanguageRegion({ ...languageRegion, dateFormat: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="DD MMM YYYY">DD MMM YYYY (06 Dec 2026)</option>
                <option value="YYYY-MM-DD">ISO (2026-12-06)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Accessibility */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-rose-600" />
            <h3 className="font-display text-sm font-bold text-slate-900">Accessibility Controls</h3>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Typography Scale</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['standard', 'large', 'xlarge'] as const).map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => {
                      setAccessibility({ ...accessibility, textScale: scale });
                      announce(`Text scale set to ${scale}.`);
                    }}
                    className={`py-1.5 rounded-lg border text-xs font-medium capitalize ${
                      accessibility.textScale === scale
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {scale === 'xlarge' ? 'XL' : scale}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
              <div>
                <div className="text-xs font-semibold text-slate-800">High Contrast Mode</div>
                <div className="text-[11px] text-slate-500">Strengthens borders & label legibility</div>
              </div>
              <input
                type="checkbox"
                checked={accessibility.highContrast}
                onChange={(e) => {
                  setAccessibility({ ...accessibility, highContrast: e.target.checked });
                  announce(`High contrast ${e.target.checked ? 'enabled' : 'disabled'}.`);
                }}
                className="w-4 h-4 accent-rose-600"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
              <div>
                <div className="text-xs font-semibold text-slate-800">Reduce Motion</div>
                <div className="text-[11px] text-slate-500">Disables transitions & animations</div>
              </div>
              <input
                type="checkbox"
                checked={accessibility.reducedMotion}
                onChange={(e) => {
                  setAccessibility({ ...accessibility, reducedMotion: e.target.checked });
                  announce(`Reduced motion ${e.target.checked ? 'enabled' : 'disabled'}.`);
                }}
                className="w-4 h-4 accent-rose-600"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Terms of Service & About CampusIntel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-rose-600" />
            <h3 className="font-display text-base font-bold text-slate-900">Terms of Service & Data Governance</h3>
          </div>
          <div className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
            <p>
              <strong>1. Public-Interest Accuracy Standard:</strong> All institutional placement rates, compensation figures, contact directories, and reference links presented in CampusIntel originate from verified institutional reports (2021–2025) or live-grounded institutional disclosures. Unverified or missing metrics are explicitly flagged as <em>Not Available in Source</em>.
            </p>
            <p>
              <strong>2. Responsible Institutional Communication:</strong> Outreach via Gmail, WhatsApp, or telephony must adhere to official academic partnership protocols and institutional privacy guidelines. Automated sends remain human-approved prior to dispatch.
            </p>
            <p>
              <strong>3. Auditability & Security:</strong> Workspace records, follow-up tasks, and partnership proposals remain scoped to the authenticated officer session with encrypted transport and zero browser-side secret exposure.
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-rose-600" />
            <h3 className="font-display text-base font-bold text-slate-900">About CampusIntel</h3>
          </div>
          <div className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
            <p>
              <strong>CampusIntel</strong> is a government-funded, public-interest Higher Education Institutional Intelligence & Academic Partnership SaaS built to eliminate fragmented spreadsheet reporting across engineering directorates, universities, and skill missions.
            </p>
            <p>
              By unifying audited multi-year placement disclosures (2021–2025), branch-level employability gap scoring, mathematical variance diagnostics, verified TPO contacts, and two-way partnership outreach into one transparent command center, academic officers can design targeted upskilling interventions backed by evidence.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                <Shield className="w-3 h-3 text-emerald-600" />
                Zero Fabricated Statistics
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                19 Verified Engineering Campuses
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
