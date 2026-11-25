import { prisma } from '../utils/prisma';

export async function openShift(counterId: number, userId: number, openingCash = 0) {
  // Close any lingering open shifts for this counter first
  await prisma.shift.updateMany({
    where: { counterId, closedAt: null },
    data: { closedAt: new Date(), notes: 'Auto-closed on new shift open' },
  });

  return prisma.shift.create({
    data: { counterId, userId, openingCash },
    include: { user: { select: { name: true } }, counter: { select: { name: true } } },
  });
}

export async function closeShift(shiftId: number, closingCash: number, notes?: string) {
  const shift = await prisma.shift.findUnique({ where: { id: shiftId } });
  if (!shift) throw new Error('Shift not found');
  if (shift.closedAt) throw new Error('Shift already closed');

  return prisma.shift.update({
    where: { id: shiftId },
    data: { closedAt: new Date(), closingCash, notes },
  });
}

export async function getCurrentShift(counterId: number) {
  return prisma.shift.findFirst({
    where: { counterId, closedAt: null },
    orderBy: { openedAt: 'desc' },
    include: { user: { select: { name: true } } },
  });
}
