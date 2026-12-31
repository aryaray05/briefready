'use client';

import { useState, type FormEvent } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { AutoGrowTextarea } from '@/components/ui/auto-grow-textarea';
import { Button } from '@/components/ui/button';
import type { ChecklistItem } from '@/lib/types';
import { makeId } from '@/lib/workspace';
import { cn } from '@/lib/utils';

interface ChecklistTabProps {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
  onCopy: () => void;
}

export function ChecklistTab({ items, onChange, onCopy }: ChecklistTabProps) {
  const [newItem, setNewItem] = useState('');
  const done = items.filter((item) => item.checked).length;
  const total = items.length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  const handleToggle = (id: string) => {
    onChange(items.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)));
  };

  const handleText = (id: string, text: string) => {
    onChange(
      items.map((item) =>
        item.id === id ? { ...item, text, edited: item.custom ? item.edited : true } : item
      )
    );
  };

  const handleRemove = (id: string) => {
    onChange(items.filter((item) => item.id !== id));
  };

  const handleAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = newItem.trim();
    if (!text) return;
    onChange([
      ...items,
      { id: makeId('chk'), text: text.slice(0, 160), checked: false, fieldKey: null, custom: true },
    ]);
    setNewItem('');
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-paper">Deliverables checklist</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            One row per thing to hand over — the product, each page, each feature and each asset. Tick items off
            as you go; edits to the brief flow through automatically unless you have customised a line.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onCopy} data-testid="copy-checklist">
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          Copy checklist
        </Button>
      </div>

      <div className="mt-4 rounded-2xl border border-edge bg-card p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium text-paper">
            {total === 0 ? 'No items yet' : `${done} of ${total} done`}
          </span>
          <span className="font-mono text-xs text-muted">{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Deliverables checklist progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-valuetext={`${done} of ${total} items done`}
          className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-panel"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-accent to-good transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {total === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-edge bg-card/60 px-5 py-8 text-center">
          <p className="text-sm text-muted">Nothing to hand over yet. Add your own deliverable below.</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2" aria-label="Deliverables checklist items">
          {items.map((item) => (
            <li
              key={item.id}
              data-testid={`checklist-item-${item.id}`}
              className={cn(
                'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 transition-colors sm:gap-3',
                item.checked ? 'border-good/25 bg-good/[0.05]' : 'border-edge bg-card'
              )}
            >
              <input
                type="checkbox"
                checked={item.checked}
                onChange={() => handleToggle(item.id)}
                aria-label={`${item.checked ? 'Mark as not done' : 'Mark as done'}: ${item.text}`}
                data-testid={`check-${item.id}`}
                className="mt-2 h-4 w-4 shrink-0 cursor-pointer accent-[#10b981] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              />
              <div className="min-w-0 flex-1">
                <AutoGrowTextarea
                  value={item.text}
                  onChange={(event) => handleText(item.id, event.target.value)}
                  minRows={1}
                  maxHeight={160}
                  maxLength={160}
                  aria-label={`Checklist item: ${item.text}`}
                  data-testid={`checklist-text-${item.id}`}
                  className={cn(
                    'w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm leading-6 text-paper outline-none transition-colors hover:border-edge focus:border-accent/60 focus:bg-panel focus:ring-2 focus:ring-accent/25',
                    item.checked && 'text-muted line-through decoration-muted/60'
                  )}
                />
                {(item.custom || item.edited) && (
                  <p className="mt-0.5 pl-1.5 text-[11px] text-muted">
                    {item.custom ? 'Added by you' : 'Edited by you — no longer auto-syncs with the brief'}
                  </p>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleRemove(item.id)}
                aria-label={`Remove checklist item: ${item.text}`}
                data-testid={`remove-${item.id}`}
                className="mt-0.5 text-muted hover:text-[#fda4af]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleAdd} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="new-checklist-item" className="sr-only">
          Add a deliverables checklist item
        </label>
        <input
          id="new-checklist-item"
          value={newItem}
          onChange={(event) => setNewItem(event.target.value)}
          maxLength={160}
          placeholder="Add your own deliverable…"
          data-testid="checklist-new"
          className="h-11 min-w-0 flex-1 rounded-xl border border-edge bg-panel px-3.5 text-sm text-paper outline-none transition-colors placeholder:text-muted/50 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
        />
        <Button type="submit" variant="secondary" disabled={!newItem.trim()} data-testid="checklist-add">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add item
        </Button>
      </form>
    </div>
  );
}
