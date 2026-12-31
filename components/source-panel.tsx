'use client';

import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { ChevronDown, Lock } from 'lucide-react';
import type { FlagKind, FlaggedTerm } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface ActiveRange {
  key: string;
  start: number;
  end: number;
}

export interface SourcePanelProps {
  text: string;
  flags: FlaggedTerm[];
  active: ActiveRange | null;
  onActivate: (range: ActiveRange | null) => void;
  panelRef?: RefObject<HTMLElement | null>;
  /** On phones the request starts collapsed and opens when a quote is tapped. Desktop always shows it. */
  collapsed?: boolean;
  onToggle?: () => void;
  className?: string;
}

interface Segment {
  start: number;
  end: number;
  text: string;
  active: boolean;
  flag: FlaggedTerm | null;
}

const FLAG_META: Record<FlagKind, { label: string; dot: string; mark: string }> = {
  hedge: {
    label: 'Hedge',
    dot: 'bg-warn',
    mark: 'bg-warn/10 text-[#fde68a] decoration-warn/80 decoration-wavy',
  },
  vague: {
    label: 'Vague',
    dot: 'bg-accent',
    mark: 'bg-accent/10 text-[#bae6fd] decoration-accent/70 decoration-dotted',
  },
  date: {
    label: 'No calendar date',
    dot: 'bg-bad',
    mark: 'bg-bad/10 text-[#fecdd3] decoration-bad/80 decoration-wavy',
  },
  unclear: {
    label: 'Unclear',
    dot: 'bg-warn',
    mark: 'bg-warn/10 text-[#fde68a] decoration-warn/80 decoration-wavy',
  },
  confirmed: {
    label: 'Confirmed',
    dot: 'bg-good',
    mark: 'bg-good/10 text-[#a7f3d0] decoration-good/70',
  },
};

export function flagRangeKey(flag: Pick<FlaggedTerm, 'start' | 'end'>): string {
  return `flag-${flag.start}-${flag.end}`;
}

function buildSegments(text: string, flags: FlaggedTerm[], active: ActiveRange | null): Segment[] {
  const length = text.length;
  const clamp = (n: number) => Math.max(0, Math.min(length, n));
  const boundaries = new Set<number>([0, length]);

  if (active) {
    boundaries.add(clamp(active.start));
    boundaries.add(clamp(active.end));
  }
  for (const flag of flags) {
    boundaries.add(clamp(flag.start));
    boundaries.add(clamp(flag.end));
  }

  const points = Array.from(boundaries).sort((a, b) => a - b);
  const segments: Segment[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const start = points[i];
    const end = points[i + 1];
    if (end <= start) continue;
    const isActive = Boolean(active && start >= active.start && end <= active.end);
    const flag = flags.find((f) => start >= f.start && end <= f.end) ?? null;
    segments.push({ start, end, text: text.slice(start, end), active: isActive, flag });
  }
  return segments;
}

