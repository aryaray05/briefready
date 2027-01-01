'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CornerDownLeft,
  Info,
  ListChecks,
  Loader2,
  Lock,
  MessageCircleQuestion,
  ScanSearch,
  ShieldCheck,
  FileUp,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MAX_REQUEST_CHARS, MIN_REQUEST_CHARS } from '@/lib/constants';
import { EXAMPLE_PROMPTS } from '@/lib/fields';
import { MAX_SOURCE_DOCUMENTS, MAX_SOURCE_TEXT_CHARS, parseWhatsAppExport, type SourceDocument } from '@/lib/source-documents';
import { cn } from '@/lib/utils';

interface PasteScreenProps {
  text: string;
  onTextChange: (value: string) => void;
  onAnalyze: () => void;
  onUseExample: (value: string) => void;
  loading: boolean;
  error: string | null;
  /** Incremented by the parent when returning to this screen so the textarea gets focus. */
  focusTick: number;
  /** True when an earlier review exists in this browser (the user came back to edit the request). */
  hasExistingReview: boolean;
  /** True when the textarea still matches the reviewed request. */
  canReturnToReview: boolean;
  onReturnToReview: () => void;
  sourceName: string;
  onSourceNameChange: (value: string) => void;
  clientName: string;
  onClientNameChange: (value: string) => void;
  sources: SourceDocument[];
  onSourcesChange: (sources: SourceDocument[]) => void;
  onAddTextSource: () => void;
  onUploadSources: (files: File[]) => Promise<void>;
}

