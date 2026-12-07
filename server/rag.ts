import fs from 'fs';
import path from 'path';
import { db } from './db';
import type { PdfDocumentInfo, RagChunk } from '../src/types/campus';

const SKIP_PDF_PATTERNS = [
  /^Sidebar_/i,
  /^Workspace_/i,
  /__1__/,
];

const PDF_COLLEGE_MAP: Array<{ pattern: RegExp; collegeId: string; collegeName: string }> = [
  { pattern: /Ashoka_Womens/i, collegeId: 'ashoka-womens-kurnool', collegeName: "Ashoka Women's Engineering College, Kurnool" },
  { pattern: /BITS_Pilani/i, collegeId: 'bits-pilani', collegeName: 'BITS Pilani' },
  { pattern: /CBIT_Comprehensive/i, collegeId: 'cbit-hyderabad', collegeName: 'Chaitanya Bharathi Institute of Technology (CBIT), Hyderabad' },
  { pattern: /CI-2026-GPRECK/i, collegeId: 'gprec-kurnool', collegeName: 'G. Pulla Reddy Engineering College (GPREC), Kurnool' },
  { pattern: /GPCET_/i, collegeId: 'gpcet-kurnool', collegeName: 'G. Pullaiah College of Engineering & Technology (GPCET), Kurnool' },
  { pattern: /GPREC_/i, collegeId: 'gprec-kurnool', collegeName: 'G. Pulla Reddy Engineering College (GPREC), Kurnool' },
  { pattern: /GRIET_/i, collegeId: 'griet-hyderabad', collegeName: 'Gokaraju Rangaraju Institute of Engineering & Technology (GRIET), Hyderabad' },
  { pattern: /IIT_Bombay/i, collegeId: 'iit-bombay', collegeName: 'IIT Bombay' },
  { pattern: /IIT_Delhi/i, collegeId: 'iit-delhi', collegeName: 'IIT Delhi' },
  { pattern: /IIT_Madras/i, collegeId: 'iit-madras', collegeName: 'IIT Madras' },
  { pattern: /jntua_institutional/i, collegeId: 'jntucea-anantapur', collegeName: 'JNTU College of Engineering Anantapur (JNTUCEA)' },
  { pattern: /KMIT_/i, collegeId: 'kmit-hyderabad', collegeName: 'Keshav Memorial Institute of Technology (KMIT), Hyderabad' },
  { pattern: /KVSRIT_/i, collegeId: 'kvsrit-kurnool', collegeName: 'Dr. K.V. Subba Reddy Institute of Technology (KVSRIT), Kurnool' },
  { pattern: /PSG_College/i, collegeId: 'psg-coimbatore', collegeName: 'PSG College of Technology, Coimbatore' },
  { pattern: /ravindra_college/i, collegeId: 'rcew-kurnool', collegeName: 'Ravindra College of Engineering for Women (RCEW), Kurnool' },
  { pattern: /rvce_institutional/i, collegeId: 'rvce-bengaluru', collegeName: 'RV College of Engineering (RVCE), Bengaluru' },
  { pattern: /sreyas_institute/i, collegeId: 'sreyas-hyderabad', collegeName: 'Sreyas Institute of Engineering & Technology, Hyderabad' },
  { pattern: /SRM_University_AP/i, collegeId: 'srm-ap', collegeName: 'SRM University-AP, Amaravati' },
  { pattern: /VIT_AP_University/i, collegeId: 'vit-ap', collegeName: 'VIT-AP University, Amaravati' },
  { pattern: /vnrvjiet_institutional/i, collegeId: 'vnrvjiet-hyderabad', collegeName: 'VNR Vignana Jyothi Institute of Engineering & Technology (VNRVJIET), Hyderabad' },
];

export function inferCollegeForFile(fileName: string): { collegeId: string | null; collegeName: string } {
  for (const entry of PDF_COLLEGE_MAP) {
    if (entry.pattern.test(fileName)) {
      return { collegeId: entry.collegeId, collegeName: entry.collegeName };
    }
  }
  const cleanName = fileName.replace(/_[0-9a-f]{8}\.pdf$/i, '').replace(/\.pdf$/i, '').replace(/_/g, ' ');
  return { collegeId: null, collegeName: cleanName };
}

function detectAcademicYears(text: string): string {
  const matches = text.match(/\b(202[1-6](?:[-–](?:20)?2[2-6])?)\b/g);
  if (!matches || matches.length === 0) return '2021-2025';
  const unique = Array.from(new Set(matches)).slice(0, 4);
  return unique.join(', ');
}

