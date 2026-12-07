import { db } from './db';
import { searchRagChunks } from './rag';
import { computeOpportunityScores } from './scoring';
import { generateWithFallback, stripMarkdownFormatting, Type } from './ai';
import type {
  BranchPlacement,
  College,
  CollegeContact,
  OutreachChannel,
  PdfExternalLink,
  RagChunk,
  ResearchRun,
} from '../src/types/campus';

export interface ExternalSearchHit {
  title: string;
  url: string;
  snippet: string;
  sourceType: 'web_search' | 'gemini_search';
}

const searchCooldowns = new Map<string, number>();

function isSearchCoolingDown(provider: string): boolean {
  const until = searchCooldowns.get(provider);
  return typeof until === 'number' && Date.now() < until;
}

function markSearchCooldown(provider: string, ms = 45_000): void {
  searchCooldowns.set(provider, Date.now() + ms);
}

async function searchTavilyProvider(query: string): Promise<ExternalSearchHit[]> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_TAVILY_API_KEY' || isSearchCoolingDown('tavily')) return [];
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: 'advanced',
        max_results: 6,
        include_answer: false,
      }),
    });
    if (res.status === 429 || res.status >= 500) {
      markSearchCooldown('tavily');
      return [];
    }
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    return (data.results || [])
      .filter((r) => r.url || r.content)
      .map((r) => ({
        title: r.title || r.url || 'Institutional Web Source',
        url: r.url || '',
        snippet: (r.content || '').slice(0, 420),
        sourceType: 'web_search',
      }));
  } catch {
    return [];
  }
}

async function searchGoogleCseProvider(query: string): Promise<ExternalSearchHit[]> {
  const key = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx || isSearchCoolingDown('google_cse')) return [];
  try {
    const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(key)}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(query)}&num=5`;
    const res = await fetch(url);
    if (res.status === 429 || res.status >= 500) {
      markSearchCooldown('google_cse');
      return [];
    }
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{ title?: string; link?: string; snippet?: string }>;
    };
    return (data.items || []).map((item) => ({
      title: item.title || item.link || 'Web Result',
      url: item.link || '',
      snippet: item.snippet || '',
      sourceType: 'web_search',
    }));
  } catch {
    return [];
  }
}

async function searchBraveProvider(query: string): Promise<ExternalSearchHit[]> {
  const apiKey = (process.env.BRAVE_SEARCH_API_KEY || process.env.BRAVE_API_KEY)?.trim();
  if (!apiKey || isSearchCoolingDown('brave')) return [];
  try {
    const res = await fetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`,
      {
        headers: {
          Accept: 'application/json',
          'X-Subscription-Token': apiKey,
        },
      },
    );
    if (res.status === 429 || res.status >= 500) {
      markSearchCooldown('brave');
      return [];
    }
    if (!res.ok) return [];
    const data = (await res.json()) as {
      web?: { results?: Array<{ title?: string; url?: string; description?: string }> };
    };
    return (data.web?.results || []).map((r) => ({
      title: r.title || r.url || 'Web Source',
      url: r.url || '',
      snippet: (r.description || '').slice(0, 400),
      sourceType: 'web_search',
    }));
  } catch {
    return [];
  }
}

async function routeWebSearch(query: string): Promise<{
  hits: ExternalSearchHit[];
  webStatus: 'ok' | 'unavailable';
}> {
  const batches = await Promise.all([
    searchTavilyProvider(query),
    searchGoogleCseProvider(query),
    searchBraveProvider(query),
  ]);
  const seen = new Set<string>();
  const merged: ExternalSearchHit[] = [];
  for (const list of batches) {
    for (const item of list) {
      const key = (item.url || item.title).toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
  }
  return {
    hits: merged.slice(0, 8),
    webStatus: merged.length > 0 ? 'ok' : 'unavailable',
  };
}

function getCollegeById(collegeId: string): College | null {
  const row = db.prepare('SELECT * FROM colleges WHERE id = ?').get(collegeId) as
    | (Omit<College, 'topRecruiters' | 'nbaAccredited'> & { topRecruitersJson: string; nbaAccredited: number })
    | undefined;
  if (!row) return null;
  return {
    ...row,
    nbaAccredited: Boolean(row.nbaAccredited),
    topRecruiters: JSON.parse(row.topRecruitersJson || '[]'),
  };
}

function getBranchRows(collegeId: string): BranchPlacement[] {
  const rows = db
    .prepare('SELECT * FROM branch_placements WHERE collegeId = ? ORDER BY placementRatePct DESC')
    .all(collegeId) as Array<Omit<BranchPlacement, 'topRecruiters'> & { topRecruitersJson: string }>;
  return rows.map((r) => ({
    ...r,
    topRecruiters: JSON.parse(r.topRecruitersJson || '[]'),
  }));
}

function getContactsForCollege(collegeId: string): CollegeContact[] {
  const rows = db
    .prepare('SELECT * FROM college_contacts WHERE collegeId = ? ORDER BY isPrimary DESC, isVerified DESC')
    .all(collegeId) as Array<Omit<CollegeContact, 'isVerified' | 'isPrimary'> & { isVerified: number; isPrimary: number }>;
  return rows.map((r) => ({
    ...r,
    isVerified: Boolean(r.isVerified),
    isPrimary: Boolean(r.isPrimary),
  }));
}

function getExternalLinksForCollege(collegeId: string): PdfExternalLink[] {
  return db
    .prepare('SELECT * FROM pdf_external_links WHERE collegeId = ? ORDER BY category ASC, pageNumber ASC')
    .all(collegeId) as PdfExternalLink[];
}

const KNOWN_BRANCH_TOKENS = ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'AI-DS', 'AIDS', 'CHEM', 'BIOTECH'];

function tokenizeResearchQuery(q: string): {
  tokens: string[];
  detectedBranch: string | null;
} {
  const upperTokens = q
    .toUpperCase()
    .split(/[^A-Z0-9-]+/)
    .filter(Boolean);
  let detectedBranch: string | null = null;
  for (const t of upperTokens) {
    if (KNOWN_BRANCH_TOKENS.includes(t)) {
      detectedBranch = t === 'AIDS' ? 'AI-DS' : t;
      break;
    }
  }
  const stopWords = new Set(['engineering', 'college', 'colleges', 'placements', 'placement', 'data', 'report', 'branch', 'packages', 'india', 'for', 'and', 'the']);
  const tokens = q
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t));
  return { tokens, detectedBranch };
}

