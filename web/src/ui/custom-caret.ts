import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

export interface CustomCaretOptions {
  editor: Editor;
  richEditorEl: HTMLElement;
  editorScrollEl: HTMLElement;
  isActiveView: () => boolean;
  enabled: boolean;
}

/**
 * macOS WebKit(WKWebView/Safari) renders native contenteditable carets at full
 * line-height instead of glyph height. When line-height is generous (e.g. 1.82),
 * the caret stretches far into the upper leading space.
 *
 * This controller hides the native caret on WebKit via CSS and draws a crisp
 * glyph-height caret inside #rich-editor so it scrolls natively with zero lag.
 */
export class CustomCaretController {
  private readonly opts: CustomCaretOptions;
  private readonly caretEl: HTMLDivElement;
  private isComposing = false;
  private rafId: number | null = null;
  private blinkTimer: number | null = null;
  private enabled: boolean;

  constructor(opts: CustomCaretOptions) {
    this.opts = opts;
    this.enabled = opts.enabled;

    this.caretEl = document.createElement('div');
    this.caretEl.id = 'emdi-custom-caret';
    this.caretEl.className = 'emdi-custom-caret hidden';
    this.caretEl.setAttribute('aria-hidden', 'true');
    this.opts.richEditorEl.appendChild(this.caretEl);

    if (this.enabled) {
      document.documentElement.classList.add('emdi-custom-caret-enabled');
      this.bindEvents();
    }
  }

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean) {
    if (this.enabled === next) return;
    this.enabled = next;
    document.documentElement.classList.toggle('emdi-custom-caret-enabled', next);
    if (next) {
      this.bindEvents();
      this.scheduleUpdate(false);
    } else {
      this.hide();
    }
  }

  private eventsBound = false;

  private bindEvents() {
    if (this.eventsBound) return;
    this.eventsBound = true;

    const { editor, richEditorEl, editorScrollEl } = this.opts;

    editor.on('selectionUpdate', () => this.scheduleUpdate(true));
    editor.on('update', () => this.scheduleUpdate(true));
    editor.on('focus', () => this.scheduleUpdate(true));
    editor.on('blur', () => this.hide());

    richEditorEl.addEventListener('compositionstart', () => {
      this.isComposing = true;
      this.hide();
    });

    richEditorEl.addEventListener('compositionend', () => {
      this.isComposing = false;
      this.scheduleUpdate(true);
    });

    richEditorEl.addEventListener('keydown', () => {
      if (!this.isComposing) {
        this.scheduleUpdate(true);
      }
    });

    richEditorEl.addEventListener('mouseup', () => {
      this.scheduleUpdate(true);
    });

    // Capture horizontal scroll inside tables or code blocks
    editorScrollEl.addEventListener(
      'scroll',
      (event) => {
        if (event.target !== editorScrollEl) {
          this.scheduleUpdate(false);
        }
      },
      true
    );

    window.addEventListener('resize', () => this.scheduleUpdate(false));
    window.addEventListener('blur', () => this.hide());
    window.addEventListener('focus', () => this.scheduleUpdate(false));

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => this.scheduleUpdate(false)).catch(() => {});
    }
  }

  public refresh(resetBlink = false) {
    if (!this.enabled) return;
    this.scheduleUpdate(resetBlink);
  }

  public hide() {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.blinkTimer !== null) {
      window.clearTimeout(this.blinkTimer);
      this.blinkTimer = null;
    }
    this.caretEl.classList.add('hidden');
    this.caretEl.classList.remove('blinking');
  }

  private scheduleUpdate(resetBlink: boolean) {
    if (!this.enabled) return;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
    }
    this.rafId = window.requestAnimationFrame(() => {
      this.rafId = null;
      this.updateNow(resetBlink);
    });
  }

  private findAdjacentTextCharRect(
    domNode: Node,
    domOffset: number,
    coords: { top: number; bottom: number },
    fontSize: number
  ): DOMRect | null {
    const measureChar = (textNode: Text, idx: number): DOMRect | null => {
      const len = textNode.textContent?.length ?? 0;
      if (len === 0 || idx < 0 || idx >= len) return null;
      try {
        const range = document.createRange();
        range.setStart(textNode, idx);
        range.setEnd(textNode, idx + 1);
        const rect = range.getBoundingClientRect();
        const validHeight = rect.height >= fontSize * 0.72 && rect.height <= fontSize * 1.48;
        const sameLine = rect.top <= coords.bottom + 2 && rect.bottom >= coords.top - 2 && Math.abs(rect.bottom - coords.bottom) <= fontSize * 0.65;
        return validHeight && sameLine ? rect : null;
      } catch {
        return null;
      }
    };

    if (domNode.nodeType === Node.TEXT_NODE) {
      const textNode = domNode as Text;
      // Prefer character on the same visual line (handles soft-wrap boundaries cleanly)
      return (
        measureChar(textNode, domOffset - 1) ??
        measureChar(textNode, domOffset)
      );
    }

    if (domNode.nodeType === Node.ELEMENT_NODE) {
      const el = domNode as Element;
      const beforeNode = domOffset > 0 ? el.childNodes[domOffset - 1] : null;
      const afterNode = el.childNodes[domOffset] ?? null;

      const lastTextOf = (node: Node | null): Text | null => {
        let cur: Node | null = node;
        while (cur && cur.nodeType !== Node.TEXT_NODE) {
          cur = cur.lastChild;
        }
        return cur && cur.nodeType === Node.TEXT_NODE ? (cur as Text) : null;
      };
      const firstTextOf = (node: Node | null): Text | null => {
        let cur: Node | null = node;
        while (cur && cur.nodeType !== Node.TEXT_NODE) {
          cur = cur.firstChild;
        }
        return cur && cur.nodeType === Node.TEXT_NODE ? (cur as Text) : null;
      };

      const prevText = lastTextOf(beforeNode);
      if (prevText && prevText.length > 0) {
        const r = measureChar(prevText, prevText.length - 1);
        if (r) return r;
      }
      const nextText = firstTextOf(afterNode);
      if (nextText && nextText.length > 0) {
        const r = measureChar(nextText, 0);
        if (r) return r;
      }
    }

    return null;
  }

  private resolveGlyphBox(
    domNode: Node,
    domOffset: number,
    coords: { top: number; bottom: number; left: number; right: number },
    fontSize: number
  ): { top: number; height: number } {
    const fallbackHeight = Math.max(12, Math.round(fontSize * 1.18));

    // Measure an adjacent character's actual glyph rect (non-collapsed range)
    // so WebKit returns the real text glyph box instead of the full line-height.
    const charRect = this.findAdjacentTextCharRect(domNode, domOffset, coords, fontSize);
    if (charRect) {
      const paddedHeight = Math.round(Math.max(charRect.height, fontSize * 1.12));
      const top = Math.round(charRect.top - (paddedHeight - charRect.height) / 2);
      return { top, height: paddedHeight };
    }

    const coordsHeight = coords.bottom - coords.top;
    if (coordsHeight > 0 && coordsHeight <= fallbackHeight * 1.25) {
      return {
        top: Math.round(coords.top),
        height: Math.max(12, Math.round(coordsHeight)),
      };
    }

    // Empty line or oversized WebKit line-box: align glyph-height caret near the baseline
    // rather than stretching into the upper half-leading.
    const top = Math.round((coords.top + coords.bottom - fallbackHeight) / 2);
    return { top, height: fallbackHeight };
  }

  private updateNow(resetBlink: boolean) {
    if (!this.enabled || this.isComposing || !this.opts.isActiveView()) {
      this.hide();
      return;
    }

    const { editor, richEditorEl } = this.opts;
    if (!editor.isFocused || !editor.view.hasFocus()) {
      this.hide();
      return;
    }

    const { selection } = editor.state;
    if (!(selection instanceof TextSelection) || !selection.empty) {
      this.hide();
      return;
    }

    try {
      const head = selection.head;
      const coords = editor.view.coordsAtPos(head);
      const domAt = editor.view.domAtPos(head);
      const hostEl =
        domAt.node.nodeType === Node.ELEMENT_NODE
          ? (domAt.node as HTMLElement)
          : (domAt.node.parentElement ?? richEditorEl);

      // Don't draw inside non-editable widgets (e.g. code block select header)
      if (hostEl.closest('[contenteditable="false"]')) {
        this.hide();
        return;
      }

      const computedFontSize = Number.parseFloat(window.getComputedStyle(hostEl).fontSize);
      const fontSize = Number.isFinite(computedFontSize) && computedFontSize > 0 ? computedFontSize : 15.5;

      const glyph = this.resolveGlyphBox(domAt.node, domAt.offset, coords, fontSize);
      const containerRect = richEditorEl.getBoundingClientRect();

      const left = Math.round(coords.left - containerRect.left);
      const top = Math.round(glyph.top - containerRect.top);
      const height = Math.max(12, Math.round(glyph.height));

      this.caretEl.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      this.caretEl.style.height = `${height}px`;
      this.caretEl.classList.remove('hidden');

      if (resetBlink) {
        this.caretEl.classList.remove('blinking');
        if (this.blinkTimer !== null) {
          window.clearTimeout(this.blinkTimer);
        }
        this.blinkTimer = window.setTimeout(() => {
          this.blinkTimer = null;
          if (!this.caretEl.classList.contains('hidden')) {
            this.caretEl.classList.add('blinking');
          }
        }, 520);
      } else if (!this.caretEl.classList.contains('blinking') && this.blinkTimer === null) {
        this.caretEl.classList.add('blinking');
      }
    } catch {
      this.hide();
    }
  }
}
