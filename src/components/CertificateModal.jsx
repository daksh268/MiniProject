import React from 'react';
import { Award, Download, Printer, X } from 'lucide-react';
import { formatDate } from '../lib/format.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function CertificateModal({ data, onClose }) {
  if (!data) return null;
  const { org, certificate } = data;

  const handleDownloadHtml = () => {
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Certificate ${escapeHtml(certificate.certificate_code)}</title>
<style>
  body { font-family: Georgia, serif; background: #fafaf7; color: #17211f; padding: 36px; text-align: center; }
  .cert { max-width: 820px; margin: 0 auto; background: #fff; border: 6px double #134e4a; padding: 48px; border-radius: 12px; }
  .org { letter-spacing: 0.16em; text-transform: uppercase; font-family: Arial, sans-serif; font-size: 13px; color: #c9732b; font-weight: bold; }
  h1 { font-size: 38px; color: #134e4a; margin: 12px 0 8px; }
  .name { font-size: 32px; color: #17211f; border-bottom: 2px solid #f4ceaa; display: inline-block; padding: 6px 28px; margin: 16px 0; }
  p { font-size: 16px; line-height: 1.7; color: #3a4744; max-width: 620px; margin: 12px auto; }
  .meta { margin-top: 32px; display: flex; justify-content: space-between; font-family: Arial, sans-serif; font-size: 12px; color: #5a6764; border-top: 1px solid #e5e3db; padding-top: 18px; }
</style>
</head>
<body>
  <div class="cert">
    <div class="org">${escapeHtml(org.name)} • ${escapeHtml(org.regNo)}</div>
    <h1>Certificate of Participation</h1>
    <p>This proudly certifies that</p>
    <div class="name">${escapeHtml(certificate.volunteer_name)}</div>
    <p>has actively served as <strong>${escapeHtml(certificate.assigned_task)}</strong> during <strong>${escapeHtml(certificate.event_title)}</strong> at ${escapeHtml(certificate.location)} on ${escapeHtml(formatDate(certificate.event_date))}, contributing <strong>${escapeHtml(certificate.hours_logged)} verified volunteer hours</strong>.</p>
    <div class="meta">
      <div>Certificate ID: <strong>${escapeHtml(certificate.certificate_code)}</strong></div>
      <div>Authorized Signatory — ${escapeHtml(org.name)}</div>
    </div>
  </div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${certificate.certificate_code}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-brand-900/55 p-4 backdrop-blur-[2px]">
      <div className="my-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-line bg-white shadow-2xl print-surface">
        <div className="flex items-center justify-between border-b border-line bg-canvas px-6 py-3.5 no-print">
          <h3 className="font-display text-base font-semibold text-ink">
            Volunteer Participation Certificate
          </h3>
          <div className="flex items-center gap-2">
            <button onClick={handleDownloadHtml} className="btn-secondary !py-1.5 !px-3 text-xs">
              <Download className="h-3.5 w-3.5" /> Download
            </button>
            <button onClick={() => window.print()} className="btn-primary !py-1.5 !px-3 text-xs">
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
            <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-stone-200/70">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="rounded-2xl border-[6px] border-double border-brand-700 bg-gradient-to-b from-white via-canvas to-warm-50/40 px-6 py-10 text-center sm:px-12">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-warm-100 text-warm-600 ring-4 ring-warm-50">
              <Award className="h-7 w-7" />
            </div>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-warm-600">
              {org.name} • {org.regNo}
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-brand-900 sm:text-4xl">
              Certificate of Participation
            </h2>
            <p className="mt-5 text-sm text-muted">This is proudly presented to</p>
            <div className="mx-auto mt-2 inline-block border-b-2 border-warm-200 px-8 pb-2">
              <span className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                {certificate.volunteer_name}
              </span>
            </div>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-ink/90 sm:text-base">
              in heartfelt recognition of dedicated community service as{' '}
              <strong className="text-brand-800">{certificate.assigned_task}</strong> during{' '}
              <strong className="text-brand-800">{certificate.event_title}</strong> held at{' '}
              {certificate.location} on {formatDate(certificate.event_date)}, contributing{' '}
              <strong className="text-warm-700">{certificate.hours_logged} verified hours</strong>.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5 text-xs text-muted">
              <div className="text-left">
                <p className="uppercase tracking-wider">Certificate Code</p>
                <p className="font-mono font-bold text-ink">{certificate.certificate_code}</p>
              </div>
              <div className="text-right">
                <p className="font-display text-base italic text-brand-800">{org.name}</p>
                <p className="uppercase tracking-wider">Verified Volunteer Registry</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
