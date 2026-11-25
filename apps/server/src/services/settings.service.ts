import { prisma } from '../utils/prisma';

/**
 * Settings are stored as key/value rows. Known keys cover shop details,
 * printer configuration and paper size. Values are plain strings.
 */
export const SETTING_KEYS = [
  'shopName',
  'shopAddress',
  'shopPhone',
  'shopGstin',
  'printerName',
  'paperSize',
  'currencySymbol',
  'footerNote',
  'businessType', // GENERAL | DAIRY | SUPERMARKET
  'gstEnabled',
  'gstRate',
  'gstType',
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

const DEFAULTS: Record<string, string> = {
  shopName: 'My Shop',
  shopAddress: '',
  shopPhone: '',
  shopGstin: '',
  printerName: '',
  paperSize: '80mm',
  currencySymbol: '₹',
  footerNote: 'Thank you, visit again!',
  businessType: 'GENERAL',
  gstEnabled: 'false',
  gstRate: '5',
  gstType: 'INCLUSIVE',
};

/** Return all settings merged with defaults. */
export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await prisma.setting.findMany();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value ?? '']));
  return { ...DEFAULTS, ...stored };
}

/** Upsert a batch of settings. Only known keys are accepted. */
export async function updateSettings(
  updates: Record<string, string>
): Promise<Record<string, string>> {
  const entries = Object.entries(updates).filter(([key]) =>
    SETTING_KEYS.includes(key as SettingKey)
  );

  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.setting.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) },
      })
    )
  );

  return getAllSettings();
}
