"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const node_os_1 = require("node:os");
const node_path_1 = require("node:path");
const node_fs_1 = require("node:fs");
const isDev = process.env.NODE_ENV === 'development';
// ── Local config persistence (which counter this PC is registered as) ──
function configPath() {
    return (0, node_path_1.join)(electron_1.app.getPath('userData'), 'counter-config.json');
}
function readConfig() {
    try {
        if ((0, node_fs_1.existsSync)(configPath())) {
            return JSON.parse((0, node_fs_1.readFileSync)(configPath(), 'utf-8'));
        }
    }
    catch {
        /* ignore corrupt config */
    }
    return {};
}
function writeConfig(cfg) {
    (0, node_fs_1.writeFileSync)(configPath(), JSON.stringify(cfg, null, 2), 'utf-8');
}
// ── IPC handlers exposed to the renderer ─────────────────────────────
electron_1.ipcMain.handle('app:getPcIdentifier', () => (0, node_os_1.hostname)());
electron_1.ipcMain.handle('app:getConfig', () => readConfig());
electron_1.ipcMain.handle('app:saveConfig', (_evt, cfg) => {
    const merged = { ...readConfig(), ...cfg };
    writeConfig(merged);
    return merged;
});
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
function receiptHtml(lines, widthMm) {
    const rows = lines.map((line) => {
        if (line.type === 'BLANK')
            return '<div class="blank">&nbsp;</div>';
        if (line.type === 'DIVIDER') {
            return `<div class="div">${escapeHtml(line.text || '----------------')}</div>`;
        }
        const style = [
            line.bold ? 'font-weight:700' : '',
            line.double ? 'font-size:16px' : '',
            line.center || line.type === 'HEADER' && !line.left ? 'text-align:center' : '',
        ].filter(Boolean).join(';');
        if (line.left || line.right) {
            return `<div class="lr"${style ? ` style="${style}"` : ''}><span>${escapeHtml(line.left ?? '')}</span><span>${escapeHtml(line.right ?? '')}</span></div>`;
        }
        return `<div style="${style}">${escapeHtml(line.text ?? '')}</div>`;
    }).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { margin: 0; }
    html, body { margin: 0; padding: 1mm 2mm 2mm; width: ${widthMm}mm; color: #000; background: #fff;
      font-family: Consolas, 'Courier New', monospace; font-size: 12px; line-height: 1.25; }
    .lr { display: flex; justify-content: space-between; gap: 6px; }
    .lr span:last-child { text-align: right; white-space: nowrap; }
    .div { overflow: hidden; white-space: nowrap; }
    .blank { height: 3px; }
  </style></head><body>${rows}</body></html>`;
}
function ticketHeightMm(lines) {
    let mm = 8;
    for (const line of lines) {
        if (line.type === 'BLANK')
            mm += 2;
        else if (line.double)
            mm += 6;
        else
            mm += 4;
    }
    return Math.min(220, Math.max(24, Math.ceil(mm)));
}
async function resolvePrinterName(preferred) {
    const wanted = preferred.trim();
    // A saved name is sent straight to Windows. Listing every printer here
    // can freeze the billing window for a long time.
    if (wanted)
        return wanted;
    const host = electron_1.BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && w.isVisible());
    if (!host)
        throw new Error('Save the printer name in Settings → Printer.');
    const printers = await host.webContents.getPrintersAsync();
    const fallback = printers.find((p) => p.isDefault && !/pdf|xps|onenote|fax/i.test(p.name));
    if (!fallback)
        throw new Error('Save the printer name in Settings → Printer.');
    return fallback.name;
}
function printReceiptHtml(html, deviceName, widthMm, heightMm) {
    return new Promise((resolve, reject) => {
        const win = new electron_1.BrowserWindow({
            show: false,
            focusable: false,
            skipTaskbar: true,
            paintWhenInitiallyHidden: true,
            webPreferences: { contextIsolation: true, nodeIntegration: false },
        });
        let settled = false;
        const done = (err) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            if (!win.isDestroyed())
                win.destroy();
            const shop = electron_1.BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && w.isVisible());
            shop?.focus();
            if (err)
                reject(err);
            else
                resolve();
        };
        const timer = setTimeout(() => {
            done(new Error('The printer took too long. Check that it is on and has paper, then use Reprint.'));
        }, 12000);
        win.webContents.once('did-fail-load', () => {
            done(new Error('The bill page could not be prepared.'));
        });
        win.webContents.once('did-finish-load', () => {
            win.webContents.print({
                silent: true,
                deviceName,
                printBackground: false,
                margins: { marginType: 'none' },
                pageSize: {
                    width: Math.round(widthMm * 1000),
                    height: Math.round(heightMm * 1000),
                },
            }, (success, reason) => {
                done(success ? undefined : new Error(reason || 'The printer did not accept the bill.'));
            });
        });
        win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).catch((err) => {
            done(err instanceof Error ? err : new Error(String(err)));
        });
    });
}
// Prints the bill on the printer named in Settings. The name must match Windows.
electron_1.ipcMain.handle('print:receipt', async (_evt, options) => {
    try {
        const deviceName = await resolvePrinterName(options.printerName ?? '');
        const widthMm = options.profile?.paperWidthMm && options.profile.paperWidthMm >= 48
            ? options.profile.paperWidthMm
            : 80;
        const ticket = [...options.lines];
        if (options.profile?.showTokenSlip && options.tokenLines?.length) {
            ticket.push({ type: 'DIVIDER', text: '--------' }, ...options.tokenLines);
        }
        await printReceiptHtml(receiptHtml(ticket, widthMm), deviceName, widthMm, ticketHeightMm(ticket));
        return { success: true };
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, error: msg };
    }
});
// ── PDF export IPC ────────────────────────────────────────────────
// Renders HTML in a hidden window and exports to PDF.
electron_1.ipcMain.handle('report:exportPDF', async (_evt, htmlContent, defaultFilename) => {
    const { dialog } = await Promise.resolve().then(() => __importStar(require('electron')));
    const savePath = await dialog.showSaveDialog({
        title: 'Save PDF Report',
        defaultPath: defaultFilename,
        filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
    });
    if (savePath.canceled || !savePath.filePath) {
        return { success: false, cancelled: true };
    }
    return new Promise((resolve) => {
        const win = new electron_1.BrowserWindow({
            show: false,
            webPreferences: { nodeIntegration: false, contextIsolation: true },
        });
        win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(htmlContent));
        win.webContents.once('did-finish-load', () => {
            void win.webContents
                .printToPDF({ printBackground: true, pageSize: 'A4', margins: { top: 15, bottom: 15, left: 15, right: 15 } })
                .then((data) => {
                const { writeFileSync } = require('node:fs');
                writeFileSync(savePath.filePath, data);
                win.destroy();
                resolve({ success: true, path: savePath.filePath });
            })
                .catch((err) => {
                win.destroy();
                resolve({ success: false, error: String(err) });
            });
        });
    });
});
// ── File open/save dialog for Excel download ──────────────────────
electron_1.ipcMain.handle('dialog:saveFile', async (_evt, defaultFilename, buffer) => {
    const { dialog } = await Promise.resolve().then(() => __importStar(require('electron')));
    const savePath = await dialog.showSaveDialog({
        title: 'Save Excel Report',
        defaultPath: defaultFilename,
        filters: [{ name: 'Excel Files', extensions: ['xlsx'] }],
    });
    if (savePath.canceled || !savePath.filePath)
        return { success: false, cancelled: true };
    const { writeFileSync } = require('node:fs');
    writeFileSync(savePath.filePath, Buffer.from(buffer));
    return { success: true, path: savePath.filePath };
});
function createWindow() {
    const win = new electron_1.BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 1024,
        minHeight: 700,
        title: 'SFOUR',
        webPreferences: {
            preload: (0, node_path_1.join)(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    if (isDev) {
        win.loadURL('http://localhost:5173');
        win.webContents.openDevTools({ mode: 'detach' });
    }
    else {
        win.loadFile((0, node_path_1.join)(__dirname, '../dist/index.html'));
    }
}
electron_1.app.whenReady().then(() => {
    createWindow();
    electron_1.app.on('activate', () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0)
            createWindow();
    });
});
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin')
        electron_1.app.quit();
});
//# sourceMappingURL=main.js.map