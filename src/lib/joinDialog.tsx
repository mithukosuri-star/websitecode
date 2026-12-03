import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

export interface JoinIntent {
  /** Archetype label from the vibe-check quiz, if the visitor finished it. */
  archetype?: string;
  /** Domain the quiz recommended, used to preselect the form field. */
  domain?: string;
}

interface JoinDialogValue {
  open: boolean;
  intent: JoinIntent;
  /** Increments on every open so the form can remount with fresh state. */
  openCount: number;
  openJoin: (intent?: JoinIntent) => void;
  closeJoin: () => void;
}

const JoinDialogContext = createContext<JoinDialogValue | null>(null);

/**
 * Tiny global store for the join dialog so every "Join now" entry point
 * (navbar, hero CTA, projects CTA, command palette, terminal, quiz result)
 * can open it from anywhere without prop drilling.
 */
export function JoinDialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [intent, setIntent] = useState<JoinIntent>({});
  const [openCount, setOpenCount] = useState(0);

  const openJoin = useCallback((next: JoinIntent = {}) => {
    setIntent(next);
    setOpenCount((count) => count + 1);
    setOpen(true);
  }, []);

  const closeJoin = useCallback(() => setOpen(false), []);

  const value = useMemo(
    () => ({ open, intent, openCount, openJoin, closeJoin }),
    [open, intent, openCount, openJoin, closeJoin]
  );

  return <JoinDialogContext.Provider value={value}>{children}</JoinDialogContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useJoinDialog(): JoinDialogValue {
  const ctx = useContext(JoinDialogContext);
  if (!ctx) throw new Error('useJoinDialog must be used inside <JoinDialogProvider>');
  return ctx;
}
