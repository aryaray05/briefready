import type { FieldKey } from './types';
import { capFirst, cleanPhrase, displayPhrase, stripArticle } from './text';

export const TO_BE_CONFIRMED = 'To be confirmed';

function canonicalAsset(raw: string): string {
  const chunk = raw
    .replace(/^(?:the|our|my|a|an|all|some|new|your)\s+/i, '')
    .replace(/[.!?;,]+$/g, '')
    .trim();
  if (/photos?|images?|pictures?/i.test(chunk)) return 'photos';
  if (/logo/i.test(chunk)) return 'logo';
  if (/brand\s+(?:guidelines?|assets?|kit)|brand\b/i.test(chunk)) return 'brand assets';
  if (/copy|text/i.test(chunk)) return 'copy';
  if (/videos?/i.test(chunk)) return 'video';
  if (/content/i.test(chunk)) return 'content';
  return capFirst(chunk);
}

export function assetsFromText(text: string): string[] {
  const assets: string[] = [];
  const patterns: { re: RegExp; asset: string }[] = [
    { re: /\bphotos?\b|\bimages?\b|\bpictures?\b/i, asset: 'photos' },
    { re: /\blogo\b/i, asset: 'logo' },
    { re: /\bbrand\s+(?:guidelines?|assets?|kit)\b|\bbrand\b/i, asset: 'brand assets' },
    { re: /\bcopy\b|\btext\b/i, asset: 'copy' },
    { re: /\bvideos?\b/i, asset: 'video' },
    { re: /\bcontent\b/i, asset: 'content' },
  ];
  for (const p of patterns) {
    if (p.re.test(text) && !assets.includes(p.asset)) assets.push(p.asset);
  }
  return assets;
}

