'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldLegend,
} from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useColorVariablesStore } from '@/stores/useColorVariablesStore';
import { useFontsStore } from '@/stores/useFontsStore';
import { useLayerStylesStore } from '@/stores/useLayerStylesStore';

type DesignTokenFormat = 'css' | 'tailwind' | 'w3c';

/** Builder settings panel for downloading project design-token attachments. */
export default function DesignTokenExportSettings() {
  const [exportFormat, setExportFormat] = useState<DesignTokenFormat>('css');
  const [isExporting, setIsExporting] = useState(false);
  const colorVariables = useColorVariablesStore((state) => state.colorVariables);
  const layerStyles = useLayerStylesStore((state) => state.styles);
  const fonts = useFontsStore((state) => state.fonts);

  const handleDownloadDesignTokens = useCallback(async () => {
    setIsExporting(true);
    try {
      const response = await fetch(`/ycode/api/design-tokens/export?format=${exportFormat}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || 'Failed to export design tokens');
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition');
      const filenameMatch = disposition?.match(/filename="([^"]+)"/);
      const filename = filenameMatch?.[1]
        || `design-tokens.${exportFormat === 'w3c' ? 'json' : 'css'}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('Design tokens exported');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to export design tokens');
    } finally {
      setIsExporting(false);
    }
  }, [exportFormat]);

  return (
    <div className="grid grid-cols-3 gap-10 bg-secondary/20 p-8 rounded-lg">
      <div>
        <FieldLegend>Design tokens</FieldLegend>
        <FieldDescription>
          Export existing color variables, fonts, and layer styles as read-only theme files.
        </FieldDescription>
      </div>

      <div className="col-span-2 space-y-5">
        <Field>
          <FieldLabel>Export format</FieldLabel>
          <Select
            value={exportFormat}
            onValueChange={(value) => setExportFormat(value as DesignTokenFormat)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="css">CSS custom properties</SelectItem>
              <SelectItem value="tailwind">Tailwind theme</SelectItem>
              <SelectItem value="w3c">W3C Design Tokens JSON</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <div className="flex items-center justify-between rounded-lg border p-4">
          <div className="text-sm">
            <div className="font-medium">{colorVariables.length} color variables</div>
            <div className="text-muted-foreground">{layerStyles.length} layer styles</div>
            <div className="text-muted-foreground">{fonts.length} project fonts</div>
          </div>
          <Button
            size="sm"
            onClick={handleDownloadDesignTokens}
            disabled={isExporting}
          >
            {isExporting ? (
              <>
                <Spinner />
                Exporting...
              </>
            ) : 'Download'}
          </Button>
        </div>
      </div>
    </div>
  );
}
