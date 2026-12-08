import * as acorn from 'acorn';
import MagicString from 'magic-string';

export const LOOP_GUARD_FN = '__jsTutorialLoopGuard__';

export interface LoopGuardSuccess {
  ok: true;
  code: string;
  loopCount: number;
}

export interface LoopGuardSyntaxError {
  ok: false;
  message: string;
  line?: number;
  column?: number;
}

export type LoopGuardResult = LoopGuardSuccess | LoopGuardSyntaxError;

interface AstNode {
  type: string;
  start: number;
  end: number;
  body?: AstNode | AstNode[];
  [key: string]: unknown;
}

const LOOP_NODE_TYPES = new Set([
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
]);

function walkAst(node: unknown, visit: (n: AstNode) => void): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) {
      walkAst(item, visit);
    }
    return;
  }

  const astNode = node as AstNode;
  if (typeof astNode.type === 'string') {
    visit(astNode);
  }

  for (const key of Object.keys(astNode)) {
    if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') {
      continue;
    }
    const value = astNode[key];
    if (value && typeof value === 'object') {
      walkAst(value, visit);
    }
  }
}

/**
 * ユーザー入力のJavaScriptをパースし、すべてのループ構文に無限ループ防止ガードを挿入する。
 * 改行を追加しないため、エラー時の元コード行番号はそのまま維持される。
 */
export function instrumentLoopGuard(code: string): LoopGuardResult {
  let ast: acorn.Program;
  try {
    ast = acorn.parse(code, {
      ecmaVersion: 'latest',
      sourceType: 'script',
      allowReturnOutsideFunction: false,
      locations: true,
    });
  } catch (err) {
    const syntaxErr = err as Error & { loc?: { line: number; column: number } };
    const line = syntaxErr.loc?.line;
    const column = syntaxErr.loc ? syntaxErr.loc.column + 1 : undefined;
    const cleanMessage = syntaxErr.message.replace(/\s*\(\d+:\d+\)\s*$/, '');
    return {
      ok: false,
      message: `構文エラー (SyntaxError): ${cleanMessage}`,
      line,
      column,
    };
  }

  const s = new MagicString(code);
  let loopCount = 0;

  walkAst(ast, (node) => {
    if (!LOOP_NODE_TYPES.has(node.type)) return;
    const body = node.body;
    if (!body || Array.isArray(body)) return;

    loopCount += 1;
    if (body.type === 'BlockStatement') {
      s.appendLeft(body.start + 1, ` ${LOOP_GUARD_FN}();`);
    } else {
      s.appendLeft(body.start, `{ ${LOOP_GUARD_FN}(); `);
      s.appendRight(body.end, ' }');
    }
  });

  return {
    ok: true,
    code: s.toString(),
    loopCount,
  };
}
