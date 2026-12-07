import './style.css';
import './embed-mobile.css';

import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { Markdown } from 'tiptap-markdown';

import {
  joinFrontmatter,
  preprocessMarkdownForEditor,
  splitFrontmatter,
} from './markdown-preprocess';
import {
  CalloutDecorator,
  EmdiBold,
  EmdiCode,
  EmdiCodeBlock,
  EmdiHighlight,
  EmdiImage,
  EmdiStrike,
  EmdiWikiLink,
  InlineCodeUrlDecorator,
  SearchHighlight,
  searchPluginKey,
  setExtensionProviders,
  setMermaidThemeMode,
} from './extensions';
import { applyThemePalette } from './ui/themes';

interface MobileThemePayload {
  themeId?: string;
  accentId?: string;
  isDark: boolean;
  surface0?: string;
  surface1?: string;
  surface2?: string;
  surface3?: string;
  text?: string;
  textStrong?: string;
  textMuted?: string;
  textFaint?: string;
  accent?: string;
  accentStrong?: string;
  accentFg?: string;
  accentSoft?: string;
  border?: string;
  borderStrong?: string;
  codeBlockBg?: string;
  codeInlineBg?: string;
  codeInlineText?: string;
  link?: string;
}

interface MobileDocPayload {
  path: string;
  content: string;
  editable?: boolean;
  mode?: 'rich' | 'source';
  fontSize?: number;
  anchor?: string;
}

interface SlashEntry {
  id: string;
  badge: string;
  title: string;
  desc: string;
  keywords: string[];
  run: () => void;
}

declare global {
  interface Window {
    GyeoteEmdiBridge?: {
      postMessage: (json: string) => void;
    };
    __emdiMobile?: {
      loadDocument: (payload: MobileDocPayload) => void;
      setMode: (mode: 'rich' | 'source') => void;
      applyTheme: (payload: MobileThemePayload) => void;
      toggleFind: () => void;
      toggleOutline: () => void;
      requestSave: () => void;
      getMarkdown: () => string;
      markSaved: (savedContent?: string) => void;
      insertText: (text: string) => void;
      insertImage: (relativePath: string, alt?: string) => void;
      scrollToHeading: (anchor: string) => void;
      focusEditor: () => void;
    };
  }
}

const IMAGE_VIRTUAL_BASE = 'https://emdi-assets.gyeote.local/vault-image';

const editorScrollEl = document.getElementById('editor-scroll') as HTMLElement;
const frontmatterCardEl = document.getElementById('frontmatter-card') as HTMLElement;
const frontmatterToggleEl = document.getElementById('frontmatter-toggle') as HTMLButtonElement;
const frontmatterPreviewEl = document.getElementById('frontmatter-preview') as HTMLSpanElement;
const frontmatterBodyEl = document.getElementById('frontmatter-body') as HTMLDivElement;
const frontmatterTextareaEl = document.getElementById('frontmatter-textarea') as HTMLTextAreaElement;

const richEditorEl = document.getElementById('rich-editor') as HTMLDivElement;
const sourceEditorEl = document.getElementById('source-editor') as HTMLTextAreaElement;

const findBarEl = document.getElementById('mobile-find-bar') as HTMLDivElement;
const findInputEl = document.getElementById('mobile-find-input') as HTMLInputElement;
const findCountEl = document.getElementById('mobile-find-count') as HTMLSpanElement;
const findPrevBtn = document.getElementById('mobile-find-prev') as HTMLButtonElement;
const findNextBtn = document.getElementById('mobile-find-next') as HTMLButtonElement;
const findCloseBtn = document.getElementById('mobile-find-close') as HTMLButtonElement;

const slashSheetEl = document.getElementById('mobile-slash-sheet') as HTMLDivElement;
const slashTitleEl = document.getElementById('mobile-slash-title') as HTMLSpanElement;
const slashListEl = document.getElementById('mobile-slash-list') as HTMLDivElement;
const slashCloseBtn = document.getElementById('mobile-slash-close') as HTMLButtonElement;

const outlineSheetEl = document.getElementById('mobile-outline-sheet') as HTMLDivElement;
const outlineTitleEl = document.getElementById('mobile-outline-title') as HTMLSpanElement;
const outlineListEl = document.getElementById('mobile-outline-list') as HTMLDivElement;
const outlineCloseBtn = document.getElementById('mobile-outline-close') as HTMLButtonElement;

const tableBarEl = document.getElementById('mobile-table-bar') as HTMLDivElement;
const toolbarEl = document.getElementById('mobile-toolbar') as HTMLElement;

const lightboxEl = document.getElementById('lightbox') as HTMLDivElement;
const lightboxImgEl = document.getElementById('lightbox-img') as HTMLImageElement;
const lightboxCaptionEl = document.getElementById('lightbox-caption') as HTMLDivElement;
const lightboxCloseBtn = document.getElementById('lightbox-close') as HTMLButtonElement;
const toastEl = document.getElementById('mobile-toast') as HTMLDivElement;

let currentPath = '';
let currentMode: 'rich' | 'source' = 'rich';
let isEditable = true;
let hasFrontmatter = false;
let frontmatterValue = '';
let loadedRawContent = '';
let lastSavedContent = '';
let isDirty = false;
let richMutatedSinceSync = false;
let suppressDirty = false;
let imageReloadNonce = 1;
let lastCheckboxTouchAt = 0;
let toastTimer: number | undefined;
let stateEmitTimer: number | undefined;

