import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CodeEditor, type EditorLanguage } from './CodeEditor';
import { ConsolePanel } from './ConsolePanel';
import { isSandboxMessage, type ConsoleEntry } from '../../lib/sandbox/protocol';
import {
  buildExecutableSrcdoc,
  buildPreviewOnlySrcdoc,
} from '../../lib/sandbox/srcdocBuilder';
import './playground.css';

export interface PlaygroundClientProps {
  js: string;
  html?: string;
  css?: string;
  title?: string;
  initialPreview?: boolean;
  previewHeight?: number;
}

function generateRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `run-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function PlaygroundClient({
  js: initialJs,
  html: initialHtml,
  css: initialCss,
  title,
  initialPreview = true,
  previewHeight = 180,
}: PlaygroundClientProps) {
  const isDomMode = initialHtml !== undefined || initialCss !== undefined;
  const hasHtmlTab = initialHtml !== undefined;
  const hasCssTab = initialCss !== undefined;

  const trimmedInitialJs = useMemo(() => initialJs.replace(/^\n+|\n+$/g, ''), [initialJs]);
  const trimmedInitialHtml = useMemo(
    () => (initialHtml ?? '').replace(/^\n+|\n+$/g, ''),
    [initialHtml],
  );
  const trimmedInitialCss = useMemo(
    () => (initialCss ?? '').replace(/^\n+|\n+$/g, ''),
    [initialCss],
  );

  const [activeTab, setActiveTab] = useState<EditorLanguage>('js');
  const [jsCode, setJsCode] = useState(trimmedInitialJs);
  const [htmlCode, setHtmlCode] = useState(trimmedInitialHtml);
  const [cssCode, setCssCode] = useState(trimmedInitialCss);

  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [hasRun, setHasRun] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [editorSyncKey, setEditorSyncKey] = useState(0);
  const [activeSrcdoc, setActiveSrcdoc] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const nextLogIdRef = useRef(1);

  const isDirty =
    jsCode !== trimmedInitialJs ||
    htmlCode !== trimmedInitialHtml ||
    cssCode !== trimmedInitialCss;

  const previewOnlySrcdoc = useMemo(() => {
    if (!isDomMode || !initialPreview) return null;
    return buildPreviewOnlySrcdoc({
      html: trimmedInitialHtml,
      css: trimmedInitialCss,
    });
  }, [isDomMode, initialPreview, trimmedInitialHtml, trimmedInitialCss]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isSandboxMessage(event.data)) return;
      if (!activeRunIdRef.current || event.data.runId !== activeRunIdRef.current) return;
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;

      const msg = event.data;
      if (msg.type === 'clear') {
        setLogs([]);
        return;
      }
      if (msg.type === 'log') {
        const entry: ConsoleEntry = {
          id: nextLogIdRef.current++,
          level: msg.level,
          text: msg.args.join(' '),
          line: msg.line,
        };
        setLogs((prev) => [...prev, entry]);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleRun = useCallback(() => {
    const runId = generateRunId();
    activeRunIdRef.current = runId;
    setLogs([]);
    setHasRun(true);

    const built = buildExecutableSrcdoc({
      runId,
      js: jsCode,
      html: isDomMode ? htmlCode : undefined,
      css: isDomMode ? cssCode : undefined,
    });

    if (!built.ok) {
      activeRunIdRef.current = null;
      setActiveSrcdoc(null);
      setLogs([
        {
          id: nextLogIdRef.current++,
          level: 'error',
          text: built.message,
          line: built.line,
        },
      ]);
      return;
    }

    setActiveSrcdoc(built.srcdoc);
    setIframeKey((k) => k + 1);
  }, [jsCode, htmlCode, cssCode, isDomMode]);

  const handleReset = useCallback(() => {
    setJsCode(trimmedInitialJs);
    setHtmlCode(trimmedInitialHtml);
    setCssCode(trimmedInitialCss);
    setEditorSyncKey((k) => k + 1);
    activeRunIdRef.current = null;
    setActiveSrcdoc(null);
    setHasRun(false);
    setLogs([]);
    setIframeKey((k) => k + 1);
  }, [trimmedInitialJs, trimmedInitialHtml, trimmedInitialCss]);

  const currentEditorValue =
    activeTab === 'js' ? jsCode : activeTab === 'html' ? htmlCode : cssCode;

  const handleEditorChange = useCallback(
    (next: string) => {
      if (activeTab === 'js') setJsCode(next);
      else if (activeTab === 'html') setHtmlCode(next);
      else setCssCode(next);
    },
    [activeTab],
  );

  return (
    <section
      class="pg-root"
      data-pg-root
      data-pg-mode={isDomMode ? 'dom' : 'console'}
      aria-label={title || 'JavaScript 実行サンドボックス'}
    >
      <div class="pg-header">
        <div class="pg-header-left">
          {title && <span class="pg-title">{title}</span>}
          {isDomMode ? (
            <div class="pg-tabs" role="tablist" aria-label="編集ファイル切替">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'js'}
                class={`pg-tab ${activeTab === 'js' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('js')}
              >
                JS
              </button>
              {hasHtmlTab && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'html'}
                  class={`pg-tab ${activeTab === 'html' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('html')}
                >
                  HTML
                </button>
              )}
              {hasCssTab && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'css'}
                  class={`pg-tab ${activeTab === 'css' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('css')}
                >
                  CSS
                </button>
              )}
            </div>
          ) : (
            <span class="pg-lang-pill">JavaScript</span>
          )}
        </div>

        <div class="pg-actions">
          <button
            type="button"
            class={`pg-btn pg-btn-reset ${isDirty ? 'is-dirty' : ''}`}
            onClick={handleReset}
            disabled={!isDirty && !hasRun}
            title="元の見本コードに戻す"
            data-pg-reset
          >
            リセット
          </button>
          <button
            type="button"
            class="pg-btn pg-btn-run"
            onClick={handleRun}
            title="コードを実行 (Ctrl+Enter)"
            data-pg-run
          >
            ▶ 実行
          </button>
        </div>
      </div>

      <div class="pg-editor-wrap">
        <CodeEditor
          value={currentEditorValue}
          language={activeTab}
          syncKey={editorSyncKey}
          onChange={handleEditorChange}
          onRun={handleRun}
          ariaLabel={`${title ? title + ' ' : ''}${activeTab.toUpperCase()} エディタ`}
        />
      </div>

      {isDomMode && (
        <div class="pg-preview" data-pg-preview>
          <div class="pg-pane-bar">
            <span class="pg-pane-label">プレビュー</span>
            <span class={`pg-status-pill ${activeSrcdoc ? 'is-live' : ''}`}>
              {activeSrcdoc
                ? '実行中（隔離環境）'
                : '初期HTML（「実行」でJSが動きます）'}
            </span>
          </div>
          <div class="pg-preview-frame-wrap" style={{ height: `${previewHeight}px` }}>
            {activeSrcdoc ? (
              <iframe
                key={`exec-${iframeKey}`}
                ref={iframeRef}
                class="pg-iframe"
                sandbox="allow-scripts"
                srcDoc={activeSrcdoc}
                title={title ? `${title} 実行プレビュー` : 'DOM 実行プレビュー'}
              />
            ) : previewOnlySrcdoc ? (
              <iframe
                key={`preview-${iframeKey}`}
                class="pg-iframe"
                sandbox=""
                srcDoc={previewOnlySrcdoc}
                title={title ? `${title} 初期プレビュー` : 'DOM 初期プレビュー'}
              />
            ) : (
              <div class="pg-preview-placeholder">
                「実行」を押すとここに画面が表示されます
              </div>
            )}
          </div>
        </div>
      )}

      {!isDomMode && activeSrcdoc && (
        <iframe
          key={`console-${iframeKey}`}
          ref={iframeRef}
          class="pg-iframe-hidden"
          sandbox="allow-scripts"
          srcDoc={activeSrcdoc}
          title="JavaScript 隔離実行フレーム"
          aria-hidden="true"
          tabIndex={-1}
        />
      )}

      <ConsolePanel
        entries={logs}
        hasRun={hasRun}
        onClear={() => setLogs([])}
      />
    </section>
  );
}
