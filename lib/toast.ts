// lib/toast.ts
//
// Central notification API — the ONLY import app code should use for
// toasts. Wraps react-hot-toast with consistent variants, durations,
// descriptions, and a close button. Keeps call sites provider-agnostic:
// swapping the underlying library later only touches this file.
//
//   import toast from '@/lib/toast';
//   toast.success('Saved');
//   toast.error('Failed to save', 'Check your connection and retry.');

'use client';

import { toast as rhToast, type ToastOptions } from 'react-hot-toast';
import { X } from 'lucide-react';
import { createElement } from 'react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

const DURATIONS: Record<ToastVariant, number> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: 7000,
};

const ICONS: Record<ToastVariant, string> = {
  success: '✓',
  error: '✕',
  warning: '!',
  info: 'i',
};

const ICON_STYLES: Record<ToastVariant, string> = {
  success: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  error: 'bg-red-500/15 text-red-600 dark:text-red-400',
  warning: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  info: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
};

function ToastContent({
  id,
  variant,
  message,
  description,
}: {
  id: string;
  variant: ToastVariant;
  message: string;
  description?: string;
}) {
  return createElement(
    'div',
    { className: 'flex w-full items-start gap-3 pr-1' },
    createElement(
      'span',
      {
        'aria-hidden': true,
        className: `mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${ICON_STYLES[variant]}`,
      },
      ICONS[variant],
    ),
    createElement(
      'div',
      { className: 'min-w-0 flex-1' },
      createElement('p', { className: 'text-sm font-medium leading-snug' }, message),
      description
        ? createElement('p', { className: 'mt-0.5 text-xs text-muted-foreground' }, description)
        : null,
    ),
    createElement(
      'button',
      {
        type: 'button',
        'aria-label': 'Dismiss notification',
        onClick: () => rhToast.dismiss(id),
        className:
          'mt-0.5 shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
      },
      createElement(X, { className: 'h-3.5 w-3.5', 'aria-hidden': true }),
    ),
  );
}

type ToastArg = string | ToastOptions | undefined;

function show(
  variant: ToastVariant,
  message: string,
  arg?: ToastArg,
  options?: ToastOptions,
) {
  // Accepts either (message, description) or the react-hot-toast
  // (message, options) shape so existing call sites need no changes.
  const description = typeof arg === 'string' ? arg : undefined;
  const opts = (typeof arg === 'object' ? arg : options) ?? {};
  return rhToast.custom(
    (t) =>
      createElement(ToastContent, {
        id: t.id,
        variant,
        message,
        description,
      }),
    {
      duration: DURATIONS[variant],
      ariaProps: { role: 'status', 'aria-live': 'polite' },
      ...opts,
    },
  );
}

const toast = {
  success: (message: string, arg?: ToastArg, options?: ToastOptions) =>
    show('success', message, arg, options),
  error: (message: string, arg?: ToastArg, options?: ToastOptions) =>
    show('error', message, arg, options),
  warning: (message: string, arg?: ToastArg, options?: ToastOptions) =>
    show('warning', message, arg, options),
  info: (message: string, arg?: ToastArg, options?: ToastOptions) =>
    show('info', message, arg, options),
  loading: (message: string, options?: ToastOptions) =>
    rhToast.loading(message, options),
  dismiss: (id?: string) => rhToast.dismiss(id),
  remove: () => rhToast.remove(),
};

export default toast;
