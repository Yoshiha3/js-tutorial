import { describe, expect, it } from 'vitest';
import {
  buildExecutableSrcdoc,
  buildPreviewOnlySrcdoc,
  escapeInlineScript,
  SANDBOX_CSP,
} from '../../src/lib/sandbox/srcdocBuilder';

describe('srcdocBuilder', () => {
  it('embeds strict CSP blocking external network access', () => {
    const res = buildExecutableSrcdoc({
      runId: 'run-123',
      js: 'console.log("hello");',
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.srcdoc).toContain(SANDBOX_CSP);
      expect(res.srcdoc).toContain("connect-src 'none'");
      expect(res.srcdoc).toContain('"run-123"');
    }
  });

  it('escapes </script> sequences in user code to prevent tag breakout', () => {
    const dangerous = 'const s = "</script><script>alert(1)</script>";';
    expect(escapeInlineScript(dangerous)).not.toMatch(/<\/script>/i);

    const res = buildExecutableSrcdoc({
      runId: 'run-escape',
      js: dangerous,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      const closingScripts = res.srcdoc.match(/<\/script>/gi) || [];
      // runtime script + user script + done script = 3
      expect(closingScripts.length).toBe(3);
    }
  });

  it('returns syntax error result without building srcdoc when JS is invalid', () => {
    const res = buildExecutableSrcdoc({
      runId: 'run-err',
      js: 'function broken( {',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain('構文エラー');
    }
  });

  it('builds preview-only srcdoc with HTML, CSS, and CSP but no script tags', () => {
    const html = buildPreviewOnlySrcdoc({
      html: '<button id="b">Click</button>',
      css: '#b { color: red; }',
    });
    expect(html).toContain(SANDBOX_CSP);
    expect(html).toContain('<button id="b">Click</button>');
    expect(html).toContain('#b { color: red; }');
    expect(html).not.toContain('<script>');
  });
});