// Slash query state when user types "/" at start of a paragraph
let slashRange: { from: number; to: number } | null = null;
let slashManualOpen = false;

function postNative(payload: Record<string, unknown>) {
  try {
    window.GyeoteEmdiBridge?.postMessage(JSON.stringify(payload));
  } catch {
    // Ignore when tested standalone in browser
  }
}

function showToast(msg: string, ms = 1800) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
  }, ms);
}

function todayKstString(): string {
  const now = new Date();
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000;
  return new Date(kstMs).toISOString().slice(0, 10);
}

function isImeEvent(e: KeyboardEvent): boolean {
  return e.isComposing || e.keyCode === 229;
}

setExtensionProviders({
  getImageContext: () => ({ tabId: currentPath, nonce: imageReloadNonce }),
  resolveImageSrc: (rawSrc: string) => {
    return `${IMAGE_VIRTUAL_BASE}?src=${encodeURIComponent(rawSrc)}&base=${encodeURIComponent(currentPath)}&v=${imageReloadNonce}`;
  },
  onCopyText: (text: string) => {
    postNative({ type: 'copyText', text });
    showToast('코드를 복사했습니다');
  },
  onOpenFilePath: (path: string) => {
    postNative({ type: 'openWikiLink', target: path, raw: path });
  },
});

const editor = new Editor({
  element: richEditorEl,
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      bold: false,
      strike: false,
      codeBlock: false,
      code: false,
    }),
    EmdiBold,
    EmdiStrike,
    EmdiCode,
    EmdiCodeBlock,
    EmdiHighlight,
    EmdiWikiLink,
    CalloutDecorator,
    InlineCodeUrlDecorator,
    SearchHighlight,
    EmdiImage.configure({
      inline: true,
      allowBase64: true,
      HTMLAttributes: {
        class: 'emdi-image',
        loading: 'lazy',
      },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: false, renderWrapper: true }),
    TableRow,
    TableHeader,
    TableCell,
    Link.configure({
      openOnClick: false,
      autolink: true,
      HTMLAttributes: {
        rel: 'noopener noreferrer',
      },
    }),
    Placeholder.configure({
      placeholder: '바로 입력하거나 하단 / 버튼으로 블록을 추가하세요',
    }),
    Typography,
    Markdown.configure({
      html: true,
      tightLists: true,
      bulletListMarker: '-',
      linkify: true,
      breaks: false,
      transformPastedText: true,
      transformCopiedText: false,
    }),
  ],
  editorProps: {
    clipboardTextSerializer: (slice) => {
      const rows: string[] = [];
      let hasTable = false;
      slice.content.descendants((node) => {
        if (node.type.name === 'tableRow') {
          hasTable = true;
          const cells: string[] = [];
          node.forEach((cell) => {
            cells.push(cell.textBetween(0, cell.content.size, '\n', '\n').trim());
          });
          rows.push(cells.join('\t'));
          return false;
        }
        return true;
      });
      if (hasTable) return rows.join('\n');
      return slice.content.textBetween(0, slice.content.size, '\n\n', '\n');
    },
    handleKeyDown: (_view, event) => {
      if (isImeEvent(event)) return false;
      if (!slashSheetEl.classList.contains('hidden') && event.key === 'Escape') {
        event.preventDefault();
        closeSlashSheet();
        return true;
      }
      return false;
    },
  },
  content: '',
  onUpdate: () => {
    if (suppressDirty) return;
    const wasClean = !isDirty;
    const isCheckboxClick = Date.now() - lastCheckboxTouchAt < 450;
    richMutatedSinceSync = true;
    isDirty = true;
    updateToolbarActiveStates();
    checkSlashTrigger();
    scheduleEmitState();

    if (wasClean && isCheckboxClick && isEditable) {
      const md = serializeRichMarkdown();
      postNative({ type: 'checkboxAutoSave', markdown: md });
    }
  },
  onSelectionUpdate: () => {
    updateToolbarActiveStates();
    if (!slashManualOpen) {
      checkSlashTrigger();
    }
  },
});

// Match desktop emdi CJK/inline-code paste preprocessing
const mdParser = (
  editor.storage as { markdown?: { parser?: { parse: (content: string, opts?: { inline?: boolean }) => string } } }
).markdown?.parser;
if (mdParser && typeof mdParser.parse === 'function') {
  const origParse = mdParser.parse.bind(mdParser);
  mdParser.parse = (content: string, opts?: { inline?: boolean }) => {
    if (opts?.inline && typeof content === 'string') {
      return origParse(preprocessMarkdownForEditor(content), opts);
    }
    return origParse(content, opts);
  };
}

function serializeRichMarkdown(): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const storage = editor.storage as any;
  const body: string = storage.markdown?.getMarkdown?.() ?? editor.getText();
  return joinFrontmatter(hasFrontmatter, frontmatterValue, body);
}

function getCurrentMarkdown(): string {
  if (currentMode === 'source') {
    return sourceEditorEl.value;
  }
  if (!richMutatedSinceSync && !isDirty) {
    return loadedRawContent;
  }
  return serializeRichMarkdown();
}

function updateFrontmatterPreview(fm: string) {
  const lines = fm
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  frontmatterPreviewEl.textContent = lines.slice(0, 3).join('  ');
}

