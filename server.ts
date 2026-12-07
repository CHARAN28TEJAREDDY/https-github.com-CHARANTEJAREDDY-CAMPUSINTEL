import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { initSchema, db } from './server/db';
import { ensureVerifiedPdfExtras, seedDatabase } from './server/seed';
import { getAllPdfDocuments, getRagStats, indexLocalAssetPdfs, indexPdfBuffer, searchRagChunks } from './server/rag';
import { computeOpportunityScores, getTrainingCatalog } from './server/scoring';
import {
  generateOutreachAdvisor,
  generateOutreachDraft,
  generatePlacementInsights,
  runResearchPipeline,
} from './server/research';
import { generateWithFallback, stripMarkdownFormatting } from './server/ai';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

// Initialize DB schema, seed institutional data, and index PDF RAG corpus
initSchema();
seedDatabase();
ensureVerifiedPdfExtras();
indexLocalAssetPdfs(false)
  .then((stats) => {
    ensureVerifiedPdfExtras();
    console.log(`[CampusIntel RAG] Indexed ${stats.filesIndexed} PDFs (${stats.totalChunks} chunks).`);
  })
  .catch((err) => {
    console.error('[CampusIntel RAG] Startup indexing warning:', err);
  });

function mapCollegeRow(row: Record<string, unknown>) {
  return {
    ...row,
    nbaAccredited: Boolean(row.nbaAccredited),
    topRecruiters: JSON.parse(String(row.topRecruitersJson || '[]')),
  };
}

function syncPipelineFromOutreachLog(log: {
  id: string;
  collegeId: string;
  collegeName: string;
  branch: string;
  channel: string;
  direction?: string;
  status: string;
  subjectOrTitle: string;
  recipientName: string;
  recipientContact: string;
  createdAt: string;
}) {
  const college = db.prepare('SELECT id, name, city, state FROM colleges WHERE id = ?').get(log.collegeId) as
    | { id: string; name: string; city: string; state: string }
    | undefined;
  const existing = db.prepare('SELECT * FROM crm_pipeline WHERE collegeId = ?').get(log.collegeId) as
    | { stage: string; manualStageOverride: number }
    | undefined;

  let derivedStage = existing?.stage || 'Identified';
  if (!existing || !existing.manualStageOverride) {
    if (log.status === 'Replied' || log.direction === 'inbound') derivedStage = 'In Conversation';
    else if (log.status === 'Follow-up Needed') derivedStage = 'Follow-Up Due';
    else if (log.status === 'Sent' || log.status === 'Logged' || log.status === 'Approved') {
      derivedStage = log.subjectOrTitle.toLowerCase().includes('proposal') ? 'Proposal Sent' : 'Outreach Sent';
    }
  }

  const dirPrefix = log.direction === 'inbound' ? 'INBOUND ' : '';
  const summary = `${dirPrefix}${log.channel.toUpperCase()} (${log.branch}) · ${log.status}: ${log.subjectOrTitle.slice(0, 72)}`;

  if (existing) {
    db.prepare(`
      UPDATE crm_pipeline
      SET stage = ?,
          lastContactedAt = ?,
          lastChannel = ?,
          latestActivitySummary = ?,
          latestLogId = ?,
          primaryBranch = ?,
          contactName = COALESCE(NULLIF(?, ''), contactName),
          updatedAt = ?
      WHERE collegeId = ?
    `).run(
      derivedStage,
      log.createdAt,
      log.channel,
      summary,
      log.id,
      log.branch || 'CSE',
      log.recipientName,
      new Date().toISOString(),
      log.collegeId,
    );
  } else {
    db.prepare(`
      INSERT INTO crm_pipeline (
        id, collegeId, collegeName, city, state, stage, manualStageOverride, priority,
        opportunityScore, primaryBranch, lastContactedAt, lastChannel, latestActivitySummary,
        latestLogId, contactName, contactEmail, contactPhone, nextFollowUpDate, notes, doNotContact, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 'High', 80, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?)
    `).run(
      `crm_${log.collegeId}`,
      log.collegeId,
      college?.name || log.collegeName,
      college?.city || 'India',
      college?.state || 'India',
      derivedStage,
      log.branch || 'CSE',
      log.createdAt,
      log.channel,
      summary,
      log.id,
      log.recipientName,
      log.recipientContact.includes('@') ? log.recipientContact : null,
      !log.recipientContact.includes('@') ? log.recipientContact : null,
      new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      new Date().toISOString(),
    );
  }
}

// Health & Readiness
app.get('/api/health', (_req, res) => {
  const ragStats = getRagStats();
  res.json({
    ok: true,
    ragChunks: ragStats.totalChunks,
    ragDocuments: ragStats.documents.length,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    hasTavilyKey: Boolean(process.env.TAVILY_API_KEY && process.env.TAVILY_API_KEY !== 'MY_TAVILY_API_KEY'),
    hasGoogleCseKey: Boolean(process.env.GOOGLE_CSE_API_KEY && process.env.GOOGLE_CSE_CX),
  });
});

