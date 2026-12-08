import { instrumentLoopGuard } from './loopGuard';
import { buildRuntimeScript } from './runtimeScript';

export const SANDBOX_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none';";

const BASE_PREVIEW_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', sans-serif;
  font-size: 15px;
  line-height: 1.6;
  color: #1e293b;
  background: #ffffff;
}
body {
  padding: 16px;
}
button, input, select, textarea {
  font: inherit;
}
button {
  padding: 6px 14px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #0f172a;
  cursor: pointer;
}
button:hover {
  background: #e2e8f0;
}
input[type="text"], input[type="number"], textarea {
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
}
`;

export function escapeInlineScript(code: string): string {
  return code.replace(/<\/(script)/gi, '<\\/$1');
}

export function escapeInlineStyle(css: string): string {
  return css.replace(/<\/(style)/gi, '<\\/$1');
}

export interface PreviewOnlyInput {
  html?: string;
  css?: string;
}

/**
 * DOMモードの初期表示用 srcdoc（ユーザーJSを実行せず、HTMLとCSSだけ安全に描画）
 */
export function buildPreviewOnlySrcdoc({ html = '', css = '' }: PreviewOnlyInput): string {
  const safeCss = escapeInlineStyle(css);
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">
<style>${BASE_PREVIEW_CSS}</style>
${safeCss ? `<style>${safeCss}</style>` : ''}
</head>
<body>
${html}
</body>
</html>`;
}

export interface ExecutableSrcdocInput {
  runId: string;
  js: string;
  html?: string;
  css?: string;
  maxLoopIterations?: number;
  maxLoopDurationMs?: number;
  maxLogs?: number;
}

export type ExecutableSrcdocResult =
  | { ok: true; srcdoc: string }
  | { ok: false; message: string; line?: number; column?: number };

/**
 * 隔離実行用 srcdoc を組み立てる。
 * AST ループガードで構文エラーが出た場合は iframe を起動せずにエラー情報を返す。
 */
export function buildExecutableSrcdoc(input: ExecutableSrcdocInput): ExecutableSrcdocResult {
  const guarded = instrumentLoopGuard(input.js);
  if (!guarded.ok) {
    return {
      ok: false,
      message: guarded.message,
      line: guarded.line,
      column: guarded.column,
    };
  }

  const runtimeJs = escapeInlineScript(
    buildRuntimeScript({
      runId: input.runId,
      maxLoopIterations: input.maxLoopIterations,
      maxLoopDurationMs: input.maxLoopDurationMs,
      maxLogs: input.maxLogs,
    }),
  );

  const safeUserJs = escapeInlineScript(guarded.code);
  const safeCss = escapeInlineStyle(input.css || '');

  const srcdoc = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">
<style>${BASE_PREVIEW_CSS}</style>
${safeCss ? `<style>${safeCss}</style>` : ''}
<script>${runtimeJs}</script>
</head>
<body>
${input.html || ''}
<script>
${safeUserJs}
</script>
<script>
if (typeof window.__jsTutorialNotifyDone__ === 'function') {
  window.__jsTutorialNotifyDone__();
}
</script>
</body>
</html>`;

  return { ok: true, srcdoc };
}
