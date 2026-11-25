import { useState } from 'react';
import { downloadExcel } from '../api/endpoints';

interface ExportButtonProps {
  from?: string;
  to?: string;
  counterId?: number;
  /** HTML string for PDF export (provide to enable PDF button) */
  pdfHtml?: string;
  pdfFilename?: string;
}

/**
 * Renders two buttons: "Export Excel" and (optionally) "Export PDF".
 * - Excel: fetches the xlsx blob from the server and saves it via Electron dialog.
 * - PDF:   calls Electron's printToPDF IPC with the provided HTML.
 */
export default function ExportButton({ from, to, counterId, pdfHtml, pdfFilename }: ExportButtonProps) {
  const [xlsxBusy, setXlsxBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const isElectron = typeof window.desktop?.saveFile === 'function';

  async function handleExcel() {
    setXlsxBusy(true);
    setMsg('');
    try {
      const buffer = await downloadExcel({ from, to, counterId });
      const date = from ?? new Date().toISOString().slice(0, 10);

      if (isElectron) {
        const result = await window.desktop.saveFile(`report-${date}.xlsx`, buffer);
        if (result.success) setMsg(`Saved: ${result.path}`);
        else if (!result.cancelled) setMsg(result.error ?? 'Save failed');
      } else {
        // Browser fallback
        const blob = new Blob([buffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `report-${date}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
        setMsg('Downloaded');
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setXlsxBusy(false);
    }
  }

  async function handlePdf() {
    if (!pdfHtml) return;
    setPdfBusy(true);
    setMsg('');
    try {
      const date = from ?? new Date().toISOString().slice(0, 10);
      const filename = pdfFilename ?? `report-${date}.pdf`;

      if (isElectron) {
        const result = await window.desktop.exportPDF(pdfHtml, filename);
        if (result.success) setMsg(`PDF saved: ${result.path}`);
        else if (!result.cancelled) setMsg(result.error ?? 'PDF failed');
      } else {
        // Browser fallback — open HTML in new tab, user can print
        const blob = new Blob([pdfHtml], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setMsg('Opened in new tab — use browser print to save as PDF');
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'PDF failed');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <button
        className="btn btn-sm btn-secondary"
        onClick={handleExcel}
        disabled={xlsxBusy}
      >
        {xlsxBusy ? 'Exporting…' : '📊 Export Excel'}
      </button>
      {pdfHtml && (
        <button
          className="btn btn-sm btn-secondary"
          onClick={handlePdf}
          disabled={pdfBusy}
        >
          {pdfBusy ? 'Generating…' : '📄 Export PDF'}
        </button>
      )}
      {msg && <span className="muted" style={{ fontSize: 12 }}>{msg}</span>}
    </div>
  );
}
