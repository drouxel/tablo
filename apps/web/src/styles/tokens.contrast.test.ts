import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type ThemeName = 'light' | 'dark';
type ColorTokens = Readonly<Record<string, string>>;

const tokensCss = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');

const MINIMUM_TEXT_CONTRAST = 4.5;
const MINIMUM_CONTROL_CONTRAST = 3;

function extractBlockBody(css: string, selector: string): string {
  const selectorStart = css.indexOf(`${selector} {`);
  if (selectorStart === -1) {
    throw new Error(`Selector not found: ${selector}`);
  }
  const bodyStart = css.indexOf('{', selectorStart) + 1;
  return css.slice(bodyStart, css.indexOf('}', bodyStart));
}

function parseColorTokens(blockBody: string): ColorTokens {
  const colorTokens: Record<string, string> = {};
  for (const match of blockBody.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/g)) {
    colorTokens[match[1] ?? ''] = match[2] ?? '';
  }
  return colorTokens;
}

function toLinearChannel(channelValue: number): number {
  const normalizedChannel = channelValue / 255;
  return normalizedChannel <= 0.04045
    ? normalizedChannel / 12.92
    : ((normalizedChannel + 0.055) / 1.055) ** 2.4;
}

function computeRelativeLuminance(hexColor: string): number {
  const [red, green, blue] = [1, 3, 5].map((offset) =>
    toLinearChannel(Number.parseInt(hexColor.slice(offset, offset + 2), 16)),
  );
  return 0.2126 * (red ?? 0) + 0.7152 * (green ?? 0) + 0.0722 * (blue ?? 0);
}

function computeContrastRatio(firstColor: string, secondColor: string): number {
  const firstLuminance = computeRelativeLuminance(firstColor);
  const secondLuminance = computeRelativeLuminance(secondColor);
  const lighterLuminance = Math.max(firstLuminance, secondLuminance);
  const darkerLuminance = Math.min(firstLuminance, secondLuminance);
  return (lighterLuminance + 0.05) / (darkerLuminance + 0.05);
}

const themes: Readonly<Record<ThemeName, ColorTokens>> = {
  light: parseColorTokens(extractBlockBody(tokensCss, ':root')),
  dark: parseColorTokens(extractBlockBody(tokensCss, "[data-theme='dark']")),
};

const textOnBackgroundPairs: readonly (readonly [string, string])[] = [
  ...['ink', 'ink-muted', 'ink-subtle'].flatMap((textToken) =>
    ['bg', 'surface', 'surface-sunken'].map((backgroundToken): readonly [string, string] => [
      textToken,
      backgroundToken,
    ]),
  ),
  ['on-table', 'table'],
  ['on-table', 'table-hover'],
  ['on-ball', 'ball'],
  ['on-danger', 'danger'],
  ...['table', 'ball-ink', 'success', 'warning', 'danger'].flatMap(
    (textToken): readonly (readonly [string, string])[] => [
      [textToken, 'surface'],
      [textToken, 'bg'],
    ],
  ),
  ['table', 'table-soft'],
  ['ball-ink', 'ball-soft'],
  ['success', 'success-soft'],
  ['warning', 'warning-soft'],
  ['danger', 'danger-soft'],
];

function resolveToken(themeName: ThemeName, tokenName: string): string {
  const colorValue = themes[themeName][tokenName];
  if (colorValue === undefined) {
    throw new Error(`Missing token --color-${tokenName} in ${themeName} theme`);
  }
  return colorValue;
}

describe.each<ThemeName>(['light', 'dark'])('contrast in %s theme', (themeName) => {
  it.each(textOnBackgroundPairs)('keeps %s readable on %s', (textToken, backgroundToken) => {
    const contrastRatio = computeContrastRatio(
      resolveToken(themeName, textToken),
      resolveToken(themeName, backgroundToken),
    );

    expect(contrastRatio).toBeGreaterThanOrEqual(MINIMUM_TEXT_CONTRAST);
  });

  it('keeps control-border distinguishable from surface', () => {
    const contrastRatio = computeContrastRatio(
      resolveToken(themeName, 'control-border'),
      resolveToken(themeName, 'surface'),
    );

    expect(contrastRatio).toBeGreaterThanOrEqual(MINIMUM_CONTROL_CONTRAST);
  });

  it('defines the same tokens as the light theme', () => {
    expect(Object.keys(themes[themeName]).sort()).toEqual(Object.keys(themes.light).sort());
  });
});

describe('dark table token', () => {
  it('keeps the brand blue provided by the art direction', () => {
    expect(resolveToken('dark', 'table')).toBe('#6b9bff');
  });
});
