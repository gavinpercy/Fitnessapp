import { create } from 'zustand';

export type Tab = 'today' | 'plan' | 'progress' | 'guide';

interface UI {
  tab: Tab;
  planWeek?: string;
  open?: { weekId: string; sessionId: string };
  checkInWeek?: string;
  toast?: string;
  setTab: (t: Tab) => void;
  openSession: (weekId: string, sessionId: string) => void;
  closeSession: () => void;
  openCheckIn: (weekId?: string) => void;
  showPlanWeek: (weekId: string) => void;
  notify: (msg: string) => void;
}

let toastTimer: number | undefined;

export const useUI = create<UI>()((set) => ({
  tab: 'today',
  setTab: (tab) => {
    set({ tab });
    window.scrollTo({ top: 0 });
  },
  openSession: (weekId, sessionId) => set({ open: { weekId, sessionId } }),
  closeSession: () => set({ open: undefined }),
  openCheckIn: (checkInWeek) => set({ checkInWeek }),
  showPlanWeek: (planWeek) => {
    set({ planWeek, tab: 'plan' });
    window.scrollTo({ top: 0 });
  },
  notify: (toast) => {
    set({ toast });
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => set({ toast: undefined }), 2200);
  },
}));