function detectSectionTitle(text: string, pageNum: number): string {
  const lines = text
    .split(/\s{2,}|\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 4 && l.length < 95);
  const heading = lines.find((l) =>
    /^(?:\d+\.|[A-Z][A-Z\s&/,:-]{6,}|Section|Branch|Placement|Recruiter|Faculty|Contact|EdTech)/i.test(l),
  );
  return heading ? heading.slice(0, 85) : `Report Page ${pageNum}`;
}

function classifyUrlCategory(url: string): 'placement' | 'portal' | 'map' | 'directory' {
  const lower = url.toLowerCase();
  if (lower.includes('maps.google') || lower.includes('google.com/maps') || lower.includes('maps.app.goo.gl')) {
    return 'map';
  }
  if (
    lower.includes('placement') ||
    lower.includes('ocs.iitd') ||
    lower.includes('crcs') ||
    lower.includes('cdc') ||
    lower.includes('internship')
  ) {
    return 'placement';
  }
  if (lower.includes('contact') || lower.includes('faculty') || lower.includes('disclosure')) {
    return 'directory';
  }
  return 'portal';
}

function deriveUrlLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const segs = parsed.pathname.split('/').filter(Boolean);
    if (parsed.hostname.includes('google.com') || parsed.hostname.includes('goo.gl')) {
      return 'Campus Google Maps Location';
    }
    if (segs.length === 0) return `Official Portal (${parsed.hostname})`;
    const tail = decodeURIComponent(segs[segs.length - 1])
      .replace(/[-_]/g, ' ')
      .replace(/\.(php|html|pdf)$/i, '')
      .trim();
    return tail ? `${tail.slice(0, 48)} (${parsed.hostname})` : parsed.hostname;
  } catch {
    return url.slice(0, 64);
  }
}

function stitchWrappedUrls(rawLines: string[]): string[] {
  const stitched: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    let cur = rawLines[i].trim();
    if (!cur) continue;
    // If current line contains an http URL near the end and next line looks like wrapped tail (no spaces, not starting with http)
    while (
      /https?:\/\/[^\s]+$/i.test(cur) &&
      i + 1 < rawLines.length &&
      /^[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+$/.test(rawLines[i + 1].trim()) &&
      !/^https?:\/\//i.test(rawLines[i + 1].trim()) &&
      rawLines[i + 1].trim().length <= 42
    ) {
      cur += rawLines[i + 1].trim();
      i++;
    }
    stitched.push(cur);
  }
  return stitched;
}

async function extractPdfPages(buffer: Buffer): Promise<Array<{ pageNumber: number; text: string; urls: string[] }>> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const standardFontDataUrl = path.resolve(process.cwd(), 'node_modules/pdfjs-dist/standard_fonts') + '/';
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    verbosity: 0,
    standardFontDataUrl,
  }).promise;

  const pages: Array<{ pageNumber: number; text: string; urls: string[] }> = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const strings: string[] = [];
    let lastY: number | null = null;
    for (const item of tc.items as Array<{ str?: string; transform?: number[] }>) {
      if (!item.str) continue;
      const y = item.transform?.[5] ?? null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        strings.push('\n');
      }
      strings.push(item.str);
      lastY = y;
    }

    const rawLines = strings.join(' ').replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').split('\n');
    const stitchedLines = stitchWrappedUrls(rawLines);
    const pageText = stitchedLines.join('\n').trim();

    const urlSet = new Set<string>();
    // 1) Embedded PDF link annotations
    try {
      const annots = (await page.getAnnotations()) as Array<{ url?: string }>;
      for (const a of annots) {
        if (a.url && /^https?:\/\//i.test(a.url)) {
          urlSet.add(a.url.trim());
        }
      }
    } catch {
      // ignore annotation extraction error
    }
    // 2) Textual URLs
    const textUrls = pageText.match(/https?:\/\/[^\s<>"')]+/g) || [];
    for (const u of textUrls) {
      const cleaned = u.replace(/[.,;:\]]+$/, '');
      if (cleaned.length > 10) {
        urlSet.add(cleaned);
      }
    }

    if (pageText.length > 20) {
      pages.push({ pageNumber: p, text: pageText, urls: Array.from(urlSet) });
    }
  }
  return pages;
}

