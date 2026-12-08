import { describe, expect, it } from 'vitest';
import { instrumentLoopGuard, LOOP_GUARD_FN } from '../../src/lib/sandbox/loopGuard';

function runWithGuard(code: string, maxOps = 1000): { ops: number; output: unknown[] } {
  const res = instrumentLoopGuard(code);
  if (!res.ok) {
    throw new Error(`Unexpected syntax error: ${res.message}`);
  }
  let ops = 0;
  const output: unknown[] = [];
  const guard = () => {
    ops += 1;
    if (ops > maxOps) {
      throw new Error('LOOP_LIMIT_EXCEEDED');
    }
  };
  const emit = (val: unknown) => output.push(val);
  const fn = new Function(LOOP_GUARD_FN, 'emit', res.code);
  fn(guard, emit);
  return { ops, output };
}

describe('instrumentLoopGuard', () => {
  it('leaves loop-free code functionally unchanged', () => {
    const res = instrumentLoopGuard('const x = 1 + 2;\nemit(x);');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.loopCount).toBe(0);
    }
    expect(runWithGuard('const x = 1 + 2; emit(x);').output).toEqual([3]);
  });

  it('instruments for, while, do-while, for..of, and for..in loops without breaking behavior', () => {
    const code = `
      let sum = 0;
      for (let i = 1; i <= 5; i++) { sum += i; }
      let n = 0;
      while (n < 3) { sum += 10; n++; }
      let d = 0;
      do { sum += 100; d++; } while (d < 2);
      for (const v of [1, 2]) { sum += v; }
      const obj = { a: 1, b: 2 };
      for (const k in obj) { sum += obj[k]; }
      emit(sum);
    `;
    const { output, ops } = runWithGuard(code);
    expect(output).toEqual([15 + 30 + 200 + 3 + 3]);
    expect(ops).toBe(5 + 3 + 2 + 2 + 2);
  });

  it('handles single-statement loops and nested single-statement loops safely', () => {
    const code = `
      let total = 0;
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++)
          total += 1;
      let k = 0;
      while (k < 2) k++;
      let m = 0;
      do m++; while (m < 3);
      emit(total + k + m);
    `;
    const { output } = runWithGuard(code);
    expect(output).toEqual([12 + 2 + 3]);
  });

  it('aborts infinite while(true) loops cleanly', () => {
    expect(() => runWithGuard('while (true) {}', 50)).toThrow('LOOP_LIMIT_EXCEEDED');
  });

  it('aborts empty-body infinite loops like while(true);', () => {
    expect(() => runWithGuard('while (true);', 50)).toThrow('LOOP_LIMIT_EXCEEDED');
  });

  it('aborts infinite for(;;) loops cleanly', () => {
    expect(() => runWithGuard('for (;;) { const a = 1; }', 50)).toThrow('LOOP_LIMIT_EXCEEDED');
  });

  it('preserves line count so error line numbers remain accurate', () => {
    const code = ['let x = 0;', 'for (let i = 0; i < 3; i++) {', '  x += i;', '}', 'console.log(x);'].join('\n');
    const res = instrumentLoopGuard(code);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.code.split('\n').length).toBe(code.split('\n').length);
    }
  });

  it('returns helpful line and column info on syntax errors', () => {
    const res = instrumentLoopGuard('const a = 1;\nconst b = ;\n');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain('構文エラー');
      expect(res.line).toBe(2);
      expect(res.column).toBeGreaterThan(0);
    }
  });
});
