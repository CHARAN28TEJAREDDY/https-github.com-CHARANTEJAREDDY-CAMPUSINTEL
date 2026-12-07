export type CollegeType =
  | 'IIT'
  | 'NIT'
  | 'IIIT'
  | 'Deemed'
  | 'Private Autonomous'
  | 'State Govt';

export interface College {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  city: string;
  state: string;
  type: CollegeType;
  affiliation: string | null;
  establishedYear: number | null;
  naacGrade: string | null;
  naacScore: number | null;
  nbaAccredited: boolean;
  nirfRank: string | null;
  website: string | null;
  campusAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  totalIntake: number | null;
  placementRatePct: number | null;
  eligibleStudents: number | null;
  placedStudents: number | null;
  totalOffers: number | null;
  recruitersCount: number | null;
  avgPackageLpa: number | null;
  medianPackageLpa: number | null;
  highestPackageLpa: number | null;
  lowestPackageLpa: number | null;
  topRecruiters: string[];
  clubsSummary: string | null;
  trainingFocus: string | null;
  summary: string | null;
  sourceDocument: string | null;
  sourceType: 'pdf_report' | 'web_grounded' | 'tavily_web' | 'gemini_grounded' | 'manual';
  datasetSet?: 1 | 2;
  verifiedAt: string;
}

export interface BranchPlacement {
  id: string;
  collegeId: string;
  branchCode: string;
  branchName: string;
  academicYear: string;
  intakeCount: number | null;
  eligibleCount: number | null;
  placedCount: number | null;
  offersCount: number | null;
  placementRatePct: number | null;
  avgPackageLpa: number | null;
  medianPackageLpa: number | null;
  highestPackageLpa: number | null;
  topRecruiters: string[];
  notes: string | null;
}

export interface PlacementHistory {
  id: string;
  collegeId: string;
  academicYear: string;
  branchCode: string;
  placementRatePct: number | null;
  avgPackageLpa: number | null;
  medianPackageLpa: number | null;
  highestPackageLpa: number | null;
  offersCount: number | null;
  recruitersCount: number | null;
}

export interface CollegeContact {
  id: string;
  collegeId: string;
  name: string;
  role: string;
  department: string | null;
  email: string | null;
  phone: string | null;
  sourceDocument?: string | null;
  isVerified: boolean;
  isPrimary: boolean;
}

export interface PdfExternalLink {
  id: string;
  collegeId: string;
  collegeShortName?: string;
  collegeName?: string;
  documentName: string;
  pageNumber: number;
  academicYear: string;
  branchCode: string;
  label: string;
  url: string;
  category: 'placement' | 'portal' | 'map' | 'directory';
}

export interface PdfDocumentInfo {
  documentName: string;
  collegeId: string | null;
  collegeName: string;
  academicYear: string;
  pages: number;
  chunks: number;
  contactsCount: number;
  externalLinksCount: number;
  downloadUrl: string;
}

export interface FacultyMember {
  id: string;
  collegeId: string;
  department: string;
  name: string;
  designation: string;
  qualification: string | null;
  experienceYears: string | null;
}

export interface TrainingProgram {
  id: string;
  code: string;
  name: string;
  trackCategory: string;
  targetBranches: string[];
  durationWeeks: number;
  hours: number;
  deliveryMode: string;
  modules: string[];
  feePerStudentInr: number;
  problemSolved: string;
}

export interface BranchRecommendation {
  branchCode: string;
  branchName: string;
  academicYear: string;
  placementRatePct: number | null;
  placementGapPct: number | null;
  unplacedCount: number | null;
  avgPackageLpa: number | null;
  recommendedProgramCode: string;
  recommendedProgramName: string;
  trackCategory: string;
  durationWeeks?: number;
  hours?: number;
  deliveryMode?: string;
  rationale: string;
  priority: 'Critical' | 'High' | 'Growth';
}

export interface OpportunityScoreResult {
  collegeId: string;
  collegeName: string;
  shortName: string;
  city: string;
  state: string;
  type: CollegeType;
  totalScore: number;
  dataCompletenessPct: number;
  overallPlacementRatePct: number | null;
  avgPackageLpa: number | null;
  medianPackageLpa: number | null;
  highestPackageLpa: number | null;
  totalIntake: number | null;
  unplacedEstimatedCount: number | null;
  offeredBranches: string[];
  scoreBreakdown: {
    intakeScore: number | null;
    placementGapScore: number | null;
    packageGapScore: number | null;
    effectiveWeights: {
      intake: number;
      placementGap: number;
      packageGap: number;
    };
    availableFactors: string[];
    missingFactors: string[];
  };
  primaryRecommendation: {
    programCode: string;
    programName: string;
    trackCategory: string;
    targetBranches: string[];
    durationWeeks?: number;
    hours?: number;
    deliveryMode?: string;
    rationale: string;
  };
  branchRecommendations: BranchRecommendation[];
}

