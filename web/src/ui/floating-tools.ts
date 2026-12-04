import type { Editor } from '@tiptap/core';

type SlashGroup = 'block' | 'inline';

interface SlashItem {
  id: string;
  group: SlashGroup;
  title: string;
  desc: string;
  badge: string;
  badgeClass?: string;
  keywords: string[];
  markdownSyntax: string;
  markdownTip: string;
  run: (editor: Editor, ctrl: FloatingToolsController) => void;
}

const SLASH_GROUP_LABELS: Record<SlashGroup, string> = {
  block: '블록 서식',
  inline: '인라인 서식',
};

const isMacLike = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
const MOD_BOLD_LABEL = isMacLike ? '⌘⇧B' : 'Ctrl+Shift+B';
const MOD_ITALIC_LABEL = isMacLike ? '⌘I' : 'Ctrl+I';

const SLASH_ITEMS: SlashItem[] = [
  {
    id: 'h1',
    group: 'block',
    title: '제목 1',
    desc: '큰 섹션 제목',
    badge: 'H1',
    keywords: ['h1', 'heading', '제목', '헤딩', '1'],
    markdownSyntax: '# 제목',
    markdownTip: '줄 맨 앞에서 # 입력 후 스페이스',
    run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: 'h2',
    group: 'block',
    title: '제목 2',
    desc: '중간 섹션 제목',
    badge: 'H2',
    keywords: ['h2', 'heading', '제목', '헤딩', '2'],
    markdownSyntax: '## 제목',
    markdownTip: '줄 맨 앞에서 ## 입력 후 스페이스',
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'h3',
    group: 'block',
    title: '제목 3',
    desc: '하위 섹션 제목',
    badge: 'H3',
    keywords: ['h3', 'heading', '제목', '헤딩', '3'],
    markdownSyntax: '### 제목',
    markdownTip: '줄 맨 앞에서 ### 입력 후 스페이스',
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: 'bullet',
    group: 'block',
    title: '글머리 목록',
    desc: '기본 점 목록',
    badge: '•',
    keywords: ['bullet', 'list', 'ul', '목록', '리스트'],
    markdownSyntax: '- 항목 1\n- 항목 2',
    markdownTip: '줄 맨 앞에서 - 또는 * 입력 후 스페이스',
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'ordered',
    group: 'block',
    title: '번호 목록',
    desc: '순서가 있는 목록',
    badge: '1.',
    keywords: ['ordered', 'number', 'ol', '번호', '목록'],
    markdownSyntax: '1. 첫 번째\n2. 두 번째',
    markdownTip: '줄 맨 앞에서 1. 입력 후 스페이스',
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: 'task',
    group: 'block',
    title: '체크리스트',
    desc: '할 일 체크박스 목록',
    badge: '☑',
    keywords: ['task', 'todo', 'check', '체크', '할일'],
    markdownSyntax: '- [ ] 할 일\n- [x] 완료됨',
    markdownTip: '줄 맨 앞에서 [ ] 입력 후 스페이스',
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    id: 'table',
    group: 'block',
    title: '표 (3×3)',
    desc: '헤더 포함 표 삽입',
    badge: '⊞',
    keywords: ['table', '표', '테이블'],
    markdownSyntax: '| 열 1 | 열 2 |\n| --- | --- |\n| 내용 | 내용 |',
    markdownTip: '파이프(|)와 구분선(---)으로 표 작성',
    run: (editor) => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: 'code',
    group: 'block',
    title: '코드 블록',
    desc: '문법 하이라이팅 코드',
    badge: '</>',
    keywords: ['code', 'snippet', '코드', '코드블록'],
    markdownSyntax: '```ts\n코드 입력\n```',
    markdownTip: '백틱 3개(```) 입력 후 Enter 또는 언어명 입력',
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: 'mermaid',
    group: 'block',
    title: 'Mermaid 다이어그램',
    desc: '흐름도 및 아키텍처 다이어그램',
    badge: '◇',
    keywords: ['mermaid', 'diagram', 'chart', '다이어그램', '구조도', '차트'],
    markdownSyntax: '```mermaid\nflowchart LR\n  A[시작] --> B[완료]\n```',
    markdownTip: '코드 블록 언어를 mermaid로 지정',
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'codeBlock',
          attrs: { language: 'mermaid' },
          content: [{ type: 'text', text: 'flowchart LR\n  A[시작] --> B[완료]' }],
        })
        .run();
    },
  },
  {
    id: 'quote',
    group: 'block',
    title: '인용구',
    desc: '인용 블록',
    badge: '❝',
    keywords: ['quote', 'blockquote', '인용', '인용구'],
    markdownSyntax: '> 인용할 내용',
    markdownTip: '줄 맨 앞에서 > 입력 후 스페이스',
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    id: 'callout-note',
    group: 'block',
    title: '콜아웃 (NOTE)',
    desc: 'Obsidian 안내 카드',
    badge: 'i',
    keywords: ['callout', 'note', 'info', '콜아웃', '노트', '안내'],
    markdownSyntax: '> [!NOTE] 참고\n> 안내 내용',
    markdownTip: '인용구 첫 줄을 [!NOTE] 로 시작',
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'blockquote',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: '[!NOTE] 참고' }] },
            { type: 'paragraph', content: [{ type: 'text', text: '여기에 안내 내용을 입력하세요.' }] },
          ],
        })
        .run();
    },
  },
  {
    id: 'callout-warning',
    group: 'block',
    title: '콜아웃 (WARNING)',
    desc: '주의 및 경고 카드',
    badge: '!',
    keywords: ['callout', 'warning', 'warn', '경고', '주의', '콜아웃'],
    markdownSyntax: '> [!WARNING] 주의\n> 확인 내용',
    markdownTip: '인용구 첫 줄을 [!WARNING] 으로 시작',
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'blockquote',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: '[!WARNING] 주의' }] },
            { type: 'paragraph', content: [{ type: 'text', text: '확인이 필요한 내용을 입력하세요.' }] },
          ],
        })
        .run();
    },
  },
  {
    id: 'hr',
    group: 'block',
    title: '구분선',
    desc: '수평 구분선',
    badge: '―',
    keywords: ['hr', 'divider', 'line', '구분선'],
    markdownSyntax: '---',
    markdownTip: '빈 줄에서 --- 입력 후 Enter',
    run: (editor) => editor.chain().focus().setHorizontalRule().run(),
  },
  {
    id: 'bold',
    group: 'inline',
    title: '굵게',
    desc: '텍스트 강조 (진하게)',
    badge: 'B',
    badgeClass: 'slash-badge-bold',
    keywords: ['bold', 'strong', '굵게', '진하게', '볼드', '강조'],
    markdownSyntax: '**굵은 텍스트**',
    markdownTip: `**로 감싸거나 단축키 ${MOD_BOLD_LABEL} 사용`,
    run: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    id: 'italic',
    group: 'inline',
    title: '기울임',
    desc: '기울임꼴 텍스트',
    badge: 'I',
    badgeClass: 'slash-badge-italic',
    keywords: ['italic', 'em', '기울임', '이탤릭'],
    markdownSyntax: '*기울임 텍스트*',
    markdownTip: `*로 감싸거나 단축키 ${MOD_ITALIC_LABEL} 사용`,
    run: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    id: 'strike',
    group: 'inline',
    title: '취소선',
    desc: '가운데 줄 긋기',
    badge: 'S',
    badgeClass: 'slash-badge-strike',
    keywords: ['strike', 'strikethrough', 'del', '취소선', '삭제선'],
    markdownSyntax: '~~취소선 텍스트~~',
    markdownTip: '~~로 감싸 취소선 적용',
    run: (editor) => editor.chain().focus().toggleStrike().run(),
  },
  {
    id: 'inline-code',
    group: 'inline',
    title: '인라인 코드',
    desc: '문장 안 코드 강조 표현',
    badge: '`c`',
    keywords: ['inline', 'code', 'backtick', '인라인', '코드', '백틱'],
    markdownSyntax: '`코드`  ·  **`굵은 코드`**',
    markdownTip: '백틱(`)으로 감싸 작성 · **로 감싸 굵게 조합 가능',
    run: (editor) => editor.chain().focus().toggleCode().run(),
  },
  {
    id: 'highlight',
    group: 'inline',
    title: '하이라이트',
    desc: '형광펜 배경 강조',
    badge: 'H',
    badgeClass: 'slash-badge-highlight',
    keywords: ['highlight', 'mark', '하이라이트', '형광펜', '강조'],
    markdownSyntax: '==강조할 텍스트==',
    markdownTip: '==로 감싸 형광펜 강조 적용',
    run: (editor) => editor.chain().focus().toggleHighlight().run(),
  },
  {
    id: 'link',
    group: 'inline',
    title: '링크',
    desc: '웹 주소 또는 파일 연결',
    badge: '↗',
    keywords: ['link', 'url', 'href', '링크', '주소'],
    markdownSyntax: '[표시 텍스트](https://example.com)',
    markdownTip: '대괄호와 소괄호로 하이퍼링크 작성',
    run: (_editor, ctrl) => ctrl.openLinkEditor(),
  },
];