// Dashboard KPIs
app.get('/api/dashboard', (_req, res) => {
  const totalColleges = (db.prepare('SELECT COUNT(*) as c FROM colleges').get() as { c: number }).c;
  const verifiedColleges = (db.prepare("SELECT COUNT(*) as c FROM colleges WHERE sourceType IN ('pdf_report', 'tavily_web', 'gemini_grounded', 'web_grounded')").get() as { c: number }).c;
  const proposalsCount = (db.prepare('SELECT COUNT(*) as c FROM proposals').get() as { c: number }).c;
  const pendingFollowups = db.prepare("SELECT * FROM followups WHERE status = 'Pending' ORDER BY dueDate ASC, dueTime ASC LIMIT 6").all();
  const totalPendingFollowups = (db.prepare("SELECT COUNT(*) as c FROM followups WHERE status = 'Pending'").get() as { c: number }).c;

  const scores = computeOpportunityScores();
  const crmRows = db.prepare('SELECT * FROM crm_pipeline').all() as Array<Record<string, unknown>>;
  const crmMap: Record<string, Record<string, unknown>> = {};
  for (const r of crmRows) {
    crmMap[String(r.collegeId)] = r;
  }

  const recommended = scores.slice(0, 5).map((s) => ({
    ...s,
    crmStage: String(crmMap[s.collegeId]?.stage || 'Not contacted'),
  }));

  const pipelineCounts = {
    prospecting: crmRows.filter((r) => ['Identified', 'Follow-Up Due'].includes(String(r.stage))).length,
    engaged: crmRows.filter((r) => ['Outreach Sent', 'In Conversation', 'Proposal Sent'].includes(String(r.stage))).length,
    partnered: crmRows.filter((r) => String(r.stage) === 'Partnered').length,
  };

  res.json({
    kpis: {
      collegesInWorkspace: totalColleges,
      profilesVerified: verifiedColleges,
      verifiedPct: totalColleges > 0 ? Math.round((verifiedColleges / totalColleges) * 100) : 0,
      proposalsDrafted: proposalsCount,
      followupsDue: totalPendingFollowups,
    },
    recommended,
    nextMoves: pendingFollowups,
    pipelineCounts,
    ragStats: getRagStats(),
  });
});

// Colleges Search & List
app.get('/api/colleges', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const state = String(req.query.state || '').trim();
  const city = String(req.query.city || '').trim();
  const type = String(req.query.type || '').trim();
  const branch = String(req.query.branch || '').trim();
  const limit = Math.min(100, Number(req.query.limit || 50));

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (q) {
    conditions.push('(lower(name) LIKE ? OR lower(shortName) LIKE ? OR lower(city) LIKE ? OR lower(state) LIKE ? OR lower(type) LIKE ? OR lower(summary) LIKE ?)');
    const pat = `%${q}%`;
    params.push(pat, pat, pat, pat, pat, pat);
  }
  if (state && state !== 'ALL') {
    conditions.push('state = ?');
    params.push(state);
  }
  if (city && city !== 'ALL') {
    conditions.push('city = ?');
    params.push(city);
  }
  if (type && type !== 'ALL') {
    conditions.push('type = ?');
    params.push(type);
  }
  if (branch && branch !== 'ALL') {
    conditions.push('id IN (SELECT collegeId FROM branch_placements WHERE upper(branchCode) = ?)');
    params.push(branch.toUpperCase());
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM colleges ${where} ORDER BY name ASC LIMIT ?`).all(...params, limit) as Array<Record<string, unknown>>;

  const scores = computeOpportunityScores();
  const scoreMap: Record<string, number> = {};
  const recMap: Record<string, string> = {};
  for (const s of scores) {
    scoreMap[s.collegeId] = s.totalScore;
    recMap[s.collegeId] = s.primaryRecommendation.programName;
  }

  res.json({
    colleges: rows.map((r) => ({
      ...mapCollegeRow(r),
      opportunityScore: scoreMap[String(r.id)] ?? 50,
      recommendedTrack: recMap[String(r.id)] ?? 'Applied Engineering Readiness',
    })),
  });
});

// Create / Add Institution (Deduplicated)
app.post('/api/colleges', (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const city = String(b.city || '').trim();
  const state = String(b.state || '').trim();
  if (!name || !city || !state) {
    res.status(400).json({ error: 'Institution name, city, and state are required.' });
    return;
  }

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);

  const dup = db
    .prepare('SELECT id, name FROM colleges WHERE id = ? OR lower(name) = ? LIMIT 1')
    .get(slug, name.toLowerCase()) as { id: string; name: string } | undefined;
  if (dup) {
    res.status(409).json({ error: `Institution "${dup.name}" already exists in the directory.`, existingId: dup.id });
    return;
  }

  const now = new Date().toISOString();
  const datasetSet = Number(b.datasetSet) === 1 ? 1 : 2;
  db.prepare(`
    INSERT INTO colleges (
      id, slug, name, shortName, city, state, type, affiliation, establishedYear,
      naacGrade, naacScore, nbaAccredited, nirfRank, website, campusAddress, latitude, longitude,
      totalIntake, placementRatePct, eligibleStudents, placedStudents, totalOffers, recruitersCount,
      avgPackageLpa, medianPackageLpa, highestPackageLpa, lowestPackageLpa, topRecruitersJson,
      clubsSummary, trainingFocus, summary, sourceDocument, sourceType, datasetSet, verifiedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug,
    slug,
    name,
    String(b.shortName || name).slice(0, 64),
    city,
    state,
    String(b.type || 'Private Autonomous'),
    b.affiliation ? String(b.affiliation) : null,
    typeof b.establishedYear === 'number' ? b.establishedYear : null,
    b.naacGrade ? String(b.naacGrade) : null,
    typeof b.naacScore === 'number' ? b.naacScore : null,
    b.nbaAccredited ? 1 : 0,
    b.nirfRank ? String(b.nirfRank) : null,
    b.website ? String(b.website) : null,
    b.campusAddress ? String(b.campusAddress) : `${city}, ${state}`,
    typeof b.latitude === 'number' ? b.latitude : null,
    typeof b.longitude === 'number' ? b.longitude : null,
    typeof b.totalIntake === 'number' ? b.totalIntake : null,
    typeof b.placementRatePct === 'number' ? b.placementRatePct : null,
    null,
    null,
    null,
    typeof b.recruitersCount === 'number' ? b.recruitersCount : null,
    typeof b.avgPackageLpa === 'number' ? b.avgPackageLpa : null,
    typeof b.medianPackageLpa === 'number' ? b.medianPackageLpa : null,
    typeof b.highestPackageLpa === 'number' ? b.highestPackageLpa : null,
    null,
    JSON.stringify(Array.isArray(b.topRecruiters) ? b.topRecruiters : []),
    b.clubsSummary ? String(b.clubsSummary) : null,
    b.trainingFocus ? String(b.trainingFocus) : null,
    b.summary ? String(b.summary) : `${name} (${city}, ${state}) institutional profile.`,
    b.sourceDocument ? String(b.sourceDocument) : null,
    String(b.sourceType || 'manual'),
    datasetSet,
    now,
  );

  db.prepare(`
    INSERT OR IGNORE INTO crm_pipeline (
      id, collegeId, collegeName, city, state, stage, manualStageOverride, priority,
      opportunityScore, primaryBranch, latestActivitySummary, updatedAt
    ) VALUES (?, ?, ?, ?, ?, 'Identified', 0, 'Medium', 72, 'CSE', 'Added to institutional directory', ?)
  `).run(`crm_${slug}`, slug, name, city, state, now);

  res.status(201).json({ ok: true, id: slug });
});

