import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/** The event a visitor is registering for, resolved from the live table. */
export interface RegistrationTarget {
  id: string;
  title: string;
  date?: string;
  time?: string;
  location?: string;
}

interface EventRegistrationValue {
  open: boolean;
  target: RegistrationTarget | null;
  /** Increments on every open so the form can remount with fresh state. */
  openCount: number;
  openRegistration: (target: RegistrationTarget) => void;
  closeRegistration: () => void;
}

const EventRegistrationContext = createContext<EventRegistrationValue | null>(null);

/**
 * Global store for the event registration dialog, so the timeline cards and
 * the sidebar preview can open it without prop drilling.
 */
export function EventRegistrationProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<RegistrationTarget | null>(null);
  const [openCount, setOpenCount] = useState(0);

  const openRegistration = useCallback((next: RegistrationTarget) => {
    setTarget(next);
    setOpenCount((count) => count + 1);
    setOpen(true);
  }, []);

  const closeRegistration = useCallback(() => setOpen(false), []);

  const value = useMemo(
    () => ({ open, target, openCount, openRegistration, closeRegistration }),
    [open, target, openCount, openRegistration, closeRegistration]
  );

  return (
    <EventRegistrationContext.Provider value={value}>{children}</EventRegistrationContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- context + hook pair
export function useEventRegistration() {
  const value = useContext(EventRegistrationContext);
  if (!value) {
    throw new Error('useEventRegistration must be used inside EventRegistrationProvider');
  }
  return value;
}