export class FloatingToolsController {
  private readonly editor: Editor;
  private readonly isSourceMode: () => boolean;
  private readonly editorScrollEl: HTMLElement;

  // Bubble Menu
  private readonly bubbleEl = document.getElementById('bubble-menu') as HTMLDivElement;
  private readonly bubbleButtonsEl = document.getElementById('bubble-buttons') as HTMLDivElement;
  private readonly bubbleLinkForm = document.getElementById('bubble-link-form') as HTMLDivElement;
  private readonly bubbleLinkInput = document.getElementById('bubble-link-input') as HTMLInputElement;
  private readonly bubbleLinkApply = document.getElementById('bubble-link-apply') as HTMLButtonElement;
  private readonly bubbleLinkRemove = document.getElementById('bubble-link-remove') as HTMLButtonElement;
  private linkFormOpen = false;

  // Slash Menu
  private readonly slashEl = document.getElementById('slash-menu') as HTMLDivElement;
  private readonly slashHintEl = document.getElementById('slash-md-hint') as HTMLDivElement | null;
  private slashActive = false;
  private slashHintVisible = false;
  private slashRange: { from: number; to: number } | null = null;
  private slashFiltered: SlashItem[] = [];
  private slashIndex = 0;

  // Table Toolbar
  private readonly tableBarEl = document.getElementById('table-toolbar') as HTMLDivElement;

