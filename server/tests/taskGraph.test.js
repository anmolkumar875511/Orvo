import { describe, expect, it } from 'vitest';
import { validateTaskGraph } from '../src/services/orchestrator/taskGraph.js';

const t = (id, dependsOn = []) => ({ id, dependsOn });

describe('validateTaskGraph', () => {
  it('accepts independent tasks and a diamond', () => {
    expect(validateTaskGraph([t('a'), t('b')])).toBeNull();
    expect(
      validateTaskGraph([t('a'), t('b', ['a']), t('c', ['a']), t('d', ['b', 'c'])]),
    ).toBeNull();
  });

  it('accepts repeated dependencies', () => {
    expect(validateTaskGraph([t('a'), t('b', ['a', 'a'])])).toBeNull();
  });

  it('rejects duplicate ids, self and unknown dependencies', () => {
    expect(validateTaskGraph([t('a'), t('a')])).toMatch(/Duplicate/);
    expect(validateTaskGraph([t('a', ['a'])])).toMatch(/itself/);
    expect(validateTaskGraph([t('a', ['x'])])).toMatch(/unknown task x/);
  });

  it('finds cycles and names the tasks in them', () => {
    expect(validateTaskGraph([t('a', ['b']), t('b', ['a']), t('c')])).toMatch(/cycle.*a, b/);
  });
});
