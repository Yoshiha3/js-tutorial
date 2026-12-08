import { useEffect, useRef } from 'preact/hooks';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { oneDark } from '@codemirror/theme-one-dark';

export type EditorLanguage = 'js' | 'html' | 'css';

interface CodeEditorProps {
  value: string;
  language: EditorLanguage;
  syncKey: number;
  onChange: (nextValue: string) => void;
  onRun: () => void;
  ariaLabel?: string;
}

const lightTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#ffffff',
      color: '#1e293b',
    },
    '.cm-gutters': {
      backgroundColor: '#f8fafc',
      color: '#94a3b8',
      borderRight: '1px solid #e2e8f0',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#f1f5f9',
    },
    '.cm-activeLine': {
      backgroundColor: '#f8fafc',
    },
  },
  { dark: false },
);

const sharedLayoutTheme = EditorView.theme({
  '&': {
    fontSize: '14px',
    fontFamily:
      "var(--sl-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)",
  },
  '.cm-scroller': {
    overflow: 'auto',
    maxHeight: '360px',
    minHeight: '88px',
    lineHeight: '1.6',
  },
  '.cm-content': {
    padding: '10px 0',
  },
  '.cm-line': {
    padding: '0 12px',
  },
  '&.cm-focused': {
    outline: 'none',
  },
});

function getLanguageExtension(lang: EditorLanguage) {
  switch (lang) {
    case 'html':
      return html();
    case 'css':
      return css();
    case 'js':
    default:
      return javascript();
  }
}

function isDarkTheme(): boolean {
  if (typeof document === 'undefined') return true;
  return document.documentElement.dataset.theme !== 'light';
}

export function CodeEditor({
  value,
  language,
  syncKey,
  onChange,
  onRun,
  ariaLabel,
}: CodeEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartmentRef = useRef(new Compartment());
  const themeCompartmentRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  const isSyncingExternalRef = useRef(false);

  onChangeRef.current = onChange;
  onRunRef.current = onRun;

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const langCompartment = langCompartmentRef.current;
    const themeCompartment = themeCompartmentRef.current;

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        sharedLayoutTheme,
        langCompartment.of(getLanguageExtension(language)),
        themeCompartment.of(isDarkTheme() ? oneDark : lightTheme),
        Prec.highest(
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                onRunRef.current();
                return true;
              },
            },
          ]),
        ),
        keymap.of([indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !isSyncingExternalRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorView.contentAttributes.of({
          'aria-label': ariaLabel || `${language.toUpperCase()} コードエディタ`,
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    const observer = new MutationObserver(() => {
      view.dispatch({
        effects: themeCompartment.reconfigure(isDarkTheme() ? oneDark : lightTheme),
      });
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    return () => {
      observer.disconnect();
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // 言語タブ切替時にシンタックスハイライトを再設定
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartmentRef.current.reconfigure(getLanguageExtension(language)),
    });
  }, [language]);

  // タブ切替・リセット時のみ外部からエディタ内容を明示的に同期する
  // （通常入力時に逆流し、IMEや高速貼り付けと競合するのを防ぐ）
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      isSyncingExternalRef.current = true;
      try {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      } finally {
        isSyncingExternalRef.current = false;
      }
    }
  }, [language, syncKey]);

  return <div ref={containerRef} class="pg-editor-host" data-pg-editor={language} />;
}