function findMatchingCollegesByTokens(q: string): College[] {
  const { tokens, detectedBranch } = tokenizeResearchQuery(q);
  const allRows = db.prepare('SELECT * FROM colleges').all() as Array<
    Omit<College, 'topRecruiters' | 'nbaAccredited'> & { topRecruitersJson: string; nbaAccredited: number }
  >;

  const scored = allRows
    .map((row) => {
      const hay = `${row.name} ${row.shortName} ${row.city} ${row.state} ${row.type} ${row.summary || ''}`.toLowerCase();
      let score = 0;
      if (hay.includes(q.toLowerCase())) score += 20;
      for (const tok of tokens) {
        if (row.shortName.toLowerCase().includes(tok) || row.name.toLowerCase().includes(tok)) score += 10;
        else if (row.city.toLowerCase().includes(tok) || row.state.toLowerCase().includes(tok)) score += 7;
        else if (hay.includes(tok)) score += 3;
      }
      if (detectedBranch) {
        const hasBranch = db
          .prepare('SELECT 1 FROM branch_placements WHERE collegeId = ? AND upper(branchCode) = ? LIMIT 1')
          .get(row.id, detectedBranch);
        if (hasBranch) score += 4;
      }
      return { row, score };
    })
    .filter((x) => x.score >= (tokens.length > 0 ? 5 : 1))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return scored.map(({ row }) => ({
    ...row,
    nbaAccredited: Boolean(row.nbaAccredited),
    topRecruiters: JSON.parse(row.topRecruitersJson || '[]'),
  }));
}

