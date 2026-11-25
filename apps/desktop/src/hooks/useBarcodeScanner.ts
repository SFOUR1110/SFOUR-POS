import { useEffect, useRef } from 'react';

/**
 * USB barcode scanners act as a keyboard and type the code in a fast burst,
 * then send Enter or Tab. People type slower than this between keys.
 * Timing uses the event timestamp (when the key was pressed), not when this
 * handler runs, so a React render between keys does not split the scan.
 */
const SCAN_CHAR_GAP_MS = 100;
/** Commit a finished burst even when the scanner sends no Enter/Tab. */
const SCAN_IDLE_MS = 140;

/** 6+ letters, digits, or dashes and no spaces — typical scanner output. */
export function looksLikeBarcode(value: string): boolean {
  return /^[A-Za-z0-9-]{6,}$/.test(value.trim());
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock']);

interface ScannerHandlers {
  /** Full code, after the burst ends (Enter, Tab, or a short pause). */
  onScan: (code: string) => void;
  /** Growing code while the burst is still arriving. */
  onProgress?: (code: string) => void;
  /**
   * A new burst may be starting. Called before the first character is applied
   * to the focused control, so the caller can snapshot form state.
   */
  onPrime?: () => void;
  /**
   * The first character already landed in the focused control. Restore from
   * the snapshot taken in `onPrime` — a scanner can replace a selected value,
   * so stripping one character is not enough.
   */
  onLeak?: (target: EventTarget | null, firstChar: string) => void;
  /** A fast burst ended before it became a barcode. Undo any partial fill. */
  onAbort?: () => void;
}

/**
 * Listen in the capture phase so a scan is taken even when focus is on
 * another input. Slow typing is left alone.
 */
export function useBarcodeScanner(enabled: boolean, handlers: ScannerHandlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!enabled) return;

    let chars = '';
    let last = 0;
    let scanning = false;
    let firstTarget: EventTarget | null = null;
    let idle = 0;

    const clearIdle = () => {
      if (idle) window.clearTimeout(idle);
      idle = 0;
    };

    const reset = () => {
      chars = '';
      last = 0;
      scanning = false;
      firstTarget = null;
      clearIdle();
    };

    const finish = (commit: boolean) => {
      const code = chars;
      const wasScanning = scanning;
      reset();
      if (commit && wasScanning && looksLikeBarcode(code)) {
        handlersRef.current.onScan(code);
      } else if (wasScanning) {
        handlersRef.current.onAbort?.();
      }
    };

    const armIdle = () => {
      clearIdle();
      idle = window.setTimeout(() => finish(true), SCAN_IDLE_MS);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (MODIFIER_KEYS.has(e.key)) return;

      if (e.key === 'Enter' || e.key === 'Tab') {
        const code = chars;
        const ok = scanning && looksLikeBarcode(code);
        const wasScanning = scanning;
        reset();
        if (ok) {
          e.preventDefault();
          e.stopPropagation();
          handlersRef.current.onScan(code);
        } else if (wasScanning) {
          handlersRef.current.onAbort?.();
        }
        return;
      }

      if (e.key.length !== 1) {
        if (scanning) finish(true);
        else reset();
        return;
      }

      const gap = last === 0 ? Number.POSITIVE_INFINITY : e.timeStamp - last;
      if (!chars || gap > SCAN_CHAR_GAP_MS) {
        if (scanning) finish(true);
        handlersRef.current.onPrime?.();
        chars = e.key;
        last = e.timeStamp;
        scanning = false;
        firstTarget = e.target;
        return;
      }

      if (!scanning) {
        scanning = true;
        handlersRef.current.onLeak?.(firstTarget, chars);
      }

      e.preventDefault();
      e.stopPropagation();
      chars += e.key;
      last = e.timeStamp;
      handlersRef.current.onProgress?.(chars);
      armIdle();
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearIdle();
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [enabled]);
}