function syncFrontmatterCard() {
  if (currentMode === 'rich' && hasFrontmatter) {
    frontmatterCardEl.classList.remove('hidden');
    frontmatterTextareaEl.value = frontmatterValue;
    frontmatterTextareaEl.readOnly = !isEditable;
    updateFrontmatterPreview(frontmatterValue);
  } else {
    frontmatterCardEl.classList.add('hidden');
  }
}

function autoResizeSource() {
  const prevScrollTop = editorScrollEl.scrollTop;
  sourceEditorEl.style.height = 'auto';
  const minH = Math.max(320, editorScrollEl.clientHeight - 40);
  sourceEditorEl.style.height = `${Math.max(minH, sourceEditorEl.scrollHeight + 16)}px`;
  editorScrollEl.scrollTop = prevScrollTop;
}

function computeStats(): { chars: number; tasksDone: number; tasksTotal: number } {
  const text = currentMode === 'source' ? sourceEditorEl.value : editor.getText();
  const chars = text.replace(/\s+/g, '').length;
  let tasksDone = 0;
  let tasksTotal = 0;
  if (currentMode === 'rich') {
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'taskItem') {
        tasksTotal += 1;
        if (node.attrs.checked) tasksDone += 1;
      }
    });
  } else {
    const matches = sourceEditorEl.value.match(/^\s*[-*+]\s+\[([ xX])\]/gm) ?? [];
    tasksTotal = matches.length;
    tasksDone = matches.filter((m) => /\[[xX]\]/.test(m)).length;
  }
  return { chars, tasksDone, tasksTotal };
}

function emitStateNow() {
  const stats = computeStats();
  postNative({
    type: 'state',
    dirty: isDirty,
    mode: currentMode,
    editable: isEditable,
    chars: stats.chars,
    tasksDone: stats.tasksDone,
    tasksTotal: stats.tasksTotal,
  });
}

function scheduleEmitState() {
  if (stateEmitTimer) window.clearTimeout(stateEmitTimer);
  stateEmitTimer = window.setTimeout(emitStateNow, 120);
}

function updateToolbarActiveStates() {
  if (!isEditable) {
    toolbarEl.classList.add('hidden');
    tableBarEl.classList.add('hidden');
    return;
  }
  toolbarEl.classList.remove('hidden');

  if (currentMode === 'source') {
    tableBarEl.classList.add('hidden');
    toolbarEl.querySelectorAll<HTMLButtonElement>('.mt-btn').forEach((btn) => btn.classList.remove('active'));
    return;
  }

  const inTable = editor.isActive('table');
  tableBarEl.classList.toggle('hidden', !inTable);

  const activeMap: Record<string, boolean> = {
    h1: editor.isActive('heading', { level: 1 }),
    h2: editor.isActive('heading', { level: 2 }),
    h3: editor.isActive('heading', { level: 3 }),
    task: editor.isActive('taskList'),
    bullet: editor.isActive('bulletList'),
    ordered: editor.isActive('orderedList'),
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    strike: editor.isActive('strike'),
    highlight: editor.isActive('highlight'),
    code: editor.isActive('code'),
    quote: editor.isActive('blockquote'),
    codeblock: editor.isActive('codeBlock'),
    table: inTable,
  };

  toolbarEl.querySelectorAll<HTMLButtonElement>('.mt-btn[data-cmd]').forEach((btn) => {
    const cmd = btn.dataset.cmd ?? '';
    btn.classList.toggle('active', Boolean(activeMap[cmd]));
  });
}

function insertSourceToken(prefix: string, suffix = '', placeholder = '') {
  const start = sourceEditorEl.selectionStart ?? sourceEditorEl.value.length;
  const end = sourceEditorEl.selectionEnd ?? start;
  const val = sourceEditorEl.value;
  const selected = val.slice(start, end);
  const middle = selected || placeholder;
  const nextVal = val.slice(0, start) + prefix + middle + suffix + val.slice(end);
  sourceEditorEl.value = nextVal;
  const cursorStart = start + prefix.length;
  const cursorEnd = cursorStart + middle.length;
  sourceEditorEl.focus();
  sourceEditorEl.setSelectionRange(cursorStart, cursorEnd);
  autoResizeSource();
  isDirty = sourceEditorEl.value !== lastSavedContent;
  scheduleEmitState();
}