// Update Institution Record
app.put('/api/colleges/:id', (req, res) => {
  const existing = db.prepare('SELECT id FROM colleges WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'College not found' });
    return;
  }
  const b = req.body || {};
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE colleges SET
      name = COALESCE(?, name),
      shortName = COALESCE(?, shortName),
      city = COALESCE(?, city),
      state = COALESCE(?, state),
      type = COALESCE(?, type),
      affiliation = COALESCE(?, affiliation),
      naacGrade = COALESCE(?, naacGrade),
      nirfRank = COALESCE(?, nirfRank),
      website = COALESCE(?, website),
      campusAddress = COALESCE(?, campusAddress),
      totalIntake = COALESCE(?, totalIntake),
      placementRatePct = COALESCE(?, placementRatePct),
      avgPackageLpa = COALESCE(?, avgPackageLpa),
      medianPackageLpa = COALESCE(?, medianPackageLpa),
      highestPackageLpa = COALESCE(?, highestPackageLpa),
      summary = COALESCE(?, summary),
      verifiedAt = ?
    WHERE id = ?
  `).run(
    b.name ?? null,
    b.shortName ?? null,
    b.city ?? null,
    b.state ?? null,
    b.type ?? null,
    b.affiliation ?? null,
    b.naacGrade ?? null,
    b.nirfRank ?? null,
    b.website ?? null,
    b.campusAddress ?? null,
    typeof b.totalIntake === 'number' ? b.totalIntake : null,
    typeof b.placementRatePct === 'number' ? b.placementRatePct : null,
    typeof b.avgPackageLpa === 'number' ? b.avgPackageLpa : null,
    typeof b.medianPackageLpa === 'number' ? b.medianPackageLpa : null,
    typeof b.highestPackageLpa === 'number' ? b.highestPackageLpa : null,
    b.summary ?? null,
    now,
    req.params.id,
  );
  res.json({ ok: true });
});

// Add / Update Verified Contacts for a College
app.post('/api/colleges/:id/contacts', (req, res) => {
  const college = db.prepare('SELECT id, sourceDocument FROM colleges WHERE id = ?').get(req.params.id) as
    | { id: string; sourceDocument: string | null }
    | undefined;
  if (!college) {
    res.status(404).json({ error: 'College not found' });
    return;
  }
  const b = req.body || {};
  const name = String(b.name || '').trim();
  if (!name) {
    res.status(400).json({ error: 'Contact name is required' });
    return;
  }
  const id = b.id || `${req.params.id}__c_${Date.now()}`;
  db.prepare(`
    INSERT INTO college_contacts (id, collegeId, name, role, department, email, phone, isVerified, isPrimary, sourceDocument)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.params.id,
    name,
    String(b.role || 'Training & Placement Officer'),
    String(b.department || 'T&P Cell'),
    b.email ? String(b.email).trim() : null,
    b.phone ? String(b.phone).trim() : null,
    b.isVerified === false ? 0 : 1,
    b.isPrimary ? 1 : 0,
    b.sourceDocument ? String(b.sourceDocument) : college.sourceDocument || 'User Verified Entry',
  );
  res.status(201).json({ ok: true, id });
});

