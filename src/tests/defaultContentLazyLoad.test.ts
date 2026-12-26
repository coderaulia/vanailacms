import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('default content', () => {
  it('is read from the JSON file on request, so it stays out of the server bundle', async () => {
    const mod = await import('@/features/cms/defaultContent');
    expect(Object.keys(mod)).toEqual(['getDefaultContent']);

    const { siteName } = mod.getDefaultContent().settings.general;
    const source = readFileSync(path.join(process.cwd(), 'src/features/cms/defaultContent.ts'), 'utf-8');
    expect(siteName).toBeTruthy();
    expect(source).not.toContain(siteName);
  });
});