function runCommand(cmd: string) {
  if (!isEditable) return;
  if (cmd !== 'slash') closeSlashSheet();
  closeOutlineSheet();

  if (cmd === 'voice') {
    postNative({ type: 'requestVoiceInsert' });
    return;
  }
  if (cmd === 'image') {
    postNative({ type: 'requestImageInsert' });
    return;
  }

  if (currentMode === 'source') {
    switch (cmd) {
      case 'undo':
        document.execCommand('undo');
        return;
      case 'redo':
        document.execCommand('redo');
        return;
      case 'slash':
        openSlashSheet(true, '');
        return;
      case 'h1':
        insertSourceToken('# ');
        return;
      case 'h2':
        insertSourceToken('## ');
        return;
      case 'h3':
        insertSourceToken('### ');
        return;
      case 'task':
        insertSourceToken('- [ ] ');
        return;
      case 'bullet':
        insertSourceToken('- ');
        return;
      case 'ordered':
        insertSourceToken('1. ');
        return;
      case 'bold':
        insertSourceToken('**', '**', '강조');
        return;
      case 'italic':
        insertSourceToken('*', '*', '기울임');
        return;
      case 'strike':
        insertSourceToken('~~', '~~', '취소선');
        return;
      case 'highlight':
        insertSourceToken('==', '==', '형광펜');
        return;
      case 'code':
        insertSourceToken('`', '`', 'code');
        return;
      case 'quote':
        insertSourceToken('> ');
        return;
      case 'callout':
        insertSourceToken('> [!NOTE] 참고\n> ', '', '안내 내용');
        return;
      case 'table':
        insertSourceToken('\n| 항목 | 내용 | 비고 |\n| --- | --- | --- |\n|  |  |  |\n');
        return;
      case 'codeblock':
        insertSourceToken('\n```\n', '\n```\n', '코드');
        return;
      case 'mermaid':
        insertSourceToken('\n```mermaid\nflowchart LR\n  A[시작] --> B[완료]\n```\n');
        return;
      case 'wikilink':
        insertSourceToken('[[', ']]', '문서');
        return;
      case 'date':
        insertSourceToken(todayKstString());
        return;
      case 'hr':
        insertSourceToken('\n---\n');
        return;
    }
    return;
  }

  switch (cmd) {
    case 'undo':
      editor.chain().focus().undo().run();
      break;
    case 'redo':
      editor.chain().focus().redo().run();
      break;
    case 'slash':
      if (!slashSheetEl.classList.contains('hidden')) {
        closeSlashSheet();
      } else {
        openSlashSheet(true, '');
      }
      break;
    case 'h1':
      editor.chain().focus().toggleHeading({ level: 1 }).run();
      break;
    case 'h2':
      editor.chain().focus().toggleHeading({ level: 2 }).run();
      break;
    case 'h3':
      editor.chain().focus().toggleHeading({ level: 3 }).run();
      break;
    case 'task':
      editor.chain().focus().toggleTaskList().run();
      break;
    case 'bullet':
      editor.chain().focus().toggleBulletList().run();
      break;
    case 'ordered':
      editor.chain().focus().toggleOrderedList().run();
      break;
    case 'bold':
      editor.chain().focus().toggleBold().run();
      break;
    case 'italic':
      editor.chain().focus().toggleItalic().run();
      break;
    case 'strike':
      editor.chain().focus().toggleStrike().run();
      break;
    case 'highlight':
      editor.chain().focus().toggleHighlight().run();
      break;
    case 'code':
      editor.chain().focus().toggleCode().run();
      break;
    case 'quote':
      editor.chain().focus().toggleBlockquote().run();
      break;
    case 'callout':
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'blockquote',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: '[!NOTE] 참고' }] },
            { type: 'paragraph', content: [{ type: 'text', text: '안내 내용을 입력하세요.' }] },
          ],
        })
        .run();
      break;
    case 'table':
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      break;
    case 'codeblock':
      editor.chain().focus().toggleCodeBlock().run();
      break;
    case 'mermaid':
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'codeBlock',
          attrs: { language: 'mermaid' },
          content: [{ type: 'text', text: 'flowchart LR\n  A[시작] --> B[완료]' }],
        })
        .run();
      break;
    case 'wikilink':
      editor.chain().focus().insertContent('[[문서명]]').run();
      break;
    case 'date':
      editor.chain().focus().insertContent(todayKstString()).run();
      break;
    case 'hr':
      editor.chain().focus().setHorizontalRule().run();
      break;
  }
  updateToolbarActiveStates();
}

const SLASH_ENTRIES: SlashEntry[] = [
  { id: 'h1', badge: 'H1', title: '제목 1', desc: '큰 섹션 제목', keywords: ['h1', 'heading', '제목'], run: () => runCommand('h1') },
  { id: 'h2', badge: 'H2', title: '제목 2', desc: '중간 섹션 제목', keywords: ['h2', 'heading', '제목'], run: () => runCommand('h2') },
  { id: 'h3', badge: 'H3', title: '제목 3', desc: '하위 섹션 제목', keywords: ['h3', 'heading', '제목'], run: () => runCommand('h3') },
  { id: 'task', badge: '☑', title: '체크리스트', desc: '할 일 체크박스 목록', keywords: ['task', 'todo', '할일', '체크'], run: () => runCommand('task') },
  { id: 'bullet', badge: '•', title: '글머리 목록', desc: '기본 점 목록', keywords: ['bullet', 'list', '목록'], run: () => runCommand('bullet') },
  { id: 'ordered', badge: '1.', title: '번호 목록', desc: '순서 있는 목록', keywords: ['ordered', 'number', '번호'], run: () => runCommand('ordered') },
  { id: 'table', badge: '⊞', title: '표 (3x3)', desc: '헤더 포함 표 삽입', keywords: ['table', '표', '테이블'], run: () => runCommand('table') },
  { id: 'callout', badge: 'i', title: '콜아웃 (NOTE)', desc: 'Obsidian 안내 카드', keywords: ['callout', 'note', '콜아웃', '안내'], run: () => runCommand('callout') },
  {
    id: 'callout-tip',
    badge: '!',
    title: '콜아웃 (TIP)',
    desc: '팁 강조 카드',
    keywords: ['callout', 'tip', '팁'],
    run: () => {
      if (currentMode === 'source') {
        insertSourceToken('> [!TIP] 팁\n> ', '', '내용');
      } else {
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'blockquote',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: '[!TIP] 팁' }] },
              { type: 'paragraph', content: [{ type: 'text', text: '내용을 입력하세요.' }] },
            ],
          })
          .run();
      }
    },
  },
  {
    id: 'callout-warn',
    badge: '⚠',
    title: '콜아웃 (WARNING)',
    desc: '주의 안내 카드',
    keywords: ['callout', 'warning', '주의', '경고'],
    run: () => {
      if (currentMode === 'source') {
        insertSourceToken('> [!WARNING] 주의\n> ', '', '내용');
      } else {
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'blockquote',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: '[!WARNING] 주의' }] },
              { type: 'paragraph', content: [{ type: 'text', text: '내용을 입력하세요.' }] },
            ],
          })
          .run();
      }
    },
  },
  { id: 'quote', badge: '❝', title: '인용구', desc: '인용 블록', keywords: ['quote', '인용'], run: () => runCommand('quote') },
  { id: 'codeblock', badge: '</>', title: '코드 블록', desc: '구문 강조 코드 블록', keywords: ['code', '코드'], run: () => runCommand('codeblock') },
  { id: 'mermaid', badge: '◇', title: 'Mermaid 다이어그램', desc: '흐름도와 구조도', keywords: ['mermaid', 'diagram', '다이어그램', '차트'], run: () => runCommand('mermaid') },
  { id: 'date', badge: '📅', title: '오늘 날짜', desc: `${todayKstString()} 입력`, keywords: ['date', 'today', '날짜', '오늘'], run: () => runCommand('date') },
  { id: 'hr', badge: '—', title: '구분선', desc: '가로 구분선 삽입', keywords: ['hr', 'divider', '구분선'], run: () => runCommand('hr') },
];

