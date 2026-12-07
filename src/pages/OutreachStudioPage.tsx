import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Inbox,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { firebaseProjectMeta } from '../lib/firebase';
import {
  buildGmailWebComposeUrl,
  buildMailtoUrl,
  buildWhatsAppUrl,
  createDraftViaGmailApi,
  fetchGmailInboxReplies,
  sendEmailViaGmailApi,
  type GmailReplySnippet,
} from '../lib/gmail';
import { exportCsvRows } from '../lib/exportDocs';
import type {
  CollegeContact,
  CommunicationLog,
  OutreachChannel,
  OutreachDirection,
  OutreachStatus,
  PdfExternalLink,
} from '../types/campus';

const CHANNEL_TABS: Array<{ id: OutreachChannel; label: string; icon: typeof Mail }> = [
  { id: 'gmail', label: 'Gmail Email', icon: Mail },
  { id: 'whatsapp', label: 'WhatsApp Handoff', icon: MessageSquare },
  { id: 'phone', label: 'Phone Call Script', icon: Phone },
  { id: 'advisor', label: 'Response & Next-Action Advisor', icon: Bot },
];

export function OutreachStudioPage() {
  const {
    colleges,
    scores,
    selectedCollegeId,
    setSelectedCollegeId,
    selectedBranch,
    setSelectedBranch,
    selectedAcademicYear,
    setSelectedAcademicYear,
    communicationLogs,
    sessionProfile,
    firebaseUser,
    gmailAccessToken,
    oauthError,
    clearOAuthError,
    connectGmailWorkspace,
    disconnectGmailWorkspace,
    createOrUpdateOutreachLog,
    updateOutreachLog,
    deleteOutreachLog,
    openCollegeProfile,
  } = useWorkspace();

  const [channel, setChannel] = useState<OutreachChannel>('gmail');
  const [tone, setTone] = useState('Consultative & Data-Backed');
  const [outreachNotes, setOutreachNotes] = useState('');

  const [subjectOrTitle, setSubjectOrTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientContact, setRecipientContact] = useState('');
  const [recommendedProgram, setRecommendedProgram] = useState('');

  // Verified PDF contacts & inline contact editing
  const [verifiedContacts, setVerifiedContacts] = useState<CollegeContact[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [externalLinks, setExternalLinks] = useState<PdfExternalLink[]>([]);
  const [contactMissingForChannel, setContactMissingForChannel] = useState(false);
  const [savingContact, setSavingContact] = useState(false);

  const [draftStatus, setDraftStatus] = useState<OutreachStatus>('Draft');
  const [generating, setGenerating] = useState(false);
  const [sendingAction, setSendingAction] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [sourcesInfo, setSourcesInfo] = useState<{
    activeCollege: string;
    activeBranch: string;
    ragCitations: Array<{ documentName: string; pageNumber: number; sectionTitle: string }>;
    sources: Array<{ title: string; url?: string; sourceType: string }>;
  } | null>(null);

  // Confirm modal before Gmail mutating send/draft
  const [pendingGmailAction, setPendingGmailAction] = useState<'send' | 'draft' | null>(null);

  // Two-way Incoming Reply loggers (Gmail & WhatsApp)
  const [inboundReplyOpen, setInboundReplyOpen] = useState(false);
  const [inboundSenderName, setInboundSenderName] = useState('');
  const [inboundSubject, setInboundSubject] = useState('');
  const [inboundBody, setInboundBody] = useState('');

  // Phone call outcome + two-way direction
  const [callDirection, setCallDirection] = useState<OutreachDirection>('outbound');
  const [callOutcome, setCallOutcome] = useState('Spoke to TPO — Interested');
  const [callOutcomeNotes, setCallOutcomeNotes] = useState('');

  // Advisor state
  const [advisorPrompt, setAdvisorPrompt] = useState('');
  const [replyText, setReplyText] = useState('');
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorResult, setAdvisorResult] = useState<{
    classification: string;
    recommendedChannelAndTiming: string;
    keyDataPointsToCite: string[];
    stepByStepNextActionPlan: string[];
    readyToUseMessage: string;
    suggestedSubject: string;
    suggestedChannel: OutreachChannel;
  } | null>(null);
  const [inboxReplies, setInboxReplies] = useState<GmailReplySnippet[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(false);

  // Log filters & detail modal
  const [logChannelFilter, setLogChannelFilter] = useState<string>('ALL');
  const [logDirectionFilter, setLogDirectionFilter] = useState<'ALL' | OutreachDirection>('ALL');
  const [logStatusFilter, setLogStatusFilter] = useState<string>('ALL');
  const [logSearch, setLogSearch] = useState('');
  const [inspectedLog, setInspectedLog] = useState<CommunicationLog | null>(null);

  const generateAbortRef = useRef<AbortController | null>(null);

  const activeCollege = useMemo(
    () => colleges.find((c) => c.id === selectedCollegeId) || colleges[0],
    [colleges, selectedCollegeId],
  );
  const activeScore = useMemo(
    () => scores.find((s) => s.collegeId === selectedCollegeId),
    [scores, selectedCollegeId],
  );
  const availableBranches = useMemo(() => {
    const list = activeScore?.offeredBranches?.length
      ? activeScore.offeredBranches
      : ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'AI-DS'];
    return Array.from(new Set(list));
  }, [activeScore]);

  // Helper to apply a contact record for the active channel without inventing fake info
  const applyContactForChannel = (
    contact: CollegeContact | null,
    targetChannel: OutreachChannel,
    collegeShortName?: string,
  ) => {
    if (!contact) {
      setSelectedContactId(null);
      setRecipientName(`${collegeShortName || 'Placement Cell'} T&P Office`);
      setRecipientContact('');
      setContactMissingForChannel(true);
      return;
    }
    setSelectedContactId(contact.id);
    setRecipientName(contact.name);
    if (targetChannel === 'gmail') {
      const em = contact.email?.trim() || '';
      setRecipientContact(em);
      setContactMissingForChannel(!em);
    } else if (targetChannel === 'whatsapp' || targetChannel === 'phone') {
      const ph = contact.phone?.trim() || '';
      setRecipientContact(ph);
      setContactMissingForChannel(!ph);
    } else {
      const fallback = contact.email?.trim() || contact.phone?.trim() || '';
      setRecipientContact(fallback);
      setContactMissingForChannel(!fallback);
    }
  };

  // Load verified PDF contacts & external links whenever college changes
  useEffect(() => {
    if (!selectedCollegeId) return;
    let cancelled = false;
    fetch(`/api/colleges/${encodeURIComponent(selectedCollegeId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const contacts: CollegeContact[] = data.contacts || [];
        setVerifiedContacts(contacts);
        setExternalLinks(data.externalLinks || []);

        const preferred =
          channel === 'gmail'
            ? contacts.find((c) => c.email) || contacts[0] || null
            : contacts.find((c) => c.phone) || contacts[0] || null;
        applyContactForChannel(preferred, channel, data.college?.shortName);
      })
      .catch(() => {
        if (!cancelled) {
          setVerifiedContacts([]);
          setExternalLinks([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCollegeId]);

  // Re-resolve selected contact's email or phone when switching channels
  useEffect(() => {
    if (channel === 'advisor') return;
    const current = verifiedContacts.find((c) => c.id === selectedContactId)
      || (channel === 'gmail'
        ? verifiedContacts.find((c) => c.email)
        : verifiedContacts.find((c) => c.phone))
      || verifiedContacts[0]
      || null;
    applyContactForChannel(current, channel, activeCollege?.shortName);
  }, [channel]);

  const handleGenerateDraft = async (
    targetChannel: OutreachChannel = channel === 'advisor' ? 'gmail' : channel,
    signal?: AbortSignal,
  ) => {
    if (!activeCollege) return;
    setGenerating(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/outreach/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          collegeId: activeCollege.id,
          branch: selectedBranch,
          academicYear: selectedAcademicYear,
          channel: targetChannel,
          tone,
          notes: outreachNotes,
          senderName: sessionProfile?.displayName,
          senderOrg: sessionProfile?.organization,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate draft');
      if (signal?.aborted) return;

      setSubjectOrTitle(data.subjectOrTitle || '');
      setDraftContent(data.content || '');
      if (data.recipientName && !recipientName) setRecipientName(data.recipientName);
      if (data.recipientContact && !recipientContact) {
        setRecipientContact(data.recipientContact);
        setContactMissingForChannel(false);
      }
      setRecommendedProgram(data.recommendedProgram || recommendedProgram);
      setDraftStatus('Draft');
      setSourcesInfo(data.debug || null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Draft generation failed',
      });
    } finally {
      if (!signal?.aborted) setGenerating(false);
    }
  };

  // Automatically generate grounded context draft on college/branch/year/channel/tone switch
  useEffect(() => {
    if (!activeCollege || channel === 'advisor') return;
    setAdvisorResult(null);
    if (activeScore) {
      const match = activeScore.branchRecommendations.find(
        (b) => b.branchCode.toUpperCase() === selectedBranch.toUpperCase(),
      );
      setRecommendedProgram(
        match?.recommendedProgramName || activeScore.primaryRecommendation.programName,
      );
    }

    if (generateAbortRef.current) generateAbortRef.current.abort();
    const controller = new AbortController();
    generateAbortRef.current = controller;
    const timer = setTimeout(() => {
      handleGenerateDraft(channel, controller.signal);
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedCollegeId, selectedBranch, selectedAcademicYear, channel, tone]);

  const handleSaveManualContact = async () => {
    if (!activeCollege) return;
    if (!recipientName.trim() || !recipientContact.trim()) {
      setActionBanner({
        type: 'error',
        text: 'Enter both a Contact Name and an Email/Phone value to save to this college.',
      });
      return;
    }
    setSavingContact(true);
    try {
      const isEmail = recipientContact.includes('@');
      if (selectedContactId) {
        const res = await fetch(`/api/contacts/${encodeURIComponent(selectedContactId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: recipientName.trim(),
            ...(isEmail ? { email: recipientContact.trim() } : { phone: recipientContact.trim() }),
          }),
        });
        if (!res.ok) throw new Error('Could not update contact');
      } else {
        const res = await fetch(`/api/colleges/${encodeURIComponent(activeCollege.id)}/contacts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: recipientName.trim(),
            role: 'Placement Coordinator (User Added)',
            email: isEmail ? recipientContact.trim() : null,
            phone: !isEmail ? recipientContact.trim() : null,
            isVerified: true,
          }),
        });
        if (!res.ok) throw new Error('Could not save contact');
      }
      const refreshed = await fetch(`/api/colleges/${encodeURIComponent(activeCollege.id)}`).then((r) => r.json());
      setVerifiedContacts(refreshed.contacts || []);
      setContactMissingForChannel(false);
      setActionBanner({
        type: 'success',
        text: `Saved contact details for ${recipientName.trim()} to ${activeCollege.shortName}.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Contact update failed',
      });
    } finally {
      setSavingContact(false);
    }
  };

  const handleApproveAndLog = async (
    status: OutreachStatus,
    outcome?: string,
    direction: OutreachDirection = 'outbound',
  ) => {
    if (!activeCollege || !draftContent.trim()) {
      setActionBanner({ type: 'error', text: 'Generate or write outreach content before logging.' });
      return;
    }
    const ch = channel === 'advisor' ? 'gmail' : channel;
    const saved = await createOrUpdateOutreachLog({
      collegeId: activeCollege.id,
      collegeName: activeCollege.name,
      branch: selectedBranch,
      academicYear: selectedAcademicYear,
      recipientName: recipientName || `${activeCollege.shortName} T&P Cell`,
      recipientContact: recipientContact || 'Not Listed in PDF',
      channel: ch,
      direction,
      status,
      subjectOrTitle: subjectOrTitle || `${activeCollege.shortName} (${selectedBranch}) Outreach`,
      content: draftContent,
      notes: outcome ? callOutcomeNotes : outreachNotes,
      callOutcome: outcome,
      sources: sourcesInfo?.sources || [],
      ragCitations: sourcesInfo?.ragCitations || [],
    });
    setDraftStatus(status);
    setActionBanner({
      type: 'success',
      text: `${direction === 'inbound' ? 'Inbound' : 'Outbound'} ${saved.channel.toUpperCase()} record saved (${status}) & synced with CRM Pipeline.`,
    });
  };

  const handleLogInboundReply = async () => {
    if (!activeCollege || !inboundBody.trim()) {
      setActionBanner({ type: 'error', text: 'Enter the received message/reply text before logging.' });
      return;
    }
    const ch: OutreachChannel = channel === 'whatsapp' ? 'whatsapp' : 'gmail';
    const saved = await createOrUpdateOutreachLog({
      collegeId: activeCollege.id,
      collegeName: activeCollege.name,
      branch: selectedBranch,
      academicYear: selectedAcademicYear,
      recipientName: inboundSenderName.trim() || recipientName || `${activeCollege.shortName} T&P Cell`,
      recipientContact: recipientContact || 'Not Listed in PDF',
      channel: ch,
      direction: 'inbound',
      status: 'Replied',
      subjectOrTitle:
        inboundSubject.trim() || `Inbound ${ch === 'whatsapp' ? 'WhatsApp' : 'Email'} Reply — ${activeCollege.shortName} (${selectedBranch})`,
      content: inboundBody.trim(),
      notes: `Logged incoming ${ch} reply for ${selectedBranch}`,
      sources: [],
      ragCitations: [],
    });
    setInboundBody('');
    setInboundSubject('');
    setInboundReplyOpen(false);
    setActionBanner({
      type: 'success',
      text: `Inbound ${saved.channel.toUpperCase()} reply logged & CRM moved to In Conversation.`,
    });
  };

  const executeConfirmedGmailAction = async () => {
    if (!pendingGmailAction || !gmailAccessToken) return;
    setSendingAction(true);
    setActionBanner(null);
    try {
      if (!recipientContact.includes('@')) {
        throw new Error('Enter a valid recipient email address before sending via Gmail.');
      }
      if (pendingGmailAction === 'send') {
        await sendEmailViaGmailApi({
          accessToken: gmailAccessToken,
          to: recipientContact,
          subject: subjectOrTitle || `${activeCollege?.shortName} (${selectedBranch}) Collaboration`,
          body: draftContent,
          fromEmail: firebaseUser?.email || undefined,
        });
        await handleApproveAndLog('Sent', undefined, 'outbound');
        setActionBanner({ type: 'success', text: `Sent via Gmail API to ${recipientContact} and logged.` });
      } else {
        await createDraftViaGmailApi({
          accessToken: gmailAccessToken,
          to: recipientContact,
          subject: subjectOrTitle || `${activeCollege?.shortName} (${selectedBranch}) Collaboration`,
          body: draftContent,
          fromEmail: firebaseUser?.email || undefined,
        });
        await handleApproveAndLog('Approved', undefined, 'outbound');
        setActionBanner({ type: 'success', text: `Saved to your Gmail Drafts folder and logged as Approved.` });
      }
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: `${err instanceof Error ? err.message : 'Gmail action failed'}. Use Gmail Web Compose fallback below if permissions are pending.`,
      });
    } finally {
      setSendingAction(false);
      setPendingGmailAction(null);
    }
  };

  const handleCopyText = async (txt: string, label: string) => {
    await navigator.clipboard.writeText(txt);
    setActionBanner({ type: 'success', text: `${label} copied to clipboard.` });
  };

  const handleRunAdvisor = async (promptOverride?: string) => {
    if (!activeCollege) return;
    setAdvisorLoading(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/outreach/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeId: activeCollege.id,
          branch: selectedBranch,
          promptOrScenario: promptOverride || advisorPrompt,
          replyText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Advisor failed');
      setAdvisorResult(data);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Advisor failed',
      });
    } finally {
      setAdvisorLoading(false);
    }
  };

  const handleFetchInboxReplies = async () => {
    if (!gmailAccessToken) return;
    setLoadingReplies(true);
    try {
      const list = await fetchGmailInboxReplies(gmailAccessToken, 'in:inbox');
      setInboxReplies(list);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to fetch Gmail replies',
      });
    } finally {
      setLoadingReplies(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return communicationLogs.filter((l) => {
      if (logChannelFilter !== 'ALL' && l.channel !== logChannelFilter) return false;
      const dir = l.direction === 'inbound' ? 'inbound' : 'outbound';
      if (logDirectionFilter !== 'ALL' && dir !== logDirectionFilter) return false;
      if (logStatusFilter !== 'ALL' && l.status !== logStatusFilter) return false;
      if (q) {
        const hay = `${l.collegeName} ${l.branch} ${l.recipientName} ${l.subjectOrTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [communicationLogs, logChannelFilter, logDirectionFilter, logStatusFilter, logSearch]);

  const gmailWebUrl = buildGmailWebComposeUrl({
    to: recipientContact.includes('@') ? recipientContact : '',
    subject: subjectOrTitle,
    body: draftContent,
  });
  const mailtoUrl = buildMailtoUrl({
    to: recipientContact.includes('@') ? recipientContact : '',
    subject: subjectOrTitle,
    body: draftContent,
  });

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      {/* Header + Gmail OAuth Connection Status */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Proposals &amp; Two-Way Outreach Studio
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Auto-resolved PDF contact details, context-grounded outbound drafts, and two-way inbound reply logging synced live with CRM Pipeline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {gmailAccessToken && firebaseUser ? (
            <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="font-semibold text-emerald-900">
                Gmail Connected: {firebaseUser.email}
              </span>
              <button
                onClick={() => disconnectGmailWorkspace()}
                className="text-emerald-700 hover:underline font-medium ml-1"
              >
                Disconnect
              </button>
            </div>
          ) : (
            <button
              onClick={() => connectGmailWorkspace()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 shadow-sm"
            >
              <Mail className="w-4 h-4 text-rose-600" />
              Connect Gmail Account
            </button>
          )}

          {activeCollege && (
            <button
              onClick={() => openCollegeProfile(activeCollege.id, 'proposal')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              Open Proposal Studio
            </button>
          )}
        </div>
      </div>

      {/* Graceful Gmail OAuth Error Banner */}
      {oauthError && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-display text-sm font-bold text-amber-950">
                  {oauthError.is403TestingMode
                    ? 'Google OAuth Access Blocked (Error 403 — App in Testing Mode)'
                    : 'Google Sign-In Interrupted — Fallback Mode Active'}
                </h3>
                <p className="text-xs text-amber-900 leading-relaxed">
                  {oauthError.is403TestingMode
                    ? `While this OAuth client is in Testing mode, Google only allows listed test accounts. To authorize your Gmail account on Cloud Project "${firebaseProjectMeta.projectId}":`
                    : oauthError.message}
                </p>
                {oauthError.is403TestingMode && (
                  <ol className="list-decimal list-inside text-xs text-amber-950 space-y-1 pt-1 font-medium">
                    <li>Open Google Cloud Console → APIs &amp; Services → OAuth consent screen.</li>
                    <li>Under &ldquo;Test users&rdquo;, click &ldquo;+ ADD USERS&rdquo; and add your Google email address.</li>
                    <li>Save and click &ldquo;Connect Gmail Account&rdquo; again.</li>
                  </ol>
                )}
                <p className="text-xs text-amber-800 pt-1">
                  Fallback Mode is active right now: generate branch-grounded emails, open in Gmail Web Compose or mailto:, copy drafts, and log outreach without blocking your workflow.
                </p>
              </div>
            </div>
            <button
              onClick={clearOAuthError}
              className="p-1 rounded-lg text-amber-700 hover:bg-amber-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Context Selector */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
              Target Institution (Auto-updates draft &amp; contacts)
            </label>
            <select
              value={selectedCollegeId}
              onChange={(e) => setSelectedCollegeId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none focus:border-rose-500"
            >
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.city})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
              Target Branch
            </label>
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none focus:border-rose-500"
            >
              {availableBranches.map((br) => (
                <option key={br} value={br}>
                  {br}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
              Academic Year
            </label>
            <select
              value={selectedAcademicYear}
              onChange={(e) => setSelectedAcademicYear(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none focus:border-rose-500"
            >
              <option value="2024-25">2024-25</option>
              <option value="2023-24">2023-24</option>
              <option value="2022-23">2022-23</option>
              <option value="2025-26">2025-26</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
              Tone / Variant
            </label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none focus:border-rose-500"
            >
              <option value="Consultative & Data-Backed">Consultative &amp; Data-Backed</option>
              <option value="Executive Brief (Principal/TPO)">Executive Brief (Principal/TPO)</option>
              <option value="Direct Placement-Gap Intervention">Direct Placement-Gap Intervention</option>
              <option value="Warm Follow-up Nudge">Warm Follow-up Nudge</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            value={outreachNotes}
            onChange={(e) => setOutreachNotes(e.target.value)}
            placeholder={`Optional context notes for ${activeCollege?.shortName || 'college'} (${selectedBranch}) — e.g., focus on VLSI labs, 60-student cohort...`}
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-rose-500"
          />
          <div className="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-800 shrink-0">
            Target: {activeCollege?.shortName} · {selectedBranch} · Fit: {recommendedProgram || 'Branch Track'}
          </div>
        </div>

        {/* Verified PDF Contacts Quick Picker */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-500">
            Verified Contacts in PDF ({verifiedContacts.length}):
          </span>
          {verifiedContacts.length === 0 ? (
            <span className="text-[11px] text-slate-400">
              Not Listed in PDF — enter recipient details below and click Save Contact.
            </span>
          ) : (
            verifiedContacts.map((ct) => {
              const active = ct.id === selectedContactId;
              const contactDisplay =
                channel === 'gmail'
                  ? ct.email || 'No Email in PDF'
                  : ct.phone || 'No Phone in PDF';
              return (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => applyContactForChannel(ct, channel, activeCollege?.shortName)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-semibold">{ct.name}</span>
                  <span className={active ? 'text-slate-300' : 'text-slate-500'}>
                    ({contactDisplay})
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Channel Workspace Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex flex-wrap gap-1.5">
            {CHANNEL_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setChannel(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    channel === tab.id
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {channel !== 'advisor' && (
            <div className="flex items-center gap-2">
              {(channel === 'gmail' || channel === 'whatsapp') && (
                <button
                  type="button"
                  onClick={() => setInboundReplyOpen((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                  Log Incoming {channel === 'gmail' ? 'Email' : 'WhatsApp'} Reply
                </button>
              )}
              <button
                onClick={() => handleGenerateDraft(channel)}
                disabled={generating}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-rose-400" />}
                Regenerate {channel === 'gmail' ? 'Email' : channel === 'whatsapp' ? 'WhatsApp' : 'Call Script'}
              </button>
            </div>
          )}
        </div>

        {actionBanner && (
          <div
            className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-xs border ${
              actionBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{actionBanner.text}</span>
            <button onClick={() => setActionBanner(null)} className="font-bold">
              ×
            </button>
          </div>
        )}

        {/* Two-Way Inbound Reply Box for Gmail / WhatsApp */}
        {inboundReplyOpen && (channel === 'gmail' || channel === 'whatsapp') && (
          <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                Log Incoming {channel === 'gmail' ? 'Email' : 'WhatsApp'} Reply from {activeCollege?.shortName}
              </div>
              <button
                type="button"
                onClick={() => setInboundReplyOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={inboundSenderName}
                onChange={(e) => setInboundSenderName(e.target.value)}
                placeholder={`Sender name (default: ${recipientName || 'T&P Officer'})`}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs outline-none"
              />
              <input
                value={inboundSubject}
                onChange={(e) => setInboundSubject(e.target.value)}
                placeholder="Reply subject / summary heading..."
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs outline-none"
              />
            </div>
            <textarea
              rows={3}
              value={inboundBody}
              onChange={(e) => setInboundBody(e.target.value)}
              placeholder={`Paste the incoming ${channel === 'gmail' ? 'email' : 'WhatsApp'} reply from the institution...`}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLogInboundReply}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save Inbound Reply &amp; Sync CRM
              </button>
              <button
                type="button"
                onClick={() => {
                  setReplyText(inboundBody);
                  setChannel('advisor');
                  handleRunAdvisor(`Analyze incoming ${channel} reply for ${activeCollege?.shortName} (${selectedBranch})`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <Bot className="w-3.5 h-3.5 text-rose-600" />
                Analyze Reply in Advisor
              </button>
            </div>
          </div>
        )}

        {channel !== 'advisor' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Recipient Name</label>
                <input
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="T&P Officer / Principal"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-rose-500"
                />
              </div>
              <div className="sm:col-span-5">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-medium text-slate-500">
                    {channel === 'gmail' ? 'Recipient Email' : 'Recipient Phone (+91...)'}
                  </label>
                  {contactMissingForChannel && (
                    <span className="text-[10px] font-semibold text-amber-700">
                      Not Listed in PDF — enter manually
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={recipientContact}
                    onChange={(e) => {
                      setRecipientContact(e.target.value);
                      if (e.target.value.trim()) setContactMissingForChannel(false);
                    }}
                    placeholder={
                      channel === 'gmail'
                        ? 'Not Listed in PDF — type verified email'
                        : 'Not Listed in PDF — type verified phone'
                    }
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono outline-none focus:border-rose-500"
                  />
                  <button
                    type="button"
                    disabled={savingContact}
                    onClick={handleSaveManualContact}
                    title="Save contact update to database"
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 shrink-0"
                  >
                    {selectedContactId ? <Save className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                    Save
                  </button>
                </div>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Draft Workflow Status</label>
                <div className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                  {generating ? 'Refreshing draft…' : draftStatus}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {channel === 'gmail' ? 'Email Subject Line' : 'Message / Script Title'}
              </label>
              <input
                value={subjectOrTitle}
                onChange={(e) => setSubjectOrTitle(e.target.value)}
                placeholder={`Context-grounded ${channel} draft for ${activeCollege?.shortName} (${selectedBranch})`}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {channel === 'gmail'
                  ? 'Email Body (Plain Text — Verified Institutional Data)'
                  : channel === 'whatsapp'
                    ? 'Conversational WhatsApp Handoff Message'
                    : 'Spoken Phone Call Script'}
              </label>
              <textarea
                rows={channel === 'whatsapp' ? 6 : 11}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                placeholder={`Your ${activeCollege?.shortName || 'college'} (${selectedBranch}) grounded outreach draft will appear here...`}
                className="w-full px-3.5 py-3 rounded-xl border border-slate-200 text-xs leading-relaxed text-slate-800 outline-none focus:border-rose-500"
              />
            </div>

            {/* Channel-Specific Action Bars */}
            {channel === 'gmail' && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  onClick={() => handleApproveAndLog('Approved', undefined, 'outbound')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve Draft
                </button>
                <button
                  onClick={() => {
                    if (!gmailAccessToken) {
                      setActionBanner({
                        type: 'error',
                        text: 'Connect Gmail first, or use "Gmail Web Compose" / "Copy Email" fallback.',
                      });
                      return;
                    }
                    setPendingGmailAction('send');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" />
                  Approve &amp; Send via Gmail
                </button>
                <button
                  onClick={() => {
                    if (!gmailAccessToken) {
                      setActionBanner({
                        type: 'error',
                        text: 'Connect Gmail first, or save locally via "Approve Draft".',
                      });
                      return;
                    }
                    setPendingGmailAction('draft');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  Save to Gmail Drafts
                </button>
                <a
                  href={gmailWebUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-rose-600" />
                  Gmail Web Compose
                </a>
                <a
                  href={mailtoUrl}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  mailto:
                </a>
                <button
                  onClick={() => handleCopyText(`Subject: ${subjectOrTitle}\n\n${draftContent}`, 'Email draft')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Email
                </button>
              </div>
            )}

            {channel === 'whatsapp' && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href={buildWhatsAppUrl(recipientContact, draftContent)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in WhatsApp (wa.me)
                </a>
                <button
                  onClick={() => handleCopyText(draftContent, 'WhatsApp message')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Message
                </button>
                <button
                  onClick={() => handleApproveAndLog('Sent', undefined, 'outbound')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Log Outbound WhatsApp Handoff
                </button>
              </div>
            )}

            {channel === 'phone' && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900">Log Two-Way Phone Call Outcome</div>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex p-0.5 rounded-lg bg-white border border-slate-200 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setCallDirection('outbound')}
                        className={`px-2.5 py-1 rounded-md font-semibold ${
                          callDirection === 'outbound' ? 'bg-slate-900 text-white' : 'text-slate-600'
                        }`}
                      >
                        Outbound Call
                      </button>
                      <button
                        type="button"
                        onClick={() => setCallDirection('inbound')}
                        className={`px-2.5 py-1 rounded-md font-semibold ${
                          callDirection === 'inbound' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                        }`}
                      >
                        Inbound Callback
                      </button>
                    </div>
                    <a
                      href={`tel:${recipientContact.replace(/[^+\d]/g, '')}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call {recipientContact || 'T&P Desk'}
                    </a>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={callOutcome}
                    onChange={(e) => setCallOutcome(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs outline-none"
                  >
                    <option value="Spoke to TPO — Interested">Spoke to TPO — Interested</option>
                    <option value="Requested Proposal Deck">Requested Proposal Deck</option>
                    <option value="Callback Scheduled">Callback Scheduled</option>
                    <option value="Inbound Inquiry from Campus">Inbound Inquiry from Campus</option>
                    <option value="Voicemail / Not Reachable">Voicemail / Not Reachable</option>
                  </select>
                  <input
                    value={callOutcomeNotes}
                    onChange={(e) => setCallOutcomeNotes(e.target.value)}
                    placeholder="Notes from conversation..."
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() =>
                      handleApproveAndLog(
                        callDirection === 'inbound' || callOutcome.includes('Interested') || callOutcome.includes('Proposal')
                          ? 'Replied'
                          : 'Follow-up Needed',
                        callOutcome,
                        callDirection,
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Log {callDirection === 'inbound' ? 'Inbound' : 'Outbound'} Call &amp; Sync CRM
                  </button>
                  <button
                    onClick={() => handleCopyText(draftContent, 'Call script')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Script
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Response & Next-Action Advisor */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {[
                'What Should We Do Next?',
                'TPO says they already have an aptitude vendor',
                'No response after initial proposal email (5 days)',
                'Principal requested batch fee breakdown & schedule',
              ].map((qp) => (
                <button
                  key={qp}
                  onClick={() => {
                    setAdvisorPrompt(qp);
                    handleRunAdvisor(qp);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
                >
                  {qp}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Scenario or Question for {activeCollege?.shortName} ({selectedBranch})
                </label>
                <textarea
                  rows={3}
                  value={advisorPrompt}
                  onChange={(e) => setAdvisorPrompt(e.target.value)}
                  placeholder="Ask e.g. Best follow-up sequence for ECE VLSI gap..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-rose-500"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Paste Prospect Reply / Notes (Optional)
                  </label>
                  {gmailAccessToken && (
                    <button
                      onClick={handleFetchInboxReplies}
                      disabled={loadingReplies}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      <Inbox className="w-3 h-3" />
                      {loadingReplies ? 'Fetching...' : 'Fetch Gmail Replies'}
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Paste TPO email or WhatsApp reply here to classify intent & craft next message..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {inboxReplies.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[11px] font-bold text-slate-700">Recent Gmail Inbox Messages (Click to Analyze)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {inboxReplies.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => setReplyText(`From: ${r.from}\nSubject: ${r.subject}\n${r.snippet}`)}
                      className="text-left p-2 rounded-lg bg-white border border-slate-200 hover:border-rose-400 text-xs"
                    >
                      <div className="font-semibold text-slate-900 truncate">{r.subject}</div>
                      <div className="text-[11px] text-slate-500 truncate">{r.from}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={() => handleRunAdvisor()}
              disabled={advisorLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              {advisorLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
              Analyze &amp; Recommend Next Action
            </button>

            {advisorResult && (
              <div className="p-5 rounded-2xl border border-rose-200 bg-rose-50/40 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold">
                    {advisorResult.classification}
                  </span>
                  <span className="text-xs font-mono text-slate-600">
                    Recommended Channel: {advisorResult.suggestedChannel.toUpperCase()}
                  </span>
                </div>

                <div className="text-xs text-slate-800 font-medium">
                  {advisorResult.recommendedChannelAndTiming}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="font-bold text-slate-900">Key Institutional Facts to Cite</div>
                    <ul className="list-disc list-inside space-y-1 text-slate-700">
                      {advisorResult.keyDataPointsToCite.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="font-bold text-slate-900">Step-by-Step Action Plan</div>
                    <ol className="list-decimal list-inside space-y-1 text-slate-700">
                      {advisorResult.stepByStepNextActionPlan.map((st, i) => (
                        <li key={i}>{st}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900">
                      Ready-to-Use Message ({advisorResult.suggestedSubject})
                    </div>
                    <button
                      onClick={() => {
                        setSubjectOrTitle(advisorResult.suggestedSubject);
                        setDraftContent(advisorResult.readyToUseMessage);
                        setDraftStatus('Pending Approval');
                        setChannel(advisorResult.suggestedChannel === 'advisor' ? 'gmail' : advisorResult.suggestedChannel);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      Load into Draft Editor
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                    {advisorResult.readyToUseMessage}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Verified Institutional Sources Used */}
        {(sourcesInfo || externalLinks.length > 0) && (
          <div className="border-t border-slate-100 pt-3">
            <button
              onClick={() => setSourcesOpen((p) => !p)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              {sourcesOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              Verified Sources Referenced ({(sourcesInfo?.ragCitations.length || 0) + externalLinks.length} records)
            </button>

            {sourcesOpen && (
              <div className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                <div className="text-[11px] font-semibold text-slate-700">
                  Target: {activeCollege?.name} ({selectedBranch})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(sourcesInfo?.ragCitations || []).map((c, idx) => (
                    <a
                      key={`pdf_${idx}`}
                      href={`/assets/aistudio/${encodeURIComponent(c.documentName)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 hover:border-rose-300 font-mono text-[11px] text-slate-700"
                    >
                      PDF: {c.documentName} p.{c.pageNumber}
                    </a>
                  ))}
                  {externalLinks.slice(0, 4).map((lk) => (
                    <a
                      key={lk.id}
                      href={lk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-rose-600 hover:underline text-[11px]"
                    >
                      {lk.label.slice(0, 44)}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Two-Way Communication Log Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Two-Way Communication Timeline ({filteredLogs.length})
            </h2>
            <p className="text-xs text-slate-500">
              Click any outbound or inbound entry to inspect, reply, update status, or sync CRM stage.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Filter logs..."
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs outline-none"
            />
            <select
              value={logDirectionFilter}
              onChange={(e) => setLogDirectionFilter(e.target.value as 'ALL' | OutreachDirection)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="ALL">All Directions</option>
              <option value="outbound">Outbound</option>
              <option value="inbound">Inbound Replies</option>
            </select>
            <select
              value={logChannelFilter}
              onChange={(e) => setLogChannelFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="ALL">All Channels</option>
              <option value="gmail">Gmail</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="phone">Phone</option>
            </select>
            <select
              value={logStatusFilter}
              onChange={(e) => setLogStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Pending Approval">Pending Approval</option>
              <option value="Approved">Approved</option>
              <option value="Sent">Sent</option>
              <option value="Replied">Replied</option>
              <option value="Follow-up Needed">Follow-up Needed</option>
            </select>
            <button
              onClick={() =>
                exportCsvRows(
                  'campusintel_communication_log.csv',
                  ['Timestamp', 'Direction', 'College', 'Branch', 'Channel', 'Status', 'Recipient', 'Subject'],
                  filteredLogs.map((l) => [
                    l.createdAt,
                    l.direction === 'inbound' ? 'Inbound' : 'Outbound',
                    l.collegeName,
                    l.branch,
                    l.channel,
                    l.status,
                    l.recipientName,
                    l.subjectOrTitle,
                  ]),
                )
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Direction</th>
                <th className="py-2.5 px-3">College &amp; Branch</th>
                <th className="py-2.5 px-3">Channel</th>
                <th className="py-2.5 px-3">Subject / Summary</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No outreach entries logged yet.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l) => {
                  const isInbound = l.direction === 'inbound';
                  return (
                    <tr
                      key={l.id}
                      onClick={() => setInspectedLog(l)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {l.createdAt.slice(0, 10)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            isInbound
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {isInbound ? <ArrowDownLeft className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
                          {isInbound ? 'Inbound' : 'Outbound'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{l.collegeName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {l.branch} · {l.recipientName}
                        </div>
                      </td>
                      <td className="py-3 px-3 uppercase font-mono text-[11px] font-semibold text-slate-700">
                        {l.channel}
                      </td>
                      <td className="py-3 px-3 max-w-sm truncate text-slate-700">{l.subjectOrTitle}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            l.status === 'Sent' || l.status === 'Replied'
                              ? 'bg-emerald-50 text-emerald-700'
                              : l.status === 'Approved'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {l.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Explicit Confirmation Dialog before Gmail Mutating Send / Draft */}
      {pendingGmailAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-rose-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-display text-base font-bold text-slate-900">
                {pendingGmailAction === 'send' ? 'Confirm Gmail Send' : 'Confirm Save to Gmail Drafts'}
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {pendingGmailAction === 'send'
                ? `Send "${subjectOrTitle}" to ${recipientContact} from ${firebaseUser?.email}?`
                : `Create a Gmail Draft addressed to ${recipientContact} in ${firebaseUser?.email}?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPendingGmailAction(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={executeConfirmedGmailAction}
                disabled={sendingAction}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                {sendingAction && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clickable Communication Log Detail Modal */}
      {inspectedLog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setInspectedLog(null)}
        >
          <div
            className="max-w-2xl w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="text-[11px] font-mono text-rose-600 font-semibold uppercase">
                  {inspectedLog.direction === 'inbound' ? 'INBOUND' : 'OUTBOUND'} · {inspectedLog.channel} · {inspectedLog.branch} · {inspectedLog.createdAt.slice(0, 16)}
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                  {inspectedLog.subjectOrTitle}
                </h3>
                <div className="text-xs text-slate-500">
                  {inspectedLog.collegeName} · {inspectedLog.direction === 'inbound' ? 'From' : 'To'}: {inspectedLog.recipientName} ({inspectedLog.recipientContact})
                </div>
              </div>
              <button
                onClick={() => setInspectedLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-line leading-relaxed">
              {inspectedLog.content}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={inspectedLog.status}
                  onChange={async (e) => {
                    const nextSt = e.target.value as OutreachStatus;
                    await updateOutreachLog(inspectedLog.id, { status: nextSt });
                    setInspectedLog({ ...inspectedLog, status: nextSt });
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
                >
                  {(['Draft', 'Pending Approval', 'Approved', 'Sent', 'Replied', 'Follow-up Needed'] as const).map((st) => (
                    <option key={st} value={st}>
                      Status: {st}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    setSelectedCollegeId(inspectedLog.collegeId);
                    setSelectedBranch(inspectedLog.branch);
                    setChannel(inspectedLog.channel === 'advisor' ? 'gmail' : inspectedLog.channel);
                    setSubjectOrTitle(inspectedLog.subjectOrTitle);
                    setDraftContent(inspectedLog.content);
                    setRecipientName(inspectedLog.recipientName);
                    setRecipientContact(inspectedLog.recipientContact === 'Not Listed in PDF' ? '' : inspectedLog.recipientContact);
                    setDraftStatus(inspectedLog.status);
                    setInspectedLog(null);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  Load into Editor
                </button>
              </div>

              <button
                onClick={async () => {
                  await deleteOutreachLog(inspectedLog.id);
                  setInspectedLog(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
