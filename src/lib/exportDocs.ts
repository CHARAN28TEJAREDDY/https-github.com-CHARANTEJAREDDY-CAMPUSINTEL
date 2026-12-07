import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import type { Proposal } from '../types/campus';

export function exportProposalPdf(proposal: Proposal): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 110, 'F');
  doc.setFillColor(225, 29, 72);
  doc.rect(0, 110, 595, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text('CAMPUSINTEL PARTNERSHIP PROPOSAL', 42, 38);
  doc.setFontSize(18);
  doc.text(proposal.title.slice(0, 68), 42, 68);
  doc.setFontSize(10);
  doc.text(`${proposal.preparedByOrg} × ${proposal.collegeName} · ${proposal.refNumber}`, 42, 92);

  autoTable(doc, {
    startY: 132,
    head: [['Proposal Metadata', 'Details']],
    body: [
      ['Reference Number', proposal.refNumber],
      ['Prepared For', proposal.collegeName],
      ['Prepared By', `${proposal.preparedByOrg} (${proposal.authorName}, ${proposal.authorRole})`],
      ['Branch Focus', proposal.branchFocus],
      ['Recommended Programs', proposal.recommendedPrograms.join(', ') || 'Tailored Campus Cohort'],
      ['Version / Status', `v${proposal.version} (${proposal.status})`],
    ],
    headStyles: { fillColor: [225, 29, 72] },
    styles: { fontSize: 9 },
  });

  const firstEndY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 280;

  autoTable(doc, {
    startY: firstEndY + 18,
    head: [['Commercial Term', 'Schedule / Value']],
    body: [
      ['Fee per Student', proposal.commercialTerms.feePerStudent],
      ['Minimum Batch Size', proposal.commercialTerms.minimumBatchSize],
      ['Total Estimated Cost', proposal.commercialTerms.totalEstimatedCost],
      ['Payment Milestones', proposal.commercialTerms.paymentMilestones],
      ['Taxes', proposal.commercialTerms.taxes],
      ['Training Duration', proposal.commercialTerms.trainingDuration],
      ['Proposed Start Date', proposal.commercialTerms.proposedStartDate],
    ],
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 9 },
  });

  let y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 460) + 28;
  doc.setTextColor(15, 23, 42);

  for (const sec of proposal.sections) {
    if (y > 740) {
      doc.addPage();
      y = 50;
    }
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(sec.title, 42, y);
    y += 16;

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(sec.content, 510);
    for (const line of lines) {
      if (y > 780) {
        doc.addPage();
        y = 50;
      }
      doc.text(line, 42, y);
      y += 13;
    }
    y += 12;
  }

  doc.save(`${proposal.refNumber}.pdf`);
}

export async function exportProposalDocx(proposal: Proposal): Promise<void> {
  const children: Paragraph[] = [
    new Paragraph({
      text: proposal.title,
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${proposal.refNumber} · Prepared for ${proposal.collegeName} by ${proposal.preparedByOrg} (v${proposal.version})`,
          italics: true,
        }),
      ],
    }),
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Commercial Terms & Schedule', heading: HeadingLevel.HEADING_2 }),
    new Paragraph({ text: `Fee per Student: ${proposal.commercialTerms.feePerStudent}` }),
    new Paragraph({ text: `Minimum Batch Size: ${proposal.commercialTerms.minimumBatchSize}` }),
    new Paragraph({ text: `Total Estimated Cost: ${proposal.commercialTerms.totalEstimatedCost}` }),
    new Paragraph({ text: `Payment Milestones: ${proposal.commercialTerms.paymentMilestones}` }),
    new Paragraph({ text: `Training Duration: ${proposal.commercialTerms.trainingDuration}` }),
    new Paragraph({ text: `Proposed Start Date: ${proposal.commercialTerms.proposedStartDate}` }),
    new Paragraph({ text: '' }),
  ];

  for (const sec of proposal.sections) {
    children.push(new Paragraph({ text: sec.title, heading: HeadingLevel.HEADING_2 }));
    children.push(new Paragraph({ text: sec.content }));
    children.push(new Paragraph({ text: '' }));
  }

  const docxDoc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(docxDoc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${proposal.refNumber}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCsvRows(filename: string, headers: string[], rows: Array<Array<string | number | null>>): void {
  const escape = (v: string | number | null) => {
    const s = v === null || v === undefined ? 'Not Available' : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
