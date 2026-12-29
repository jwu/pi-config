import { describe, expect, test } from 'bun:test';
import * as path from 'node:path';
import { highlightCode, initTheme } from '@earendil-works/pi-coding-agent';
import { __testing } from '../extensions/read.ts';

const {
  formatPathRelativeToCwdOrAbsolute,
  formatReadLineRange,
  formatReadResult,
  getCompactReadClassification,
  getReadArgPath,
  getTextOutput,
  trimTrailingEmptyLines,
} = __testing;

const theme = {
  fg: (_color: string, value: string) => value,
};

describe('read extension helpers', () => {
  test('normalizes read path args', () => {
    expect(getReadArgPath({ file_path: 'a.ts' })).toBe('a.ts');
    expect(getReadArgPath({ path: 'b.ts' })).toBe('b.ts');
    expect(getReadArgPath({ path: null })).toBe('');
    expect(getReadArgPath({ path: 123 })).toBeNull();
  });

  test('formats paths relative to cwd when possible', () => {
    const cwd = path.resolve('/tmp/project');
    expect(formatPathRelativeToCwdOrAbsolute(path.join(cwd, 'src/file.ts'), cwd)).toBe(
      'src/file.ts',
    );
    expect(formatPathRelativeToCwdOrAbsolute('/other/file.ts', cwd)).toBe('/other/file.ts');
  });

  test('classifies skill reads for compact rendering', () => {
    expect(
      getCompactReadClassification({ path: '.pi/skills/ask-user/SKILL.md' }, '/repo'),
    ).toEqual({ kind: 'skill', label: '.pi/skills/ask-user' });
  });

  test('sanitizes text blocks and trims trailing empty lines', () => {
    expect(getTextOutput({ content: [{ type: 'text', text: 'hello\u001b[31m\u001b[0m' }] }, true)).toBe(
      'hello',
    );
    expect(trimTrailingEmptyLines(['a', '', ''])).toEqual(['a']);
  });

  test('reuses only the same component’s collapsed code with unchanged syntax and colors', () => {
    initTheme('dark', false);
    const activeTheme = { ...theme, colors: {} };
    const inputs: string[] = [];
    const createComponent = () => new __testing.ReadResultText((input, lang) => {
      inputs.push(input);
      return highlightCode(input, lang);
    });
    const component = createComponent();
    const start = 'const a = 1;\n'.repeat(9) + 'const fn = (\n';
    const arrow = start + 'x: number\n) => x;\n\n';
    const changed = start + 'x\n);\n\n';
    const check = (code: string, lang = 'typescript', expanded = false, owner = component) => {
      const full = trimTrailingEmptyLines(highlightCode(code, lang));
      const { displayLines, remaining } = owner.readLines(code, lang, expanded, activeTheme as never);
      expect(displayLines).toEqual(expanded ? full : full.slice(0, 10));
      expect(remaining).toBe(expanded ? 0 : full.length - 10);
    };
    check(arrow);
    check(arrow);
    expect(inputs).toEqual([arrow]);
    check(changed);
    check(changed, 'javascript');
    expect(inputs).toHaveLength(3);
    initTheme('light', false);
    try {
      activeTheme.colors = {};
      check(changed, 'javascript');
      component.invalidate();
      check(changed, 'javascript');
      check(changed, 'javascript', false, createComponent());
      check(changed, 'javascript', true);
      check(changed, 'javascript');
      expect(inputs).toHaveLength(7);
    } finally {
      initTheme('dark', false);
    }
  });

  test('keeps blank preview rows, tabs, counts and warnings when collapsing code', () => {
    initTheme('dark', false);
    const text = '\tconst value = 1;\r\n'.repeat(8) + '\n\n\n  \n\n';
    const component = new __testing.ReadResultText();
    const render = (expanded: boolean, model = 'model') =>
      formatReadResult(
        { path: 'file.ts' },
        {
          content: [{ type: 'text', text }],
          details: {
            truncation: {
              truncated: true,
              truncatedBy: 'lines',
              outputLines: 14,
              totalLines: 20,
              maxLines: 14,
            } as never,
            imageUnsupportedByModel: model,
          },
        },
        { expanded } as never,
        theme as never,
        true,
        '/repo',
        false,
        () => 'ctrl+o to expand',
        component,
      );
    const warnings =
      '\n[Truncated: showing 14 of 20 lines (14 line limit)]\n[model does not support images; it saw a placeholder instead]';
    const full = trimTrailingEmptyLines(
      highlightCode(text.replace(/\t/g, '   ').replace(/\r/g, ''), 'typescript'),
    );
    expect(render(false)).toBe(
      `\n${full.slice(0, 10).join('\n')}\n... (2 more lines, ctrl+o to expand)${warnings}`,
    );
    expect(render(false, 'new-model')).toContain('[new-model does not support images');
    expect(render(true)).toBe(`\n${full.join('\n')}${warnings}`);
  });

  test('formats line ranges', () => {
    expect(formatReadLineRange({}, theme as never)).toBe('');
    expect(formatReadLineRange({ offset: 3, limit: 2 }, theme as never)).toBe(':3-4');
    expect(formatReadLineRange({ offset: 3 }, theme as never)).toBe(':3');
  });

  test('hides compact resource previews when collapsed but keeps normal previews', () => {
    const skillArgs = { path: '.pi/skills/ask-user/SKILL.md' };
    const result = { content: [{ type: 'text' as const, text: 'secret' }] };

    expect(
      formatReadResult(
        skillArgs,
        result,
        { expanded: false } as never,
        theme as never,
        true,
        '/repo',
        false,
        () => 'ctrl+o',
      ),
    ).toBe('');
    expect(
      formatReadResult(
        { path: 'src/file.txt' },
        result,
        { expanded: false } as never,
        theme as never,
        true,
        '/repo',
        false,
        () => 'ctrl+o',
      ),
    ).toContain('secret');
  });

  test('shows the 1.6.0 model image warning from read details', () => {
    const result = {
      content: [{ type: 'text' as const, text: 'Read image file [image/png]' }],
      details: { imageUnsupportedByModel: 'gpt-6.2-sol' },
    };
    const render = (args: { path: string }) =>
      formatReadResult(
        args,
        result,
        { expanded: false } as never,
        theme as never,
        true,
        '/repo',
        false,
        () => 'ctrl+o',
      );

    expect(render({ path: 'shot.png' })).toContain(
      '[gpt-6.2-sol does not support images; it saw a placeholder instead]',
    );
    // 折叠的 compact resource 会隐藏预览，但警告仍应可见。
    expect(render({ path: '.pi/skills/ask-user/SKILL.md' })).toContain(
      'does not support images',
    );
  });
});
