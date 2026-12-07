import { db } from './db';
import type {
  BranchPlacement,
  BranchRecommendation,
  College,
  OpportunityScoreResult,
  TrainingProgram,
} from '../src/types/campus';

export interface ScoreWeights {
  intake: number; // default 0.3
  placementGap: number; // default 0.4
  packageGap: number; // default 0.3
}

function normalizeWeights(weights?: Partial<ScoreWeights>): ScoreWeights {
  const intake = Number.isFinite(weights?.intake) ? Math.max(0, weights!.intake!) : 0.3;
  const placementGap = Number.isFinite(weights?.placementGap) ? Math.max(0, weights!.placementGap!) : 0.4;
  const packageGap = Number.isFinite(weights?.packageGap) ? Math.max(0, weights!.packageGap!) : 0.3;
  const sum = intake + placementGap + packageGap;
  if (sum <= 0) return { intake: 0.3, placementGap: 0.4, packageGap: 0.3 };
  return {
    intake: intake / sum,
    placementGap: placementGap / sum,
    packageGap: packageGap / sum,
  };
}

function pickBestProgramForBranch(
  branchCode: string,
  placementRatePct: number | null,
  avgPackageLpa: number | null,
  collegeType: string,
  catalog: TrainingProgram[],
): { program: TrainingProgram; rationale: string; priority: 'Critical' | 'High' | 'Growth' } {
  const code = branchCode.toUpperCase();
  const gap = placementRatePct !== null ? Math.max(0, 100 - placementRatePct) : 35;
  const ctc = avgPackageLpa ?? 5.5;

  const findByCode = (pCode: string) => catalog.find((p) => p.code === pCode) || catalog[0];

  // Priority tier
  const priority: 'Critical' | 'High' | 'Growth' =
    (placementRatePct !== null && placementRatePct < 55) || ctc < 3.6
      ? 'Critical'
      : (placementRatePct !== null && placementRatePct < 80) || ctc < 6.0
        ? 'High'
        : 'Growth';

  // Core branch mapping — NEVER default non-CS branches to Full Stack
  if (code === 'EEE') {
    const prog = findByCode('TRK-EEE-IOT');
    const rateLabel = placementRatePct !== null ? `${placementRatePct.toFixed(1)}% placement (${gap.toFixed(1)}% gap)` : 'unverified placement rate';
    return {
      program: prog,
      priority,
      rationale: `EEE records ${rateLabel} at ${avgPackageLpa ? avgPackageLpa.toFixed(2) + ' LPA avg' : 'Not Available avg CTC'}. Smart Grid, PLC/SCADA & EV Industrial IoT closes hardware/automation hiring gaps directly.`,
    };
  }

  if (code === 'ECE' || code === 'EIE') {
    const prog = findByCode('TRK-ECE-VLSI');
    const rateLabel = placementRatePct !== null ? `${placementRatePct.toFixed(1)}% placement` : 'unverified rate';
    return {
      program: prog,
      priority,
      rationale: `${code} cohort (${rateLabel}, ${avgPackageLpa ? avgPackageLpa.toFixed(2) + ' LPA avg' : 'avg CTC N/A'}) benefits from Verilog/SystemVerilog RTL & Embedded Linux to convert semiconductor and core R&D roles.`,
    };
  }

  if (code === 'MECH' || code === 'AUTO' || code === 'PROD') {
    const prog = findByCode('TRK-MECH-IND4');
    return {
      program: prog,
      priority,
      rationale: `Mechanical stream (${placementRatePct !== null ? placementRatePct.toFixed(1) + '% placed' : 'rate N/A'}, ${avgPackageLpa ? avgPackageLpa.toFixed(2) + ' LPA' : 'CTC N/A'}) needs Industry 4.0 CAD/CAE Digital Twin & Python automation to unlock OEM and automotive offers.`,
    };
  }

  if (code === 'CIVIL') {
    const prog = findByCode('TRK-CIVIL-BIM');
    return {
      program: prog,
      priority,
      rationale: `Civil Engineering (${placementRatePct !== null ? placementRatePct.toFixed(1) + '% conversion' : 'rate N/A'}) requires Autodesk Revit BIM 360, STAAD.Pro & GIS Infra Analytics rather than generic web tracks.`,
    };
  }

  if (code === 'CHEM' || code === 'BIOTECH') {
    const prog = findByCode('TRK-CORE-DATA');
    return {
      program: prog,
      priority,
      rationale: `${code} cohort (${placementRatePct !== null ? placementRatePct.toFixed(1) + '% placed' : 'rate N/A'}) converts strongly into consulting, supply-chain analytics & clinical data roles via SQL + Python analytics.`,
    };
  }

  if (code === 'AI-DS' || code === 'AIML' || code === 'CSM' || code === 'CSD') {
    const prog = findByCode('TRK-AI-MLOPS');
    return {
      program: prog,
      priority,
      rationale: `AI/DS cohort (${placementRatePct !== null ? placementRatePct.toFixed(1) + '% placed' : 'rate N/A'}, ${avgPackageLpa ? avgPackageLpa.toFixed(2) + ' LPA avg' : 'CTC N/A'}) targets RAG systems, MLOps & LLM evaluation pipelines for product AI roles.`,
    };
  }

  // CSE / IT — differentiate by placement gap & CTC tier instead of universal Full Stack
  if (placementRatePct !== null && placementRatePct < 60) {
    const prog = findByCode('TRK-ALL-CRT');
    return {
      program: prog,
      priority,
      rationale: `${code} conversion is ${placementRatePct.toFixed(1)}% (${gap.toFixed(1)}% unplaced gap). Timed Neo-PAT DSA, aptitude & interview calibration is critical before specialized tracks.`,
    };
  }

  if (collegeType === 'IIT' || collegeType === 'Deemed' || ctc >= 7.0) {
    const prog = findByCode('TRK-CSE-CLOUD');
    return {
      program: prog,
      priority,
      rationale: `${code} already posts ${avgPackageLpa ? avgPackageLpa.toFixed(2) + ' LPA avg' : 'solid placement'}; Distributed Cloud DevOps, Microservices & SDET lifts super-dream product conversion.`,
    };
  }

  if (ctc < 5.2) {
    const prog = findByCode('TRK-CSE-CLOUD');
    return {
      program: prog,
      priority,
      rationale: `${code} averages ${avgPackageLpa ? avgPackageLpa.toFixed(2) + ' LPA' : 'service-tier CTC'}. Backend Microservices, AWS Cloud & Automated QA elevates packages from 3.5-4.5 LPA into 8+ LPA tiers.`,
    };
  }

  const prog = findByCode('TRK-CSE-FSD');
  return {
    program: prog,
    priority,
    rationale: `${code} cohort (${placementRatePct !== null ? placementRatePct.toFixed(1) + '% rate' : 'rate N/A'}) converts middle-band software candidates with deployed TypeScript/Node production capstones.`,
  };
}