  constructor(opts: { editor: Editor; isSourceMode: () => boolean; editorScrollEl: HTMLElement }) {
    this.editor = opts.editor;
    this.isSourceMode = opts.isSourceMode;
    this.editorScrollEl = opts.editorScrollEl;
    this.bindBubbleEvents();
    this.bindSlashEvents();
    this.bindTableEvents();
    this.bindEditorEvents();
  }

  hideAll() {
    this.hideBubble();
    this.hideSlash();
    this.tableBarEl.classList.add('hidden');
  }

  openLinkEditor() {
    if (this.isSourceMode()) return;
    this.hideSlash();
    const { from, to } = this.editor.state.selection;
    try {
      const startCoords = this.editor.view.coordsAtPos(from);
      const endCoords = this.editor.view.coordsAtPos(to);
      const midX = (startCoords.left + endCoords.right) / 2;
      const topY = Math.min(startCoords.top, endCoords.top);
      this.bubbleEl.classList.remove('hidden');
      this.openLinkForm();
      const rect = this.bubbleEl.getBoundingClientRect();
      const left = Math.max(12, Math.min(window.innerWidth - rect.width - 12, midX - rect.width / 2));
      const top = Math.max(48, topY - rect.height - 10);
      this.bubbleEl.style.left = `${left}px`;
      this.bubbleEl.style.top = `${top}px`;
    } catch {
      this.bubbleEl.classList.remove('hidden');
      this.openLinkForm();
    }
  }

  // ── Bubble Menu ──

  private bindBubbleEvents() {
    this.bubbleEl.addEventListener('mousedown', (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === 'INPUT') return;
      event.preventDefault();
    });