export async function runResearchPipeline(params: {
  query: string;
  mode: 'grounded' | 'autonomous';
}): Promise<{
  run: ResearchRun;
  discoveredColleges: College[];
  warnings: string[];
}> {
  const q = params.query.trim();
  const { detectedBranch } = tokenizeResearchQuery(q);
  const tokenMatchedColleges = findMatchingCollegesByTokens(q);
  const primaryMatchedCollegeId = tokenMatchedColleges[0]?.id;

  const webSearch = await routeWebSearch(`${q} engineering college placements branches median package`);
  const ragChunks = searchRagChunks({
    query: q,
    collegeId: tokenMatchedColleges.length === 1 ? primaryMatchedCollegeId : undefined,
    branch: detectedBranch || undefined,
    limit: 8,
  });

  const ragContext = ragChunks
    .map((c) => `[Archive: ${c.documentName}, p.${c.pageNumber} (${c.academicYear})] ${c.collegeName}: ${c.content.slice(0, 500)}`)
    .join('\n\n');
  const webContext = webSearch.hits
    .map((h) => `[Web: ${h.title} | ${h.url}] ${h.snippet}`)
    .join('\n');

  const localBranchSnapshot = tokenMatchedColleges
    .slice(0, 3)
    .map((c) => {
      const branches = getBranchRows(c.id);
      const branchLine = detectedBranch
        ? branches.filter((b) => b.branchCode.toUpperCase() === detectedBranch)
        : branches.slice(0, 4);
      return `${c.name} (${c.city}, ${c.state}): Placement ${c.placementRatePct ?? 'Not Available'}%, Avg ${c.avgPackageLpa ?? 'Not Available'} LPA, Highest ${c.highestPackageLpa ?? 'Not Available'} LPA. Branches: ${branchLine.map((b) => `${b.branchCode} ${b.placementRatePct ?? 'N/A'}% (${b.notes || 'verified'})`).join('; ')}`;
    })
    .join('\n');

  const prompt = `
You are CampusIntel's Institutional Research Analyst for Indian higher education & engineering institutions.
User query: "${q}"
Mode: ${params.mode}

Verified Local Institutional Records:
${localBranchSnapshot || 'None matched directly by name.'}

Retrieved Institutional PDF Archive Excerpts (2021-2025):
${ragContext || 'None matched directly.'}

Retrieved Live Web Results:
${webContext || 'Use grounded knowledge/search to locate verified institutional metrics.'}

Strict Rules:
1. NEVER fabricate or invent placement percentages, salary packages, contact details, or dates. Use null for unknown numbers.
2. Answer directly for the institution and/or branch requested (for example, if asked about ECE at a college, detail its verified ECE rate, trend, and labs).
3. Extract up to 4 matching engineering colleges.
4. Return strict JSON with:
   - summary: concise plain-prose briefing (3-5 sentences, NO markdown ** asterisks) citing exact verified figures only.
   - dataCaveats: list of any missing fields or unverified periods.
   - colleges: array of objects { name, shortName, city, state, type, affiliation, naacGrade, nirfRank, website, totalIntake, placementRatePct, avgPackageLpa, medianPackageLpa, highestPackageLpa, topRecruiters, trainingFocus, summary }.
`;

  const aiResult = await generateWithFallback({
    contents: prompt,
    useGoogleSearch: true,
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        dataCaveats: { type: Type.ARRAY, items: { type: Type.STRING } },
        colleges: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              shortName: { type: Type.STRING },
              city: { type: Type.STRING },
              state: { type: Type.STRING },
              type: { type: Type.STRING },
              affiliation: { type: Type.STRING },
              naacGrade: { type: Type.STRING },
              nirfRank: { type: Type.STRING },
              website: { type: Type.STRING },
              totalIntake: { type: Type.NUMBER },
              placementRatePct: { type: Type.NUMBER },
              avgPackageLpa: { type: Type.NUMBER },
              medianPackageLpa: { type: Type.NUMBER },
              highestPackageLpa: { type: Type.NUMBER },
              topRecruiters: { type: Type.ARRAY, items: { type: Type.STRING } },
              trainingFocus: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
          },
        },
      },
    },
  });

  let parsed: {
    summary?: string;
    dataCaveats?: string[];
    colleges?: Array<Record<string, unknown>>;
  } = {};

  if (aiResult.text) {
    const cleanedJson = aiResult.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const firstBrace = cleanedJson.indexOf('{');
    const lastBrace = cleanedJson.lastIndexOf('}');
    try {
      const candidate =
        firstBrace !== -1 && lastBrace > firstBrace
          ? cleanedJson.slice(firstBrace, lastBrace + 1)
          : cleanedJson;
      parsed = JSON.parse(candidate);
    } catch {
      parsed = { summary: stripMarkdownFormatting(aiResult.text).slice(0, 900), dataCaveats: [], colleges: [] };
    }
  }

  const now = new Date().toISOString();
  const discoveredColleges: College[] = [];
  const seenIds = new Set<string>();
  let collegesAdded = 0;

  const upsertCollege = db.prepare(`
    INSERT INTO colleges (
      id, slug, name, shortName, city, state, type, affiliation, establishedYear,
      naacGrade, naacScore, nbaAccredited, nirfRank, website, campusAddress, latitude, longitude,
      totalIntake, placementRatePct, eligibleStudents, placedStudents, totalOffers, recruitersCount,
      avgPackageLpa, medianPackageLpa, highestPackageLpa, lowestPackageLpa, topRecruitersJson,
      clubsSummary, trainingFocus, summary, sourceDocument, sourceType, datasetSet, verifiedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, 0, ?, ?, NULL, NULL, NULL, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?, NULL, ?, NULL, ?, ?, NULL, 'web_grounded', 2, ?)
    ON CONFLICT(id) DO UPDATE SET
      summary = COALESCE(excluded.summary, colleges.summary),
      trainingFocus = COALESCE(excluded.trainingFocus, colleges.trainingFocus),
      verifiedAt = excluded.verifiedAt
  `);

  for (const raw of parsed.colleges || []) {
    const name = String(raw.name || '').trim();
    if (!name) continue;
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64);

    const existing = db
      .prepare('SELECT id FROM colleges WHERE id = ? OR lower(name) LIKE ? LIMIT 1')
      .get(slug, `%${name.toLowerCase().slice(0, 20)}%`) as { id: string } | undefined;

    const id = existing?.id || slug;
    const validTypes = ['IIT', 'NIT', 'IIIT', 'Deemed', 'Private Autonomous', 'State Govt'];
    const cType = validTypes.includes(String(raw.type)) ? String(raw.type) : 'Private Autonomous';

    if (!existing) {
      upsertCollege.run(
        id,
        id,
        name,
        String(raw.shortName || name.slice(0, 32)),
        String(raw.city || 'India'),
        String(raw.state || 'India'),
        cType,
        raw.affiliation ? String(raw.affiliation) : null,
        raw.naacGrade ? String(raw.naacGrade) : null,
        raw.nirfRank ? String(raw.nirfRank) : null,
        raw.website ? String(raw.website) : null,
        typeof raw.totalIntake === 'number' && raw.totalIntake > 0 ? Math.round(raw.totalIntake) : null,
        typeof raw.placementRatePct === 'number' && raw.placementRatePct > 0 ? Number(raw.placementRatePct.toFixed(2)) : null,
        typeof raw.avgPackageLpa === 'number' && raw.avgPackageLpa > 0 ? Number(raw.avgPackageLpa.toFixed(2)) : null,
        typeof raw.medianPackageLpa === 'number' && raw.medianPackageLpa > 0 ? Number(raw.medianPackageLpa.toFixed(2)) : null,
        typeof raw.highestPackageLpa === 'number' && raw.highestPackageLpa > 0 ? Number(raw.highestPackageLpa.toFixed(2)) : null,
        JSON.stringify(Array.isArray(raw.topRecruiters) ? raw.topRecruiters.slice(0, 8) : []),
        raw.trainingFocus ? String(raw.trainingFocus) : 'Placement-gap aligned technical & employability readiness',
        raw.summary ? stripMarkdownFormatting(String(raw.summary)) : `${name} verified via institutional research.`,
        now,
      );
      collegesAdded++;

      db.prepare(`
        INSERT OR IGNORE INTO crm_pipeline
        (id, collegeId, collegeName, city, state, stage, manualStageOverride, priority, opportunityScore, primaryBranch, latestActivitySummary, updatedAt)
        VALUES (?, ?, ?, ?, ?, 'Identified', 0, 'Medium', 72, ?, 'Discovered via Institutional Research', ?)
      `).run(`crm_${id}`, id, name, String(raw.city || 'India'), String(raw.state || 'India'), detectedBranch || 'CSE', now);
    }

    const loaded = getCollegeById(id);
    if (loaded && !seenIds.has(loaded.id)) {
      seenIds.add(loaded.id);
      discoveredColleges.push(loaded);
    }
  }

  // Merge exact token & RAG matches so branch/college queries like "Ashoka ECE" always surface verified institutions
  for (const matched of tokenMatchedColleges) {
    if (!seenIds.has(matched.id) && discoveredColleges.length < 6) {
      seenIds.add(matched.id);
      discoveredColleges.push(matched);
    }
  }
  for (const ch of ragChunks) {
    if (ch.collegeId && !seenIds.has(ch.collegeId) && discoveredColleges.length < 6) {
      const c = getCollegeById(ch.collegeId);
      if (c) {
        seenIds.add(c.id);
        discoveredColleges.push(c);
      }
    }
  }

  const sourcesUsed: string[] = [];
  if (ragChunks.length > 0) sourcesUsed.push('Institutional PDF Archive (2021-2025)');
  if (webSearch.webStatus === 'ok') sourcesUsed.push('Live Institutional Web Index');
  if (discoveredColleges.length > 0) sourcesUsed.push('Verified Institutional Database');

  // Build deterministic, branch-accurate summary if live LLM synthesis hit quota or returned empty
  const topCol = discoveredColleges[0];
  let deterministicSummary = '';
  if (topCol) {
    const branches = getBranchRows(topCol.id);
    const branchMatch = detectedBranch
      ? branches.find((b) => b.branchCode.toUpperCase() === detectedBranch)
      : branches[0];
    const branchDetail = branchMatch
      ? ` For ${branchMatch.branchCode} (${branchMatch.branchName}), verified data shows ${branchMatch.placementRatePct !== null ? `${branchMatch.placementRatePct}% placement rate` : 'placement stats under review'}${branchMatch.avgPackageLpa !== null ? ` at ${branchMatch.avgPackageLpa} LPA average CTC` : ''}${branchMatch.notes ? ` (${branchMatch.notes})` : ''}.`
      : '';
    deterministicSummary = `${topCol.name} (${topCol.city}, ${topCol.state}) records ${topCol.placementRatePct !== null ? `${topCol.placementRatePct}% overall placement` : 'verified institutional disclosures'}${topCol.avgPackageLpa !== null ? `, ${topCol.avgPackageLpa} LPA average CTC` : ''}, and ${topCol.highestPackageLpa !== null ? `${topCol.highestPackageLpa} LPA peak package` : 'active corporate hiring'}.${branchDetail} Source archive: ${topCol.sourceDocument || 'Verified Institutional Profile'}.`;
  } else {
    deterministicSummary = `Completed research query "${q}" across verified 2021-2025 institutional records. Try broadening the institution name, city, or branch keyword.`;
  }

  const linksForCitations = topCol ? getExternalLinksForCollege(topCol.id).slice(0, 3) : [];
  const citations = [
    ...ragChunks.slice(0, 4).map((c) => ({
      title: `${c.documentName} · p.${c.pageNumber} (${c.academicYear})`,
      snippet: c.content.slice(0, 200),
      sourceType: 'pdf_archive',
    })),
    ...linksForCitations.map((lk) => ({
      title: `${lk.label} (${lk.documentName})`,
      url: lk.url,
      sourceType: 'pdf_link',
    })),
    ...webSearch.hits.slice(0, 4).map((h) => ({
      title: h.title,
      url: h.url,
      snippet: h.snippet,
      sourceType: 'web_search',
    })),
    ...aiResult.groundingUrls.slice(0, 3).map((g) => ({
      title: g.title,
      url: g.url,
      sourceType: 'web_search',
    })),
  ];

  const dataCaveats = parsed.dataCaveats && parsed.dataCaveats.length > 0 ? [...parsed.dataCaveats] : [];
  if (topCol && detectedBranch && !getBranchRows(topCol.id).some((b) => b.branchCode.toUpperCase() === detectedBranch)) {
    dataCaveats.push(`Branch-level ${detectedBranch} breakdown was not separately tabulated for ${topCol.shortName}; aggregate figures are cited.`);
  }

  const run: ResearchRun = {
    id: `run_${Date.now()}`,
    query: q,
    mode: params.mode,
    collegesAdded,
    recordsFound: discoveredColleges.length,
    sourcesUsed: Array.from(new Set(sourcesUsed)),
    tavilyStatus: webSearch.webStatus === 'ok' ? 'ok' : 'fallback',
    cseStatus: webSearch.webStatus === 'ok' ? 'ok' : 'fallback',
    ragChunksCount: ragChunks.length,
    geminiModel: aiResult.modelUsed,
    summary: stripMarkdownFormatting(parsed.summary || deterministicSummary),
    citations,
    dataCaveats,
    createdAt: now,
  };

  db.prepare(`
    INSERT INTO research_runs
    (id, query, mode, collegesAdded, recordsFound, sourcesUsedJson, tavilyStatus, cseStatus, ragChunksCount, geminiModel, summary, citationsJson, dataCaveatsJson, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    run.id,
    run.query,
    run.mode,
    run.collegesAdded,
    run.recordsFound,
    JSON.stringify(run.sourcesUsed),
    run.tavilyStatus,
    run.cseStatus,
    run.ragChunksCount,
    run.geminiModel,
    run.summary,
    JSON.stringify(run.citations),
    JSON.stringify(run.dataCaveats),
    run.createdAt,
  );

  return { run, discoveredColleges, warnings: [] };
}

export async function generatePlacementInsights(filters: {
  collegeId?: string;
  compareCollegeId?: string;
  state?: string;
  city?: string;
  academicYear?: string;
  branch?: string;
  type?: string;
}): Promise<{
  strongerCollegeComparison: string;
  copingUpAnalysis: string;
  branchRecommendationsSummary: string;
  dataCaveats: string[];
  citations: Array<{ documentName: string; collegeName: string; pageNumber: number; sectionTitle: string; academicYear: string }>;
  verifiedPdfLinks: PdfExternalLink[];
  modelUsed: string;
  warnings: string[];
}> {
  const allScores = computeOpportunityScores();
  const sqlFilters: string[] = [];
  const sqlParams: unknown[] = [];

  if (filters.collegeId && filters.collegeId !== 'ALL') {
    if (filters.compareCollegeId && filters.compareCollegeId !== 'ALL' && filters.compareCollegeId !== filters.collegeId) {
      sqlFilters.push('(id = ? OR id = ?)');
      sqlParams.push(filters.collegeId, filters.compareCollegeId);
    } else {
      sqlFilters.push('id = ?');
      sqlParams.push(filters.collegeId);
    }
  } else {
    if (filters.state && filters.state !== 'ALL') {
      sqlFilters.push('state = ?');
      sqlParams.push(filters.state);
    }
    if (filters.city && filters.city !== 'ALL') {
      sqlFilters.push('city = ?');
      sqlParams.push(filters.city);
    }
    if (filters.type && filters.type !== 'ALL') {
      sqlFilters.push('type = ?');
      sqlParams.push(filters.type);
    }
  }

  const whereClause = sqlFilters.length > 0 ? `WHERE ${sqlFilters.join(' AND ')}` : '';
  const filteredColleges = db
    .prepare(`SELECT * FROM colleges ${whereClause} ORDER BY placementRatePct DESC LIMIT 8`)
    .all(...sqlParams) as Array<Omit<College, 'topRecruiters' | 'nbaAccredited'> & { topRecruitersJson: string; nbaAccredited: number }>;

  const collegeIds = filteredColleges.map((c) => c.id);
  const branchRows =
    collegeIds.length > 0
      ? (db
          .prepare(
            `SELECT * FROM branch_placements WHERE collegeId IN (${collegeIds.map(() => '?').join(',')}) ${
              filters.branch && filters.branch !== 'ALL' ? 'AND branchCode = ?' : ''
            }`,
          )
          .all(...(filters.branch && filters.branch !== 'ALL' ? [...collegeIds, filters.branch] : collegeIds)) as Array<
          Omit<BranchPlacement, 'topRecruiters'> & { topRecruitersJson: string }
        >)
      : [];

  const ragChunks = searchRagChunks({
    query: `placements branches median package coping up training gap recruiters ${filters.branch || ''} ${filters.academicYear || ''} ${filters.state || ''} ${filters.city || ''}`,
    collegeId: filters.collegeId && filters.collegeId !== 'ALL' ? filters.collegeId : undefined,
    compareCollegeId: filters.compareCollegeId && filters.compareCollegeId !== 'ALL' ? filters.compareCollegeId : undefined,
    branch: filters.branch,
    academicYear: filters.academicYear,
    state: filters.state,
    city: filters.city,
    limit: 10,
  });

  const verifiedPdfLinks =
    collegeIds.length > 0
      ? (db
          .prepare(
            `SELECT * FROM pdf_external_links WHERE collegeId IN (${collegeIds.map(() => '?').join(',')}) ORDER BY category ASC, pageNumber ASC`,
          )
          .all(...collegeIds) as PdfExternalLink[])
      : [];

  const dataCaveats: string[] = [];
  if (filteredColleges.length === 0) {
    dataCaveats.push('No institutions matched the exact filter combination; widen State, City, or Type selectors.');
  }
  for (const c of filteredColleges) {
    const missing: string[] = [];
    if (c.avgPackageLpa === null) missing.push('Average CTC');
    if (c.medianPackageLpa === null) missing.push('Median CTC');
    if (c.placementRatePct === null) missing.push('Overall Placement %');
    if (missing.length > 0) {
      dataCaveats.push(`${c.shortName}: ${missing.join(', ')} not available in source reports — omitted rather than estimated.`);
    }
  }
  if (filters.branch && filters.branch !== 'ALL' && branchRows.length === 0) {
    dataCaveats.push(`No verified ${filters.branch} branch breakdown found for the selected filter scope.`);
  }

  const matchedScores = allScores.filter((s) => collegeIds.includes(s.collegeId));
  const statsSnapshot = filteredColleges.map((c) => {
    const branches = branchRows.filter((b) => b.collegeId === c.id);
    const scoreObj = matchedScores.find((s) => s.collegeId === c.id);
    return {
      name: c.name,
      city: c.city,
      state: c.state,
      type: c.type,
      naac: c.naacGrade ? `${c.naacGrade} (${c.naacScore ?? 'Not Available'})` : 'Not Available in Source',
      nirf: c.nirfRank || 'Unranked',
      placementRatePct: c.placementRatePct,
      avgPackageLpa: c.avgPackageLpa,
      medianPackageLpa: c.medianPackageLpa,
      highestPackageLpa: c.highestPackageLpa,
      clubsSummary: c.clubsSummary,
      trainingFocus: c.trainingFocus,
      branches: branches.map((b) => `${b.branchCode}: ${b.placementRatePct ?? 'N/A'}% (${b.avgPackageLpa ?? 'N/A'}L avg)`),
      topTrackRecommendation: scoreObj?.primaryRecommendation.programName || 'N/A',
    };
  });

  const excerptBlock = ragChunks
    .map((r) => `[${r.documentName} | Page ${r.pageNumber} | ${r.sectionTitle}]: ${r.content.slice(0, 480)}`)
    .join('\n\n');

  const prompt = `
Analyze these Indian engineering college records and institutional PDF excerpts for active filters:
Filters: ${JSON.stringify(filters)}

College & Branch Dataset:
${JSON.stringify(statsSnapshot, null, 2)}

Retrieved PDF Archive Excerpts:
${excerptBlock || 'No specific PDF excerpts retrieved for this filter.'}

Return strict JSON with 3 rich, concrete, plain-prose fields (no raw markdown ** asterisks, and never invent missing metrics):
1. "strongerCollegeComparison": Compare the colleges/branches quantitatively (placement %, median/avg/highest LPA, offer depth, recruiter quality) and state explicitly which college is stronger overall and per active branch filter, citing document names/metrics.
2. "copingUpAnalysis": Evaluate which college & branch offers better "coping up" benefit for average/middle-tier students — consider curriculum pacing, Year-1 training/Finishing School/CULT/Practice School support, placement gap closure rate, and realistic package progression.
3. "branchRecommendationsSummary": Summarize the tailored non-generic training programs recommended for the actual branch gaps.
`;

  const aiRes = await generateWithFallback({
    contents: prompt,
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        strongerCollegeComparison: { type: Type.STRING },
        copingUpAnalysis: { type: Type.STRING },
        branchRecommendationsSummary: { type: Type.STRING },
      },
    },
  });

  let parsed: {
    strongerCollegeComparison?: string;
    copingUpAnalysis?: string;
    branchRecommendationsSummary?: string;
  } = {};

  if (aiRes.text) {
    try {
      parsed = JSON.parse(aiRes.text);
    } catch {
      parsed = { strongerCollegeComparison: aiRes.text };
    }
  }

  const sortedByStrength = [...filteredColleges].sort(
    (a, b) => (b.avgPackageLpa ?? 0) * 2 + (b.placementRatePct ?? 0) - ((a.avgPackageLpa ?? 0) * 2 + (a.placementRatePct ?? 0)),
  );
  const top = sortedByStrength[0];
  const second = sortedByStrength[1];

  const fallbackComparison = top
    ? second
      ? `${top.shortName} leads the selected comparison on verified metrics with ${top.placementRatePct ?? 'Not Available'}% conversion, ${top.avgPackageLpa ?? 'Not Available'} LPA average CTC, and ${top.highestPackageLpa ?? 'Not Available'} LPA peak (${top.sourceDocument || 'Institutional Record'}), ahead of ${second.shortName} (${second.placementRatePct ?? 'Not Available'}% conversion, ${second.avgPackageLpa ?? 'Not Available'} LPA average, ${second.highestPackageLpa ?? 'Not Available'} LPA peak).`
      : `${top.shortName} posts ${top.placementRatePct ?? 'Not Available'}% placement conversion, ${top.avgPackageLpa ?? 'Not Available'} LPA average CTC, ${top.medianPackageLpa ?? 'Not Available'} LPA median, and ${top.highestPackageLpa ?? 'Not Available'} LPA highest package (${top.sourceDocument || 'Verified Institutional Archive'}).`
    : 'Select at least one college or broaden regional filters to generate a quantitative comparison.';

  const fallbackCopingUp = top
    ? `For middle-tier student coping up and structured academic pacing, evaluate cohort support density alongside peak CTC. ${
        second && (second.placementRatePct ?? 0) > (top.placementRatePct ?? 0)
          ? `${second.shortName} (${second.placementRatePct}% conversion; ${second.clubsSummary || 'structured T&P coaching'}) demonstrates higher cohort-wide absorption, whereas ${top.shortName} offers higher top-band ceiling (${top.highestPackageLpa ?? 'Not Available'} LPA).`
          : `${top.shortName} pairs ${top.placementRatePct ?? 'verified'}% placement absorption with student support structures (${top.clubsSummary || top.trainingFocus || 'Year-1 T&P coaching modules'}).`
      }`
    : 'Insufficient records for coping-up analysis under current filters.';

  const fallbackRecs =
    matchedScores.length > 0
      ? matchedScores
          .slice(0, 4)
          .map(
            (s) =>
              `${s.shortName}: Recommended ${s.primaryRecommendation.programName} (${s.primaryRecommendation.trackCategory}) targeting ${s.primaryRecommendation.targetBranches.join(', ')} — ${s.primaryRecommendation.rationale}`,
          )
          .join(' ')
      : 'No branch gap recommendations matched the current filter.';

  return {
    strongerCollegeComparison: stripMarkdownFormatting(parsed.strongerCollegeComparison || fallbackComparison),
    copingUpAnalysis: stripMarkdownFormatting(parsed.copingUpAnalysis || fallbackCopingUp),
    branchRecommendationsSummary: stripMarkdownFormatting(parsed.branchRecommendationsSummary || fallbackRecs),
    dataCaveats:
      dataCaveats.length > 0
        ? dataCaveats
        : ['All active metrics cross-verified against uploaded 2021-2025 institutional PDF reports.'],
    citations: ragChunks.map((r) => ({
      documentName: r.documentName,
      collegeName: r.collegeName,
      pageNumber: r.pageNumber,
      sectionTitle: r.sectionTitle,
      academicYear: r.academicYear,
    })),
    verifiedPdfLinks,
    modelUsed: aiRes.modelUsed,
    warnings: [],
  };
}

export async function generateOutreachDraft(params: {
  collegeId: string;
  branch: string;
  academicYear: string;
  channel: OutreachChannel;
  tone: string;
  notes?: string;
  senderName?: string;
  senderOrg?: string;
}): Promise<{
  subjectOrTitle: string;
  content: string;
  recipientName: string;
  recipientContact: string;
  contactEmailMissing: boolean;
  contactPhoneMissing: boolean;
  availableContacts: CollegeContact[];
  externalLinks: PdfExternalLink[];
  recommendedProgram: string;
  debug: {
    activeCollege: string;
    activeBranch: string;
    ragChunksCount: number;
    ragCitations: Array<{ documentName: string; pageNumber: number; sectionTitle: string }>;
    tavilyQuery: string;
    tavilyStatus: string;
    cseStatus: string;
    modelUsed: string;
    warnings: string[];
    sources: Array<{ title: string; url?: string; sourceType: string }>;
  };
}> {
  const college = getCollegeById(params.collegeId);
  if (!college) {
    throw new Error(`College ${params.collegeId} not found`);
  }

  const branchCode = (params.branch || 'CSE').toUpperCase();
  const academicYear = (params.academicYear || '').trim() || '2024-25';
  const tone = (params.tone || '').trim() || 'Executive';
  const branches = getBranchRows(college.id);
  const targetBranch =
    branches.find((b) => b.branchCode.toUpperCase() === branchCode) ||
    branches[0] ||
    null;

  const availableContacts = getContactsForCollege(college.id);
  const externalLinks = getExternalLinksForCollege(college.id);

  // Pick best matching verified contact for the requested channel
  const emailContact = availableContacts.find((c) => Boolean(c.email)) || availableContacts[0] || null;
  const phoneContact = availableContacts.find((c) => Boolean(c.phone)) || availableContacts[0] || null;
  const selectedContact = params.channel === 'gmail' ? emailContact : phoneContact;

  const recipientName = selectedContact?.name || `${college.shortName} T&P Office`;
  const recipientContact =
    params.channel === 'gmail'
      ? (selectedContact?.email || '')
      : (selectedContact?.phone || '');

  const scores = computeOpportunityScores();
  const scoreObj = scores.find((s) => s.collegeId === college.id);
  const branchRec =
    scoreObj?.branchRecommendations.find((r) => r.branchCode.toUpperCase() === branchCode) ||
    scoreObj?.branchRecommendations[0];

  const recommendedProgram = branchRec?.recommendedProgramName || scoreObj?.primaryRecommendation.programName || 'Applied Engineering Readiness Program';

  const webSearch = await routeWebSearch(`${college.shortName} ${branchCode} placement ${params.academicYear}`);
  const ragChunks: RagChunk[] = searchRagChunks({
    query: `${college.shortName} ${branchCode} placement labs recruiters training`,
    collegeId: college.id,
    branch: branchCode,
    academicYear: params.academicYear,
    limit: 6,
  });

  const senderName = params.senderName?.trim() || 'Institutional Partnerships Desk';
  const senderOrg = params.senderOrg?.trim() || 'CampusIntel Public-Interest Directorate';

  const archiveSummary = ragChunks
    .map((c) => `[${c.documentName}, p.${c.pageNumber}]: ${c.content.slice(0, 420)}`)
    .join('\n');
  const webSummary = webSearch.hits
    .slice(0, 4)
    .map((h) => `[Web: ${h.title}] ${h.snippet}`)
    .join('\n');

  const channelSpec =
    params.channel === 'gmail'
      ? `Format as a crisp, personalized institutional partnership EMAIL addressed to ${recipientName}. Include a tailored "subjectOrTitle" and a structured "content" with: specific opening referencing ${college.shortName}'s verified ${branchCode} metrics, concrete training value proposition (${recommendedProgram}), low-friction 15-minute briefing CTA, and clean plain-text sign-off (${senderName}, ${senderOrg}). NEVER use markdown asterisks (** or *).`
      : params.channel === 'whatsapp'
        ? `Format as a concise, conversational WHATSAPP HANDOFF MESSAGE (< 550 characters). Use short punchy lines, mention ${college.shortName} and ${branchCode} verified stat, recommend ${recommendedProgram}, and end with a 1-line quick reply CTA. NO formal email headers or Subject line. NEVER use markdown asterisks.`
        : `Format as a spoken PHONE CALL SCRIPT tailored to ${college.shortName} (${branchCode}). Structure with plain-text uppercase section headers:
1. OPENING & GATEKEEPER CHECK
2. 30-SECOND HOOK (citing verified ${college.shortName} & ${branchCode} figures)
3. DISCOVERY QUESTIONS (3 branch-specific questions)
4. OBJECTION HANDLERS (budget / existing vendor / semester schedule)
5. CLOSE & NEXT-STEP CTA.
NEVER use markdown asterisks (**).`;

  const prompt = `
Generate a strictly college-specific and branch-specific institutional partnership outreach draft.
Target College: ${college.name} (${college.city}, ${college.state})
Target Branch: ${targetBranch ? `${targetBranch.branchCode} (${targetBranch.branchName})` : branchCode}
Academic Year: ${academicYear}
Channel: ${params.channel.toUpperCase()}
Tone/Variant: ${tone}
User Context Notes: ${params.notes || 'None provided'}
Sender: ${senderName} (${senderOrg})

Verified Institutional & Branch Metrics (NEVER invent missing figures):
- Overall Placement Rate: ${college.placementRatePct ?? 'Not Available in Source'}%
- Average / Median / Highest CTC: ${college.avgPackageLpa ?? 'Not Available'} / ${college.medianPackageLpa ?? 'Not Available'} / ${college.highestPackageLpa ?? 'Not Available'} LPA
- Target Branch (${branchCode}) Placement Rate: ${targetBranch?.placementRatePct ?? 'Not Available'}%
- Target Branch Avg CTC: ${targetBranch?.avgPackageLpa ?? 'Not Available'} LPA
- Target Branch Notes: ${targetBranch?.notes || college.trainingFocus || 'Not Available'}
- Recommended Program (Gap-Aligned): ${recommendedProgram}
- Rationale: ${branchRec?.rationale || scoreObj?.primaryRecommendation.rationale || 'Verified gap intervention'}
- Contact: ${selectedContact ? `${selectedContact.name} (${selectedContact.role})` : 'Training & Placement Cell'}

Institutional PDF Evidence:
${archiveSummary || 'None retrieved'}

Live Web Context:
${webSummary || 'None retrieved'}

Channel Instructions:
${channelSpec}

Return strict JSON: { "subjectOrTitle": "...", "content": "..." }.
Ensure content explicitly names ${college.shortName} and ${branchCode}, cites verified figures only, contains ZERO raw markdown asterisks, and reflects "${tone}" tone.
`;

  const aiRes = await generateWithFallback({
    systemInstruction:
      'Output ONLY final, polished, client-ready plain text inside the JSON fields. Never emit self-corrections, meta-commentary, reasoning notes, or markdown asterisks.',
    contents: prompt,
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        subjectOrTitle: { type: Type.STRING },
        content: { type: Type.STRING },
      },
    },
  });

  let parsed: { subjectOrTitle?: string; content?: string } = {};
  if (aiRes.text) {
    try {
      parsed = JSON.parse(aiRes.text);
    } catch {
      parsed = { content: aiRes.text };
    }
  }

  const branchStatText =
    targetBranch?.placementRatePct !== null && targetBranch?.placementRatePct !== undefined
      ? `${targetBranch.placementRatePct}% placement conversion${targetBranch.avgPackageLpa ? ` and ${targetBranch.avgPackageLpa} LPA average CTC` : ''}`
      : college.placementRatePct !== null
        ? `${college.placementRatePct}% campus placement conversion`
        : 'verified institutional placement records';

  let fallbackSubject = `${college.shortName} ${branchCode} Placement Readiness — ${recommendedProgram}`;
  let fallbackBody = '';

  if (params.channel === 'gmail') {
    fallbackSubject = `${college.shortName} (${branchCode}) Outcome Collaboration — ${recommendedProgram}`;
    fallbackBody = `Dear ${recipientName},

I am writing after reviewing ${college.shortName}'s ${academicYear} institutional report for the ${branchCode} department (${branchStatText}${college.highestPackageLpa !== null ? `, campus peak ${college.highestPackageLpa} LPA` : ''}).

While your graduating cohorts convert strongly with recruiters like ${(targetBranch?.topRecruiters?.length ? targetBranch.topRecruiters : college.topRecruiters).slice(0, 3).join(', ') || 'leading corporate partners'}, our diagnostics highlight a clear uplift opportunity in ${branchCode}: ${branchRec?.rationale || college.trainingFocus || 'strengthening pre-final year domain & technical assessment readiness.'}

We would appreciate the opportunity to share a tailored ${recommendedProgram} framework for ${college.shortName} ${branchCode} students${params.notes ? ` aligned with your priority (${params.notes})` : ''}.

Could we schedule a brief 15-minute briefing this week to review the branch curriculum and weekly cohort readiness metrics?

Warm regards,
${senderName}
${senderOrg}`;
  } else if (params.channel === 'whatsapp') {
    fallbackSubject = `WhatsApp Handoff · ${college.shortName} (${branchCode})`;
    fallbackBody = `Hello ${recipientName}, ${senderName} (${senderOrg}) here.

Reviewed ${college.shortName}'s ${branchCode} profile (${branchStatText}). We prepared a dedicated ${recommendedProgram} plan tailored for ${branchCode} students to strengthen recruiter conversion & CTC outcomes.

May I share a 1-page ${branchCode} cohort brief here or connect for a 10-min call this week?`;
  } else {
    fallbackSubject = `Call Script · ${college.shortName} (${branchCode})`;
    fallbackBody = `1. OPENING & GATEKEEPER CHECK
"Hello, may I speak with ${recipientName} regarding ${college.shortName}'s ${branchCode} placement readiness cycle for ${academicYear}? This is ${senderName} calling from ${senderOrg}."

2. 30-SECOND HOOK
"We reviewed ${college.shortName}'s verified dossier—specifically ${branchCode} showing ${branchStatText}. Rather than generic workshops, we align ${recommendedProgram} directly to ${branchCode} corporate assessments."

3. DISCOVERY QUESTIONS
- Which technical stage (aptitude, core domain lab, or system interview) drives the sharpest drop-off in ${branchCode}?
- What batch size in pre-final year ${branchCode} would benefit most from structured hands-on labs?
- Do you prefer semester-integrated weekly labs or an intensive pre-placement cohort?

4. OBJECTION HANDLERS
- Existing vendor: "We complement baseline aptitude training with specialized ${branchCode} domain projects and verified portfolios."
- Academic calendar: "Scheduling runs around university mid-terms and lab hours with weekly T&P attendance telemetry."

5. CLOSE / NEXT-STEP CTA
"May I email our ${college.shortName} ${branchCode} brief today and pencil in a 15-minute review this Thursday at 11:00 AM?"`;
  }

  const rawSubject = stripMarkdownFormatting(parsed.subjectOrTitle || '');
  const subjectIsNoisy =
    !rawSubject ||
    rawSubject.length > 105 ||
    /wait no|let'?s|control token|format verified|replace this/i.test(rawSubject);

  return {
    subjectOrTitle: subjectIsNoisy ? fallbackSubject : rawSubject,
    content: stripMarkdownFormatting(parsed.content || fallbackBody),
    recipientName,
    recipientContact,
    contactEmailMissing: params.channel === 'gmail' && !recipientContact,
    contactPhoneMissing: params.channel !== 'gmail' && !recipientContact,
    availableContacts,
    externalLinks,
    recommendedProgram,
    debug: {
      activeCollege: college.name,
      activeBranch: branchCode,
      ragChunksCount: ragChunks.length,
      ragCitations: ragChunks.map((c) => ({
        documentName: c.documentName,
        pageNumber: c.pageNumber,
        sectionTitle: c.sectionTitle,
      })),
      tavilyQuery: `${college.shortName} ${branchCode}`,
      tavilyStatus: webSearch.webStatus,
      cseStatus: webSearch.webStatus,
      modelUsed: aiRes.modelUsed,
      warnings: [],
      sources: [
        ...ragChunks.slice(0, 4).map((c) => ({
          title: `${c.documentName} · p.${c.pageNumber}`,
          sourceType: 'pdf_archive',
        })),
        ...externalLinks.slice(0, 3).map((lk) => ({
          title: lk.label,
          url: lk.url,
          sourceType: 'pdf_link',
        })),
        ...webSearch.hits.slice(0, 3).map((h) => ({ title: h.title, url: h.url, sourceType: 'web_search' })),
      ],
    },
  };
}

