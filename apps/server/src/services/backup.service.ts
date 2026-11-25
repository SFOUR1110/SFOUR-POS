import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { logger } from '../utils/logger';

// Resolve the DB path from the DATABASE_URL env var (same way Prisma does).
function resolveDbPath(): string {
  const url = process.env.DATABASE_URL ?? 'file:./dairy.db';
  const rel = url.replace(/^file:/, '');
  // Prisma resolves relative DB paths from the schema directory (prisma/),
  // not from cwd. Try schema-relative first, then cwd-relative.
  const fromPrisma = resolve(process.cwd(), 'prisma', rel.replace(/^\.\//, ''));
  const fromCwd    = resolve(process.cwd(), rel);
  if (existsSync(fromPrisma)) return fromPrisma;
  if (existsSync(fromCwd))    return fromCwd;
  // Return the prisma-relative path as the canonical location even if not yet created
  return fromPrisma;
}

const DB_PATH = resolveDbPath();
const BACKUP_DIR = resolve(dirname(DB_PATH), '..', 'backups');
const MAX_BACKUPS = 30; // keep 30 daily backups

function ensureBackupDir() {
  if (!existsSync(BACKUP_DIR)) {
    mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

export interface BackupInfo {
  filename: string;
  path: string;
  sizeBytes: number;
  createdAt: string;
}

export async function performBackup(): Promise<BackupInfo> {
  ensureBackupDir();
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '-');
  const filename = `sfour-${dateStr}-${timeStr}.db`;
  const destPath = join(BACKUP_DIR, filename);

  if (!existsSync(DB_PATH)) {
    throw new Error(`Database file not found at ${DB_PATH}`);
  }

  copyFileSync(DB_PATH, destPath);

  const stat = statSync(destPath);

  logger.info(`✅ Backup created: ${filename} (${stat.size} bytes)`);

  // Prune old backups beyond MAX_BACKUPS
  await pruneOldBackups();

  return {
    filename,
    path: destPath,
    sizeBytes: stat.size,
    createdAt: now.toISOString(),
  };
}

export async function listBackups(): Promise<BackupInfo[]> {
  ensureBackupDir();
  const files = readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith('sfour-') && f.endsWith('.db'))
    .map((f) => {
      const p = join(BACKUP_DIR, f);
      const s = statSync(p);
      return {
        filename: f,
        path: p,
        sizeBytes: s.size,
        createdAt: s.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return files;
}

async function pruneOldBackups() {
  const backups = await listBackups();
  if (backups.length > MAX_BACKUPS) {
    const toDelete = backups.slice(MAX_BACKUPS);
    for (const b of toDelete) {
      try {
        unlinkSync(b.path);
        logger.info(`🗑 Old backup removed: ${b.filename}`);
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * Runs nightly at 23:55. Starts a recurring interval that fires once per day.
 */
export function scheduleNightlyBackup() {
  function msUntil(hour: number, minute: number): number {
    const now = new Date();
    const next = new Date();
    next.setHours(hour, minute, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    return next.getTime() - now.getTime();
  }

  const fireBackup = async () => {
    try {
      const result = await performBackup();
      logger.info(`🌙 Nightly backup done: ${result.filename}`);
    } catch (err) {
      logger.error('Nightly backup failed:', err);
    }
    // Schedule next day
    setTimeout(fireBackup, msUntil(23, 55));
  };

  // Schedule first run
  const delay = msUntil(23, 55);
  logger.info(`🌙 Nightly backup scheduled in ${Math.round(delay / 60000)} min`);
  setTimeout(fireBackup, delay);
}
