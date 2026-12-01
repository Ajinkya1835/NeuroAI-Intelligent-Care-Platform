const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const W = 595.28, H = 841.89, M = 44;
const BRAND = '#2c5368', INK = '#1f2933', GREY = '#64748b', LINE = '#dbe3e8';
const LOGO = path.resolve(__dirname, '../../../../frontend/public/neuroai-mark.png');

function ensureSpace(doc, height) {
  if (doc.y + height <= H - M) return;
  doc.addPage();
  doc.y = M;
}

function section(doc, title) {
  ensureSpace(doc, 38);
  doc.moveDown(0.5).font('Helvetica-Bold').fontSize(13).fillColor(BRAND).text(title, M, doc.y, { width: W - M * 2 });
  doc.moveDown(0.2).moveTo(M, doc.y).lineTo(W - M, doc.y).strokeColor(LINE).lineWidth(0.7).stroke();
  doc.moveDown(0.5).fillColor(INK);
}

function statBoxes(doc, items) {
  ensureSpace(doc, 66);
  const gap = 7, width = (W - M * 2 - gap * (items.length - 1)) / items.length;
  const top = doc.y;
  items.forEach((item, i) => {
    const x = M + i * (width + gap);
    doc.roundedRect(x, top, width, 54, 6).fill('#f1f5f7');
    doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(15).text(String(item.value), x + 7, top + 8, { width: width - 14, align: 'center', lineBreak: false });
    doc.fillColor(GREY).font('Helvetica').fontSize(7.5).text(item.label, x + 5, top + 31, { width: width - 10, align: 'center', height: 18 });
  });
  doc.y = top + 64;
  doc.fillColor(INK);
}

function table(doc, columns, rows) {
  const width = W - M * 2;
  const drawHeader = () => {
    ensureSpace(doc, 24);
    const y = doc.y;
    doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(8.5);
    let x = M;
    columns.forEach((col) => {
      doc.text(col.label, x + 4, y + 4, { width: col.width - 8, align: col.align || 'left' });
      x += col.width;
    });
    doc.y = y + 21;
    doc.moveTo(M, doc.y).lineTo(M + width, doc.y).strokeColor(LINE).lineWidth(0.7).stroke();
    doc.y += 4;
  };
  drawHeader();
  rows.forEach((row, index) => {
    const values = columns.map((_, i) => String(row[i] ?? ''));
    const heights = values.map((value, i) => doc.heightOfString(value, { width: columns[i].width - 8 }));
    const height = Math.max(19, ...heights) + 8;
    if (doc.y + height > H - M) { doc.addPage(); doc.y = M; drawHeader(); }
    const y = doc.y;
    let x = M;
    doc.fillColor(INK).font('Helvetica').fontSize(8.5);
    values.forEach((value, i) => {
      doc.text(value, x + 4, y + 4, { width: columns[i].width - 8, align: columns[i].align || 'left' });
      x += columns[i].width;
    });
    doc.y = y + height;
    doc.moveTo(M, doc.y).lineTo(M + width, doc.y).strokeColor(LINE).lineWidth(0.35).stroke();
    doc.y += 2;
  });
  doc.moveDown(0.4).fillColor(INK);
}

function weeklyBars(doc, weekly) {
  if (!weekly.length) return;
  ensureSpace(doc, 120);
  const top = doc.y + 4, height = 80, max = Math.max(...weekly.map((w) => w.episodes), 1);
  const bw = Math.min(36, (W - M * 2) / weekly.length - 6);
  weekly.forEach((w, i) => {
    const x = M + i * (bw + 6);
    const h = Math.max(2, (w.episodes / max) * height);
    doc.rect(x, top + height - h, bw, h).fill(BRAND);
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(8).text(String(w.episodes), x, top + height - h - 11, { width: bw, align: 'center' });
    doc.fillColor(GREY).font('Helvetica').fontSize(7).text(w.week.slice(5), x, top + height + 4, { width: bw, align: 'center' });
  });
  doc.fillColor(GREY).fontSize(8).text('Episodes per week (week starting, MM-DD)', M, top + height + 16);
  doc.y = top + height + 30;
  doc.fillColor(INK);
}