    this.bubbleButtonsEl.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement | null)?.closest('button[data-cmd]') as HTMLButtonElement | null;
      if (!btn) return;
      const cmd = btn.dataset.cmd;
      switch (cmd) {
        case 'bold':
          this.editor.chain().focus().toggleBold().run();
          break;
        case 'italic':
          this.editor.chain().focus().toggleItalic().run();
          break;
        case 'strike':
          this.editor.chain().focus().toggleStrike().run();
          break;
        case 'code':
          this.editor.chain().focus().toggleCode().run();
          break;
        case 'highlight':
          this.editor.chain().focus().toggleHighlight().run();
          break;
        case 'h1':
          this.editor.chain().focus().toggleHeading({ level: 1 }).run();
          break;
        case 'h2':
          this.editor.chain().focus().toggleHeading({ level: 2 }).run();
          break;
        case 'h3':
          this.editor.chain().focus().toggleHeading({ level: 3 }).run();
          break;
        case 'link':
          this.openLinkForm();
          return;
      }
      this.updateBubbleActiveStates();
    });

    this.bubbleLinkApply.addEventListener('click', () => this.applyLink());
    this.bubbleLinkRemove.addEventListener('click', () => {
      this.editor.chain().focus().unsetLink().run();
      this.closeLinkForm();
    });
    this.bubbleLinkInput.addEventListener('keydown', (event) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        this.applyLink();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.closeLinkForm();
        this.editor.commands.focus();
      }
    });
  }

  private openLinkForm() {
    this.linkFormOpen = true;
    const currentHref = (this.editor.getAttributes('link').href as string | undefined) ?? '';
    this.bubbleLinkInput.value = currentHref;
    this.bubbleButtonsEl.classList.add('hidden');
    this.bubbleLinkForm.classList.remove('hidden');
    this.bubbleLinkInput.focus();
    this.bubbleLinkInput.select();
  }

  private closeLinkForm() {
    this.linkFormOpen = false;
    this.bubbleLinkForm.classList.add('hidden');
    this.bubbleButtonsEl.classList.remove('hidden');
  }

  private applyLink() {
    const raw = this.bubbleLinkInput.value.trim();
    if (!raw) {
      this.editor.chain().focus().unsetLink().run();
    } else if (this.editor.state.selection.empty && !this.editor.isActive('link')) {
      this.editor
        .chain()
        .focus()
        .insertContent({
          type: 'text',
          text: raw,
          marks: [{ type: 'link', attrs: { href: raw } }],
        })
        .run();
    } else {
      this.editor.chain().focus().extendMarkRange('link').setLink({ href: raw }).run();
    }
    this.closeLinkForm();
    this.hideBubble();
  }

  private hideBubble() {
    this.closeLinkForm();
    this.bubbleEl.classList.add('hidden');
  }

  private updateBubbleActiveStates() {
    const checks: Record<string, boolean> = {
      bold: this.editor.isActive('bold'),
      italic: this.editor.isActive('italic'),
      strike: this.editor.isActive('strike'),
      code: this.editor.isActive('code'),
      highlight: this.editor.isActive('highlight'),
      h1: this.editor.isActive('heading', { level: 1 }),
      h2: this.editor.isActive('heading', { level: 2 }),
      h3: this.editor.isActive('heading', { level: 3 }),
      link: this.editor.isActive('link'),
    };
    this.bubbleButtonsEl.querySelectorAll('button[data-cmd]').forEach((el) => {
      const btn = el as HTMLButtonElement;
      const cmd = btn.dataset.cmd ?? '';
      btn.classList.toggle('active', Boolean(checks[cmd]));
    });
  }

  private updateBubblePosition() {
    if (this.isSourceMode() || this.slashActive) {
      this.hideBubble();
      return;
    }

    const { from, to, empty } = this.editor.state.selection;
    if (empty || this.editor.isActive('codeBlock')) {
      if (!this.linkFormOpen) this.hideBubble();
      return;
    }

    const selectedText = this.editor.state.doc.textBetween(from, to, '').trim();
    if (!selectedText) {
      if (!this.linkFormOpen) this.hideBubble();
      return;
    }

    try {
      const startCoords = this.editor.view.coordsAtPos(from);
      const endCoords = this.editor.view.coordsAtPos(to);
      const midX = (startCoords.left + endCoords.right) / 2;
      const topY = Math.min(startCoords.top, endCoords.top);

      this.bubbleEl.classList.remove('hidden');
      this.updateBubbleActiveStates();

      const rect = this.bubbleEl.getBoundingClientRect();
      const left = Math.max(12, Math.min(window.innerWidth - rect.width - 12, midX - rect.width / 2));
      const top = Math.max(48, topY - rect.height - 10);

      this.bubbleEl.style.left = `${left}px`;
      this.bubbleEl.style.top = `${top}px`;
    } catch {
      this.hideBubble();
    }
  }

  // ── Table Toolbar ──

  private bindTableEvents() {
    this.tableBarEl.addEventListener('mousedown', (event) => event.preventDefault());
    this.tableBarEl.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement | null)?.closest('button[data-tcmd]') as HTMLButtonElement | null;
      if (!btn) return;
      switch (btn.dataset.tcmd) {
        case 'addRowBefore':
          this.editor.chain().focus().addRowBefore().run();
          break;
        case 'addRowAfter':
          this.editor.chain().focus().addRowAfter().run();
          break;
        case 'addColBefore':
          this.editor.chain().focus().addColumnBefore().run();
          break;
        case 'addColAfter':
          this.editor.chain().focus().addColumnAfter().run();
          break;
        case 'delRow':
          this.editor.chain().focus().deleteRow().run();
          break;
        case 'delCol':
          this.editor.chain().focus().deleteColumn().run();
          break;
        case 'delTable':
          this.editor.chain().focus().deleteTable().run();
          break;
      }
      this.updateTableToolbar();
    });
  }

  private updateTableToolbar() {
    if (this.isSourceMode() || !this.editor.isActive('table')) {
      this.tableBarEl.classList.add('hidden');
      return;
    }

    try {
      const { from } = this.editor.state.selection;
      const domAt = this.editor.view.domAtPos(from);
      const baseEl =
        domAt.node.nodeType === Node.ELEMENT_NODE
          ? (domAt.node as HTMLElement)
          : domAt.node.parentElement;
      const tableWrapper = (baseEl?.closest('.tableWrapper') ?? baseEl?.closest('table')) as HTMLElement | null;
      if (!tableWrapper) {
        this.tableBarEl.classList.add('hidden');
        return;
      }

      const rect = tableWrapper.getBoundingClientRect();
      if (rect.bottom < 80 || rect.top > window.innerHeight - 20) {
        this.tableBarEl.classList.add('hidden');
        return;
      }

      this.tableBarEl.classList.remove('hidden');
      const barRect = this.tableBarEl.getBoundingClientRect();
      const left = Math.max(12, Math.min(window.innerWidth - barRect.width - 12, rect.left));
      const top = Math.max(48, rect.top - barRect.height - 6);
      this.tableBarEl.style.left = `${left}px`;
      this.tableBarEl.style.top = `${top}px`;
    } catch {
      this.tableBarEl.classList.add('hidden');
    }
  }

  // ── Slash Command Menu ──

  private bindSlashEvents() {
    this.slashEl.addEventListener('mouseleave', () => {
      this.hideSlashHint();
    });
    this.slashEl.addEventListener('scroll', () => {
      if (!this.slashHintVisible) return;
      const activeBtn = this.slashEl.querySelectorAll<HTMLButtonElement>('.slash-item')[this.slashIndex];
      const item = this.slashFiltered[this.slashIndex];
      if (activeBtn && item) {
        this.showSlashHint(item, activeBtn);
      } else {
        this.hideSlashHint();
      }
    });
  }

  handleKeyDown(event: KeyboardEvent): boolean {
    if (!this.slashActive) return false;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.slashIndex = (this.slashIndex + 1) % Math.max(1, this.slashFiltered.length);
      this.syncSlashActiveItem();
      return true;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const len = Math.max(1, this.slashFiltered.length);
      this.slashIndex = (this.slashIndex - 1 + len) % len;
      this.syncSlashActiveItem();
      return true;
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      const item = this.slashFiltered[this.slashIndex];
      if (item) this.executeSlashItem(item);
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.hideSlash();
      return true;
    }
    return false;
  }

  private hideSlashHint() {
    this.slashHintVisible = false;
    if (!this.slashHintEl) return;
    this.slashHintEl.classList.add('hidden');
    this.slashHintEl.setAttribute('aria-hidden', 'true');
  }

  private showSlashHint(item: SlashItem, anchorBtn: HTMLElement) {
    if (!this.slashHintEl || !this.slashActive) return;

    this.slashHintEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'slash-hint-head';

    const label = document.createElement('span');
    label.className = 'slash-hint-label';
    label.textContent = '마크다운 직접 입력';

    const name = document.createElement('span');
    name.className = 'slash-hint-name';
    name.textContent = item.title;

    head.appendChild(label);
    head.appendChild(name);

    const code = document.createElement('pre');
    code.className = 'slash-hint-code';
    code.textContent = item.markdownSyntax;

    const tip = document.createElement('div');
    tip.className = 'slash-hint-tip';
    tip.textContent = item.markdownTip;

    this.slashHintEl.appendChild(head);
    this.slashHintEl.appendChild(code);
    this.slashHintEl.appendChild(tip);

    this.slashHintEl.classList.remove('hidden');
    this.slashHintEl.setAttribute('aria-hidden', 'false');
    this.slashHintVisible = true;

    const menuRect = this.slashEl.getBoundingClientRect();
    const itemRect = anchorBtn.getBoundingClientRect();
    const hintRect = this.slashHintEl.getBoundingClientRect();

    const gap = 8;
    let left = menuRect.right + gap;
    let side: 'right' | 'left' = 'right';
    if (left + hintRect.width > window.innerWidth - 12) {
      left = Math.max(12, menuRect.left - hintRect.width - gap);
      side = 'left';
    }

    const clampedAnchorTop = Math.max(menuRect.top, Math.min(menuRect.bottom - 28, itemRect.top));
    const top = Math.max(48, Math.min(window.innerHeight - hintRect.height - 16, clampedAnchorTop - 4));

    this.slashHintEl.dataset.side = side;
    this.slashHintEl.style.left = `${left}px`;
    this.slashHintEl.style.top = `${top}px`;
  }

  private syncSlashActiveItem() {
    const items = this.slashEl.querySelectorAll<HTMLButtonElement>('.slash-item');
    items.forEach((el, i) => {
      el.classList.toggle('active', i === this.slashIndex);
    });
    const activeBtn = items[this.slashIndex];
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: 'nearest' });
      if (this.slashHintVisible) {
        const item = this.slashFiltered[this.slashIndex];
        if (item) this.showSlashHint(item, activeBtn);
      }
    }
  }

  private hideSlash() {
    this.slashActive = false;
    this.slashRange = null;
    this.slashEl.classList.add('hidden');
    this.hideSlashHint();
  }

  private updateSlashMenu() {
    if (this.isSourceMode() || this.editor.isActive('codeBlock')) {
      this.hideSlash();
      return;
    }

    const { from, empty } = this.editor.state.selection;
    if (!empty) {
      this.hideSlash();
      return;
    }

    const $from = this.editor.state.doc.resolve(from);
    if ($from.parent.type.name !== 'paragraph') {
      this.hideSlash();
      return;
    }

    const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\uFFFC', '\uFFFC');
    const match = textBefore.match(/(?:^|\s)\/([^\s/]{0,20})$/);
    if (!match) {
      this.hideSlash();
      return;
    }

    const query = match[1].toLowerCase();
    const slashStart = from - match[1].length - 1;
    const filtered = SLASH_ITEMS.filter((item) => {
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.desc.toLowerCase().includes(query) ||
        item.keywords.some((k) => k.toLowerCase().includes(query))
      );
    });

    if (filtered.length === 0) {
      this.hideSlash();
      return;
    }

    this.slashActive = true;
    this.slashRange = { from: slashStart, to: from };
    this.slashFiltered = filtered;
    if (this.slashIndex >= filtered.length) this.slashIndex = 0;

    this.renderSlashItems();
    this.positionSlashMenu(from);
  }

  private renderSlashItems() {
    this.slashEl.innerHTML = '';
    let lastGroup: SlashGroup | null = null;
    this.slashFiltered.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        const header = document.createElement('div');
        header.className = 'slash-section-label';
        header.textContent = SLASH_GROUP_LABELS[item.group];
        this.slashEl.appendChild(header);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = idx === this.slashIndex ? 'slash-item active' : 'slash-item';

      const badgeEl = document.createElement('span');
      badgeEl.className = item.badgeClass ? `slash-badge ${item.badgeClass}` : 'slash-badge';
      badgeEl.textContent = item.badge;

      const metaEl = document.createElement('span');
      metaEl.className = 'slash-meta';

      const titleEl = document.createElement('span');
      titleEl.className = 'slash-title';
      titleEl.textContent = item.title;

      const descEl = document.createElement('span');
      descEl.className = 'slash-desc';
      descEl.textContent = item.desc;

      metaEl.appendChild(titleEl);
      metaEl.appendChild(descEl);
      btn.appendChild(badgeEl);
      btn.appendChild(metaEl);

      btn.addEventListener('mousedown', (event) => {
        event.preventDefault();
        this.executeSlashItem(item);
      });
      btn.addEventListener('mouseenter', () => {
        this.slashIndex = idx;
        this.slashEl.querySelectorAll('.slash-item').forEach((el, i) => {
          el.classList.toggle('active', i === idx);
        });
        this.showSlashHint(item, btn);
      });
      this.slashEl.appendChild(btn);
    });

    if (this.slashHintVisible) {
      const activeBtn = this.slashEl.querySelectorAll<HTMLButtonElement>('.slash-item')[this.slashIndex];
      const activeItem = this.slashFiltered[this.slashIndex];
      if (activeBtn && activeItem) {
        this.showSlashHint(activeItem, activeBtn);
      } else {
        this.hideSlashHint();
      }
    }
  }

  private positionSlashMenu(pos: number) {
    try {
      const coords = this.editor.view.coordsAtPos(pos);
      this.slashEl.classList.remove('hidden');
      const rect = this.slashEl.getBoundingClientRect();
      const left = Math.max(12, Math.min(window.innerWidth - rect.width - 12, coords.left));
      let top = coords.bottom + 6;
      if (top + rect.height > window.innerHeight - 16) {
        top = Math.max(48, coords.top - rect.height - 6);
      }
      this.slashEl.style.left = `${left}px`;
      this.slashEl.style.top = `${top}px`;
      if (this.slashHintVisible) {
        const activeBtn = this.slashEl.querySelectorAll<HTMLButtonElement>('.slash-item')[this.slashIndex];
        const activeItem = this.slashFiltered[this.slashIndex];
        if (activeBtn && activeItem) {
          this.showSlashHint(activeItem, activeBtn);
        }
      }
    } catch {
      this.hideSlash();
    }
  }

  private executeSlashItem(item: SlashItem) {
    const range = this.slashRange;
    this.hideSlash();
    if (range) {
      this.editor.chain().focus().deleteRange(range).run();
    }
    item.run(this.editor, this);
  }

  // ── Hook into Editor & Scroll ──

  private bindEditorEvents() {
    this.editor.on('selectionUpdate', () => {
      this.updateSlashMenu();
      this.updateBubblePosition();
      this.updateTableToolbar();
    });

    this.editor.on('update', () => {
      this.updateSlashMenu();
      this.updateTableToolbar();
    });

    this.editor.on('blur', () => {
      window.setTimeout(() => {
        if (!this.linkFormOpen && !this.bubbleEl.contains(document.activeElement)) {
          this.hideBubble();
        }
        if (!this.slashEl.contains(document.activeElement)) {
          this.hideSlash();
        }
      }, 120);
    });

    this.editorScrollEl.addEventListener('scroll', () => {
      if (!this.bubbleEl.classList.contains('hidden')) this.updateBubblePosition();
      if (!this.tableBarEl.classList.contains('hidden')) this.updateTableToolbar();
      if (this.slashActive) this.hideSlash();
    });
  }
}