export function PasteScreen({
  text,
  onTextChange,
  onAnalyze,
  onUseExample,
  loading,
  error,
  focusTick,
  hasExistingReview,
  canReturnToReview,
  onReturnToReview,
  sourceName,
  onSourceNameChange,
  clientName,
  onClientNameChange,
  sources,
  onSourcesChange,
  onAddTextSource,
  onUploadSources,
}: PasteScreenProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const totalLength = text.length + sources.reduce((sum, source) => sum + source.text.length, 0);
  const tooShort = totalLength < MIN_REQUEST_CHARS;
  const tooLong = text.length > MAX_REQUEST_CHARS || totalLength > MAX_SOURCE_TEXT_CHARS;
  const canAnalyze = !loading && !uploading && !tooShort && !tooLong;
  const nearLimit = text.length > MAX_REQUEST_CHARS * 0.9;
  const sourceCount = sources.length + 1;
  const primaryWhatsApp = parseWhatsAppExport(text);

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (files.length === 0) return;
    setSourceError(null);
    setUploading(true);
    try {
      await onUploadSources(files);
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Could not read those files.');
    } finally {
      setUploading(false);
    }
  };

  const updateSource = (id: string, patch: Partial<SourceDocument>) => {
    onSourcesChange(sources.map((source) => source.id === id ? { ...source, ...patch } : source));
  };

  const clientPicker = (
    info: ReturnType<typeof parseWhatsAppExport>,
    value: string,
    onChange: (next: string) => void,
    id: string
  ) => info.isWhatsApp ? (
    <div className="mt-3 rounded-xl border border-accent/25 bg-accent/[0.04] p-3">
      <label htmlFor={id} className="text-xs font-semibold text-paper">Which WhatsApp name is the client?</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        data-testid={`${id}-client-picker`}
        className="mt-2 h-10 w-full rounded-lg border border-edge bg-panel px-3 text-sm text-paper outline-none focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
      >
        <option value="">Choose the client name…</option>
        {info.senderNames.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
      <p className="mt-2 text-xs leading-5 text-muted">
        Timestamps and {info.removedSystemLines} system line{info.removedSystemLines === 1 ? '' : 's'} are removed. Only messages from the selected client count as evidence.
      </p>
    </div>
  ) : null;

  useEffect(() => {
    if (focusTick === 0) return;
    const el = textareaRef.current;
    if (el) {
      el.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    }
  }, [focusTick]);

  const handleSubmit = () => {
    if (canAnalyze) onAnalyze();
  };

  return (
    <main className="relative mx-auto w-full max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12 lg:pt-14">
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-12">
        {/* Left: positioning */}
        <section aria-labelledby="hero-heading" className="animate-fade-up lg:pt-3">
          <p className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            The model suggests. Our code decides.
          </p>

          <h1
            id="hero-heading"
            className="mt-5 text-balance text-4xl font-extrabold leading-[1.06] tracking-tight text-paper sm:text-5xl xl:text-[3.5rem]"
          >
            Turn a vague client request into a{' '}
            <span className="bg-gradient-to-r from-accent via-sky-200 to-emerald-300 bg-clip-text text-transparent">
              brief you can defend.
            </span>
          </h1>

          <p className="mt-5 max-w-xl text-pretty text-base leading-7 text-muted sm:text-lg sm:leading-8">
            Paste the message you actually got. BriefReady shows what the client said, what is still
            unclear, and what nobody has decided yet — with the exact words behind every line.
          </p>

          <ul className="mt-7 space-y-3 text-sm">
            {[
              [
                'Quote in, quote out',
                'Every brief line shows the sentence it came from. A quote that is not in the request is dropped.',
              ],
              [
                'Honest labels',
                'Hedged, vague or negated wording is marked Unclear. A fact nobody stated stays Missing — never guessed.',
              ],
              [
                'You stay in charge',
                'Override any label, edit any field, then copy the brief, checklist and ranked questions.',
              ],
            ].map(([title, body]) => (
              <li key={title} className="flex gap-3">
                <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-good/15 text-[#6ee7b7]">
                  <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                </span>
                <span className="leading-6 text-muted">
                  <span className="font-semibold text-paper">{title}.</span> {body}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap items-center gap-x-2 gap-y-2 text-xs text-muted" aria-label="How it works">
            {['Paste', 'Inspect', 'Confirm', 'Edit', 'Ask'].map((step, index, all) => (
              <span key={step} className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-card/80 px-2.5 py-1.5 font-medium text-paper/90">
                  <span className="font-mono text-[10px] font-semibold text-accent">{index + 1}</span>
                  {step}
                </span>
                {index < all.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-edge" aria-hidden="true" />}
              </span>
            ))}
          </div>
        </section>

        {/* Right: paste card */}
        <section
          aria-label="Paste a client request"
          className="animate-fade-up rounded-3xl border border-edge bg-card/95 p-5 shadow-[0_36px_90px_-46px_rgba(0,0,0,0.95)] [animation-delay:90ms] sm:p-6"
        >
          {loading ? (
            <AnalyzingState />
          ) : (
            <>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSubmit();
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="client-request" className="text-sm font-semibold text-paper">
                    Paste the first client source
                  </label>
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    No sign-in · saved only in this browser
                  </span>
                </div>

                <label htmlFor="primary-source-name" className="mt-3 block text-xs font-semibold text-muted">Source name</label>
                <input
                  id="primary-source-name"
                  value={sourceName}
                  maxLength={120}
                  onChange={(event) => onSourceNameChange(event.target.value)}
                  data-testid="primary-source-name"
                  className="mt-1 h-10 w-full rounded-xl border border-edge bg-panel px-3 text-sm text-paper outline-none placeholder:text-muted/50 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
                />

                <textarea
                  id="client-request"
                  ref={textareaRef}
                  value={text}
                  onChange={(event) => onTextChange(event.target.value)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                      event.preventDefault();
                      handleSubmit();
                    }
                  }}
                  maxLength={MAX_REQUEST_CHARS}
                  rows={9}
                  spellCheck={false}
                  placeholder="e.g. Hi! We need a modern website for our bakery. It should feel simple and premium, with online ordering maybe. We need it live ASAP — we'll send the photos and logo."
                  aria-describedby="request-help request-counter"
                  className="scrollbar-slim mt-3 w-full resize-y rounded-2xl border border-edge bg-panel px-4 py-3.5 text-[15px] leading-7 text-paper outline-none transition-colors placeholder:text-muted/50 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
                />
                {clientPicker(primaryWhatsApp, clientName, onClientNameChange, 'primary-whatsapp')}

                <div className="mt-2 flex items-start justify-between gap-3 text-xs">
                  <p id="request-help" className="leading-5 text-muted">
                    {tooLong
                      ? `Combined source text is limited to ${MAX_SOURCE_TEXT_CHARS.toLocaleString('en-US')} characters; the first source is limited to ${MAX_REQUEST_CHARS.toLocaleString('en-US')}.`
                      : tooShort
                      ? `Add at least ${MIN_REQUEST_CHARS} characters across your sources to continue.`
                      : hasExistingReview
                        ? canReturnToReview
                          ? 'Re-analyzing replaces your review — we ask first if it has edits. You can also go back to your review.'
                          : 'Your text changed — analyzing again starts a fresh review (we ask first if your review has edits).'
                        : 'Paste the raw email or message — typos, hedges and all.'}
                  </p>
                  <p
                    id="request-counter"
                    className={cn('shrink-0 tabular-nums', nearLimit ? 'font-semibold text-warn' : 'text-muted')}
                  >
                    {text.length.toLocaleString('en-US')} / {MAX_REQUEST_CHARS.toLocaleString('en-US')}
                  </p>
                </div>

                <section className="mt-4 border-t border-edge/70 pt-4" aria-labelledby="named-sources-heading">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 id="named-sources-heading" className="text-sm font-semibold text-paper">Named sources</h2>
                      <p className="mt-1 text-xs leading-5 text-muted">Add up to {MAX_SOURCE_DOCUMENTS} sources. Quotes keep the source name and page, paragraph or message date.</p>
                    </div>
                    <span className="text-xs tabular-nums text-muted">{sourceCount}/{MAX_SOURCE_DOCUMENTS} sources</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={onAddTextSource} disabled={sourceCount >= MAX_SOURCE_DOCUMENTS} data-testid="add-pasted-source">
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add pasted source
                    </Button>
                    <Button type="button" variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()} disabled={sourceCount >= MAX_SOURCE_DOCUMENTS || uploading} data-testid="upload-source">
                      <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> {uploading ? 'Reading files…' : 'Upload .txt, .pdf or .docx'}
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      multiple
                      onChange={(event) => void handleUpload(event)}
                      className="sr-only"
                      data-testid="source-file-input"
                    />
                  </div>

                  {sources.length > 0 && (
                    <div className="mt-3 space-y-3">
                      {sources.map((source, index) => {
                        const whatsapp = parseWhatsAppExport(source.text);
                        return (
                          <article key={source.id} className="rounded-2xl border border-edge bg-panel/50 p-3.5 sm:p-4" data-testid={`source-card-${source.id}`}>
                            <div className="flex items-start gap-2">
                              <div className="min-w-0 flex-1">
                                <label htmlFor={`source-name-${source.id}`} className="text-xs font-semibold text-muted">Source {index + 2} name</label>
                                <input
                                  id={`source-name-${source.id}`}
                                  value={source.name}
                                  maxLength={120}
                                  onChange={(event) => updateSource(source.id, { name: event.target.value })}
                                  data-testid={`source-name-${source.id}`}
                                  className="mt-1 h-10 w-full rounded-lg border border-edge bg-card px-3 text-sm text-paper outline-none focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
                                />
                              </div>
                              <Button type="button" variant="ghost" size="sm" onClick={() => onSourcesChange(sources.filter((item) => item.id !== source.id))} aria-label={`Remove ${source.name}`} data-testid={`remove-source-${source.id}`} className="mt-4 shrink-0">
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
                            {source.fileName && <p className="mt-2 break-words text-[11px] text-muted">{source.fileName} · {source.kind.toUpperCase()}</p>}
                            {source.kind === 'text' || source.kind === 'txt' ? (
                              <>
                                <label htmlFor={`source-text-${source.id}`} className="sr-only">Text from {source.name}</label>
                                <textarea
                                  id={`source-text-${source.id}`}
                                  value={source.text}
                                  maxLength={MAX_SOURCE_TEXT_CHARS}
                                  rows={4}
                                  onChange={(event) => updateSource(source.id, { text: event.target.value, segments: undefined })}
                                  data-testid={`source-text-${source.id}`}
                                  placeholder="Paste another email, chat or source…"
                                  className="mt-2 w-full resize-y rounded-xl border border-edge bg-card px-3 py-2.5 text-sm leading-6 text-paper outline-none placeholder:text-muted/50 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
                                />
                              </>
                            ) : (
                              <details className="mt-2 rounded-lg border border-edge/70 bg-card/70 p-2.5">
                                <summary className="cursor-pointer text-xs font-medium text-muted">View extracted text</summary>
                                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs leading-5 text-paper/80">{source.text}</pre>
                              </details>
                            )}
                            {clientPicker(whatsapp, source.clientName ?? '', (next) => updateSource(source.id, { clientName: next }), `whatsapp-${source.id}`)}
                          </article>
                        );
                      })}
                    </div>
                  )}
                  {sourceError && <p role="alert" className="mt-3 text-xs leading-5 text-[#fda4af]">{sourceError}</p>}
                  {sources.length > 0 && <p className="mt-2 text-[11px] text-muted">Total source text: {totalLength.toLocaleString('en-US')} characters.</p>}
                </section>

                {error && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-bad/40 bg-bad/10 px-3.5 py-2.5 text-sm leading-6 text-[#fecdd3]"
                  >
                    <AlertCircle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                {canReturnToReview && (
                  <Button variant="secondary" size="lg" className="mt-4 w-full" onClick={onReturnToReview}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to my review
                  </Button>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={!canAnalyze}
                  className="mt-3 w-full"
                  data-testid="analyze-button"
                >
                  {hasExistingReview ? 'Re-analyze request' : 'Draft my brief'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>

                <p className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-muted">
                  <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>or press</span>
                  <kbd className="rounded border border-edge bg-panel px-1.5 py-0.5 font-sans text-[10px] font-medium text-paper/80">
                    Ctrl
                  </kbd>
                  <span>/</span>
                  <kbd className="rounded border border-edge bg-panel px-1.5 py-0.5 font-sans text-[10px] font-medium text-paper/80">
                    ⌘
                  </kbd>
                  <span>+</span>
                  <kbd className="rounded border border-edge bg-panel px-1.5 py-0.5 font-sans text-[10px] font-medium text-paper/80">
                    Enter
                  </kbd>
                </p>
              </form>

              <div className="mt-5 border-t border-edge/70 pt-4">
                <p className="text-xs font-medium text-muted">No request handy? Try a sample:</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {EXAMPLE_PROMPTS.map((example) => (
                    <button
                      key={example.id}
                      type="button"
                      onClick={() => {
                        onUseExample(example.text);
                        textareaRef.current?.focus();
                      }}
                      className="rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-paper/85 transition-colors hover:border-accent/50 hover:bg-panel/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {example.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-edge/80 bg-panel/50 px-3.5 py-3 text-xs leading-5 text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                <p>
                  <span className="font-medium text-paper/85">What happens to my text?</span> It is saved only in
                  this browser so you can come back to it after a reload, and sent to the server for analysis. If
                  the server has an AI key configured, the text is sent to Google&apos;s Gemini API for quote
                  extraction only — every quote is verified in code and every label is decided in code. Without a
                  key, a deterministic rules engine handles it.
                </p>
              </div>
            </>
          )}
        </section>
      </div>

      <FeatureStrip />

      <footer className="mt-12 flex flex-col items-center justify-between gap-2 border-t border-edge/60 pt-6 text-xs text-muted sm:flex-row">
        <p>
          <span className="font-semibold text-paper/80">BriefReady</span> · The model suggests. Our code decides.
        </p>
        <p>No accounts · no database · nothing auto-sends.</p>
      </footer>
    </main>
  );
}

function AnalyzingState() {
  const steps = [
    'Reading what the client actually said',
    'Checking every quote against the source',
    'Turning gaps into ranked questions',
  ];
  return (
    <div role="status" aria-live="polite" className="flex min-h-[27rem] flex-col justify-center px-2 py-6 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/30 bg-accent/10 text-accent">
        <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
      </div>
      <p className="mt-5 text-lg font-semibold text-paper">Inspecting the request…</p>
      <p className="mt-1 text-sm text-muted">No account · saved only in this browser. Just the evidence.</p>
      <ol className="mx-auto mt-6 w-full max-w-xs space-y-2.5 text-left text-sm text-paper/85">
        {steps.map((step, index) => (
          <li
            key={step}
            className="flex items-center gap-3 rounded-xl border border-edge bg-panel/70 px-3.5 py-2.5"
            style={{ animationDelay: `${index * 120}ms` }}
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[10px] font-bold text-accent">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}

function FeatureStrip() {
  const items = [
    {
      icon: ScanSearch,
      title: 'Source beside the review',
      body: 'Your original request stays visible and read-only. Hedges like “maybe”, vague style words and deadlines with no real date are highlighted as you work.',
    },
    {
      icon: ListChecks,
      title: 'Three labels, zero guessing',
      body: 'Confirmed needs a direct quote. Unclear means hedged, vague or negated. Missing stays “To be confirmed”. You can override any label and see every source sentence.',
    },
    {
      icon: MessageCircleQuestion,
      title: 'Questions ranked by impact',
      body: 'Gaps that block scoping and pricing rise to the top. Copy the brief, an editable delivery checklist and your client questions in one click.',
    },
  ];
  return (
    <section id="how-it-works" aria-label="How BriefReady works" className="mt-14 scroll-mt-24 sm:mt-16">
      <div className="grid gap-4 sm:grid-cols-3">
        {items.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-2xl border border-edge bg-card/60 p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 className="mt-3.5 text-sm font-semibold text-paper">{title}</h2>
            <p className="mt-1.5 text-sm leading-6 text-muted">{body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
