import { useEffect, useRef } from 'preact/hooks';
import type { ConsoleEntry } from '../../lib/sandbox/protocol';

interface ConsolePanelProps {
  entries: ConsoleEntry[];
  hasRun: boolean;
  onClear: () => void;
}

function levelBadge(level: ConsoleEntry['level']): string | null {
  switch (level) {
    case 'warn':
      return 'WARN';
    case 'error':
      return 'ERROR';
    case 'alert':
      return 'ALERT';
    case 'system':
      return 'INFO';
    default:
      return null;
  }
}

export function ConsolePanel({ entries, hasRun, onClear }: ConsolePanelProps) {
  const bodyRef = useRef<HTMLDivElement>(null);

  // エラーやシステム通知が末尾に追加されたとき、見落とさないよう末尾へスクロールする
  useEffect(() => {
    const last = entries[entries.length - 1];
    if (bodyRef.current && last && (last.level === 'error' || last.level === 'system')) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [entries]);

  return (
    <div class="pg-console" data-pg-console>
      <div class="pg-pane-bar">
        <span class="pg-pane-label">コンソール出力</span>
        {entries.length > 0 && (
          <button type="button" class="pg-clear-btn" onClick={onClear}>
            クリア
          </button>
        )}
      </div>
      <div ref={bodyRef} class="pg-console-body" role="log" aria-live="polite">
        {entries.length === 0 ? (
          <div class="pg-console-empty">
            {hasRun
              ? '実行が完了しました（コンソール出力なし）'
              : '「実行」ボタン（または Ctrl+Enter）で結果が表示されます'}
          </div>
        ) : (
          entries.map((entry) => {
            const badge = levelBadge(entry.level);
            return (
              <div
                key={entry.id}
                class={`pg-log-row pg-log-${entry.level}`}
                data-log-level={entry.level}
              >
                {badge && <span class={`pg-badge pg-badge-${entry.level}`}>{badge}</span>}
                <pre class="pg-log-text">{entry.text}</pre>
                {entry.line !== undefined && (
                  <span class="pg-log-line">{entry.line}行目</span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
