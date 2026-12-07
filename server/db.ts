import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'campusintel.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS colleges (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      shortName TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      type TEXT NOT NULL,
      affiliation TEXT,
      establishedYear INTEGER,
      naacGrade TEXT,
      naacScore REAL,
      nbaAccredited INTEGER NOT NULL DEFAULT 0,
      nirfRank TEXT,
      website TEXT,
      campusAddress TEXT,
      latitude REAL,
      longitude REAL,
      totalIntake INTEGER,
      placementRatePct REAL,
      eligibleStudents INTEGER,
      placedStudents INTEGER,
      totalOffers INTEGER,
      recruitersCount INTEGER,
      avgPackageLpa REAL,
      medianPackageLpa REAL,
      highestPackageLpa REAL,
      lowestPackageLpa REAL,
      topRecruitersJson TEXT NOT NULL DEFAULT '[]',
      clubsSummary TEXT,
      trainingFocus TEXT,
      summary TEXT,
      sourceDocument TEXT,
      sourceType TEXT NOT NULL DEFAULT 'pdf_report',
      datasetSet INTEGER NOT NULL DEFAULT 1,
      verifiedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS branch_placements (
      id TEXT PRIMARY KEY,
      collegeId TEXT NOT NULL,
      branchCode TEXT NOT NULL,
      branchName TEXT NOT NULL,
      academicYear TEXT NOT NULL,
      intakeCount INTEGER,
      eligibleCount INTEGER,
      placedCount INTEGER,
      offersCount INTEGER,
      placementRatePct REAL,
      avgPackageLpa REAL,
      medianPackageLpa REAL,
      highestPackageLpa REAL,
      topRecruitersJson TEXT NOT NULL DEFAULT '[]',
      notes TEXT,
      FOREIGN KEY (collegeId) REFERENCES colleges(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS placement_history (
      id TEXT PRIMARY KEY,
      collegeId TEXT NOT NULL,
      academicYear TEXT NOT NULL,
      branchCode TEXT NOT NULL DEFAULT 'ALL',
      placementRatePct REAL,
      avgPackageLpa REAL,
      medianPackageLpa REAL,
      highestPackageLpa REAL,
      offersCount INTEGER,
      recruitersCount INTEGER,
      FOREIGN KEY (collegeId) REFERENCES colleges(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS college_contacts (
      id TEXT PRIMARY KEY,
      collegeId TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      email TEXT,
      phone TEXT,
      sourceDocument TEXT,
      isVerified INTEGER NOT NULL DEFAULT 1,
      isPrimary INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (collegeId) REFERENCES colleges(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pdf_external_links (
      id TEXT PRIMARY KEY,
      collegeId TEXT NOT NULL,
      documentName TEXT NOT NULL,
      pageNumber INTEGER NOT NULL DEFAULT 1,
      academicYear TEXT NOT NULL DEFAULT '2024-25',
      branchCode TEXT NOT NULL DEFAULT 'ALL',
      label TEXT NOT NULL,
      url TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'portal',
      FOREIGN KEY (collegeId) REFERENCES colleges(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_pdf_links_college ON pdf_external_links(collegeId);

    CREATE TABLE IF NOT EXISTS faculty_members (
      id TEXT PRIMARY KEY,
      collegeId TEXT NOT NULL,
      department TEXT NOT NULL,
      name TEXT NOT NULL,
      designation TEXT NOT NULL,
      qualification TEXT,
      experienceYears TEXT,
      FOREIGN KEY (collegeId) REFERENCES colleges(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS training_catalog (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      trackCategory TEXT NOT NULL,
      targetBranchesJson TEXT NOT NULL DEFAULT '[]',
      durationWeeks INTEGER NOT NULL,
      hours INTEGER NOT NULL,
      deliveryMode TEXT NOT NULL,
      modulesJson TEXT NOT NULL DEFAULT '[]',
      feePerStudentInr INTEGER NOT NULL,
      problemSolved TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rag_chunks (
      id TEXT PRIMARY KEY,
      documentName TEXT NOT NULL,
      collegeId TEXT,
      collegeName TEXT NOT NULL,
      academicYear TEXT NOT NULL,
      pageNumber INTEGER NOT NULL,
      sectionTitle TEXT NOT NULL,
      content TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_rag_college ON rag_chunks(collegeId);
    CREATE INDEX IF NOT EXISTS idx_rag_doc ON rag_chunks(documentName);

    CREATE TABLE IF NOT EXISTS proposals (
      id TEXT PRIMARY KEY,
      refNumber TEXT NOT NULL,
      collegeId TEXT NOT NULL,
      collegeName TEXT NOT NULL,
      templateId TEXT NOT NULL,
      templateName TEXT NOT NULL,
      title TEXT NOT NULL,
      preparedByOrg TEXT NOT NULL,
      authorName TEXT NOT NULL,
      authorRole TEXT NOT NULL,
      authorEmail TEXT NOT NULL,
      authorPhone TEXT NOT NULL,
      branchFocus TEXT NOT NULL,
      recommendedProgramsJson TEXT NOT NULL DEFAULT '[]',
      commercialTermsJson TEXT NOT NULL,
      sectionsJson TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Draft',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outreach_logs (
      id TEXT PRIMARY KEY,
      collegeId TEXT NOT NULL,
      collegeName TEXT NOT NULL,
      branch TEXT NOT NULL,
      academicYear TEXT,
      recipientName TEXT NOT NULL,
      recipientContact TEXT NOT NULL,
      channel TEXT NOT NULL,
      direction TEXT NOT NULL DEFAULT 'outbound',
      status TEXT NOT NULL,
      subjectOrTitle TEXT NOT NULL,
      content TEXT NOT NULL,
      notes TEXT,
      callOutcome TEXT,
      sourcesJson TEXT NOT NULL DEFAULT '[]',
      ragCitationsJson TEXT NOT NULL DEFAULT '[]',
      tavilyQuery TEXT,
      tavilyStatus TEXT,
      cseStatus TEXT,
      modelUsed TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crm_pipeline (
      id TEXT PRIMARY KEY,
      collegeId TEXT UNIQUE NOT NULL,
      collegeName TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'Identified',
      manualStageOverride INTEGER NOT NULL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'Medium',
      opportunityScore INTEGER NOT NULL DEFAULT 50,
      primaryBranch TEXT NOT NULL DEFAULT 'ALL',
      lastContactedAt TEXT,
      lastChannel TEXT,
      latestActivitySummary TEXT NOT NULL DEFAULT 'Added to workspace',
      latestLogId TEXT,
      contactName TEXT,
      contactEmail TEXT,
      contactPhone TEXT,
      nextFollowUpDate TEXT,
      notes TEXT NOT NULL DEFAULT '',
      doNotContact INTEGER NOT NULL DEFAULT 0,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS followups (
      id TEXT PRIMARY KEY,
      collegeId TEXT NOT NULL,
      collegeName TEXT NOT NULL,
      branch TEXT NOT NULL DEFAULT 'ALL',
      title TEXT NOT NULL,
      dueDate TEXT NOT NULL,
      dueTime TEXT NOT NULL,
      channel TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      priority TEXT NOT NULL DEFAULT 'Medium',
      notes TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS research_runs (
      id TEXT PRIMARY KEY,
      query TEXT NOT NULL,
      mode TEXT NOT NULL,
      collegesAdded INTEGER NOT NULL DEFAULT 0,
      recordsFound INTEGER NOT NULL DEFAULT 0,
      sourcesUsedJson TEXT NOT NULL DEFAULT '[]',
      tavilyStatus TEXT NOT NULL,
      cseStatus TEXT NOT NULL,
      ragChunksCount INTEGER NOT NULL DEFAULT 0,
      geminiModel TEXT NOT NULL,
      summary TEXT NOT NULL,
      citationsJson TEXT NOT NULL DEFAULT '[]',
      dataCaveatsJson TEXT NOT NULL DEFAULT '[]',
      createdAt TEXT NOT NULL
    );
  `);

  // Non-destructive column migrations for existing campusintel.db
  ensureColumn('colleges', 'datasetSet', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('college_contacts', 'sourceDocument', 'TEXT');
  ensureColumn('outreach_logs', 'direction', "TEXT NOT NULL DEFAULT 'outbound'");
}
