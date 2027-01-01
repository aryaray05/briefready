export const MAX_SOURCE_DOCUMENTS = 10;
export const MAX_SOURCE_FILE_BYTES = 12 * 1024 * 1024;
export const MAX_SOURCE_TEXT_CHARS = 80_000;

export type SourceDocumentKind = 'text' | 'txt' | 'pdf' | 'docx';

export interface SourceSegment {
  text: string;
  location: string;
  /** Offset of this segment in SourceDocument.text. */
  start: number;
}

export interface SourceDocument {
  id: string;
  name: string;
  kind: SourceDocumentKind;
  text: string;
  fileName?: string;
  clientName?: string;
  segments?: SourceSegment[];
}

export interface WhatsAppMessage {
  date: string;
  sender: string | null;
  text: string;
  isSystem: boolean;
}

export interface WhatsAppExportInfo {
  isWhatsApp: boolean;
  messages: WhatsAppMessage[];
  senderNames: string[];
  removedSystemLines: number;
}

const TIMESTAMPED_LINE = /^\[?(\d{1,2}[/-]\d{1,2}[/-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[AP]M)?)\]?(?:\s+-\s+|\s+)(.+)$/i;
const SYSTEM_TEXT = /(?:end-to-end encrypted|messages and calls are encrypted|changed the subject|changed this group(?:'s|’s) (?:icon|description)|created group|joined using invite link|joined the group|left the group|was added|was removed|added you|removed you|security code changed|this message was deleted|disappearing messages)/i;

export function parseWhatsAppExport(text: string): WhatsAppExportInfo {
  const messages: WhatsAppMessage[] = [];
  let timestampedLines = 0;

  for (const rawLine of text.replace(/\u200e|\u200f/g, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(TIMESTAMPED_LINE);
    if (match) {
      timestampedLines += 1;
      const date = match[1].trim();
      const body = match[2].trim();
      const colon = body.indexOf(':');
      const sender = colon > 0 ? body.slice(0, colon).trim() : null;
      const messageText = sender ? body.slice(colon + 1).trim() : body;
      const isSystem = !sender || SYSTEM_TEXT.test(messageText);
      messages.push({ date, sender, text: messageText, isSystem });
      continue;
    }

    const last = messages.at(-1);
    if (last && !last.isSystem) last.text = `${last.text}\n${line}`.trim();
  }

  if (timestampedLines === 0) {
    return { isWhatsApp: false, messages: [], senderNames: [], removedSystemLines: 0 };
  }

  const senderNames = Array.from(
    new Set(messages.filter((message) => message.sender && !message.isSystem).map((message) => message.sender!))
  ).sort((a, b) => a.localeCompare(b));
  return {
    isWhatsApp: true,
    messages,
    senderNames,
    removedSystemLines: messages.filter((message) => message.isSystem).length,
  };
}

export function paragraphSegments(text: string): SourceSegment[] {
  const segments: SourceSegment[] = [];
  const delimiter = /\r?\n\s*\r?\n/g;
  let from = 0;
  let index = 0;

  for (const match of text.matchAll(delimiter)) {
    const boundary = match.index ?? text.length;
    const block = text.slice(from, boundary);
    const leading = block.search(/\S/);
    if (leading >= 0) {
      const content = block.trim();
      segments.push({ text: content, location: `Paragraph ${++index}`, start: from + leading });
    }
    from = boundary + match[0].length;
  }

  const tail = text.slice(from);
  const leading = tail.search(/\S/);
  if (leading >= 0) {
    segments.push({ text: tail.trim(), location: `Paragraph ${++index}`, start: from + leading });
  }
  if (segments.length === 0 && text.trim()) {
    const start = text.indexOf(text.trim());
    segments.push({ text: text.trim(), location: 'Paragraph 1', start });
  }
  return segments;
}

function segmentsFromPages(pages: { page: number; text: string }[]): { text: string; segments: SourceSegment[] } {
  const segments: SourceSegment[] = [];
  let text = '';
  for (const page of pages) {
    const pageText = page.text.replace(/\s+/g, ' ').trim();
    if (!pageText) continue;
    if (text) text += '\n\n';
    segments.push({ text: pageText, location: `Page ${page.page}`, start: text.length });
    text += pageText;
  }
  return { text, segments };
}

function segmentsFromParagraphs(paragraphs: string[]): { text: string; segments: SourceSegment[] } {
  const textParts: string[] = [];
  const segments: SourceSegment[] = [];
  let length = 0;
  paragraphs.map((paragraph) => paragraph.replace(/\s+/g, ' ').trim()).filter(Boolean).forEach((paragraph, index) => {
    if (textParts.length > 0) length += 2;
    segments.push({ text: paragraph, location: `Paragraph ${index + 1}`, start: length });
    textParts.push(paragraph);
    length += paragraph.length;
  });
  return { text: textParts.join('\n\n'), segments };
}

export function isSourceDocument(raw: unknown): raw is SourceDocument {
  if (!raw || typeof raw !== 'object') return false;
  const source = raw as Record<string, unknown>;
  if (typeof source.id !== 'string' || source.id.length < 1 || source.id.length > 100) return false;
  if (typeof source.name !== 'string' || source.name.length > 120) return false;
  if (source.kind !== 'text' && source.kind !== 'txt' && source.kind !== 'pdf' && source.kind !== 'docx') return false;
  if (typeof source.text !== 'string' || source.text.length > MAX_SOURCE_TEXT_CHARS) return false;
  const sourceTextLength = source.text.length;
  if (source.fileName !== undefined && (typeof source.fileName !== 'string' || source.fileName.length > 240)) return false;
  if (source.clientName !== undefined && (typeof source.clientName !== 'string' || source.clientName.length > 120)) return false;
  if (source.segments !== undefined) {
    if (!Array.isArray(source.segments) || source.segments.length > 1000) return false;
    if (!source.segments.every((segment) => {
      if (!segment || typeof segment !== 'object') return false;
      const item = segment as Record<string, unknown>;
      return typeof item.text === 'string' && item.text.length <= MAX_SOURCE_TEXT_CHARS &&
        typeof item.location === 'string' && item.location.length <= 120 &&
        typeof item.start === 'number' && item.start >= 0 && item.start <= sourceTextLength;
    })) return false;
  }
  return true;
}

export async function readUploadedSource(file: File): Promise<SourceDocument> {
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error(`${file.name} is larger than the 12 MB upload limit.`);
  }
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension !== 'txt' && extension !== 'pdf' && extension !== 'docx') {
    throw new Error(`${file.name} is not supported. Choose a .txt, .pdf or .docx file.`);
  }

  let text = '';
  let segments: SourceSegment[] = [];
  if (extension === 'txt') {
    text = await file.text();
    segments = paragraphSegments(text);
  } else if (extension === 'pdf') {
    const pdfjs = await import('pdfjs-dist/webpack.mjs');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
    });
    const document = await loadingTask.promise;
    const pages: { page: number; text: string }[] = [];
    try {
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        pages.push({
          page: pageNumber,
          text: content.items.map((item) => ('str' in item ? item.str : '')).join(' '),
        });
        page.cleanup();
      }
    } finally {
      await loadingTask.destroy();
    }
    ({ text, segments } = segmentsFromPages(pages));
  } else {
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    ({ text, segments } = segmentsFromParagraphs(result.value.split(/\r?\n/)));
  }

  if (!text.trim()) {
    throw new Error(extension === 'pdf'
      ? `${file.name} has no selectable text. Scanned image PDFs cannot be read yet.`
      : `${file.name} does not contain readable text.`);
  }
  if (text.length > MAX_SOURCE_TEXT_CHARS) {
    throw new Error(`${file.name} contains more than ${MAX_SOURCE_TEXT_CHARS.toLocaleString()} extracted characters.`);
  }

  return {
    id: `source-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name.replace(/\.[^.]+$/, '').slice(0, 120) || file.name,
    fileName: file.name.slice(0, 240),
    kind: extension,
    text,
    segments,
  };
}