app.patch('/api/contacts/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM college_contacts WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Contact not found' });
    return;
  }
  const b = req.body || {};
  db.prepare(`
    UPDATE college_contacts SET
      name = COALESCE(?, name),
      role = COALESCE(?, role),
      department = COALESCE(?, department),
      email = COALESCE(?, email),
      phone = COALESCE(?, phone),
      isVerified = COALESCE(?, isVerified)
    WHERE id = ?
  `).run(
    b.name ?? null,
    b.role ?? null,
    b.department ?? null,
    b.email ?? null,
    b.phone ?? null,
    typeof b.isVerified === 'boolean' ? (b.isVerified ? 1 : 0) : null,
    req.params.id,
  );
  res.json({ ok: true });
});

// Single College 360 Profile
app.get('/api/colleges/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM colleges WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'College not found' });
    return;
  }

  const branches = (db.prepare('SELECT * FROM branch_placements WHERE collegeId = ? ORDER BY placementRatePct DESC').all(req.params.id) as Array<Record<string, unknown>>).map((b) => ({
    ...b,
    topRecruiters: JSON.parse(String(b.topRecruitersJson || '[]')),
  }));
  const history = db.prepare('SELECT * FROM placement_history WHERE collegeId = ? ORDER BY academicYear ASC').all(req.params.id);
  const contacts = (db.prepare('SELECT * FROM college_contacts WHERE collegeId = ? ORDER BY isPrimary DESC').all(req.params.id) as Array<Record<string, unknown>>).map((c) => ({
    ...c,
    isVerified: Boolean(c.isVerified),
    isPrimary: Boolean(c.isPrimary),
  }));
  const faculty = db.prepare('SELECT * FROM faculty_members WHERE collegeId = ?').all(req.params.id);
  const score = computeOpportunityScores().find((s) => s.collegeId === req.params.id) || null;
  const ragChunks = searchRagChunks({ collegeId: req.params.id, limit: 8 });
  const externalLinks = db
    .prepare('SELECT * FROM pdf_external_links WHERE collegeId = ? ORDER BY category ASC, pageNumber ASC')
    .all(req.params.id);

  res.json({
    college: mapCollegeRow(row),
    branches,
    history,
    contacts,
    faculty,
    opportunityScore: score,
    ragChunks,
    externalLinks,
  });
});

// Opportunity Scores & Training Catalog
app.get('/api/scores', (req, res) => {
  const intake = req.query.intakeWeight !== undefined ? Number(req.query.intakeWeight) : undefined;
  const placementGap = req.query.placementWeight !== undefined ? Number(req.query.placementWeight) : undefined;
  const packageGap = req.query.packageWeight !== undefined ? Number(req.query.packageWeight) : undefined;
  const scores = computeOpportunityScores({ intake, placementGap, packageGap });
  res.json({ scores, catalog: getTrainingCatalog() });
});

app.get('/api/training-catalog', (_req, res) => {
  res.json({ catalog: getTrainingCatalog() });
});

