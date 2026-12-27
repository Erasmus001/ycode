import type { Locale, Page, PageFolder, Translation } from '@/types';
import { buildLocalizedSlugPath } from '@/lib/page-utils';

export type StructuredDataPreset =
  | 'Organization'
  | 'Article'
  | 'Product'
  | 'FAQ'
  | 'FAQPage'
  | 'Breadcrumb'
  | 'BreadcrumbList'
  | 'Event'
  | 'Custom';

export interface StructuredDataConfig {
  enabled?: boolean;
  preset?: StructuredDataPreset;
  data?: Record<string, unknown> | unknown[];
}

export interface StructuredDataValidationResult {
  valid: boolean;
  errors: string[];
}

export type RawStructuredData = Record<string, unknown> | Record<string, unknown>[];
export type StructuredDataInput =
  | StructuredDataConfig
  | Record<string, unknown>
  | Array<StructuredDataConfig | Record<string, unknown>>
  | RawStructuredData
  | string
  | null
  | undefined;

export const STRUCTURED_DATA_PRESETS: StructuredDataPreset[] = [
  'Organization',
  'Article',
  'Product',
  'FAQ',
  'Breadcrumb',
  'Event',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function isStructuredDataConfig(value: unknown): value is StructuredDataConfig {
  if (!isRecord(value)) return false;
  if ('@type' in value || '@context' in value || '@graph' in value) return false;
  if (typeof value.preset === 'string') return true;
  return 'data' in value;
}

function cleanRecord(input: Record<string, unknown> | undefined): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input ?? {}).filter(([, value]) =>
      value !== undefined && value !== null && value !== ''
    )
  );
}

export function generatePreset(preset: StructuredDataPreset, fields: Record<string, unknown> = {}): Record<string, unknown> {
  const data = cleanRecord(fields);
  switch (preset) {
    case 'Organization':
      return { '@context': 'https://schema.org', '@type': 'Organization', ...data };
    case 'Article':
      return { '@context': 'https://schema.org', '@type': 'Article', ...data };
    case 'Product':
      return { '@context': 'https://schema.org', '@type': 'Product', ...data };
    case 'FAQ':
    case 'FAQPage':
      return { '@context': 'https://schema.org', '@type': 'FAQPage', ...data };
    case 'Breadcrumb':
    case 'BreadcrumbList':
      return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', ...data };
    case 'Event':
      return { '@context': 'https://schema.org', '@type': 'Event', ...data };
    default:
      return { '@context': 'https://schema.org', ...data };
  }
}

