import type { ColorVariable, DesignProperties, Font, LayerStyle } from '@/types';

export type DesignTokenFormat = 'css' | 'tailwind' | 'w3c';

export const DESIGN_TOKEN_SCHEMA = 'https://design-tokens.github.io/community-group/format/';
export const DESIGN_TOKEN_VERSION = '1.0';

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Derive a stable, collision-safe export name from the entity ID. */
export function deriveStableTokenName(id: string, prefix = ''): string {
  const fromId = slugify(id);
  return fromId ? (prefix ? `${prefix}-${fromId}` : fromId) : (prefix || 'token');
}

/** Assign unique export names deterministically in input order. */
export function getUniqueTokenNames(items: Array<{ id: string }>, prefix = ''): Map<string, string> {
  const used = new Map<string, number>();
  const names = new Map<string, string>();

  for (const item of items) {
    const base = deriveStableTokenName(item.id, prefix);
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    names.set(item.id, count === 0 ? base : `${base}-${count + 1}`);
  }

  return names;
}

/** Convert a stored Ycode color value, including slash opacity, to CSS. */
export function colorVariableToCssValue(value: string): string {
  const [hex, opacityPart] = value.split('/');
  if (opacityPart === undefined) return value;
  const opacity = Number.parseInt(opacityPart, 10) / 100;
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return value;
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function cssQuote(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function cssFallback(category: string): string {
  if (category === 'serif') return 'serif';
  if (category === 'monospace') return 'monospace';
  return 'sans-serif';
}

function camelToKebab(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

const CSS_PROPERTY_NAMES: Record<string, string> = {
  display: 'display',
  flexDirection: 'flex-direction',
  flexWrap: 'flex-wrap',
  justifyContent: 'justify-content',
  alignItems: 'align-items',
  alignSelf: 'align-self',
  justifyItems: 'justify-items',
  justifySelf: 'justify-self',
  flex: 'flex',
  flexGrow: 'flex-grow',
  flexShrink: 'flex-shrink',
  order: 'order',
  gap: 'gap',
  columnGap: 'column-gap',
  rowGap: 'row-gap',
  gridTemplateColumns: 'grid-template-columns',
  gridTemplateRows: 'grid-template-rows',
  fontSize: 'font-size',
  fontWeight: 'font-weight',
  fontFamily: 'font-family',
  fontStyle: 'font-style',
  lineHeight: 'line-height',
  letterSpacing: 'letter-spacing',
  textAlign: 'text-align',
  textTransform: 'text-transform',
  textDecoration: 'text-decoration',
  textDecorationColor: 'text-decoration-color',
  textDecorationThickness: 'text-decoration-thickness',
  underlineOffset: 'text-underline-offset',
  verticalAlign: 'vertical-align',
  color: 'color',
  textShadow: 'text-shadow',
  textWrap: 'text-wrap',
  fontVariantNumeric: 'font-variant-numeric',
  lineClamp: '-webkit-line-clamp',
  margin: 'margin',
  marginTop: 'margin-top',
  marginRight: 'margin-right',
  marginBottom: 'margin-bottom',
  marginLeft: 'margin-left',
  padding: 'padding',
  paddingTop: 'padding-top',
  paddingRight: 'padding-right',
  paddingBottom: 'padding-bottom',
  paddingLeft: 'padding-left',
  width: 'width',
  height: 'height',
  minWidth: 'min-width',
  minHeight: 'min-height',
  maxWidth: 'max-width',
  maxHeight: 'max-height',
  overflow: 'overflow',
  aspectRatio: 'aspect-ratio',
  objectFit: 'object-fit',
  objectPosition: 'object-position',
  gridColumnSpan: 'grid-column',
  gridRowSpan: 'grid-row',
  borderWidth: 'border-width',
  borderTopWidth: 'border-top-width',
  borderRightWidth: 'border-right-width',
  borderBottomWidth: 'border-bottom-width',
  borderLeftWidth: 'border-left-width',
  borderStyle: 'border-style',
  borderColor: 'border-color',
  borderRadius: 'border-radius',
  borderTopLeftRadius: 'border-top-left-radius',
  borderTopRightRadius: 'border-top-right-radius',
  borderBottomLeftRadius: 'border-bottom-left-radius',
  borderBottomRightRadius: 'border-bottom-right-radius',
  divideX: 'column-rule-width',
  divideY: 'row-rule-width',
  divideStyle: 'column-rule-style',
  divideColor: 'column-rule-color',
  outlineWidth: 'outline-width',
  outlineColor: 'outline-color',
  outlineOffset: 'outline-offset',
  backgroundColor: 'background-color',
  backgroundImage: 'background-image',
  backgroundSize: 'background-size',
  backgroundPosition: 'background-position',
  backgroundRepeat: 'background-repeat',
  backgroundClip: 'background-clip',
  opacity: 'opacity',
  boxShadow: 'box-shadow',
  blur: 'filter',
  backdropBlur: 'backdrop-filter',
  filter: 'filter',
  backdropFilter: 'backdrop-filter',
  mixBlendMode: 'mix-blend-mode',
  cursor: 'cursor',
  position: 'position',
  top: 'top',
  right: 'right',
  bottom: 'bottom',
  left: 'left',
  zIndex: 'z-index',
  scale: 'scale',
  rotate: 'rotate',
  translateX: 'translate',
  translateY: 'translate',
  skewX: 'skew',
  skewY: 'skew',
  transformOrigin: 'transform-origin',
  transitionProperty: 'transition-property',
  duration: 'transition-duration',
  easing: 'transition-timing-function',
  delay: 'transition-delay',
};

/** Flatten design properties into valid CSS declarations and resolved token values. */
function flattenDesign(
  design: DesignProperties | undefined,
  colorNames: Map<string, string>,
): Array<[string, string]> {
  if (!design) return [];
  const result: Array<[string, string]> = [];
  for (const properties of Object.values(design)) {
    if (!properties || typeof properties !== 'object') continue;
    for (const [property, value] of Object.entries(properties)) {
      if (typeof value !== 'string' || value.length === 0 || property === 'isActive' || property.endsWith('Mode')) continue;
      if (property === 'placeholderColor' || property === 'bgImageVars' || property === 'bgGradientVars') continue;
      const cssProperty = CSS_PROPERTY_NAMES[property] || camelToKebab(property);
      const resolvedValue = value.replace(/var\(--([^)]+)\)/g, (_match: string, id: string) => {
        const exportedName = colorNames.get(id);
        return exportedName ? `var(--color-${exportedName})` : _match;
      });
      result.push([cssProperty, resolvedValue]);
    }
  }
  return result;
}

/** Generate CSS custom properties and real layer-style declaration blocks. */
export function generateCssDesignTokens(
  colorVariables: ColorVariable[],
  layerStyles: LayerStyle[],
  fonts: Font[] = [],
): string {
  const colorNames = getUniqueTokenNames(colorVariables);
  const styleNames = getUniqueTokenNames(layerStyles);
  const fontNames = getUniqueTokenNames(fonts);
  const lines = [
    `/* ycode-design-tokens schema=${DESIGN_TOKEN_SCHEMA} version=${DESIGN_TOKEN_VERSION} */`,
    ':root {',
  ];

  for (const variable of colorVariables) {
    lines.push(`  --color-${colorNames.get(variable.id)}: ${colorVariableToCssValue(variable.value)};`);
  }
  for (const font of fonts) {
    const family = font.family || font.name;
    lines.push(`  --font-${fontNames.get(font.id)}: ${cssQuote(family)}, ${cssFallback(font.category)};`);
  }
  for (const style of layerStyles) {
    const styleName = styleNames.get(style.id)!;
    for (const [property, value] of flattenDesign(style.design, colorNames)) {
      lines.push(`  --style-${styleName}-${property}: ${value};`);
    }
  }
  lines.push('}');

  for (const style of layerStyles) {
    const declarations = flattenDesign(style.design, colorNames).map(([property, value]) => `  ${property}: ${value};`);
    if (declarations.length === 0) continue;
    lines.push('', `.style-${styleNames.get(style.id)} {`, ...declarations, '}');
  }

  return `${lines.join('\n')}\n`;
}

/** Generate Tailwind 4 `@theme` variables for colors, fonts, and style values. */
export function generateTailwindTheme(
  colorVariables: ColorVariable[],
  layerStyles: LayerStyle[],
  fonts: Font[] = [],
): string {
  const colorNames = getUniqueTokenNames(colorVariables);
  const styleNames = getUniqueTokenNames(layerStyles);
  const fontNames = getUniqueTokenNames(fonts);
  const lines = [
    `/* ycode-design-tokens schema=${DESIGN_TOKEN_SCHEMA} version=${DESIGN_TOKEN_VERSION} */`,
    '@theme {',
  ];

  for (const variable of colorVariables) {
    lines.push(`  --color-${colorNames.get(variable.id)}: ${colorVariableToCssValue(variable.value)};`);
  }
  for (const font of fonts) {
    const family = font.family || font.name;
    lines.push(`  --font-${fontNames.get(font.id)}: ${cssQuote(family)}, ${cssFallback(font.category)};`);
  }
  for (const style of layerStyles) {
    const styleName = styleNames.get(style.id)!;
    for (const [property, value] of flattenDesign(style.design, colorNames)) {
      let namespace = 'spacing';
      if (property === 'font-size') namespace = 'text';
      else if (property === 'font-family') namespace = 'font';
      else if (property === 'line-height') namespace = 'leading';
      else if (property === 'letter-spacing') namespace = 'tracking';
      else if (property.endsWith('color') || property === 'background-color') namespace = 'color';
      lines.push(`  --${namespace}-${styleName}-${property}: ${value};`);
    }
  }
  lines.push('}');
  return `${lines.join('\n')}\n`;
}

function w3cType(property: string, value: string): string {
  if (/color/i.test(property)) return 'color';
  if (/shadow/i.test(property)) return 'shadow';
  if (/font-size|font-weight|font-family|font-style|line-height|letter-spacing|padding|margin|width|height|radius|border|gap|position|offset|thickness|opacity|duration|z-index/i.test(property)) return 'dimension';
  if (/^#[0-9a-f]{3,8}$/i.test(value)) return 'color';
  return 'string';
}

function w3cColor(value: string): string {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (/^#[0-9a-f]{8}$/i.test(value)) return value;
  const rgba = value.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
  if (rgba) {
    const [r, g, b] = rgba.slice(1, 4).map((channel) => Number(channel).toString(16).padStart(2, '0'));
    const alpha = Math.round(Number(rgba[4]) * 255).toString(16).padStart(2, '0');
    return `#${r}${g}${b}${alpha}`;
  }
  return value;
}

/** Generate structurally valid W3C Design Tokens Format groups and tokens. */
export function generateW3cDesignTokens(
  colorVariables: ColorVariable[],
  layerStyles: LayerStyle[],
  fonts: Font[] = [],
): string {
  const colorNames = getUniqueTokenNames(colorVariables);
  const styleNames = getUniqueTokenNames(layerStyles);
  const fontNames = getUniqueTokenNames(fonts);
  const result: Record<string, unknown> = {
    $schema: DESIGN_TOKEN_SCHEMA,
    $description: `Ycode Design Tokens export, version ${DESIGN_TOKEN_VERSION}`,
    color: {},
    font: {},
    style: {},
  };

  const colors = result.color as Record<string, unknown>;
  for (const variable of colorVariables) {
    colors[colorNames.get(variable.id)!] = {
      $type: 'color',
      $value: w3cColor(colorVariableToCssValue(variable.value)),
      $description: variable.name,
    };
  }

  const fontsOut = result.font as Record<string, unknown>;
  for (const font of fonts) {
    fontsOut[fontNames.get(font.id)!] = {
      $type: 'fontFamily',
      $value: font.family || font.name,
      $description: font.name,
    };
  }

  const styles = result.style as Record<string, unknown>;
  for (const style of layerStyles) {
    const properties: Record<string, unknown> = {
      $description: style.name,
    };
    for (const [property, value] of flattenDesign(style.design, colorNames)) {
      properties[property] = {
        $type: w3cType(property, value),
        $value: value,
      };
    }
    styles[styleNames.get(style.id)!] = properties;
  }

  return `${JSON.stringify(result, null, 2)}\n`;
}

/** Generate one of the supported design-token export formats. */
export function generateDesignTokenExport(
  format: DesignTokenFormat,
  colorVariables: ColorVariable[],
  layerStyles: LayerStyle[],
  fonts: Font[] = [],
): string {
  if (format === 'tailwind') return generateTailwindTheme(colorVariables, layerStyles, fonts);
  if (format === 'w3c') return generateW3cDesignTokens(colorVariables, layerStyles, fonts);
  return generateCssDesignTokens(colorVariables, layerStyles, fonts);
}
