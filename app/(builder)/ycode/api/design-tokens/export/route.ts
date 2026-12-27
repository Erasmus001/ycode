import { NextRequest, NextResponse } from 'next/server';
import postcss from 'postcss';

import {
  DESIGN_TOKEN_SCHEMA,
  generateDesignTokenExport,
  type DesignTokenFormat,
} from '@/lib/design-token-export';
import { getAllColorVariables } from '@/lib/repositories/colorVariableRepository';
import { getAllFonts } from '@/lib/repositories/fontRepository';
import { getAllStyles } from '@/lib/repositories/layerStyleRepository';
import { compileTailwindCss, compileTailwindThemeCss } from '@/lib/server/tailwind-compiler';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Downloads a generated design-token attachment.
 *
 * This route intentionally returns a raw attachment rather than ApiResponse<T>.
 * ApiResponse<T> describes JSON success envelopes and cannot represent arbitrary
 * CSS/JSON file bodies plus Content-Disposition headers.
 */
export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get('format') || 'css';
  if (format !== 'css' && format !== 'tailwind' && format !== 'w3c') {
    return NextResponse.json({ error: 'format must be css, tailwind, or w3c' }, { status: 400 });
  }

  try {
    const [colorVariables, layerStyles, fonts] = await Promise.all([
      getAllColorVariables(),
      getAllStyles(false),
      getAllFonts(),
    ]);
    const content = generateDesignTokenExport(format as DesignTokenFormat, colorVariables, layerStyles, fonts);
    let validatedContent = content;

    if (format === 'css') {
      postcss.parse(content);
      const candidates = layerStyles.flatMap((style) =>
        style.classes ? style.classes.trim().split(/\s+/).filter(Boolean) : [],
      );
      const compiled = await compileTailwindCss(candidates);
      validatedContent = compiled === '/* No classes to generate */'
        ? content
        : `${content}\n${compiled}`;
      postcss.parse(validatedContent);
    } else if (format === 'tailwind') {
      const candidates = layerStyles.flatMap((style) =>
        style.classes ? style.classes.trim().split(/\s+/).filter(Boolean) : [],
      );
      await compileTailwindThemeCss(content, candidates);
    } else {
      const parsed = JSON.parse(content) as Record<string, unknown>;
      if (parsed.$schema !== DESIGN_TOKEN_SCHEMA || typeof parsed.$description !== 'string') {
        throw new Error('Invalid W3C design token schema marker');
      }
      for (const groupName of ['color', 'font', 'style']) {
        if (!parsed[groupName] || typeof parsed[groupName] !== 'object' || Array.isArray(parsed[groupName])) {
          throw new Error(`Invalid W3C design token group: ${groupName}`);
        }
      }
    }

    const names = { css: 'css-custom-properties.css', tailwind: 'tailwind-theme.css', w3c: 'design-tokens.json' };
    const types = { css: 'text/css', tailwind: 'text/css', w3c: 'application/json' };

    return new Response(validatedContent, {
      headers: {
        'Content-Type': `${types[format]}; charset=utf-8`,
        'Content-Disposition': `attachment; filename="${names[format]}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[GET /ycode/api/design-tokens/export] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to export design tokens' },
      { status: 500 },
    );
  }
}
