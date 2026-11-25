import { prisma } from '../utils/prisma';

interface AuditOptions {
  userId?: number;
  action: string;
  entity?: string;
  entityId?: number;
  meta?: Record<string, unknown>;
  ipAddress?: string;
}

export async function writeAuditLog(opts: AuditOptions): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId: opts.userId,
      action: opts.action,
      entity: opts.entity,
      entityId: opts.entityId,
      meta: opts.meta ? JSON.stringify(opts.meta) : undefined,
      ipAddress: opts.ipAddress,
    },
  });
}