export async function indexPdfBuffer(
  fileName: string,
  buffer: Buffer,
  overrideCollegeId?: string | null,
  overrideCollegeName?: string,
): Promise<{ chunksAdded: number; pagesParsed: number; linksExtracted: number }> {
  const mapped = inferCollegeForFile(fileName);
  const collegeId = overrideCollegeId !== undefined ? overrideCollegeId : mapped.collegeId;
  const collegeName = overrideCollegeName || mapped.collegeName;

  const pages = await extractPdfPages(buffer);
  const insertStmt = db.prepare(`
    INSERT OR REPLACE INTO rag_chunks
    (id, documentName, collegeId, collegeName, academicYear, pageNumber, sectionTitle, content, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLinkStmt = db.prepare(`
    INSERT OR IGNORE INTO pdf_external_links
    (id, collegeId, documentName, pageNumber, academicYear, branchCode, label, url, category)
    VALUES (?, ?, ?, ?, ?, 'ALL', ?, ?, ?)
  `);

  let chunksAdded = 0;
  let linksExtracted = 0;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM rag_chunks WHERE documentName = ?').run(fileName);
    for (const page of pages) {
      const normalized = page.text;
      const year = detectAcademicYears(normalized);

      if (collegeId && page.urls.length > 0) {
        for (const u of page.urls) {
          const linkId = `${collegeId}__${fileName}__${Buffer.from(u).toString('base64').slice(0, 24)}`;
          const res = insertLinkStmt.run(
            linkId,
            collegeId,
            fileName,
            page.pageNumber,
            year,
            deriveUrlLabel(u),
            u,
            classifyUrlCategory(u),
          );
          if (res.changes > 0) linksExtracted++;
        }
      }

      // Split large pages into ~1350-char overlapping semantic chunks so citations remain precise
      const chunkSize = 1350;
      const overlap = 180;
      if (normalized.length <= chunkSize) {
        const id = `${fileName}::p${page.pageNumber}::c0`;
        insertStmt.run(
          id,
          fileName,
          collegeId,
          collegeName,
          year,
          page.pageNumber,
          detectSectionTitle(normalized, page.pageNumber),
          normalized,
          now,
        );
        chunksAdded++;
      } else {
        let start = 0;
        let idx = 0;
        while (start < normalized.length) {
          const slice = normalized.slice(start, start + chunkSize);
          const id = `${fileName}::p${page.pageNumber}::c${idx}`;
          insertStmt.run(
            id,
            fileName,
            collegeId,
            collegeName,
            detectAcademicYears(slice),
            page.pageNumber,
            detectSectionTitle(slice, page.pageNumber),
            slice,
            now,
          );
          chunksAdded++;
          idx++;
          if (start + chunkSize >= normalized.length) break;
          start += chunkSize - overlap;
        }
      }
    }
  });

  tx();
  return { chunksAdded, pagesParsed: pages.length, linksExtracted };
}

export async function indexLocalAssetPdfs(forceReindex = false): Promise<{
  filesIndexed: number;
  totalChunks: number;
  skipped: string[];
}> {
  const existingCount = (db.prepare('SELECT COUNT(*) as c FROM rag_chunks').get() as { c: number }).c;
  const assetDir = path.resolve(process.cwd(), 'public/assets/aistudio');
  if (!fs.existsSync(assetDir)) {
    return { filesIndexed: 0, totalChunks: existingCount, skipped: [] };
  }

  if (existingCount > 0 && !forceReindex) {
    const files = (db.prepare('SELECT COUNT(DISTINCT documentName) as f FROM rag_chunks').get() as { f: number }).f;
    return { filesIndexed: files, totalChunks: existingCount, skipped: [] };
  }

  const allFiles = fs.readdirSync(assetDir).filter((f) => f.toLowerCase().endsWith('.pdf'));
  const skipped: string[] = [];
  let filesIndexed = 0;
  let totalChunks = 0;

  for (const file of allFiles) {
    if (SKIP_PDF_PATTERNS.some((p) => p.test(file))) {
      skipped.push(file);
      continue;
    }
    try {
      const buf = fs.readFileSync(path.join(assetDir, file));
      const { chunksAdded } = await indexPdfBuffer(file, buf);
      if (chunksAdded > 0) {
        filesIndexed++;
        totalChunks += chunksAdded;
      }
    } catch (err) {
      console.error(`[PDF Indexer] Failed to index ${file}:`, err);
    }
  }

  return { filesIndexed, totalChunks, skipped };
}

export function searchRagChunks(params: {
  query?: string;
  collegeId?: string;
  compareCollegeId?: string;
  branch?: string;
  academicYear?: string;
  state?: string;
  city?: string;
  limit?: number;
}): RagChunk[] {
  const limit = params.limit ?? 10;
  const allRows = db
    .prepare('SELECT id, documentName, collegeId, collegeName, academicYear, pageNumber, sectionTitle, content FROM rag_chunks')
    .all() as RagChunk[];

  if (allRows.length === 0) return [];

  const tokens = (params.query || '')
    .toLowerCase()
    .replace(/[^a-z0-9+.#\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const branchToken = params.branch && params.branch !== 'ALL' ? params.branch.toLowerCase() : '';
  const yearToken = params.academicYear && params.academicYear !== 'ALL' ? params.academicYear.toLowerCase() : '';
  const stateToken = params.state && params.state !== 'ALL' ? params.state.toLowerCase() : '';
  const cityToken = params.city && params.city !== 'ALL' ? params.city.toLowerCase() : '';

  const scored = allRows.map((row) => {
    let score = 0;
    const hay = `${row.collegeName} ${row.sectionTitle} ${row.academicYear} ${row.content}`.toLowerCase();
    const titleLower = row.collegeName.toLowerCase();

    if (params.collegeId && row.collegeId === params.collegeId) {
      score += 40;
    }
    if (params.compareCollegeId && row.collegeId === params.compareCollegeId) {
      score += 40;
    }
    if (branchToken) {
      const variants = [branchToken];
      if (branchToken === 'mech') variants.push('mechanical');
      if (branchToken === 'cse') variants.push('computer science');
      if (branchToken === 'ece') variants.push('electronics & communication', 'electronics and communication', 'vlsi');
      if (branchToken === 'eee') variants.push('electrical');
      if (branchToken === 'civil') variants.push('ce ');
      if (branchToken === 'ai-ds' || branchToken === 'aiml') variants.push('artificial intelligence', 'data science', 'cse-ai');
      if (variants.some((v) => hay.includes(v))) score += 16;
    }
    if (yearToken && (row.academicYear.toLowerCase().includes(yearToken.slice(0, 4)) || hay.includes(yearToken))) {
      score += 12;
    }
    if (stateToken && hay.includes(stateToken)) score += 8;
    if (cityToken && hay.includes(cityToken)) score += 8;

    for (const tok of tokens) {
      if (titleLower.includes(tok)) {
        score += 18;
      } else if (hay.includes(tok)) {
        score += tok.length >= 5 ? 6 : 3;
      }
    }

    if (/placement|package|branch|edtech|recruiter|gap/i.test(row.sectionTitle + ' ' + row.content.slice(0, 200))) {
      score += 4;
    }

    return { ...row, score };
  });

  scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  if (params.collegeId && params.compareCollegeId) {
    const primary = scored.filter((c) => c.collegeId === params.collegeId).slice(0, Math.ceil(limit / 2));
    const secondary = scored.filter((c) => c.collegeId === params.compareCollegeId).slice(0, Math.floor(limit / 2));
    const combined = [...primary, ...secondary];
    if (combined.length > 0) return combined;
  }

  return scored.filter((s) => (s.score ?? 0) > 0).slice(0, limit);
}

export function getRagStats(): {
  totalChunks: number;
  documents: Array<{
    documentName: string;
    collegeId: string | null;
    collegeName: string;
    academicYear: string;
    pages: number;
    chunkCount: number;
  }>;
} {
  const docs = db
    .prepare(`
      SELECT documentName, MAX(collegeId) as collegeId, MAX(collegeName) as collegeName,
             MAX(academicYear) as academicYear, MAX(pageNumber) as pages, COUNT(*) as chunkCount
      FROM rag_chunks
      GROUP BY documentName
      ORDER BY collegeName ASC
    `)
    .all() as Array<{
    documentName: string;
    collegeId: string | null;
    collegeName: string;
    academicYear: string;
    pages: number;
    chunkCount: number;
  }>;

  const totalChunks = docs.reduce((acc, d) => acc + d.chunkCount, 0);
  return { totalChunks, documents: docs };
}

export function getAllPdfDocuments(): PdfDocumentInfo[] {
  const docs = getRagStats().documents;
  const assetDir = path.resolve(process.cwd(), 'public/assets/aistudio');

  return docs.map((d) => {
    const onDisk = fs.existsSync(path.join(assetDir, d.documentName));
    const contactsCount = d.collegeId
      ? (db.prepare('SELECT COUNT(*) as c FROM college_contacts WHERE collegeId = ?').get(d.collegeId) as { c: number }).c
      : 0;
    const externalLinksCount = d.collegeId
      ? (db.prepare('SELECT COUNT(*) as c FROM pdf_external_links WHERE collegeId = ?').get(d.collegeId) as { c: number }).c
      : 0;

    return {
      documentName: d.documentName,
      collegeId: d.collegeId,
      collegeName: d.collegeName,
      academicYear: d.academicYear || '2021-2025',
      pages: d.pages,
      chunks: d.chunkCount,
      contactsCount,
      externalLinksCount,
      downloadUrl: onDisk ? `/assets/aistudio/${encodeURIComponent(d.documentName)}` : '',
    };
  });
}
