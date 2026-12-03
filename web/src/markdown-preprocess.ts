export const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|tiff?|heic|avif|ico)$/i;

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function splitFrontmatter(raw: string): { hasFm: boolean; fm: string; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return { hasFm: false, fm: '', body: raw };
  }
  const fm = match[1];
  const body = raw.slice(match[0].length).replace(/^\r?\n/, '');
  return { hasFm: true, fm, body };
}

export function joinFrontmatter(hasFm: boolean, fm: string, body: string): string {
  if (!hasFm) return body;
  const trimmedFm = fm.replace(/\s+$/, '');
  return `---\n${trimmedFm}\n---\n\n${body}`;
}

/**
 * Extract CommonMark inline code spans (single or multi-backtick) on a single line
 * into Private-Use-Area placeholders so outer inline formatting (e.g. **`code`**으로)
 * can match across code spans without ever mutating text inside backticks.
 */
function extractInlineCodeSpans(line: string): { masked: string; spans: string[] } {
  const spans: string[] = [];
  let out = '';
  let i = 0;

  while (i < line.length) {
    // Respect backslash escapes outside code spans
    if (line[i] === '\\' && i + 1 < line.length) {
      out += line.slice(i, i + 2);
      i += 2;
      continue;
    }

    if (line[i] === '`') {
      const start = i;
      let tickLen = 0;
      while (i < line.length && line[i] === '`') {
        tickLen++;
        i++;
      }

      // Find a matching closing run of exact length `tickLen`
      let j = i;
      let closeEnd = -1;
      while (j < line.length) {
        if (line[j] === '`') {
          let run = 0;
          while (j < line.length && line[j] === '`') {
            run++;
            j++;
          }
          if (run === tickLen) {
            closeEnd = j;
            break;
          }
        } else {
          j++;
        }
      }

      if (closeEnd !== -1) {
        const idx = spans.length;
        spans.push(line.slice(start, closeEnd));
        out += `\uE000EMDICODE${idx}\uE001`;
        i = closeEnd;
      } else {
        out += line.slice(start, start + tickLen);
      }
      continue;
    }

    out += line[i];
    i++;
  }

  return { masked: out, spans };
}

/**
 * Preprocess Obsidian syntax and CJK-friendly inline formatting outside code fences and inline code:
 * 1. ![[image.png]] or ![[image.png|alt]] -> <img ... data-wiki="true" ... />
 * 2. [[Note]] or [[Note|Alias]] or [[Note#Heading]] -> <span data-wikilink="true" ...>label</span>
 * 3. ==highlighted== -> <mark>highlighted</mark>
 * 4. **bold** (including spans containing inline `code` and Korean particles) -> <strong>...</strong>
 * 5. ~~strikethrough~~ (including spans containing inline `code`) -> <s>...</s>
 */
export function preprocessMarkdownForEditor(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';

  const processed = lines.map((line) => {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      return line;
    }
    if (inFence) return line;

    // Mask inline code spans so we don't touch syntax inside backticks,
    // while still allowing outer **bold**, ~~strike~~, ==highlight== to wrap them.
    const { masked, spans } = extractInlineCodeSpans(line);

    // 1. Obsidian image embeds ![[...]]
    let out = masked.replace(/!\[\[([^\]]+)\]\]/g, (full, inner: string) => {
      if (inner.includes('\uE000')) return full;
      const pipeIdx = inner.indexOf('|');
      const rawTarget = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
      const rawAlias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1).trim() : '';
      if (!rawTarget || !IMAGE_EXT_RE.test(rawTarget)) {
        return full;
      }
      const alt = rawAlias && !/^\d+(x\d+)?$/i.test(rawAlias) ? rawAlias : rawTarget;
      return `<img src="${escapeHtmlAttr(rawTarget)}" data-raw-src="${escapeHtmlAttr(rawTarget)}" alt="${escapeHtmlAttr(alt)}" data-wiki="true" data-wiki-raw="${escapeHtmlAttr(inner)}" />`;
    });

    // 2. Obsidian wikilinks [[...]] (not preceded by !)
    out = out.replace(/(^|[^!])\[\[([^\]]+)\]\]/g, (full, prefix: string, inner: string) => {
      if (inner.includes('\uE000')) return full;
      const pipeIdx = inner.indexOf('|');
      const rawTarget = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
      const rawAlias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1).trim() : '';
      if (!rawTarget) return `${prefix}[[${inner}]]`;
      const displayLabel = rawAlias || rawTarget.replace(/\.md$/i, '');
      return `${prefix}<span data-wikilink="true" data-wiki-raw="${escapeHtmlAttr(inner)}" data-wiki-target="${escapeHtmlAttr(rawTarget)}" data-wiki-alias="${escapeHtmlAttr(rawAlias)}">${escapeHtmlText(displayLabel)}</span>`;
    });

    // 3. Highlight syntax ==text==
    out = out.replace(/==(?=\S)(.+?)(?<=\S)==/g, (_full, inner: string) => {
      return `<mark>${inner}</mark>`;
    });

    // 4. CJK/Korean-friendly **bold** (fixes CommonMark flanking rule when punctuation or inline code meets Korean particles like **`S1-WP1`**은 or **KDL(예시)**은)
    out = out.replace(
      /(?<![\\*])\*\*(?!\*)(?=\S)((?:(?!\*\*).)+?)(?<=\S)(?<![\\*])\*\*(?!\*)/g,
      (_full, inner: string) => `<strong>${inner}</strong>`
    );

    // 5. CJK/Korean-friendly ~~strikethrough~~
    out = out.replace(
      /(?<![\\~])~~(?!~)(?=\S)((?:(?!~~).)+?)(?<=\S)(?<![\\~])~~(?!~)/g,
      (_full, inner: string) => `<s>${inner}</s>`
    );

    // Restore original inline code spans untouched
    if (spans.length > 0) {
      out = out.replace(/\uE000EMDICODE(\d+)\uE001/g, (_m, idxStr: string) => spans[Number(idxStr)] ?? '');
    }

    return out;
  });

  return processed.join('\n');
}
