import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildStructuredDataScripts,
  generatePageBreadcrumb,
  generatePreset,
  getStructuredDataSearchPreview,
  validateStructuredData,
  withAutomaticPageBreadcrumb,
} from './structured-data';
import { resolveCustomCodePlaceholders } from './resolve-cms-variables';
import type { GlobalVariable, Page, PageFolder } from '@/types';

test('generates the supported JSON-LD presets', () => {
  assert.equal(generatePreset('Organization', { name: 'Acme', url: 'https://example.com' })['@type'], 'Organization');
  assert.equal(generatePreset('Article', { headline: 'Hello' })['@type'], 'Article');
  assert.equal(generatePreset('Product', { name: 'Chair' })['@type'], 'Product');
  assert.equal(generatePreset('FAQ', { mainEntity: [] })['@type'], 'FAQPage');
  assert.equal(generatePreset('Breadcrumb', { itemListElement: [] })['@type'], 'BreadcrumbList');
  assert.equal(generatePreset('Event', { name: 'Launch' })['@type'], 'Event');
});

test('validates required JSON-LD fields and malformed JSON', () => {
  assert.equal(validateStructuredData(generatePreset('Organization')).valid, false);
  assert.equal(validateStructuredData(generatePreset('Organization', { name: 'Acme' })).valid, true);
  assert.equal(validateStructuredData('{bad json').valid, false);
  assert.equal(validateStructuredData({ '@context': 'https://schema.org', '@type': 'Thing' }).valid, true);
  assert.equal(validateStructuredData([
    { '@type': 'Product', name: 'Chair' },
    { '@type': 'Article', headline: 'News' },
  ]).valid, true);
  assert.equal(validateStructuredData({ '@type': 'Product', name: 'Chair' }).valid, true);
});

test('validates required Article, Event, FAQ, and Breadcrumb fields', () => {
  assert.equal(validateStructuredData({ '@type': 'Article', headline: '   ' }).valid, false);
  assert.equal(validateStructuredData({
    '@type': 'Event',
    name: 'Conference',
    startDate: '2026-10-03',
    location: { '@type': 'Place', name: 'Hall', address: { streetAddress: '1 Main St' } },
  }).valid, true);
  assert.equal(validateStructuredData({
    '@type': 'Event',
    name: 'Conference',
    startDate: 'not a date',
    location: 'Hall',
  }).valid, false);
  assert.equal(validateStructuredData({
    '@type': 'FAQPage',
    mainEntity: [{
      '@type': 'Question',
      name: 'When?',
      acceptedAnswer: { '@type': 'Answer', text: 'Tomorrow.' },
    }],
  }).valid, true);
  assert.equal(validateStructuredData({
    '@type': 'FAQPage',
    mainEntity: [{ '@type': 'Question', name: 'When?' }],
  }).valid, false);
  assert.equal(validateStructuredData({
    '@type': 'BreadcrumbList',
    itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home' }],
  }).valid, true);
  assert.equal(validateStructuredData({
    '@type': 'BreadcrumbList',
    itemListElement: [{ '@type': 'ListItem', position: 2, name: '' }],
  }).valid, false);
});

test('builds application/ld+json scripts for enabled configs', () => {
  const html = buildStructuredDataScripts([
    { preset: 'Organization', data: { name: '{{Globals.Name}}', url: 'https://example.com' } },
    { enabled: false, preset: 'Article', data: { headline: 'Hidden' } },
  ]);
  assert.match(html, /<script type="application\/ld\+json">/);
  assert.match(html, /"@type": "Organization"/);
  assert.match(html, /\{\{Globals\.Name\}\}/);
  assert.doesNotMatch(html, /Hidden/);
});

test('escapes script-closing markup in generated and raw JSON-LD', async () => {
  const attack = '"quoted" \\ path\n</script><script>alert(1)</script>';
  const generated = buildStructuredDataScripts({
    '@context': 'https://schema.org',
    '@type': 'Thing',
    name: attack,
  });
  assert.doesNotMatch(generated, /<\/script><script>alert/);
  assert.equal((generated.match(/<script type="application\/ld\+json">/g) || []).length, 1);
  assert.match(generated, /\\u003c\/script>/);
  const generatedBody = generated.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  assert.equal(JSON.parse(generatedBody!.replace(/\\u003c/g, '<')).name, attack);

  const global = {
    name: 'Name',
    type: 'text',
    value: attack,
  } as GlobalVariable;
  const afterCmsResolution = await resolveCustomCodePlaceholders(
    '<script type="application/ld+json">{"name":"{{Globals.Name}}"}</script>',
    null,
    [],
    true,
    { globals: [global], escapeJsonLdValues: true }
  );
  assert.doesNotMatch(afterCmsResolution, /<\/script><script>alert/);
  assert.match(afterCmsResolution, /\\u003c\/script>/);
  const resolvedBody = afterCmsResolution.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  assert.equal(JSON.parse(resolvedBody!.replace(/\\u003c/g, '<')).name, attack);

  const unquotedValue = await resolveCustomCodePlaceholders(
    '<script type="application/ld+json">{"name":{{Globals.Name}}}</script>',
    null,
    [],
    true,
    { globals: [{ ...global, value: 'A "quoted"\\name\n' }], escapeJsonLdValues: true }
  );
  const unquotedBody = unquotedValue.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  assert.equal(JSON.parse(unquotedBody!).name, 'A "quoted"\\name\n');
});