app.post('/api/training-catalog', (req, res) => {
  const { name, trackCategory, targetBranches, durationWeeks, hours, deliveryMode, modules, feePerStudentInr, problemSolved } = req.body || {};
  if (!name) {
    res.status(400).json({ error: 'Program name is required' });
    return;
  }
  const id = `prog_${Date.now()}`;
  const code = `TRK-CUS-${String(Date.now()).slice(-4)}`;
  db.prepare(`
    INSERT INTO training_catalog
    (id, code, name, trackCategory, targetBranchesJson, durationWeeks, hours, deliveryMode, modulesJson, feePerStudentInr, problemSolved)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    code,
    String(name),
    String(trackCategory || 'Software & Cloud'),
    JSON.stringify(Array.isArray(targetBranches) ? targetBranches : ['CSE', 'ECE']),
    Number(durationWeeks || 8),
    Number(hours || 96),
    String(deliveryMode || 'Hybrid Bootcamp'),
    JSON.stringify(Array.isArray(modules) ? modules : ['Core Foundations', 'Applied Labs', 'Capstone Project']),
    Number(feePerStudentInr || 5500),
    String(problemSolved || 'Custom campus employability training track'),
  );
  res.json({ ok: true, catalog: getTrainingCatalog() });
});

// Placement Analytics & Multi-Filter Endpoint
app.get('/api/placements/analytics', (req, res) => {
  const collegeId = String(req.query.collegeId || 'ALL');
  const compareCollegeId = String(req.query.compareCollegeId || 'ALL');
  const state = String(req.query.state || 'ALL');
  const city = String(req.query.city || 'ALL');
  const academicYear = String(req.query.academicYear || 'ALL');
  const branch = String(req.query.branch || 'ALL');
  const type = String(req.query.type || 'ALL');

  const allColleges = db.prepare('SELECT id, name, shortName, city, state, type, placementRatePct, avgPackageLpa, medianPackageLpa, highestPackageLpa, totalOffers, recruitersCount FROM colleges ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  const states = Array.from(new Set(allColleges.map((c) => String(c.state)))).sort();
  const cities = Array.from(new Set(allColleges.map((c) => String(c.city)))).sort();
  const types = Array.from(new Set(allColleges.map((c) => String(c.type)))).sort();
  const branchCodes = (db.prepare('SELECT DISTINCT branchCode FROM branch_placements ORDER BY branchCode ASC').all() as Array<{ branchCode: string }>).map((b) => b.branchCode);
  const years = (db.prepare('SELECT DISTINCT academicYear FROM placement_history ORDER BY academicYear ASC').all() as Array<{ academicYear: string }>).map((y) => y.academicYear);

  const selectedColleges = allColleges.filter((c) => {
    if (collegeId !== 'ALL') {
      if (compareCollegeId !== 'ALL' && compareCollegeId !== collegeId) {
        return c.id === collegeId || c.id === compareCollegeId;
      }
      return c.id === collegeId;
    }
    if (state !== 'ALL' && c.state !== state) return false;
    if (city !== 'ALL' && c.city !== city) return false;
    if (type !== 'ALL' && c.type !== type) return false;
    return true;
  });

  const ids = selectedColleges.map((c) => String(c.id));
  const branchRows =
    ids.length > 0
      ? (db
          .prepare(
            `SELECT bp.*, c.shortName as collegeShortName FROM branch_placements bp
             JOIN colleges c ON bp.collegeId = c.id
             WHERE bp.collegeId IN (${ids.map(() => '?').join(',')})
             ${branch !== 'ALL' ? 'AND upper(bp.branchCode) = ?' : ''}
             ORDER BY bp.placementRatePct DESC`,
          )
          .all(...(branch !== 'ALL' ? [...ids, branch.toUpperCase()] : ids)) as Array<Record<string, unknown>>)
      : [];

  const historyBranch = branch !== 'ALL' ? branch.toUpperCase() : 'ALL';
  const historyRows =
    ids.length > 0
      ? (db
          .prepare(
            `SELECT ph.*, c.shortName as collegeShortName FROM placement_history ph
             JOIN colleges c ON ph.collegeId = c.id
             WHERE ph.collegeId IN (${ids.map(() => '?').join(',')})
             AND upper(ph.branchCode) = ?
             ${academicYear !== 'ALL' ? 'AND ph.academicYear = ?' : ''}
             ORDER BY ph.academicYear ASC`,
          )
          .all(...(academicYear !== 'ALL' ? [...ids, historyBranch, academicYear] : [...ids, historyBranch])) as Array<Record<string, unknown>>)
      : [];

  const allScores = computeOpportunityScores();
  const branchRecommendations = allScores.filter((s) => ids.includes(s.collegeId));

  const verifiedPdfLinks =
    ids.length > 0
      ? (db
          .prepare(
            `SELECT l.*, c.shortName as collegeShortName
             FROM pdf_external_links l
             LEFT JOIN colleges c ON l.collegeId = c.id
             WHERE l.collegeId IN (${ids.map(() => '?').join(',')})
             ORDER BY CASE WHEN l.category = 'placement' THEN 0 WHEN l.category = 'portal' THEN 1 ELSE 2 END, l.pageNumber ASC`,
          )
          .all(...ids) as Array<Record<string, unknown>>)
      : [];

  res.json({
    filterOptions: {
      colleges: allColleges.map((c) => ({ id: c.id, name: c.name, shortName: c.shortName })),
      states,
      cities,
      types,
      branches: branchCodes,
      years,
    },
    colleges: selectedColleges,
    branchPlacements: branchRows.map((b) => ({
      ...b,
      topRecruiters: JSON.parse(String(b.topRecruitersJson || '[]')),
    })),
    history: historyRows,
    recommendations: branchRecommendations,
    verifiedPdfLinks,
  });
});

app.post('/api/placements/insights', async (req, res) => {
  try {
    const insights = await generatePlacementInsights(req.body || {});
    res.json(insights);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate placement insights' });
  }
});

// Research & Autonomous Grounded Pipeline
app.post('/api/research/grounded', async (req, res) => {
  try {
    const query = String(req.body?.query || '').trim();
    if (!query) {
      res.status(400).json({ error: 'Query is required' });
      return;
    }
    const result = await runResearchPipeline({ query, mode: 'grounded' });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Grounded research failed' });
  }
});

app.post('/api/research/autonomous', async (req, res) => {
  try {
    const query = String(req.body?.query || '').trim();
    if (!query) {
      res.status(400).json({ error: 'Query is required' });
      return;
    }
    const result = await runResearchPipeline({ query, mode: 'autonomous' });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Autonomous research failed' });
  }
});

app.get('/api/research/history', (_req, res) => {
  const rows = db.prepare('SELECT * FROM research_runs ORDER BY createdAt DESC LIMIT 25').all() as Array<Record<string, unknown>>;
  res.json({
    runs: rows.map((r) => ({
      ...r,
      sourcesUsed: JSON.parse(String(r.sourcesUsedJson || '[]')),
      citations: JSON.parse(String(r.citationsJson || '[]')),
      dataCaveats: JSON.parse(String(r.dataCaveatsJson || '[]')),
    })),
  });
});

// Institutional PDF Library & Document Search
app.get('/api/pdfs', (_req, res) => {
  res.json({
    documents: getAllPdfDocuments(),
    stats: getRagStats(),
  });
});

// RAG Knowledge Base Management & Search
app.get('/api/rag/stats', (_req, res) => {
  res.json(getRagStats());
});

app.get('/api/rag/search', (req, res) => {
  const chunks = searchRagChunks({
    query: String(req.query.q || ''),
    collegeId: req.query.collegeId ? String(req.query.collegeId) : undefined,
    branch: req.query.branch ? String(req.query.branch) : undefined,
    academicYear: req.query.academicYear ? String(req.query.academicYear) : undefined,
    limit: Number(req.query.limit || 10),
  });
  res.json({ chunks });
});

app.post('/api/rag/reindex', async (_req, res) => {
  try {
    const result = await indexLocalAssetPdfs(true);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Reindex failed' });
  }
});

app.post('/api/rag/upload', async (req, res) => {
  try {
    const { fileName, base64Pdf, collegeId, collegeName } = req.body || {};
    if (!fileName || !base64Pdf) {
      res.status(400).json({ error: 'fileName and base64Pdf are required' });
      return;
    }
    const cleanBase64 = String(base64Pdf).replace(/^data:application\/pdf;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    const result = await indexPdfBuffer(String(fileName), buffer, collegeId || null, collegeName || undefined);
    res.json({ ok: true, ...result, stats: getRagStats() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'PDF ingestion failed' });
  }
});

// Proposals Studio
app.get('/api/proposals', (req, res) => {
  const collegeId = req.query.collegeId ? String(req.query.collegeId) : null;
  const rows = collegeId
    ? (db.prepare('SELECT * FROM proposals WHERE collegeId = ? ORDER BY updatedAt DESC').all(collegeId) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM proposals ORDER BY updatedAt DESC').all() as Array<Record<string, unknown>>);

  res.json({
    proposals: rows.map((p) => ({
      ...p,
      recommendedPrograms: JSON.parse(String(p.recommendedProgramsJson || '[]')),
      commercialTerms: JSON.parse(String(p.commercialTermsJson || '{}')),
      sections: JSON.parse(String(p.sectionsJson || '[]')),
    })),
  });
});

app.post('/api/proposals', (req, res) => {
  const p = req.body || {};
  const id = p.id || `prop_${Date.now()}`;
  const now = new Date().toISOString();
  const refNumber = p.refNumber || `CI-${new Date().getFullYear()}-${String(p.collegeId || 'INST').slice(0, 6).toUpperCase()}-${String(Date.now()).slice(-3)}`;

  db.prepare(`
    INSERT INTO proposals (
      id, refNumber, collegeId, collegeName, templateId, templateName, title,
      preparedByOrg, authorName, authorRole, authorEmail, authorPhone, branchFocus,
      recommendedProgramsJson, commercialTermsJson, sectionsJson, version, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    refNumber,
    String(p.collegeId || ''),
    String(p.collegeName || ''),
    String(p.templateId || 'campus-training'),
    String(p.templateName || 'Campus Training Proposal'),
    String(p.title || `Campus Training Proposal — ${p.collegeName}`),
    String(p.preparedByOrg || 'CampusIntel Training Partners'),
    String(p.authorName || 'Teja'),
    String(p.authorRole || 'Workspace Admin'),
    String(p.authorEmail || 'phaneendrareddychelle24@gmail.com'),
    String(p.authorPhone || '+91-98490-00100'),
    String(p.branchFocus || 'CSE & ECE'),
    JSON.stringify(p.recommendedPrograms || []),
    JSON.stringify(p.commercialTerms || {}),
    JSON.stringify(p.sections || []),
    Number(p.version || 1),
    String(p.status || 'Draft'),
    now,
    now,
  );

  res.json({ ok: true, id, refNumber });
});

app.put('/api/proposals/:id', (req, res) => {
  const p = req.body || {};
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT version FROM proposals WHERE id = ?').get(req.params.id) as { version: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Proposal not found' });
    return;
  }
  const nextVersion = p.bumpVersion ? existing.version + 1 : Number(p.version || existing.version);

  db.prepare(`
    UPDATE proposals SET
      title = COALESCE(?, title),
      preparedByOrg = COALESCE(?, preparedByOrg),
      branchFocus = COALESCE(?, branchFocus),
      recommendedProgramsJson = COALESCE(?, recommendedProgramsJson),
      commercialTermsJson = COALESCE(?, commercialTermsJson),
      sectionsJson = COALESCE(?, sectionsJson),
      status = COALESCE(?, status),
      version = ?,
      updatedAt = ?
    WHERE id = ?
  `).run(
    p.title ?? null,
    p.preparedByOrg ?? null,
    p.branchFocus ?? null,
    p.recommendedPrograms ? JSON.stringify(p.recommendedPrograms) : null,
    p.commercialTerms ? JSON.stringify(p.commercialTerms) : null,
    p.sections ? JSON.stringify(p.sections) : null,
    p.status ?? null,
    nextVersion,
    now,
    req.params.id,
  );
  res.json({ ok: true, version: nextVersion });
});