export function validateStructuredDataJson(value: unknown): StructuredDataValidationResult {
  if (!isRecord(value)) {
    return { valid: false, errors: ['Each JSON-LD item must be an object'] };
  }

  const errors: string[] = [];
  const type = value['@type'];
  const hasGraph = Array.isArray(value['@graph']);
  if (!hasGraph && (typeof type !== 'string' || !type.trim())) errors.push('@type is required');
  if (value['@context'] !== undefined && typeof value['@context'] !== 'string'
    && !isRecord(value['@context']) && !Array.isArray(value['@context'])) {
    errors.push('@context must be a string, object, or array');
  }

  if (type === 'Organization' && !hasText(value.name)) errors.push('Organization.name is required');
  if (type === 'Article' && !hasText(value.headline)) errors.push('Article.headline is required');
  if (type === 'Product' && !hasText(value.name)) errors.push('Product.name is required');
  if (type === 'FAQ' || type === 'FAQPage') {
    if (!Array.isArray(value.mainEntity) || value.mainEntity.length === 0) {
      errors.push('FAQPage.mainEntity must contain at least one question');
    } else {
      value.mainEntity.forEach((question, index) => {
        if (!isRecord(question) || question['@type'] !== 'Question' || !hasText(question.name)) {
          errors.push(`FAQPage.mainEntity[${index}] must be a Question with a name`);
          return;
        }
        const answer = question.acceptedAnswer;
        if (!isRecord(answer) || answer['@type'] !== 'Answer' || !hasText(answer.text)) {
          errors.push(`FAQPage.mainEntity[${index}].acceptedAnswer must be an Answer with text`);
        }
      });
    }
  }
  if (type === 'BreadcrumbList') {
    if (!Array.isArray(value.itemListElement) || value.itemListElement.length === 0) {
      errors.push('BreadcrumbList.itemListElement must contain at least one item');
    } else {
      const itemListElement = value.itemListElement as unknown[];
      itemListElement.forEach((item, index) => {
        if (!isRecord(item) || item['@type'] !== 'ListItem') {
          errors.push(`BreadcrumbList.itemListElement[${index}] must be a ListItem`);
          return;
        }
        if (item.position !== index + 1) {
          errors.push(`BreadcrumbList.itemListElement[${index}].position must be ${index + 1}`);
        }
        if (!hasText(item.name)) {
          errors.push(`BreadcrumbList.itemListElement[${index}].name is required`);
        }
        if (index < itemListElement.length - 1 && !hasBreadcrumbItem(item.item)) {
          errors.push(`BreadcrumbList.itemListElement[${index}].item is required`);
        }
      });
    }
  }
  if (type === 'Event') {
    if (!hasText(value.name)) errors.push('Event.name is required');
    const startDate = value.startDate;
    if (!hasText(startDate) || Number.isNaN(Date.parse(startDate))) {
      errors.push('Event.startDate must be a valid date');
    }
    if (!hasEventLocation(value.location)) errors.push('Event.location is required');
  }
  return { valid: errors.length === 0, errors };
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasBreadcrumbItem(value: unknown): boolean {
  if (hasText(value)) return true;
  return isRecord(value) && (hasText(value['@id']) || hasText(value.url));
}

function hasEventLocation(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const address = value.address;
  return hasText(value.name) && (
    hasText(address)
    || (isRecord(address) && (hasText(address.streetAddress) || hasText(address.addressLocality)))
  );
}

export function validateStructuredDataConfig(config: StructuredDataConfig): StructuredDataValidationResult {
  if (config.enabled === false) return { valid: true, errors: [] };
  if (config.preset && config.preset !== 'Custom') {
    return validateStructuredDataJson(generatePreset(config.preset, isRecord(config.data) ? config.data : {}));
  }
  if (config.data !== undefined) return validateStructuredData(config.data);
  return { valid: false, errors: ['Structured data configuration is empty'] };
}

export function validateStructuredData(value: unknown): StructuredDataValidationResult {
  if (typeof value === 'string') {
    try {
      return validateStructuredData(JSON.parse(value));
    } catch (error) {
      return { valid: false, errors: [`Invalid JSON: ${error instanceof Error ? error.message : 'parse error'}`] };
    }
  }

  if (Array.isArray(value)) {
    if (value.some(isStructuredDataConfig)) {
      const errors = value.flatMap((item) =>
        isStructuredDataConfig(item)
          ? validateStructuredDataConfig(item).errors
          : validateStructuredDataJson(item).errors
      );
      return { valid: errors.length === 0, errors };
    }
    const errors = value.flatMap((item) => validateStructuredDataJson(item).errors);
    return { valid: errors.length === 0, errors };
  }

  if (isStructuredDataConfig(value)) return validateStructuredDataConfig(value);
  return validateStructuredDataJson(value);
}

export function hasBreadcrumbStructuredData(input: StructuredDataInput): boolean {
  for (const config of normalizeStructuredDataConfigs(input)) {
    if (config.preset === 'Breadcrumb' || config.preset === 'BreadcrumbList') return true;
    const data = config.data;
    if (isRecord(data) && data['@type'] === 'BreadcrumbList') return true;
    if (Array.isArray(data) && data.some((item) => isRecord(item) && item['@type'] === 'BreadcrumbList')) {
      return true;
    }
  }
  return false;
}

export function withAutomaticPageBreadcrumb(
  input: StructuredDataInput,
  page: Page,
  folders: PageFolder[],
  baseUrl: string | null | undefined,
  dynamicSlug?: string | null,
  locale?: Locale | null,
  translations?: Record<string, Translation>,
): StructuredDataInput {
  if (!baseUrl || page.error_page !== null || hasBreadcrumbStructuredData(input)) return input;
  const breadcrumb = generatePageBreadcrumb(page, folders, baseUrl, dynamicSlug, locale, translations);
  if (!breadcrumb) return input;
  return [...normalizeStructuredDataConfigs(input), { data: breadcrumb }];
}

export function normalizeStructuredDataConfigs(input: StructuredDataInput): StructuredDataConfig[] {
  if (!input) return [];
  if (typeof input === 'string') {
    try {
      return normalizeStructuredDataConfigs(JSON.parse(input) as StructuredDataInput);
    } catch {
      return [];
    }
  }
  if (Array.isArray(input)) {
    if (!input.some(isStructuredDataConfig)) return [{ data: input }];
    return input.map((item) => isStructuredDataConfig(item) ? item : { data: item });
  }
  if (isStructuredDataConfig(input)) return [input];
  return [{ data: input }];
}

export function stringifyStructuredDataConfig(config: StructuredDataConfig): string {
  const data = config.preset && config.preset !== 'Custom'
    ? generatePreset(config.preset, isRecord(config.data) ? config.data : {})
    : config.data;
  return data === undefined ? '' : JSON.stringify(data, null, 2);
}

export function buildStructuredDataScripts(input: StructuredDataInput): string {
  const scripts: string[] = [];
  for (const config of normalizeStructuredDataConfigs(input)) {
    if (config.enabled === false) continue;
    const raw = stringifyStructuredDataConfig(config);
    if (!raw.trim()) continue;
    scripts.push(`<script type="application/ld+json">\n${raw.trim().replace(/</g, '\\u003c')}\n</script>`);
  }
  return scripts.join('\n');
}

function getFolderAncestors(folderId: string | null, folders: PageFolder[]): PageFolder[] {
  const ancestors: PageFolder[] = [];
  let currentId = folderId;
  const visited = new Set<string>();
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const folder = folders.find((candidate) => candidate.id === currentId);
    if (!folder) break;
    ancestors.unshift(folder);
    currentId = folder.page_folder_id;
  }
  return ancestors;
}