export function getTrainingCatalog(): TrainingProgram[] {
  const rows = db.prepare('SELECT * FROM training_catalog ORDER BY name ASC').all() as Array<{
    id: string;
    code: string;
    name: string;
    trackCategory: string;
    targetBranchesJson: string;
    durationWeeks: number;
    hours: number;
    deliveryMode: string;
    modulesJson: string;
    feePerStudentInr: number;
    problemSolved: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    trackCategory: r.trackCategory,
    targetBranches: JSON.parse(r.targetBranchesJson || '[]'),
    durationWeeks: r.durationWeeks,
    hours: r.hours,
    deliveryMode: r.deliveryMode,
    modules: JSON.parse(r.modulesJson || '[]'),
    feePerStudentInr: r.feePerStudentInr,
    problemSolved: r.problemSolved,
  }));
}

export function computeOpportunityScores(customWeights?: Partial<ScoreWeights>): OpportunityScoreResult[] {
  const w = normalizeWeights(customWeights);
  const catalog = getTrainingCatalog();

  const collegeRows = db.prepare('SELECT * FROM colleges ORDER BY name ASC').all() as Array<
    Omit<College, 'topRecruiters' | 'nbaAccredited'> & { topRecruitersJson: string; nbaAccredited: number }
  >;

  const branchRows = db.prepare('SELECT * FROM branch_placements').all() as Array<
    Omit<BranchPlacement, 'topRecruiters'> & { topRecruitersJson: string }
  >;

  const branchesByCollege: Record<string, BranchPlacement[]> = {};
  for (const b of branchRows) {
    if (!branchesByCollege[b.collegeId]) branchesByCollege[b.collegeId] = [];
    branchesByCollege[b.collegeId].push({
      ...b,
      topRecruiters: JSON.parse(b.topRecruitersJson || '[]'),
    });
  }

  const results: OpportunityScoreResult[] = collegeRows.map((c) => {
    const branches = branchesByCollege[c.id] || [];

    // 1. Intake component (0-100): benchmarked around 2500 intake
    const intakeScore =
      c.totalIntake !== null ? Math.min(100, Math.round((c.totalIntake / 1800) * 100)) : null;

    // 2. Placement gap component (0-100): higher unplaced % = higher training demand (for realistic EdTech need)
    const placementGapScore =
      c.placementRatePct !== null
        ? Math.min(100, Math.max(8, Math.round(((100 - c.placementRatePct) / 65) * 100)))
        : null;

    // 3. Package gap component (0-100): benchmark 14 LPA target ceiling for EdTech package-elevation need
    const packageGapScore =
      c.avgPackageLpa !== null
        ? Math.min(100, Math.max(10, Math.round((Math.max(0, 14 - c.avgPackageLpa) / 11) * 100)))
        : null;

    // Proportional renormalization when any factor is NULL (Missing Data != Zero)
    const availableFactors: string[] = [];
    const missingFactors: string[] = [];
    let weightedSum = 0;
    let activeWeightTotal = 0;

    if (intakeScore !== null) {
      availableFactors.push('Student Intake');
      weightedSum += intakeScore * w.intake;
      activeWeightTotal += w.intake;
    } else {
      missingFactors.push('Student Intake');
    }

    if (placementGapScore !== null) {
      availableFactors.push('Placement Gap');
      weightedSum += placementGapScore * w.placementGap;
      activeWeightTotal += w.placementGap;
    } else {
      missingFactors.push('Placement Rate');
    }

    if (packageGapScore !== null) {
      availableFactors.push('Package Gap');
      weightedSum += packageGapScore * w.packageGap;
      activeWeightTotal += w.packageGap;
    } else {
      missingFactors.push('Average CTC');
    }

    const totalScore = activeWeightTotal > 0 ? Math.round(weightedSum / activeWeightTotal) : 50;

    const effectiveWeights = {
      intake: activeWeightTotal > 0 && intakeScore !== null ? Number((w.intake / activeWeightTotal).toFixed(2)) : 0,
      placementGap: activeWeightTotal > 0 && placementGapScore !== null ? Number((w.placementGap / activeWeightTotal).toFixed(2)) : 0,
      packageGap: activeWeightTotal > 0 && packageGapScore !== null ? Number((w.packageGap / activeWeightTotal).toFixed(2)) : 0,
    };

    // Build branch-level recommendations sorted by urgency/unplaced volume
    const branchRecs: BranchRecommendation[] = branches
      .map((b) => {
        const gapPct = b.placementRatePct !== null ? Number(Math.max(0, 100 - b.placementRatePct).toFixed(2)) : null;
        const unplacedCount =
          b.eligibleCount !== null && b.placedCount !== null
            ? Math.max(0, b.eligibleCount - b.placedCount)
            : b.intakeCount !== null && b.placementRatePct !== null
              ? Math.round(b.intakeCount * (1 - b.placementRatePct / 100))
              : null;

        const match = pickBestProgramForBranch(
          b.branchCode,
          b.placementRatePct,
          b.avgPackageLpa,
          c.type,
          catalog,
        );

        return {
          branchCode: b.branchCode,
          branchName: b.branchName,
          academicYear: b.academicYear,
          placementRatePct: b.placementRatePct,
          placementGapPct: gapPct,
          unplacedCount,
          avgPackageLpa: b.avgPackageLpa,
          recommendedProgramCode: match.program.code,
          recommendedProgramName: match.program.name,
          trackCategory: match.program.trackCategory,
          durationWeeks: match.program.durationWeeks,
          hours: match.program.hours,
          deliveryMode: match.program.deliveryMode,
          rationale: match.rationale,
          priority: match.priority,
        };
      })
      .sort((a, b) => (b.placementGapPct ?? 0) - (a.placementGapPct ?? 0));

    // Primary recommendation picks the highest-urgency branch gap rather than hardcoding Full Stack!
    const topBranchRec = branchRecs[0];
    const primaryRecommendation = topBranchRec
      ? {
          programCode: topBranchRec.recommendedProgramCode,
          programName: topBranchRec.recommendedProgramName,
          trackCategory: topBranchRec.trackCategory,
          targetBranches: branchRecs
            .filter((r) => r.recommendedProgramCode === topBranchRec.recommendedProgramCode || r.priority === 'Critical')
            .map((r) => r.branchCode)
            .slice(0, 4),
          durationWeeks: topBranchRec.durationWeeks,
          hours: topBranchRec.hours,
          deliveryMode: topBranchRec.deliveryMode,
          rationale: `${topBranchRec.branchCode} drives the largest measurable opportunity at ${c.shortName}: ${topBranchRec.rationale}`,
        }
      : {
          programCode: 'TRK-ALL-CRT',
          programName: 'Neo-PAT Competitive Coding, Aptitude & AI Interview Prep',
          trackCategory: 'Aptitude & Employability',
          targetBranches: ['CSE', 'ECE', 'EEE'],
          durationWeeks: 6,
          hours: 72,
          deliveryMode: 'Campus Cohort + Mock Drives',
          rationale: `Branch-level data pending verification for ${c.shortName}; foundational coding & employability calibration establishes baseline readiness.`,
        };

    const unplacedEstimatedCount =
      c.eligibleStudents !== null && c.placedStudents !== null
        ? Math.max(0, c.eligibleStudents - c.placedStudents)
        : c.totalIntake !== null && c.placementRatePct !== null
          ? Math.round(c.totalIntake * (1 - c.placementRatePct / 100))
          : null;

    return {
      collegeId: c.id,
      collegeName: c.name,
      shortName: c.shortName,
      city: c.city,
      state: c.state,
      type: c.type,
      totalScore,
      dataCompletenessPct: Math.round((availableFactors.length / 3) * 100),
      overallPlacementRatePct: c.placementRatePct,
      avgPackageLpa: c.avgPackageLpa,
      medianPackageLpa: c.medianPackageLpa,
      highestPackageLpa: c.highestPackageLpa,
      totalIntake: c.totalIntake,
      unplacedEstimatedCount,
      offeredBranches: branches.map((b) => b.branchCode),
      scoreBreakdown: {
        intakeScore,
        placementGapScore,
        packageGapScore,
        effectiveWeights,
        availableFactors,
        missingFactors,
      },
      primaryRecommendation,
      branchRecommendations: branchRecs,
    };
  });

  results.sort((a, b) => b.totalScore - a.totalScore);
  return results;
}