app.post('/api/proposals/:id/improve', async (req, res) => {
  const { sectionTitle, currentContent, collegeName, branchFocus } = req.body || {};
  const ragChunks = searchRagChunks({ query: `${collegeName} ${branchFocus} ${sectionTitle}`, limit: 4 });
  const aiRes = await generateWithFallback({
    contents: `Improve this institutional partnership proposal section for ${collegeName} (${branchFocus} focus).
Section: ${sectionTitle}
Current Draft:
${currentContent}

RAG Citations:
${ragChunks.map((c) => `[${c.documentName} p.${c.pageNumber}] ${c.content.slice(0, 300)}`).join('\n')}

Write an executive, crisp, persuasive plain-prose revision (NO markdown ** asterisks).`,
  });

  res.json({
    improvedContent: stripMarkdownFormatting(aiRes.text || currentContent),
    modelUsed: aiRes.modelUsed,
    citations: ragChunks.map((c) => ({ documentName: c.documentName, pageNumber: c.pageNumber })),
  });
});

// Outreach Generation, Advisor & Communication Log
app.post('/api/outreach/generate', async (req, res) => {
  try {
    const result = await generateOutreachDraft(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Outreach generation failed' });
  }
});

app.post('/api/outreach/advisor', async (req, res) => {
  try {
    const result = await generateOutreachAdvisor(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Advisor generation failed' });
  }
});

app.get('/api/outreach/logs', (req, res) => {
  const collegeId = req.query.collegeId ? String(req.query.collegeId) : null;
  const rows = collegeId
    ? (db.prepare('SELECT * FROM outreach_logs WHERE collegeId = ? ORDER BY createdAt DESC').all(collegeId) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM outreach_logs ORDER BY createdAt DESC LIMIT 100').all() as Array<Record<string, unknown>>);

  res.json({
    logs: rows.map((l) => ({
      ...l,
      sources: JSON.parse(String(l.sourcesJson || '[]')),
      ragCitations: JSON.parse(String(l.ragCitationsJson || '[]')),
    })),
  });
});

app.post('/api/outreach/logs', (req, res) => {
  const b = req.body || {};
  const id = b.id || `log_${Date.now()}`;
  const now = b.createdAt || new Date().toISOString();
  const direction = b.direction === 'inbound' ? 'inbound' : 'outbound';
  const payload = {
    id,
    collegeId: String(b.collegeId || ''),
    collegeName: String(b.collegeName || ''),
    branch: String(b.branch || 'CSE'),
    academicYear: String(b.academicYear || '2024-25'),
    recipientName: String(b.recipientName || 'Placement Cell'),
    recipientContact: String(b.recipientContact || ''),
    channel: String(b.channel || 'gmail'),
    direction,
    status: String(b.status || (direction === 'inbound' ? 'Replied' : 'Pending Approval')),
    subjectOrTitle: stripMarkdownFormatting(String(b.subjectOrTitle || 'Campus Outreach')),
    content: stripMarkdownFormatting(String(b.content || '')),
    notes: String(b.notes || ''),
    callOutcome: b.callOutcome ? String(b.callOutcome) : null,
    sourcesJson: JSON.stringify(b.sources || []),
    ragCitationsJson: JSON.stringify(b.ragCitations || []),
    tavilyQuery: b.tavilyQuery ? String(b.tavilyQuery) : null,
    tavilyStatus: b.tavilyStatus ? String(b.tavilyStatus) : null,
    cseStatus: b.cseStatus ? String(b.cseStatus) : null,
    modelUsed: b.modelUsed ? String(b.modelUsed) : null,
    createdAt: now,
    updatedAt: now,
  };

  db.prepare(`
    INSERT OR REPLACE INTO outreach_logs (
      id, collegeId, collegeName, branch, academicYear, recipientName, recipientContact,
      channel, direction, status, subjectOrTitle, content, notes, callOutcome, sourcesJson,
      ragCitationsJson, tavilyQuery, tavilyStatus, cseStatus, modelUsed, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    payload.id, payload.collegeId, payload.collegeName, payload.branch, payload.academicYear,
    payload.recipientName, payload.recipientContact, payload.channel, payload.direction, payload.status,
    payload.subjectOrTitle, payload.content, payload.notes, payload.callOutcome,
    payload.sourcesJson, payload.ragCitationsJson, payload.tavilyQuery, payload.tavilyStatus,
    payload.cseStatus, payload.modelUsed, payload.createdAt, payload.updatedAt,
  );

  syncPipelineFromOutreachLog({
    id: payload.id,
    collegeId: payload.collegeId,
    collegeName: payload.collegeName,
    branch: payload.branch,
    channel: payload.channel,
    direction: payload.direction,
    status: payload.status,
    subjectOrTitle: payload.subjectOrTitle,
    recipientName: payload.recipientName,
    recipientContact: payload.recipientContact,
    createdAt: payload.createdAt,
  });

  res.json({ ok: true, id });
});

app.patch('/api/outreach/logs/:id', (req, res) => {
  const { status, notes, content, subjectOrTitle, direction } = req.body || {};
  const existing = db.prepare('SELECT * FROM outreach_logs WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Log not found' });
    return;
  }
  const now = new Date().toISOString();
  const nextDir = direction === 'inbound' || direction === 'outbound' ? direction : null;
  db.prepare(`
    UPDATE outreach_logs SET
      status = COALESCE(?, status),
      direction = COALESCE(?, direction),
      notes = COALESCE(?, notes),
      content = COALESCE(?, content),
      subjectOrTitle = COALESCE(?, subjectOrTitle),
      updatedAt = ?
    WHERE id = ?
  `).run(
    status ?? null,
    nextDir,
    notes ?? null,
    content ? stripMarkdownFormatting(String(content)) : null,
    subjectOrTitle ? stripMarkdownFormatting(String(subjectOrTitle)) : null,
    now,
    req.params.id,
  );

  syncPipelineFromOutreachLog({
    id: req.params.id,
    collegeId: String(existing.collegeId),
    collegeName: String(existing.collegeName),
    branch: String(existing.branch),
    channel: String(existing.channel),
    direction: String(nextDir || existing.direction || 'outbound'),
    status: String(status || existing.status),
    subjectOrTitle: String(subjectOrTitle || existing.subjectOrTitle),
    recipientName: String(existing.recipientName),
    recipientContact: String(existing.recipientContact),
    createdAt: now,
  });

  res.json({ ok: true });
});

app.delete('/api/outreach/logs/:id', (req, res) => {
  db.prepare('DELETE FROM outreach_logs WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// CRM Pipeline
app.get('/api/pipeline', (_req, res) => {
  const rows = db.prepare('SELECT * FROM crm_pipeline ORDER BY opportunityScore DESC, updatedAt DESC').all() as Array<Record<string, unknown>>;
  res.json({
    pipeline: rows.map((r) => ({
      ...r,
      manualStageOverride: Boolean(r.manualStageOverride),
      doNotContact: Boolean(r.doNotContact),
    })),
  });
});

app.patch('/api/pipeline/:collegeId', (req, res) => {
  const { stage, priority, nextFollowUpDate, notes, doNotContact } = req.body || {};
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE crm_pipeline SET
      stage = COALESCE(?, stage),
      manualStageOverride = CASE WHEN ? IS NOT NULL THEN 1 ELSE manualStageOverride END,
      priority = COALESCE(?, priority),
      nextFollowUpDate = COALESCE(?, nextFollowUpDate),
      notes = COALESCE(?, notes),
      doNotContact = COALESCE(?, doNotContact),
      updatedAt = ?
    WHERE collegeId = ?
  `).run(
    stage ?? null,
    stage ?? null,
    priority ?? null,
    nextFollowUpDate ?? null,
    notes ?? null,
    doNotContact !== undefined ? (doNotContact ? 1 : 0) : null,
    now,
    req.params.collegeId,
  );
  res.json({ ok: true });
});

// Follow-up Tasks
app.get('/api/followups', (_req, res) => {
  const rows = db.prepare('SELECT * FROM followups ORDER BY status DESC, dueDate ASC, dueTime ASC').all();
  res.json({ followups: rows });
});

app.post('/api/followups', (req, res) => {
  const b = req.body || {};
  const id = b.id || `fu_${Date.now()}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO followups (id, collegeId, collegeName, branch, title, dueDate, dueTime, channel, status, priority, notes, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)
  `).run(
    id,
    String(b.collegeId || ''),
    String(b.collegeName || ''),
    String(b.branch || 'ALL'),
    String(b.title || 'Follow-up task'),
    String(b.dueDate || now.slice(0, 10)),
    String(b.dueTime || '11:00 AM'),
    String(b.channel || 'gmail'),
    String(b.priority || 'Medium'),
    String(b.notes || ''),
    now,
  );
  res.json({ ok: true, id });
});

app.patch('/api/followups/:id', (req, res) => {
  const { status } = req.body || {};
  db.prepare('UPDATE followups SET status = ? WHERE id = ?').run(String(status || 'Completed'), req.params.id);
  res.json({ ok: true });
});

app.delete('/api/followups/:id', (req, res) => {
  db.prepare('DELETE FROM followups WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  let viteMounted = false;

  if (process.env.NODE_ENV !== 'production') {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      viteMounted = true;
    } catch (err) {
      console.warn('[CampusIntel] Vite middleware unavailable, falling back to static dist build:', err);
    }
  }

  if (!viteMounted) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusIntel full-stack server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