function buildReportPdf(p, { from, to, preparedFor }) {
  const doc = new PDFDocument({ size: 'A4', margin: M, bufferPages: true, info: { Title: `NeuroAI report - ${p.child.name}`, Author: 'NeuroAI' } });
  doc.rect(0, 0, W, 86).fill(BRAND);
  if (fs.existsSync(LOGO)) doc.image(LOGO, M, 22, { height: 42 });
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(20).text('Progress report', M + 56, 26);
  doc.font('Helvetica').fontSize(10).text(`${p.child.name}${p.child.age != null ? `, ${p.child.age} years` : ''} | ${from} to ${to}`, M + 56, 52);
  doc.y = 106;
  doc.fillColor(GREY).fontSize(8.5).text(`Generated ${new Date().toLocaleString('en-GB', { timeZone: p.timezone })} (${p.timezone})${preparedFor ? ` | Prepared by ${preparedFor}` : ''}`, M);
  doc.moveDown(0.8);

  const s = p.episodes.stats;
  statBoxes(doc, [
    { value: s.total, label: 'Episodes logged' },
    { value: s.avgIntensity ?? '-', label: 'Average intensity (1-5)' },
    { value: s.trend === 'none' ? '-' : s.trend, label: 'Intensity trend' },
    { value: p.routines.adherencePct === null ? '-' : `${p.routines.adherencePct}%`, label: 'Routines completed (7 days)' },
    { value: p.checkins.avgSleep ?? '-', label: 'Average sleep (hours)' }
  ]);

  section(doc, 'Episodes');
  weeklyBars(doc, p.episodes.weekly);
  table(doc, [
    { label: 'Trigger', width: 220 }, { label: 'Episodes', width: 90, align: 'right' }, { label: 'Avg intensity', width: 100, align: 'right' }
  ], p.episodes.breakdowns.triggers.slice(0, 6).map((x) => [x.name, x.count, x.avgIntensity]));
  if (p.episodes.breakdowns.timeOfDay.length) {
    doc.moveDown(0.4).font('Helvetica').fontSize(9.5).fillColor(INK)
      .text(`When: ${p.episodes.breakdowns.timeOfDay.map((x) => `${x.name} ${x.count}`).join(', ')}`, M, doc.y, { width: W - M * 2 });
  }

  section(doc, 'What helped');
  table(doc, [
    { label: 'Calming strategy', width: 220 }, { label: 'Times used', width: 90, align: 'right' }, { label: 'Avg intensity', width: 90, align: 'right' }, { label: 'Avg recovery (min)', width: 107, align: 'right' }
  ], p.episodes.strategies.slice(0, 6).map((x) => [x.name, x.timesUsed, x.avgIntensity ?? '-', x.avgRecoveryMinutes ?? '-']));

  section(doc, 'Goals');
  table(doc, [
    { label: 'Goal', width: 230 }, { label: 'Area', width: 100 }, { label: 'Review / target', width: 90, align: 'right' }, { label: 'Home practice', width: 87, align: 'right' }
  ], p.goals.filter((g) => g.status !== 'archived').map((g) => [
    `${g.title}${g.status === 'achieved' ? ' (reached)' : ''}`, g.area, g.currentScore === null ? `- / ${g.targetScore}` : `${g.currentScore} / ${g.targetScore}`,
    g.practice.avgPercent === null ? '-' : `${g.practice.avgPercent}%`
  ]));

  section(doc, 'Routines, sleep and mood');
  table(doc, [
    { label: 'Routine', width: 250 }, { label: 'Time', width: 70 }, { label: 'Done (7 days)', width: 90, align: 'right' }, { label: 'Streak', width: 97, align: 'right' }
  ], p.routines.items.filter((r) => r.active).map((r) => [r.title, r.scheduleTime || '-', r.adherencePct === null ? '-' : `${r.adherencePct}%`, `${r.streak} days`]));
  doc.moveDown(0.4).font('Helvetica').fontSize(9.5).fillColor(INK).text(
    p.checkins.count
      ? `Daily check-ins: ${p.checkins.count}. Average sleep ${p.checkins.avgSleep ?? '-'} h, average mood ${p.checkins.avgMood ?? '-'}/5.${p.checkins.sleepLink ? ` After nights under ${p.checkins.sleepLink.thresholdHours} h: ${p.checkins.sleepLink.episodesAfterShort} episodes a day (otherwise ${p.checkins.sleepLink.episodesOtherwise}).` : ''}`
      : 'No daily check-ins recorded.', M, doc.y, { width: W - M * 2 }
  );

  section(doc, 'Home practice and therapy');
  const w = p.worksheets;
  doc.text(`Worksheets: ${w.total} attempts, average ${w.avgPercent ?? '-'}% independent, ${w.totalMinutes} minutes in total. Home practice tasks: ${p.assignments.done} done, ${p.assignments.open.length} open.`, M, doc.y, { width: W - M * 2 });
  doc.moveDown(0.5);
  table(doc, [{ label: 'Session', width: 110 }, { label: 'Summary', width: 397 }],
    p.sessions.slice(0, 5).map((x) => [`${new Date(x.date).toLocaleDateString('en-GB', { timeZone: p.timezone })}${x.durationMinutes ? ` (${x.durationMinutes} min)` : ''}`, x.summary || '-']));

  section(doc, 'Milestones and notes');
  table(doc, [{ label: 'Date', width: 110 }, { label: 'Milestone', width: 397 }],
    p.milestones.slice(0, 6).map((m) => [new Date(m.ts).toLocaleDateString('en-GB', { timeZone: p.timezone }), m.title]));
  doc.moveDown(0.5);
  table(doc, [{ label: 'Note', width: 140 }, { label: '', width: 367 }],
    p.notes.filter((n) => n.visibility !== 'private').slice(0, 5).map((n) => [`${n.author} (${new Date(n.ts).toLocaleDateString('en-GB', { timeZone: p.timezone })})`, n.text]));

  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(7.5).fillColor(GREY)
      .text('Generated by NeuroAI from family and therapist records. Not a medical record or a diagnosis.', M, H - 34, { width: W - M * 2 - 60, lineBreak: false });
    doc.text(`Page ${i + 1} of ${range.count}`, W - M - 60, H - 34, { width: 60, align: 'right', lineBreak: false });
  }
  return doc;
}

module.exports = { buildReportPdf };
