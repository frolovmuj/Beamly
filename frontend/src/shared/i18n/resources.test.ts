import { describe, expect, it } from 'vitest';

import en from './locales/en.json';
import ru from './locales/ru.json';

type TranslationNode = string | { [key: string]: TranslationNode };

function flatten(node: TranslationNode, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();

  if (typeof node === 'string') {
    result.set(prefix, node);
    return result;
  }

  for (const [key, child] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;

    for (const [childPath, childValue] of flatten(child, path)) {
      result.set(childPath, childValue);
    }
  }

  return result;
}

const enFlat = flatten(en);
const ruFlat = flatten(ru);

describe('translation resources', () => {
  it('have exactly the same key paths in en and ru', () => {
    expect([...ruFlat.keys()].sort()).toEqual([...enFlat.keys()].sort());
  });

  it('have no empty string values', () => {
    for (const [key, value] of [...enFlat, ...ruFlat]) {
      expect(value.trim(), key).not.toBe('');
    }
  });
});
