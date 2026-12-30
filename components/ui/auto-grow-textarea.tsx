'use client';

import { useEffect, useRef, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

interface AutoGrowTextareaProps extends Omit<ComponentProps<'textarea'>, 'rows'> {
  minRows?: number;
  maxHeight?: number;
}

/**
 * A textarea that grows with its content (up to `maxHeight`, then scrolls).
 * Keeps long checklist lines and questions readable without clipping.
 */
export function AutoGrowTextarea({
  value,
  className,
  minRows = 1,
  maxHeight = 260,
  ...props
}: AutoGrowTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const resize = () => {
      const styles = window.getComputedStyle(el);
      const lineHeight = Number.parseFloat(styles.lineHeight) || 24;
      const padding = Number.parseFloat(styles.paddingTop) + Number.parseFloat(styles.paddingBottom);
      const border =
        Number.parseFloat(styles.borderTopWidth) + Number.parseFloat(styles.borderBottomWidth);
      const min = minRows * lineHeight + padding + border;
      el.style.height = 'auto';
      const next = Math.min(Math.max(el.scrollHeight + border, min), maxHeight);
      el.style.height = `${next}px`;
      el.style.overflowY = el.scrollHeight + border > maxHeight ? 'auto' : 'hidden';
    };

    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [value, minRows, maxHeight]);

  return (
    <textarea
      ref={ref}
      value={value}
      rows={minRows}
      className={cn('resize-none overflow-hidden', className)}
      {...props}
    />
  );
}