function openSlashSheet(manual: boolean, query: string) {
  slashManualOpen = manual;
  const q = query.trim().toLowerCase();
  const filtered = q
    ? SLASH_ENTRIES.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.desc.toLowerCase().includes(q) ||
          item.keywords.some((k) => k.toLowerCase().includes(q))
      )
    : SLASH_ENTRIES;

  if (filtered.length === 0) {
    closeSlashSheet();
    return;
  }

  slashTitleEl.textContent = q ? `블록 삽입 /${q}` : '블록 삽입';
  slashListEl.innerHTML = '';
  for (const item of filtered) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mobile-slash-item';
    btn.innerHTML = `<span class="mobile-slash-badge">${item.badge}</span><span class="mobile-slash-meta"><span class="mobile-slash-name">${item.title}</span><span class="mobile-slash-desc">${item.desc}</span></span>`;
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
    });
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (slashRange && currentMode === 'rich') {
        editor.chain().focus().deleteRange(slashRange).run();
      }
      closeSlashSheet();
      item.run();
    });
    slashListEl.appendChild(btn);
  }
  slashSheetEl.classList.remove('hidden');
}

function closeSlashSheet() {
  slashManualOpen = false;
  slashRange = null;
  slashSheetEl.classList.add('hidden');
}

function closeOutlineSheet() {
  outlineSheetEl.classList.add('hidden');
}

interface OutlineHeading {
  level: number;
  text: string;
  pos: number;
}

