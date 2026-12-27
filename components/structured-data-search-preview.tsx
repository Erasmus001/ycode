'use client';

import { getStructuredDataSearchPreview, type StructuredDataInput } from '@/lib/structured-data';

export default function StructuredDataSearchPreview({ value }: { value: string }) {
  const preview = getStructuredDataSearchPreview(value as StructuredDataInput);
  if (!preview) return null;

  return (
    <div className="rounded-md border bg-background p-3" aria-label="Search result preview">
      <div className="text-xs text-muted-foreground">Search result preview</div>
      <div className="mt-2 max-w-xl text-sm text-[#1a0dab]">{preview.title}</div>
      <div className="text-xs text-[#006621]">example.com</div>
      {preview.description && (
        <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{preview.description}</div>
      )}
    </div>
  );
}