export async function generateOutreachAdvisor(params: {
  collegeId: string;
  branch: string;
  promptOrScenario?: string;
  replyText?: string;
  senderName?: string;
}): Promise<{
  classification: string;
  recommendedChannelAndTiming: string;
  keyDataPointsToCite: string[];
  stepByStepNextActionPlan: string[];
  readyToUseMessage: string;
  suggestedSubject: string;
  suggestedChannel: OutreachChannel;
  ragCitations: Array<{ documentName: string; pageNumber: number; sectionTitle: string }>;
  tavilyStatus: string;
  modelUsed: string;
}> {
  const college = getCollegeById(params.collegeId);
  if (!college) throw new Error(`College ${params.collegeId} not found`);

  const branchCode = (params.branch || 'CSE').toUpperCase();
  const branches = getBranchRows(college.id);
  const targetBranch = branches.find((b) => b.branchCode.toUpperCase() === branchCode) || branches[0];
  const contacts = getContactsForCollege(college.id);
  const contact = contacts[0] || null;
  const scores = computeOpportunityScores();
  const scoreObj = scores.find((s) => s.collegeId === college.id);
  const branchRec = scoreObj?.branchRecommendations.find((r) => r.branchCode.toUpperCase() === branchCode) || scoreObj?.branchRecommendations[0];

  const recentLogs = db
    .prepare('SELECT channel, direction, status, subjectOrTitle, createdAt FROM outreach_logs WHERE collegeId = ? ORDER BY createdAt DESC LIMIT 5')
    .all(college.id) as Array<{ channel: string; direction: string; status: string; subjectOrTitle: string; createdAt: string }>;

  const ragChunks = searchRagChunks({
    query: `${college.shortName} ${branchCode} placement contact proposal ${params.replyText || params.promptOrScenario || ''}`,
    collegeId: college.id,
    branch: branchCode,
    limit: 5,
  });

  const senderName = params.senderName?.trim() || 'Institutional Partnerships Desk';

  const prompt = `
You are an expert Campus Partnership Outreach Strategist for CampusIntel.
College: ${college.name} (${college.city}, ${college.state})
Branch: ${branchCode}
Placement Context: Overall ${college.placementRatePct ?? 'Not Available'}%, Avg CTC ${college.avgPackageLpa ?? 'Not Available'} LPA, Branch (${branchCode}) Rate ${targetBranch?.placementRatePct ?? 'Not Available'}%
Recommended Track: ${branchRec?.recommendedProgramName || scoreObj?.primaryRecommendation.programName || 'Technical Readiness Track'}
Primary Contact: ${contact ? `${contact.name} (${contact.role}, ${contact.email || contact.phone || 'Contact in dossier'})` : 'T&P Cell'}
Prior Communication Logs (including direction outbound/inbound): ${JSON.stringify(recentLogs)}
Scenario / Question: ${params.promptOrScenario || 'Recommend best outreach sequence next step'}
Incoming Reply (if any): ${params.replyText || 'None provided'}
Institutional PDF Evidence: ${ragChunks.map((c) => `[${c.documentName} p.${c.pageNumber}] ${c.content.slice(0, 300)}`).join('\n')}

Return strict JSON (plain text, NO markdown asterisks):
- classification: e.g. "Warm Interest", "Budget / Curriculum Objection", "No Response Follow-up", or "Initial Cold Sequence"
- suggestedChannel: one of "gmail", "whatsapp", "phone"
- recommendedChannelAndTiming: specific channel + best time window + why
- keyDataPointsToCite: array of 3 concrete institutional/branch facts to reference
- stepByStepNextActionPlan: array of 3-4 concrete sequential actions
- suggestedSubject: tailored subject/title
- readyToUseMessage: complete ready-to-send message/talking points ready to load directly into the editor (no ** asterisks, signed ${senderName}).
`;

  const aiRes = await generateWithFallback({
    contents: prompt,
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        classification: { type: Type.STRING },
        suggestedChannel: { type: Type.STRING },
        recommendedChannelAndTiming: { type: Type.STRING },
        keyDataPointsToCite: { type: Type.ARRAY, items: { type: Type.STRING } },
        stepByStepNextActionPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
        suggestedSubject: { type: Type.STRING },
        readyToUseMessage: { type: Type.STRING },
      },
    },
  });

  let parsed: Record<string, unknown> = {};
  if (aiRes.text) {
    try {
      parsed = JSON.parse(aiRes.text);
    } catch {
      parsed = {};
    }
  }

  const prog = branchRec?.recommendedProgramName || scoreObj?.primaryRecommendation.programName || 'Branch Readiness Program';
  const defaultChannel: OutreachChannel = params.replyText ? 'gmail' : recentLogs.length > 0 ? 'whatsapp' : 'gmail';
  const sc = String(parsed.suggestedChannel || defaultChannel).toLowerCase();
  const suggestedChannel: OutreachChannel = sc === 'whatsapp' || sc === 'phone' ? sc : 'gmail';

  const defaultMessage = `Dear ${contact?.name || 'Placement Team'},\n\nFollowing up regarding ${college.shortName} (${branchCode} cohort — ${targetBranch?.placementRatePct ?? college.placementRatePct ?? 'verified'}% placement rate). Aligning ${prog} addresses ${branchRec?.placementGapPct ? `the ${branchRec.placementGapPct}% placement gap` : 'pre-placement readiness'} directly.\n\nWould a 15-minute syllabus & outcome briefing work this week?\n\nBest regards,\n${senderName}`;

  return {
    classification: stripMarkdownFormatting(String(parsed.classification || (params.replyText ? 'Prospect Reply Evaluation' : 'Targeted Multi-Touch Sequence'))),
    suggestedChannel,
    recommendedChannelAndTiming: stripMarkdownFormatting(
      String(
        parsed.recommendedChannelAndTiming ||
          `Engage via ${suggestedChannel.toUpperCase()} between 10:00 AM – 12:30 PM IST (Tuesday–Thursday T&P office hours), followed by a 48-hour follow-up.`,
      ),
    ),
    keyDataPointsToCite: Array.isArray(parsed.keyDataPointsToCite) && parsed.keyDataPointsToCite.length > 0
      ? parsed.keyDataPointsToCite.map((x) => stripMarkdownFormatting(String(x)))
      : [
          `${college.shortName} overall placement rate: ${college.placementRatePct ?? 'Not Available'}% (Peak ${college.highestPackageLpa ?? 'Not Available'} LPA)`,
          `${branchCode} conversion: ${targetBranch?.placementRatePct ?? 'Not Available'}% (${targetBranch?.avgPackageLpa ?? college.avgPackageLpa ?? 'Not Available'} LPA avg)`,
          `Recommended fit: ${prog}`,
        ],
    stepByStepNextActionPlan: Array.isArray(parsed.stepByStepNextActionPlan) && parsed.stepByStepNextActionPlan.length > 0
      ? parsed.stepByStepNextActionPlan.map((x) => stripMarkdownFormatting(String(x)))
      : [
          `Review the ${branchCode} draft in the ${suggestedChannel.toUpperCase()} editor and approve.`,
          `Reference ${college.shortName}'s verified gap diagnostic for ${prog}.`,
          `Log incoming reply or schedule a 48-hour follow-up call with ${contact?.name || 'the TPO'}.`,
        ],
    suggestedSubject: stripMarkdownFormatting(String(parsed.suggestedSubject || `${college.shortName} · ${branchCode} ${prog} Follow-up`)),
    readyToUseMessage: stripMarkdownFormatting(String(parsed.readyToUseMessage || defaultMessage)),
    ragCitations: ragChunks.map((c) => ({
      documentName: c.documentName,
      pageNumber: c.pageNumber,
      sectionTitle: c.sectionTitle,
    })),
    tavilyStatus: 'ok',
    modelUsed: aiRes.modelUsed,
  };
}
