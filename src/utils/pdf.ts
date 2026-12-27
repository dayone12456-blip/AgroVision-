import { jsPDF } from 'jspdf';

export interface PdfReportData {
  title: string;
  subtitle: string;
  cropName: string;
  scientificName?: string;
  certaintyLevel: string;
  severity?: string;
  confidencePercent?: number;
  locationName?: string;
  dateLabel?: string;
  summary: string;
  sections: Array<{ heading: string; items: string[] }>;
  disclaimer?: string;
}

export function downloadAnalysisPdf(report: PdfReportData): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage();
      y = 48;
    }
  };

  // Header band
  doc.setFillColor(20, 54, 40);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('AgroVision AI', margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(210, 230, 218);
  doc.text(report.subtitle, margin, 56);

  y = 112;
  doc.setTextColor(20, 32, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const titleLines = doc.splitTextToSize(report.title, maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 20 + 6;

  // Meta row
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(70, 86, 77);
  const metaParts = [
    `Crop: ${report.cropName}`,
    report.scientificName ? `Scientific: ${report.scientificName}` : null,
    `Certainty: ${report.certaintyLevel}`,
    report.severity ? `Severity: ${report.severity}` : null,
    typeof report.confidencePercent === 'number' && report.confidencePercent > 0
      ? `Est. confidence: ${report.confidencePercent}%`
      : null,
    report.locationName ? `Location: ${report.locationName}` : null,
    report.dateLabel ? `Date: ${report.dateLabel}` : `Date: ${new Date().toLocaleDateString()}`,
  ].filter(Boolean);

  const metaLines = doc.splitTextToSize(metaParts.join('  |  '), maxWidth);
  doc.text(metaLines, margin, y);
  y += metaLines.length * 14 + 14;

  // Divider
  doc.setDrawColor(210, 220, 213);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  // Summary
  doc.setTextColor(20, 32, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Assessment Summary', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const summaryLines = doc.splitTextToSize(report.summary, maxWidth);
  ensureSpace(summaryLines.length * 14 + 20);
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 14 + 18;

  // Sections
  for (const section of report.sections) {
    if (!section.items || section.items.length === 0) continue;
    ensureSpace(36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(20, 54, 40);
    doc.text(section.heading, margin, y);
    y += 15;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(36, 48, 42);
    for (const item of section.items) {
      const lines = doc.splitTextToSize(`• ${item}`, maxWidth - 8);
      ensureSpace(lines.length * 13 + 8);
      doc.text(lines, margin + 6, y);
      y += lines.length * 13 + 4;
    }
    y += 10;
  }

  // Disclaimer
  const disclaimerText =
    report.disclaimer ||
    'Important: Image-based assessments are advisory and not a confirmed laboratory diagnosis. Consult local agricultural extension agents (DAs) before applying chemical treatments, and always follow officially registered local product labels and safety instructions.';
  ensureSpace(60);
  y += 6;
  doc.setFillColor(244, 246, 242);
  const discLines = doc.splitTextToSize(disclaimerText, maxWidth - 20);
  const boxH = discLines.length * 12 + 20;
  doc.rect(margin, y, maxWidth, boxH, 'F');
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(80, 90, 82);
  doc.text(discLines, margin + 10, y + 15);

  const safeSlug = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  doc.save(`agrovision-report-${safeSlug || 'analysis'}.pdf`);
}
