export interface LocalConfig {
  counterId?: number;
  counterName?: string;
  apiBaseUrl?: string;
  setupDone?: boolean;
  printerName?: string;
  // Pending shop details from wizard — applied to server after first login
  pendingShopName?: string;
  pendingShopPhone?: string;
  pendingShopAddress?: string;
  pendingShopGstin?: string;
  pendingBusinessType?: string;
}

export interface PrintOptions {
  lines: Array<{
    type: string; text?: string; left?: string; right?: string;
    bold?: boolean; center?: boolean; double?: boolean;
  }>;
  tokenLines: Array<{
    type: string; text?: string; left?: string; right?: string;
    bold?: boolean; center?: boolean; double?: boolean;
  }>;
  profile: {
    name: string; charsPerLine: number; autoCut: boolean;
    openDrawer: boolean; fontScale: number; showTokenSlip: boolean;
  };
  printerName: string;
}

declare global {
  interface Window {
    desktop: {
      getPcIdentifier: () => Promise<string>;
      getConfig: () => Promise<LocalConfig>;
      saveConfig: (cfg: LocalConfig) => Promise<LocalConfig>;
      printReceipt: (opts: PrintOptions) => Promise<{ success: boolean; fallback?: boolean; warning?: string; error?: string }>;
      exportPDF: (html: string, filename: string) => Promise<{ success: boolean; cancelled?: boolean; path?: string; error?: string }>;
      saveFile: (filename: string, buffer: ArrayBuffer) => Promise<{ success: boolean; cancelled?: boolean; path?: string; error?: string }>;
    };
  }
}

export {};