function contentValueFromQuote(quote: string): string | null {
  const q = cleanPhrase(quote);

  // Assets the client will send / share / provide.
  const supplied: string[] = [];
  const send = q.match(
    /\b(?:send|share|provide|supply|give|hand\s+over|email|sent|shared|provided|supplied)\b\s*(?:you\s+|over\s+|us\s+)?(.*)$/i
  );
  if (send) {
    // Keep only the asset list — drop any second clause such as "and you write the copy".
    const tail = send[1]
      .split(/(?:,|\band\b)\s+(?=(?:you|we|i)\b)/i)[0]
      .replace(/\b(?:later|soon|by\s+\w+|next\s+\w+|tomorrow)\b.*$/i, '')
      .trim();
    const parts = tail
      .split(/\s*(?:,|\band\b|&|\+)\s*/i)
      .map((p) => p.trim())
      .filter(Boolean);
    for (const p of parts) {
      if (/\b(?:write|draft|create|send|share|provide|give|supply)\b/i.test(p)) continue;
      const withoutArticle = p.replace(/^(?:the|our|my|all|some|new|a|an)\s+/i, '').trim();
      if (!withoutArticle) continue;
      const a = canonicalAsset(p);
      if (a && !supplied.includes(a)) supplied.push(a);
    }
  }

  // Assets the client already owns / will use.
  let owned: string[] = [];
  if (supplied.length === 0) {
    const have = q.match(
      /\b(?:already\s+have|already\s+has|have|has|will\s+use)\b\s+(?:a\s+|an\s+|the\s+|our\s+)?(.*)$/i
    );
    if (have && /(?:logo|photos?|images?|pictures?|brand|copy|content|video)/i.test(have[1])) {
      owned = assetsFromText(have[1]);
    }
  }

  const mentionsContent = /\bcontent\b/i.test(q) && !/\bcopy\b/i.test(q);
  const noun = mentionsContent ? 'the content' : 'the copy';

  const clientWrites =
    /\b(?:we|i)(?:['’]?ll|\s+will|\s+can|\s+shall)?\s+(?:write|draft|create|prepare)\s+(?:the\s+|our\s+|a\s+)?(copy|content|text)\b/i.test(
      q
    ) || /\bour\s+(?:own\s+)?(?:copy|content)\b/i.test(q);
  const builderWrites =
    /\byou(?:['’]?ll|\s+will|\s+need\s+to|\s+should|\s+can)?\s+(?:to\s+)?(?:write|draft|create|prepare)\s+(?:the\s+|our\s+)?(copy|content|text)\b/i.test(
      q
    ) || /\b(?:copywriting|content\s+writing|you\s+write\s+the\s+copy)\b/i.test(q);

  const parts: string[] = [];
  if (clientWrites) parts.push(`writes ${noun}`);
  if (supplied.length > 0) parts.push(`supplies ${supplied.join(' + ')}`);
  if (parts.length > 0) return `Client ${parts.join(' + ')}`;
  if (owned.length > 0) return `Client already has ${owned.join(' + ')}`;
  if (builderWrites) return `You write ${noun}`;
  return null;
}

export function humaniseQuote(field: FieldKey, rawQuote: string): string {
  const q = cleanPhrase(rawQuote);
  if (!q) return TO_BE_CONFIRMED;

  switch (field) {
    case 'deliverable': {
      const stripped = stripArticle(q);
      // A bare "site" is the same deliverable as "website".
      if (/^site$/i.test(stripped)) return 'Website';
      return capFirst(stripped);
    }
    case 'features': {
      const cleaned = stripArticle(
        q
          .replace(/^(?:with|and|plus|including|also|as\s+well\s+as)\s+/i, '')
          .replace(/^(?:maybe|perhaps|possibly)\s+/i, '')
          .replace(/^(?:we\s+)?(?:might|may|could)\s+(?:need|want)\s+/i, '')
      );
      return capFirst(displayPhrase(cleaned) || cleaned);
    }
    case 'pages':
      return capFirst(
        q
          .replace(/^(\d+)\s*-\s*pages?$/i, '$1 pages')
          .replace(/^(\d+)\s*-\s*screens?$/i, '$1 screens')
      );
    case 'content':
      return contentValueFromQuote(q) ?? capFirst(q);
    case 'style':
      return capFirst(q);
    case 'deadline':
      return formatDeadlineValue(q);
    case 'budget':
      return formatBudgetValue(q);
    case 'signoff':
      return capFirst(q);
    case 'audience':
      return formatAudienceValue(q);
  }
}

export function formatDeadlineValue(rawQuote: string): string {
  const q = cleanPhrase(rawQuote);
  if (!q) return TO_BE_CONFIRMED;
  if (/^by\b/i.test(q)) return `By ${q.slice(2).trim()}`;
  const m = q.match(
    /^(?:before|until|no\s+later\s+than|on|for|launch(?:ing)?\s+(?:on|by)?|live\s+(?:by|on)?|due\s+(?:by|on)?|deadline\s*(?:is|:)?|deliver(?:ed|y)?\s+(?:by|on)?|go[-\s]?live\s+(?:on|by)?|ready\s+(?:by|on)?)\s+(.*)$/i
  );
  if (m) return `By ${cleanPhrase(m[1])}`;
  return `By ${q}`;
}

export function formatBudgetValue(rawQuote: string): string {
  const q = cleanPhrase(rawQuote);
  if (!q) return TO_BE_CONFIRMED;
  if (/^(?:spend|pay|paying)\s+/i.test(q)) {
    return `Budget: ${q.replace(/^(?:spend|pay|paying)\s+/i, '')}`;
  }
  if (/^price\s+(?:range|is|of|:)/i.test(q)) {
    return capFirst(q.replace(/^price\b/i, 'Budget'));
  }
  return capFirst(q);
}

export function formatAudienceValue(rawQuote: string): string {
  const q = cleanPhrase(rawQuote);
  if (!q) return TO_BE_CONFIRMED;
  if (/^for\s+/i.test(q)) return `Audience: ${q.replace(/^for\s+/i, '')}`;
  if (/^(?:aimed\s+at|targeted\s+at|designed\s+for|built\s+for|intended\s+for|made\s+for)\b/i.test(q)) {
    const rest = q.replace(/^(?:aimed\s+at|targeted\s+at|designed\s+for|built\s+for|intended\s+for|made\s+for)\s+/i, '');
    return `Audience: ${rest}`;
  }
  if (/^(?:target(?:ed)?\s+(?:at|audience)|audience)\b/i.test(q)) {
    const rest = q.replace(/^(?:target(?:ed)?\s+(?:at|audience(?:\s+is)?)|audience\s*(?:is|:)?)\s*/i, '');
    return `Audience: ${rest}`;
  }
  if (/^(?:so\s+(?:that\s+)?|in\s+order\s+to\s+)/i.test(q)) {
    return `Goal: ${capFirst(q.replace(/^(?:so\s+(?:that\s+)?|in\s+order\s+to\s+)/i, ''))}`;
  }
  if (/^(?:(?:our|the|my)\s+)?(?:goal|aim|objective|purpose|mission)\s+(?:is|:)\s*(?:to\s+)?/i.test(q)) {
    return `Goal: ${capFirst(q.replace(/^(?:(?:our|the|my)\s+)?(?:goal|aim|objective|purpose|mission)\s+(?:is|:)\s*(?:to\s+)?/i, ''))}`;
  }
  if (/^(?:goal|aim|objective|purpose|mission)\b/i.test(q)) return capFirst(q);
  return capFirst(q);
}
