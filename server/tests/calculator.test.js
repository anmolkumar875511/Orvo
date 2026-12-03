import { describe, expect, it } from 'vitest';
import { calculate, calculatorTool } from '../src/services/tools/calculator.js';

describe('calculator', () => {
  it('does basic and percentage math', () => {
    expect(calculate('2 + 3 * 4')).toMatchObject({ result: '14', value: 14 });
    expect(calculate('200 * 15%').result).toBe('30');
  });

  it('avoids float noise', () => {
    expect(calculate('0.1 + 0.2').result).toBe('0.3');
  });

  it('converts units', () => {
    expect(calculate('12 km to miles').result).toMatch(/^7\.4564\d+ miles$/);
  });

  it('supports functions', () => {
    expect(calculate('round(sqrt(2), 3)').result).toBe('1.414');
  });

  it.each(['import({x: 1})', 'evaluate("1+1")', 'parse("1+1")', 'createUnit("foo")'])(
    'blocks %s',
    (expression) => {
      expect(() => calculate(expression)).toThrow(/disabled|Cannot evaluate/);
    },
  );

  it('rejects syntax errors, infinity and empty values', () => {
    expect(() => calculate('2 +')).toThrow(/Cannot evaluate/);
    expect(() => calculate('1 / 0')).toThrow(/finite/);
    expect(() => calculate('f(x) = x')).toThrow();
  });

  it('limits expression length through the schema', () => {
    expect(calculatorTool.schema.safeParse({ expression: '1+'.repeat(200) }).success).toBe(false);
    expect(calculatorTool.schema.safeParse({ expression: '  ' }).success).toBe(false);
  });

  it('summarizes for the event feed', async () => {
    const out = await calculatorTool.execute({ expression: '6 * 7' });
    expect(calculatorTool.summarize(out)).toBe('6 * 7 = 42');
  });
});
