import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ColorVariable, Font, LayerStyle } from '@/types';
import {
  deriveStableTokenName,
  getUniqueTokenNames,
  generateCssDesignTokens,
  generateTailwindTheme,
  generateW3cDesignTokens,
} from './design-token-export';
import postcss from 'postcss';
import { compileTailwindThemeCss } from './server/tailwind-compiler';

const colors = [
  { id: 'c1', name: 'Brand / Primary', value: '#336699/80', sort_order: 0, created_at: '', updated_at: '' },
  { id: 'c2', name: 'Brand / Primary', value: '#ff0000', sort_order: 1, created_at: '', updated_at: '' },
] as ColorVariable[];

const styles = {
  id: 's1',
  name: 'Card Style',
  classes: 'flex p-4',
  design: {
    layout: { flexGrow: '1', justifySelf: 'stretch' },
    spacing: { padding: '16px' },
    sizing: { gridColumnSpan: '6' },
    borders: { divideStyle: 'solid', divideColor: 'var(--c2)' },
    backgrounds: { backgroundColor: 'var(--c1)' },
  },
  is_published: false,
  created_at: '',
  updated_at: '',
} as LayerStyle;

const fonts = [
  {
    id: 'f1',
    name: 'open-sans',
    family: 'Open Sans',
    type: 'google',
    variants: ['regular', '700'],
    weights: ['400', '700'],
    category: 'sans-serif',
  },
  {
    id: 'f2',
    name: 'open-sans-alt',
    family: 'Open Sans',
    type: 'custom',
    variants: ['regular'],
    weights: ['400'],
    category: 'sans-serif',
  },
] as Font[];

test('derives deterministic names from IDs, not display names', () => {
  assert.equal(deriveStableTokenName('c1'), 'c1');
  assert.equal(deriveStableTokenName('ABC'), 'abc');
  assert.deepEqual(
    [...getUniqueTokenNames(colors).entries()],
    [['c1', 'c1'], ['c2', 'c2']],
  );
});

test('generates practical CSS custom properties and style rules', () => {
  const css = generateCssDesignTokens(colors, [styles], fonts);
  assert.match(css, /--color-c1: rgba\(51, 102, 153, 0\.8\)/);
  assert.match(css, /--color-c2: #ff0000/);
  assert.match(css, /--style-s1-padding: 16px/);
  assert.match(css, /flex-grow: 1/);
  assert.match(css, /justify-self: stretch/);
  assert.match(css, /grid-column: 6/);
  assert.match(css, /column-rule-style: solid/);
  assert.match(css, /background-color: var\(--color-c1\)/);
  assert.match(css, /column-rule-color: var\(--color-c2\)/);
  assert.match(css, /\.style-s1 \{/);
  assert.match(css, /--font-f1: "Open Sans", sans-serif;/);
  assert.match(css, /--font-f2: "Open Sans", sans-serif;/);
  assert.doesNotMatch(css, /Tailwind utility source|\.card-style/);
});

test('generates Tailwind 4 theme variables', () => {
  const css = generateTailwindTheme(colors, [styles], fonts);
  assert.match(css, /@theme \{/);
  assert.match(css, /--color-c1: rgba/);
  assert.match(css, /--spacing-s1-padding: 16px/);
  assert.match(css, /--font-f1: "Open Sans", sans-serif;/);
});

test('generates W3C design tokens JSON', () => {
  const tokens = JSON.parse(generateW3cDesignTokens(colors, [styles], fonts));
  assert.equal(tokens.$schema, 'https://design-tokens.github.io/community-group/format/');
  assert.equal(tokens.color.c1['$type'], 'color');
  assert.equal(tokens.color.c1['$value'], '#336699cc');
  assert.equal(tokens.style.s1.padding['$type'], 'dimension');
  assert.equal(tokens.style.s1['$description'], 'Card Style');
  assert.equal(tokens.font.f1['$type'], 'fontFamily');
  assert.equal(tokens.font.f1['$value'], 'Open Sans');
  assert.equal(tokens.font.f2['$value'], 'Open Sans');
});

test('CSS and Tailwind theme output is parser/compiler valid', async () => {
  const css = generateCssDesignTokens(colors, [styles], fonts);
  assert.doesNotThrow(() => postcss.parse(css));

  const tailwind = generateTailwindTheme(colors, [styles], fonts);
  const compiled = await compileTailwindThemeCss(tailwind, ['flex', 'p-4']);
  assert.equal(typeof compiled, 'string');
});

test('broadened design fields resolve collision-suffix color names', () => {
  const collisionColors = [
    { ...colors[0], id: 'brand.one' },
    { ...colors[1], id: 'brand one' },
  ] as ColorVariable[];
  const collisionStyle = {
    ...styles,
    design: {
      layout: { flexGrow: '2', justifySelf: 'end' },
      sizing: { gridRowSpan: '3' },
      typography: { textWrap: 'balance', fontVariantNumeric: 'tabular-nums' },
      backgrounds: {
        backgroundColor: 'var(--brand.one)',
        backgroundPosition: 'var(--brand one)',
      },
    },
  } as LayerStyle;

  const css = generateCssDesignTokens(collisionColors, [collisionStyle]);
  assert.match(css, /--color-brand-one: rgba/);
  assert.match(css, /--color-brand-one-2: #ff0000/);
  assert.match(css, /background-color: var\(--color-brand-one\)/);
  assert.match(css, /background-position: var\(--color-brand-one-2\)/);
  assert.match(css, /flex-grow: 2/);
  assert.match(css, /text-wrap: balance/);

  const w3c = JSON.parse(generateW3cDesignTokens(collisionColors, [collisionStyle]));
  assert.equal(w3c.style.s1['background-color']['$value'], 'var(--color-brand-one)');
  assert.equal(w3c.style.s1['background-position']['$value'], 'var(--color-brand-one-2)');
});
