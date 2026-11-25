"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
// Exposed to the renderer as window.desktop
electron_1.contextBridge.exposeInMainWorld('desktop', {
    getPcIdentifier: () => electron_1.ipcRenderer.invoke('app:getPcIdentifier'),
    getConfig: () => electron_1.ipcRenderer.invoke('app:getConfig'),
    saveConfig: (cfg) => electron_1.ipcRenderer.invoke('app:saveConfig', cfg),
    printReceipt: (opts) => electron_1.ipcRenderer.invoke('print:receipt', opts),
    exportPDF: (html, filename) => electron_1.ipcRenderer.invoke('report:exportPDF', html, filename),
    saveFile: (filename, buffer) => electron_1.ipcRenderer.invoke('dialog:saveFile', filename, buffer),
});
//# sourceMappingURL=preload.js.map