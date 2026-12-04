import {
  forwardRef,
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, Info, Loader2, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useDialogFocus } from '../../lib/useDialogFocus';
import type { Toast } from '../lib/hooks';
import type { BadgeTone } from '../lib/status';

/* ─────────────────────────── Button ─────────────────────────── */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
type ButtonSize = 'sm' | 'md';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-b from-violet to-[#7a4de0] text-white border border-violet/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_24px_-8px_rgba(155,109,255,0.7)] hover:from-violet-soft hover:to-[#8a5cf0]',
  secondary:
    'bg-white/[0.04] text-white border border-white/12 hover:bg-white/[0.08] hover:border-white/20',
  ghost: 'bg-transparent text-mist border border-transparent hover:text-white hover:bg-white/[0.06]',
  danger:
    'bg-[#ef4444]/12 text-[#ff8f8f] border border-[#ef4444]/35 hover:bg-[#ef4444]/20 hover:text-[#ffb3b3]',
  subtle: 'bg-violet/10 text-violet-soft border border-violet/25 hover:bg-violet/18',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[12px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-[13px] gap-2 rounded-xl',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-all duration-200',
        'disabled:cursor-not-allowed disabled:opacity-45',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-3.5 animate-spin" /> : icon}
      {children}
    </button>
  );
});

/* ─────────────────────────── Fields ─────────────────────────── */

const fieldBase =
  'w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-[13px] text-white placeholder:text-white/25 transition-colors outline-none focus:border-violet/60 focus:bg-black/50 focus:ring-2 focus:ring-violet/20 disabled:opacity-50';

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <span className="font-mono-tech text-[10px] tracking-[0.16em] text-white/55 uppercase">
          {label}
          {required && <span className="ml-1 text-violet-soft">*</span>}
        </span>
      )}
      {children}
      {error ? (
        <span className="text-[11px] text-[#ff9a9a]">{error}</span>
      ) : hint ? (
        <span className="text-[11px] text-white/35">{hint}</span>
      ) : null}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} className={cn(fieldBase, className)} {...rest} />;
  }
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cn(fieldBase, 'resize-y leading-relaxed', className)} {...rest} />;
  }
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) {
    return (
      <select ref={ref} className={cn(fieldBase, 'cursor-pointer pr-8', className)} {...rest}>
        {children}
      </select>
    );
  }
);

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="cursor-pointer text-[13px] font-medium text-white">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[11px] text-white/40">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-200',
          checked ? 'border-violet/60 bg-violet/80' : 'border-white/15 bg-white/[0.06]'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-4.5 rounded-full bg-white shadow transition-all duration-200',
            checked ? 'left-[22px]' : 'left-0.5'
          )}
        />
      </button>
    </div>
  );
}

/* ─────────────────────────── Badge ─────────────────────────── */

const BADGE_TONES = {
  violet: 'bg-violet/12 text-violet-soft border-violet/28',
  green: 'bg-[#3ecf8e]/12 text-[#7ce8b4] border-[#3ecf8e]/28',
  amber: 'bg-amber-400/12 text-amber-200 border-amber-400/28',
  red: 'bg-[#ef4444]/12 text-[#ff9a9a] border-[#ef4444]/28',
  blue: 'bg-[#2b5cfa]/16 text-[#9db4ff] border-[#2b5cfa]/35',
  slate: 'bg-white/[0.06] text-white/55 border-white/12',
} as const;

export function Badge({
  children,
  tone = 'slate',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-tech text-[10px] tracking-[0.1em] whitespace-nowrap uppercase',
        BADGE_TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* ─────────────────────────── Modal ─────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dialogRef = useDialogFocus(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const width = size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-3xl' : 'max-w-xl';

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'relative my-auto w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0b0910] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)]',
              width
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/8 px-5 py-4">
              <div>
                <h2 className="font-display text-[16px] font-semibold tracking-tight text-white">{title}</h2>
                {description && <p className="mt-1 text-[12px] text-white/45">{description}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-white/40 transition-colors hover:bg-white/8 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-[calc(100vh-14rem)] overflow-y-auto px-5 py-5">{children}</div>
            {footer && (
              <div className="flex items-center justify-end gap-2 border-t border-white/8 bg-black/25 px-5 py-3.5">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Delete',
  loading,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full border border-[#ef4444]/30 bg-[#ef4444]/10">
          <AlertTriangle className="size-4 text-[#ff9a9a]" />
        </div>
        <p className="text-[13px] leading-relaxed text-white/65">{body}</p>
      </div>
    </Modal>
  );
}

/* ─────────────────────────── States ─────────────────────────── */

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-white/35">
        {icon}
      </div>
      <h3 className="font-display text-[15px] font-semibold text-white">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-white/40">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadingRows({ cols = 5, rows = 5 }: { cols?: number; rows?: number }) {
  return (
    <div className="divide-y divide-white/5" aria-busy="true" aria-label="Loading data">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-4 py-3.5">
          {Array.from({ length: cols }).map((__, c) => (
            <div
              key={c}
              className="h-3 animate-pulse rounded bg-white/[0.07]"
              style={{ width: c === 0 ? '28%' : `${Math.max(10, 18 - c * 2)}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-white/8 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="font-mono-tech text-[10px] tracking-[0.24em] text-violet-soft/80 uppercase">{eyebrow}</p>
        <h1 className="mt-1.5 font-display text-[24px] leading-tight font-semibold tracking-tight text-white">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-white/45">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ─────────────────────────── Toasts ─────────────────────────── */

export function ToastHost({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  const ICONS = { success: Check, error: AlertTriangle, info: Info };
  const TONES = {
    success: 'border-[#3ecf8e]/35 text-[#7ce8b4]',
    error: 'border-[#ef4444]/40 text-[#ff9a9a]',
    info: 'border-violet/35 text-violet-soft',
  };
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-4 z-[200] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon = ICONS[toast.variant];
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.97 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-xl border bg-[#0d0a14]/95 p-3.5 shadow-2xl backdrop-blur-xl',
                TONES[toast.variant]
              )}
            >
              <Icon className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-medium text-white">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-[11.5px] leading-relaxed break-words text-white/50">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-white/30 transition-colors hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