function extractHeadings(): OutlineHeading[] {
  const out: OutlineHeading[] = [];
  if (currentMode === 'rich') {
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        const text = node.textContent.trim();
        if (text) {
          out.push({ level: Number(node.attrs.level || 1), text, pos: pos + 1 });
        }
      }
    });
  } else {
    const lines = sourceEditorEl.value.split('\n');
    let offset = 0;
    for (const ln of lines) {
      const m = ln.match(/^(#{1,4})\s+(.+?)\s*$/);
      if (m) {
        out.push({ level: m[1].length, text: m[2], pos: offset });
      }
      offset += ln.length + 1;
    }
  }
  return out;
}

function toggleOutlineSheet() {
  if (!outlineSheetEl.classList.contains('hidden')) {
    closeOutlineSheet();
    return;
  }
  closeSlashSheet();
  const headings = extractHeadings();
  outlineTitleEl.textContent = `문서 목차 (${headings.length})`;
  outlineListEl.innerHTML = '';
  if (headings.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'mobile-outline-empty';
    empty.textContent = '이 문서에는 제목(#)이 없습니다.';
    outlineListEl.appendChild(empty);
  } else {
    for (const h of headings) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mobile-outline-item lvl-${Math.min(4, Math.max(1, h.level))}`;
      btn.innerHTML = `<span class="mobile-outline-tag">H${h.level}</span><span></span>`;
      const labelSpan = btn.querySelector('span:last-child');
      if (labelSpan) labelSpan.textContent = h.text;
      btn.addEventListener('click', () => {
        closeOutlineSheet();
        jumpToHeadingPos(h.pos);
      });
      outlineListEl.appendChild(btn);
    }
  }
  outlineSheetEl.classList.remove('hidden');
}

function jumpToHeadingPos(pos: number) {
  if (currentMode === 'rich') {
    editor.commands.setTextSelection(pos);
    scrollRichPosIntoView(pos);
  } else {
    sourceEditorEl.focus();
    sourceEditorEl.setSelectionRange(pos, pos);
    const ratio = pos / Math.max(1, sourceEditorEl.value.length);
    editorScrollEl.scrollTo({ top: Math.max(0, editorScrollEl.scrollHeight * ratio - 80), behavior: 'smooth' });
  }
}

function scrollToHeadingAnchor(anchor: string) {
  const clean = anchor.trim().toLowerCase();
  if (!clean) return;
  const headings = extractHeadings();
  const match =
    headings.find((h) => h.text.toLowerCase() === clean) ||
    headings.find((h) => h.text.toLowerCase().includes(clean));
  if (match) {
    window.setTimeout(() => jumpToHeadingPos(match.pos), 120);
  }
}

function checkSlashTrigger() {
  if (currentMode !== 'rich' || !isEditable) {
    closeSlashSheet();
    return;
  }
  const { selection } = editor.state;
  if (!selection.empty) {
    if (!slashManualOpen) closeSlashSheet();
    return;
  }
  const { $from } = selection;
  if ($from.parent.type.name !== 'paragraph' || editor.isActive('codeBlock')) {
    if (!slashManualOpen) closeSlashSheet();
    return;
  }
  const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\uFFFC', '\uFFFC');
  const match = textBefore.match(/^\/([a-zA-Z0-9가-힣_-]{0,16})$/);
  if (!match) {
    if (!slashManualOpen) closeSlashSheet();
    return;
  }
  const from = $from.pos - match[0].length;
  slashRange = { from, to: $from.pos };
  openSlashSheet(false, match[1] ?? '');
}

// ── Find Bar ──

let sourceMatchOffsets: number[] = [];
let sourceMatchIdx = 0;

function updateFindSearch(resetIndex = true) {
  const query = findInputEl.value;
  if (currentMode === 'rich') {
    const tr = editor.state.tr.setMeta(searchPluginKey, {
      query,
      caseSensitive: false,
      activeIndex: resetIndex ? 0 : undefined,
    });
    editor.view.dispatch(tr);
    const st = searchPluginKey.getState(editor.state);
    const count = st?.matches.length ?? 0;
    const idx = st?.activeIndex ?? 0;
    findCountEl.textContent = count > 0 ? `${idx + 1}/${count}` : '0/0';
    if (count > 0 && st) {
      const m = st.matches[idx];
      if (m) scrollRichPosIntoView(m.from);
    }
  } else {
    sourceMatchOffsets = [];
    if (query) {
      const hay = sourceEditorEl.value.toLowerCase();
      const needle = query.toLowerCase();
      let pos = hay.indexOf(needle);
      while (pos !== -1) {
        sourceMatchOffsets.push(pos);
        pos = hay.indexOf(needle, pos + Math.max(1, needle.length));
      }
    }
    if (resetIndex) sourceMatchIdx = 0;
    const count = sourceMatchOffsets.length;
    findCountEl.textContent = count > 0 ? `${sourceMatchIdx + 1}/${count}` : '0/0';
  }
}

function stepFind(delta: number) {
  const query = findInputEl.value;
  if (!query) return;
  if (currentMode === 'rich') {
    const st = searchPluginKey.getState(editor.state);
    const count = st?.matches.length ?? 0;
    if (count === 0) return;
    const nextIdx = ((st!.activeIndex + delta) % count + count) % count;
    const tr = editor.state.tr.setMeta(searchPluginKey, { activeIndex: nextIdx });
    editor.view.dispatch(tr);
    const updated = searchPluginKey.getState(editor.state);
    if (updated && updated.matches[updated.activeIndex]) {
      findCountEl.textContent = `${updated.activeIndex + 1}/${updated.matches.length}`;
      scrollRichPosIntoView(updated.matches[updated.activeIndex].from);
    }
  } else {
    const count = sourceMatchOffsets.length;
    if (count === 0) return;
    sourceMatchIdx = ((sourceMatchIdx + delta) % count + count) % count;
    const start = sourceMatchOffsets[sourceMatchIdx];
    sourceEditorEl.focus();
    sourceEditorEl.setSelectionRange(start, start + query.length);
    findCountEl.textContent = `${sourceMatchIdx + 1}/${count}`;
  }
}

function scrollRichPosIntoView(pos: number) {
  try {
    const coords = editor.view.coordsAtPos(pos);
    const rect = editorScrollEl.getBoundingClientRect();
    const targetScroll = editorScrollEl.scrollTop + (coords.top - rect.top) - rect.height * 0.35;
    editorScrollEl.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
  } catch {
    // Ignore out-of-range coords
  }
}

function closeFindBar() {
  findBarEl.classList.add('hidden');
  findInputEl.value = '';
  findCountEl.textContent = '0/0';
  if (currentMode === 'rich') {
    const tr = editor.state.tr.setMeta(searchPluginKey, { query: '', activeIndex: 0 });
    editor.view.dispatch(tr);
  }
}

// ── DOM Event Listeners ──

frontmatterToggleEl.addEventListener('click', () => {
  const isOpen = frontmatterCardEl.classList.toggle('open');
  frontmatterBodyEl.classList.toggle('hidden', !isOpen);
});

frontmatterTextareaEl.addEventListener('input', () => {
  if (suppressDirty) return;
  frontmatterValue = frontmatterTextareaEl.value;
  updateFrontmatterPreview(frontmatterValue);
  richMutatedSinceSync = true;
  isDirty = true;
  scheduleEmitState();
});

sourceEditorEl.addEventListener('input', () => {
  if (suppressDirty) return;
  autoResizeSource();
  isDirty = sourceEditorEl.value !== lastSavedContent;
  scheduleEmitState();
});

richEditorEl.addEventListener(
  'pointerdown',
  (ev) => {
    const target = ev.target as HTMLElement | null;
    if (target && target.matches('input[type="checkbox"]')) {
      lastCheckboxTouchAt = Date.now();
    }
  },
  true
);

richEditorEl.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement | null;
  if (!target) return;

  // WikiLink click -> ask Android to resolve & open note
  const wikiEl = target.closest('[data-wikilink="true"]') as HTMLElement | null;
  if (wikiEl) {
    ev.preventDefault();
    ev.stopPropagation();
    const wikiTarget = wikiEl.getAttribute('data-wiki-target') || wikiEl.textContent || '';
    const wikiRaw = wikiEl.getAttribute('data-wiki-raw') || wikiTarget;
    if (wikiTarget.trim()) {
      postNative({ type: 'openWikiLink', target: wikiTarget.trim(), raw: wikiRaw.trim() });
    }
    return;
  }

  // External link click -> open in system browser
  const linkEl = target.closest('a[href]') as HTMLAnchorElement | null;
  if (linkEl) {
    const href = (linkEl.getAttribute('href') || '').trim();
    if (/^(https?:|mailto:|tel:)/i.test(href)) {
      ev.preventDefault();
      ev.stopPropagation();
      postNative({ type: 'openExternalUrl', url: href });
      return;
    }
  }

  const codeUrlEl = target.closest('[data-code-url]') as HTMLElement | null;
  if (codeUrlEl) {
    const url = (codeUrlEl.getAttribute('data-code-url') || '').trim();
    if (url) {
      ev.preventDefault();
      ev.stopPropagation();
      postNative({ type: 'openExternalUrl', url });
      return;
    }
  }

  // Image tap -> open emdi Lightbox
  if (target.tagName === 'IMG' && target.classList.contains('emdi-image')) {
    const img = target as HTMLImageElement;
    lightboxImgEl.src = img.currentSrc || img.src;
    const alt = (img.alt || '').trim();
    if (alt) {
      lightboxCaptionEl.textContent = alt;
      lightboxCaptionEl.classList.remove('hidden');
    } else {
      lightboxCaptionEl.classList.add('hidden');
    }
    lightboxEl.classList.remove('hidden');
  }
});

// Keep soft keyboard open when tapping toolbar buttons
toolbarEl.addEventListener('pointerdown', (ev) => {
  const btn = (ev.target as HTMLElement | null)?.closest('.mt-btn');
  if (btn) ev.preventDefault();
});

toolbarEl.addEventListener('click', (ev) => {
  const btn = (ev.target as HTMLElement | null)?.closest('.mt-btn') as HTMLButtonElement | null;
  if (!btn) return;
  const cmd = btn.dataset.cmd;
  if (cmd) runCommand(cmd);
});

tableBarEl.addEventListener('pointerdown', (ev) => {
  const btn = (ev.target as HTMLElement | null)?.closest('button');
  if (btn) ev.preventDefault();
});

tableBarEl.addEventListener('click', (ev) => {
  const btn = (ev.target as HTMLElement | null)?.closest('button') as HTMLButtonElement | null;
  if (!btn) return;
  const cmd = btn.dataset.tableCmd;
  if (!cmd) return;
  switch (cmd) {
    case 'addRowAfter':
      editor.chain().focus().addRowAfter().run();
      break;
    case 'addColumnAfter':
      editor.chain().focus().addColumnAfter().run();
      break;
    case 'deleteRow':
      editor.chain().focus().deleteRow().run();
      break;
    case 'deleteColumn':
      editor.chain().focus().deleteColumn().run();
      break;
    case 'deleteTable':
      editor.chain().focus().deleteTable().run();
      break;
  }
  updateToolbarActiveStates();
});

slashCloseBtn.addEventListener('click', () => closeSlashSheet());
outlineCloseBtn.addEventListener('click', () => closeOutlineSheet());

findInputEl.addEventListener('input', () => updateFindSearch(true));
findInputEl.addEventListener('keydown', (ev) => {
  if (isImeEvent(ev)) return;
  if (ev.key === 'Enter') {
    ev.preventDefault();
    stepFind(ev.shiftKey ? -1 : 1);
  } else if (ev.key === 'Escape') {
    ev.preventDefault();
    closeFindBar();
  }
});
findPrevBtn.addEventListener('click', () => stepFind(-1));
findNextBtn.addEventListener('click', () => stepFind(1));
findCloseBtn.addEventListener('click', () => closeFindBar());

lightboxEl.addEventListener('click', () => lightboxEl.classList.add('hidden'));
lightboxCloseBtn.addEventListener('click', (ev) => {
  ev.stopPropagation();
  lightboxEl.classList.add('hidden');
});

// ── Public Android Bridge API ──

function setMode(nextMode: 'rich' | 'source') {
  if (nextMode === currentMode) return;
  closeSlashSheet();
  suppressDirty = true;
  if (nextMode === 'source') {
    const md = getCurrentMarkdown();
    sourceEditorEl.value = md;
    sourceEditorEl.readOnly = !isEditable;
    richEditorEl.classList.add('hidden');
    frontmatterCardEl.classList.add('hidden');
    sourceEditorEl.classList.remove('hidden');
    currentMode = 'source';
    autoResizeSource();
  } else {
    const raw = sourceEditorEl.value;
    const { hasFm, fm, body } = splitFrontmatter(raw);
    hasFrontmatter = hasFm;
    frontmatterValue = fm;
    loadedRawContent = raw;
    richMutatedSinceSync = isDirty;
    editor.commands.setContent(preprocessMarkdownForEditor(body), false);
    sourceEditorEl.classList.add('hidden');
    richEditorEl.classList.remove('hidden');
    currentMode = 'rich';
    syncFrontmatterCard();
  }
  suppressDirty = false;
  updateToolbarActiveStates();
  emitStateNow();
}

function loadDocument(payload: MobileDocPayload) {
  closeSlashSheet();
  closeOutlineSheet();
  closeFindBar();
  suppressDirty = true;
  currentPath = payload.path ?? '';
  isEditable = payload.editable !== false;
  const content = payload.content ?? '';
  loadedRawContent = content;
  lastSavedContent = content;
  isDirty = false;
  richMutatedSinceSync = false;
  imageReloadNonce += 1;

  if (typeof payload.fontSize === 'number' && payload.fontSize >= 12 && payload.fontSize <= 22) {
    document.documentElement.style.setProperty('--doc-font-size', `${payload.fontSize}px`);
  }

  const { hasFm, fm, body } = splitFrontmatter(content);
  hasFrontmatter = hasFm;
  frontmatterValue = fm;
  frontmatterCardEl.classList.remove('open');
  frontmatterBodyEl.classList.add('hidden');

  editor.setEditable(isEditable, false);
  editor.commands.setContent(preprocessMarkdownForEditor(body), false);
  sourceEditorEl.value = content;
  sourceEditorEl.readOnly = !isEditable;

  const targetMode = payload.mode === 'source' ? 'source' : 'rich';
  currentMode = targetMode;
  if (targetMode === 'source') {
    richEditorEl.classList.add('hidden');
    frontmatterCardEl.classList.add('hidden');
    sourceEditorEl.classList.remove('hidden');
    autoResizeSource();
  } else {
    sourceEditorEl.classList.add('hidden');
    richEditorEl.classList.remove('hidden');
    syncFrontmatterCard();
  }

  editorScrollEl.scrollTop = 0;
  suppressDirty = false;
  updateToolbarActiveStates();
  emitStateNow();
  if (payload.anchor) {
    scrollToHeadingAnchor(payload.anchor);
  }
}

function applyTheme(payload: MobileThemePayload) {
  const baseThemeId = payload.themeId || (payload.isDark ? 'catppuccin-mocha' : 'github-light');
  applyThemePalette(baseThemeId, payload.accentId || 'auto');
  setMermaidThemeMode(!payload.isDark);

  const root = document.documentElement;
  const overrides: Array<[string, string | undefined]> = [
    ['--surface-0', payload.surface0],
    ['--surface-1', payload.surface1],
    ['--surface-2', payload.surface2],
    ['--surface-3', payload.surface3],
    ['--surface-sidebar', payload.surface1],
    ['--overlay-bg', payload.surface1],
    ['--text', payload.text],
    ['--text-strong', payload.textStrong],
    ['--text-muted', payload.textMuted],
    ['--text-faint', payload.textFaint],
    ['--heading-1', payload.textStrong],
    ['--heading-2', payload.textStrong],
    ['--heading-3', payload.accent],
    ['--accent', payload.accent],
    ['--accent-strong', payload.accentStrong],
    ['--accent-fg', payload.accentFg],
    ['--accent-soft', payload.accentSoft],
    ['--border', payload.border],
    ['--border-strong', payload.borderStrong],
    ['--code-block-bg', payload.codeBlockBg],
    ['--code-block-header-bg', payload.surface1],
    ['--code-inline-bg', payload.codeInlineBg],
    ['--code-inline-text', payload.codeInlineText],
    ['--table-bg', payload.surface1],
    ['--table-header-bg', payload.surface2],
    ['--table-header-text', payload.textStrong],
    ['--link', payload.link || payload.accent],
    ['--wikilink-bg', payload.accentSoft],
    ['--wikilink-border', payload.accent],
  ];
  for (const [k, v] of overrides) {
    if (v) root.style.setProperty(k, v);
  }
}

window.__emdiMobile = {
  loadDocument,
  setMode,
  applyTheme,
  toggleFind: () => {
    const isHidden = findBarEl.classList.contains('hidden');
    if (isHidden) {
      findBarEl.classList.remove('hidden');
      findInputEl.focus();
    } else {
      closeFindBar();
    }
  },
  toggleOutline: () => toggleOutlineSheet(),
  requestSave: () => {
    const md = getCurrentMarkdown();
    postNative({ type: 'saveContent', markdown: md });
  },
  getMarkdown: () => getCurrentMarkdown(),
  markSaved: (savedContent?: string) => {
    const nextSaved = typeof savedContent === 'string' ? savedContent : getCurrentMarkdown();
    loadedRawContent = nextSaved;
    lastSavedContent = nextSaved;
    isDirty = false;
    richMutatedSinceSync = false;
    emitStateNow();
  },
  insertText: (text: string) => {
    if (!isEditable || !text) return;
    if (currentMode === 'source') {
      insertSourceToken(text);
    } else {
      editor.chain().focus().insertContent(text).run();
    }
  },
  insertImage: (relativePath: string, alt = '') => {
    if (!isEditable || !relativePath) return;
    imageReloadNonce += 1;
    if (currentMode === 'source') {
      insertSourceToken(`\n![${alt}](${relativePath})\n`);
    } else {
      editor.chain().focus().setImage({ src: relativePath, alt }).run();
    }
    showToast('사진을 삽입했습니다');
  },
  scrollToHeading: (anchor: string) => scrollToHeadingAnchor(anchor),
  focusEditor: () => {
    if (currentMode === 'source') {
      sourceEditorEl.focus();
    } else {
      editor.commands.focus();
    }
  },
};

postNative({ type: 'ready', version: 'emdi-mobile-1' });
