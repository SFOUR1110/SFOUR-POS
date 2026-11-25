import { create } from 'zustand';
import { getSettings } from '../api/endpoints';

export type BusinessType = 'GENERAL' | 'DAIRY' | 'SUPERMARKET';

interface BusinessState {
  type: BusinessType;
  ready: boolean;
  setType: (t: BusinessType) => void;
  load: () => Promise<void>;
}

export const useBusiness = create<BusinessState>((set) => ({
  type: 'GENERAL',
  ready: false,
  setType: (t) => set({ type: t }),
  load: async () => {
    try {
      const s = await getSettings();
      const raw = (s as unknown as Record<string, string>)['businessType'];
      const type: BusinessType =
        raw === 'DAIRY' ? 'DAIRY'
        : raw === 'SUPERMARKET' ? 'SUPERMARKET'
        : 'GENERAL';
      set({ type, ready: true });
    } catch {
      set({ type: 'GENERAL', ready: true });
    }
  },
}));