test('emits raw JSON-LD objects and arrays and previews search snippets', () => {
  const rawObject = { '@type': 'Product', name: 'Oak chair', description: 'Solid wood seating' };
  const rawArray = [rawObject, { '@type': 'Article', headline: 'A story' }];
  const objectScript = buildStructuredDataScripts(rawObject);
  const arrayScript = buildStructuredDataScripts(rawArray);
  assert.deepEqual(
    JSON.parse(objectScript.match(/<script[^>]*>([\s\S]*?)<\/script>/)![1]),
    rawObject
  );
  assert.deepEqual(
    JSON.parse(arrayScript.match(/<script[^>]*>([\s\S]*?)<\/script>/)![1]),
    rawArray
  );
  assert.deepEqual(getStructuredDataSearchPreview(JSON.stringify(rawObject)), {
    title: 'Oak chair',
    description: 'Solid wood seating',
  });
});

test('supports mixed arrays of preset configs and raw JSON-LD objects', () => {
  const mixed = [
    { preset: 'Article' as const, data: { headline: 'A story' } },
    { '@type': 'Product', name: 'Oak chair' },
  ];
  const validation = validateStructuredData(mixed);
  assert.equal(validation.valid, true);

  const scripts = buildStructuredDataScripts(mixed);
  const bodies = [...scripts.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0]['@type'], 'Article');
  assert.equal(bodies[1]['@type'], 'Product');

  assert.equal(validateStructuredData([
    { preset: 'Article', data: { headline: 'Valid' } },
    { '@type': 'Product', name: '' },
  ]).valid, false);
});

test('generates breadcrumb JSON-LD from folders and the current page', () => {
  const folders = [
    { id: 'folder-a', name: 'Products', slug: 'products', page_folder_id: null },
    { id: 'folder-b', name: 'Furniture', slug: 'furniture', page_folder_id: 'folder-a' },
  ] as PageFolder[];
  const page = {
    id: 'page-1',
    name: 'Chairs',
    slug: 'chairs',
    page_folder_id: 'folder-b',
    is_index: false,
    is_dynamic: false,
    error_page: null,
    settings: {},
  } as Page;
  const breadcrumb = generatePageBreadcrumb(page, folders, 'https://example.com');
  assert.deepEqual((breadcrumb?.itemListElement as Array<Record<string, unknown>>).map((item) => item.item), [
    'https://example.com/',
    'https://example.com/products',
    'https://example.com/products/furniture',
    'https://example.com/products/furniture/chairs',
  ]);
  const dynamicPage = {
    ...page,
    slug: '*',
    is_dynamic: true,
    settings: { cms: { collection_id: 'collection-1', slug_field_id: 'slug-field' } },
  } as Page;
  const dynamicBreadcrumb = generatePageBreadcrumb(dynamicPage, folders, 'https://example.com', 'oak-chair');
  assert.equal(
    (dynamicBreadcrumb?.itemListElement as Array<Record<string, unknown>>).at(-1)?.item,
    'https://example.com/products/furniture/oak-chair'
  );
  assert.equal(generatePageBreadcrumb(page, folders, '') , null);
  const automaticallyAdded = withAutomaticPageBreadcrumb(undefined, page, folders, 'https://example.com');
  const generatedScripts = buildStructuredDataScripts(automaticallyAdded);
  const generatedData = JSON.parse(generatedScripts.match(/<script[^>]*>([\s\S]*?)<\/script>/)![1]);
  assert.equal(generatedData['@type'], 'BreadcrumbList');
  assert.equal(generatedData.itemListElement.length, 4);
  const existingBreadcrumb = {
    preset: 'Breadcrumb' as const,
    data: { itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Existing' }] },
  };
  const preserved = withAutomaticPageBreadcrumb(
    existingBreadcrumb,
    page,
    folders,
    'https://example.com'
  );
  assert.equal(preserved, existingBreadcrumb);
});