export interface RagChunk {
  id: string;
  documentName: string;
  collegeId: string | null;
  collegeName: string;
  academicYear: string;
  pageNumber: number;
  sectionTitle: string;
  content: string;
  score?: number;
}

export interface ProposalSection {
  id: string;
  title: string;
  content: string;
}

export interface ProposalCommercialTerms {
  feePerStudent: string;
  minimumBatchSize: string;
  totalEstimatedCost: string;
  paymentMilestones: string;
  taxes: string;
  trainingDuration: string;
  proposedStartDate: string;
}

export interface Proposal {
  id: string;
  refNumber: string;
  collegeId: string;
  collegeName: string;
  templateId: string;
  templateName: string;
  title: string;
  preparedByOrg: string;
  authorName: string;
  authorRole: string;
  authorEmail: string;
  authorPhone: string;
  branchFocus: string;
  recommendedPrograms: string[];
  commercialTerms: ProposalCommercialTerms;
  sections: ProposalSection[];
  version: number;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Sent';
  createdAt: string;
  updatedAt: string;
}

export type OutreachChannel = 'gmail' | 'whatsapp' | 'phone' | 'advisor';

export type OutreachDirection = 'outbound' | 'inbound';

export type OutreachStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Sent'
  | 'Logged'
  | 'Replied'
  | 'Follow-up Needed';

export interface CommunicationLog {
  id: string;
  ownerUid?: string;
  collegeId: string;
  collegeName: string;
  branch: string;
  academicYear?: string;
  recipientName: string;
  recipientContact: string;
  channel: OutreachChannel;
  direction?: OutreachDirection;
  status: OutreachStatus;
  subjectOrTitle: string;
  content: string;
  notes?: string;
  callOutcome?: string;
  sources: Array<{ title: string; url?: string; sourceType: string }>;
  ragCitations: Array<{ documentName: string; pageNumber: number; sectionTitle: string }>;
  tavilyQuery?: string;
  tavilyStatus?: string;
  cseStatus?: string;
  modelUsed?: string;
  createdAt: string;
  updatedAt: string;
}

export type CrmStage =
  | 'Identified'
  | 'Outreach Sent'
  | 'In Conversation'
  | 'Proposal Sent'
  | 'Follow-Up Due'
  | 'Partnered'
  | 'On Hold';

export interface CrmPipelineEntry {
  id: string;
  collegeId: string;
  collegeName: string;
  city: string;
  state: string;
  stage: CrmStage;
  manualStageOverride: boolean;
  priority: 'High' | 'Medium' | 'Low';
  opportunityScore: number;
  primaryBranch: string;
  lastContactedAt: string | null;
  lastChannel: OutreachChannel | null;
  latestActivitySummary: string;
  latestLogId: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  nextFollowUpDate: string | null;
  notes: string;
  doNotContact: boolean;
  updatedAt: string;
}

export interface FollowUpTask {
  id: string;
  collegeId: string;
  collegeName: string;
  branch: string;
  title: string;
  dueDate: string;
  dueTime: string;
  channel: OutreachChannel;
  status: 'Pending' | 'Completed';
  priority: 'High' | 'Medium' | 'Low';
  notes: string;
  createdAt: string;
}

export interface ResearchRun {
  id: string;
  query: string;
  mode: 'grounded' | 'autonomous';
  collegesAdded: number;
  recordsFound: number;
  sourcesUsed: string[];
  tavilyStatus: string;
  cseStatus: string;
  ragChunksCount: number;
  geminiModel: string;
  summary: string;
  citations: Array<{ title: string; url?: string; snippet?: string; sourceType: string }>;
  dataCaveats: string[];
  createdAt: string;
}

export type ThemeMode = 'default' | 'light';

export interface AccessibilitySettings {
  textScale: 'standard' | 'large' | 'xlarge';
  highContrast: boolean;
  reducedMotion: boolean;
}

export interface LanguageRegionSettings {
  language: string;
  region: string;
  dateFormat: string;
}

export interface UserSessionProfile {
  signedIn: boolean;
  authMethod: 'google' | 'email' | null;
  displayName: string;
  email: string;
  designation: string;
  department: string;
  organization: string;
  careerFocus: string;
  bio: string;
  photoDataUrl: string | null;
  onboardingCompleted: boolean;
}