export function SourcePanel({
  text,
  flags,
  active,
  onActivate,
  panelRef,
  collapsed = false,
  onToggle,
  className,
}: SourcePanelProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const segments = useMemo(() => buildSegments(text, flags, active), [text, flags, active]);

  // Keep the highlighted span visible inside the source panel only (never scrolls the page).
  // Re-runs when a collapsed request on a phone is opened by tapping a quote.
  useEffect(() => {
    if (!active || collapsed) return;
    const container = bodyRef.current;
    const mark = container?.querySelector<HTMLElement>('[data-active-mark="true"]');
    if (!container || !mark || container.clientHeight === 0) return;
    const top = mark.offsetTop;
    const bottom = top + mark.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;
    if (top < viewTop + 12) {
      container.scrollTo({ top: Math.max(0, top - 24), behavior: 'smooth' });
    } else if (bottom > viewBottom - 12) {
      container.scrollTo({ top: bottom - container.clientHeight + 24, behavior: 'smooth' });
    }
  }, [active, segments, collapsed]);

  const flagCount = flags.length;

  return (
    <aside
      ref={panelRef}
      id="source-panel"
      aria-label="Original client request (read-only)"
      className={cn('min-w-0 scroll-mt-24 lg:sticky lg:top-24', className)}
    >
      <div className="overflow-hidden rounded-2xl border border-edge bg-card/90 shadow-[0_24px_70px_-48px_rgba(0,0,0,0.95)]">
        <header className="flex items-center justify-between gap-3 border-b border-edge px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-accent">Source of truth</p>
            <h2 className="mt-1 text-base font-semibold text-paper">Original request</h2>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-edge bg-panel px-2.5 py-1 text-[11px] font-medium text-muted">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Read-only
          </span>
        </header>

        {/* Phones only: the request is collapsed until the user expands it or taps a quote. */}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-controls="source-body"
          data-testid="toggle-source"
          className="flex w-full items-center justify-between gap-2 border-b border-edge px-5 py-3 text-left text-sm font-medium text-paper transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent lg:hidden"
        >
          <span className="inline-flex items-center gap-2">
            <ChevronDown
              className={cn('h-4 w-4 text-muted transition-transform', !collapsed && 'rotate-180')}
              aria-hidden="true"
            />
            {collapsed ? 'Show request' : 'Hide request'}
          </span>
          <span className="text-xs font-normal text-muted">
            {flagCount} flagged word{flagCount === 1 ? '' : 's'}
          </span>
        </button>

        <div id="source-body" className={cn(collapsed && 'hidden lg:block')}>
          <div
            ref={bodyRef}
            tabIndex={0}
            className="scrollbar-slim relative max-h-[36vh] overflow-y-auto px-5 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60 lg:max-h-[calc(100vh-25rem)] lg:min-h-[13rem]"
            aria-label="Request text with highlighted wording"
          >
            <p className="whitespace-pre-wrap break-words text-[15px] leading-8 text-paper/90">
              {segments.map((segment) => {
                const key = `${segment.start}-${segment.end}`;
                if (segment.active) {
                  return (
                    <mark
                      key={key}
                      data-active-mark="true"
                      className="rounded-[4px] bg-accent/35 px-0.5 text-white shadow-[0_0_0_1px_rgba(56,189,248,0.65)] box-decoration-clone"
                    >
                      {segment.text}
                    </mark>
                  );
                }
                if (segment.flag) {
                  return (
                    <mark
                      key={key}
                      title={`${FLAG_META[segment.flag.kind].label}: ${segment.flag.note}`}
                      className={cn(
                        'rounded-[3px] px-0.5 underline decoration-2 underline-offset-[5px] box-decoration-clone',
                        FLAG_META[segment.flag.kind].mark
                      )}
                    >
                      {segment.text}
                    </mark>
                  );
                }
                return <span key={key}>{segment.text}</span>;
              })}
            </p>
          </div>

          <footer className="border-t border-edge px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-warn" aria-hidden="true" /> Hedge
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" /> Vague wording
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-bad" aria-hidden="true" /> No calendar date
              </span>
              {active && (
                <button
                  type="button"
                  onClick={() => onActivate(null)}
                  className="ml-auto rounded-md px-1.5 py-0.5 text-[11px] font-medium text-accent transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Clear highlight
                </button>
              )}
            </div>

            <div className="mt-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Flagged wording{flagCount > 0 ? ` (${flagCount})` : ''}
              </p>
              {flagCount === 0 ? (
                <p className="mt-1.5 text-xs leading-5 text-muted">
                  No hedges, vague terms or dateless deadlines spotted in the wording.
                </p>
              ) : (
                <ul className="scrollbar-slim mt-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pr-1">
                  {flags.map((flag) => {
                    const key = flagRangeKey(flag);
                    const isActive = active?.key === key;
                    const meta = FLAG_META[flag.kind];
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          title={flag.note}
                          aria-pressed={isActive}
                          onClick={() =>
                            onActivate(isActive ? null : { key, start: flag.start, end: flag.end })
                          }
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                            isActive
                              ? 'border-accent/60 bg-accent/15 text-paper'
                              : 'border-edge bg-panel text-paper/80 hover:border-accent/40 hover:text-paper'
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', meta.dot)} aria-hidden="true" />
                          <span className="max-w-[11rem] truncate">{flag.term}</span>
                          <span className="text-[10px] text-muted">{meta.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </footer>
        </div>
      </div>
    </aside>
  );
}