export function generatePageBreadcrumb(
  page: Page,
  folders: PageFolder[],
  baseUrl: string,
  dynamicSlug?: string | null,
  locale?: Locale | null,
  translations?: Record<string, Translation>,
): Record<string, unknown> | null {
  if (!baseUrl) return null;
  const ancestors = getFolderAncestors(page.page_folder_id, folders);
  const items: Record<string, unknown>[] = [{
    '@type': 'ListItem',
    position: 1,
    name: 'Home',
    item: `${baseUrl.replace(/\/+$/, '')}${buildLocalizedSlugPath(null, folders, 'page', locale, translations)}`,
  }];

  for (const folder of ancestors) {
    items.push({
      '@type': 'ListItem',
      position: items.length + 1,
      name: folder.name,
      item: `${baseUrl.replace(/\/+$/, '')}${buildLocalizedSlugPath(folder, folders, 'folder', locale, translations)}`,
    });
  }

  if (!page.is_index && (!page.is_dynamic || dynamicSlug)) {
    const pagePath = buildLocalizedSlugPath(page, folders, 'page', locale, translations, '{slug}')
      .replace(/\{slug\}/g, dynamicSlug ?? '{slug}');
    items.push({
      '@type': 'ListItem',
      position: items.length + 1,
      name: page.name,
      item: `${baseUrl.replace(/\/+$/, '')}${pagePath}`,
    });
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

export function getStructuredDataSearchPreview(input: StructuredDataInput): { title: string; description: string } | null {
  const config = normalizeStructuredDataConfigs(input).find((item) => item.enabled !== false);
  if (!config) return null;
  let data: Record<string, unknown> | null = null;
  if (config.preset && config.preset !== 'Custom') {
    data = generatePreset(config.preset, isRecord(config.data) ? config.data : {});
  } else if (isRecord(config.data)) {
    data = config.data;
  } else if (Array.isArray(config.data) && isRecord(config.data[0])) {
    data = config.data[0];
  }
  if (!data) return null;
  const title = data.name ?? data.headline ?? data.title;
  if (typeof title !== 'string' || !title.trim()) return null;
  const description = data.description ?? data.abstract;
  return {
    title,
    description: typeof description === 'string' ? description : '',
  };
}
