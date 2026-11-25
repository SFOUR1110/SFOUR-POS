import { contextBridge, ipcRenderer } from 'electron';

export interface LocalConfig {
  counterId?: number;
  counterName?: string;
  apiBaseUrl?: string;
}

export interface ReceiptLine {
  type: string;
  text?: string;
  left?: string;
  right?: string;
  bold?: boolean;
  center?: boolean;
  double?: boolean;
}

export interface PrintOptions {
  lines: ReceiptLine[];
  tokenLines: ReceiptLine[];
  profile: {
    name: string;
    charsPerLine: number;
    autoCut: boolean;
    openDrawer: boolean;
    fontScale: number;
    showTokenSlip: boolean;
  };
  printerName: string;
}

export interface PrintResult {
  success: boolean;
  fallback?: boolean;
  warning?: string;
  error?: string;
}

// Exposed to the renderer as window.desktop
contextBridge.exposeInMainWorld('desktop', {
  getPcIdentifier: (): Promise<string> => ipcRenderer.invoke('app:getPcIdentifier'),
  getConfig: (): Promise<LocalConfig> => ipcRenderer.invoke('app:getConfig'),
  saveConfig: (cfg: LocalConfig): Promise<LocalConfig> =>
    ipcRenderer.invoke('app:saveConfig', cfg),
  printReceipt: (opts: PrintOptions): Promise<PrintResult> =>
    ipcRenderer.invoke('print:receipt', opts),
  exportPDF: (html: string, filename: string): Promise<{ success: boolean; cancelled?: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke('report:exportPDF', html, filename),
  saveFile: (filename: string, buffer: ArrayBuffer): Promise<{ success: boolean; cancelled?: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke('dialog:saveFile', filename, buffer),
});
