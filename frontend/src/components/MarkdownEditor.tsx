import { Box, SegmentedControl, Stack, Text, Textarea } from '@mantine/core';
import { useState } from 'react';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';

interface Props {
  label?: string;
  value: string;
  onChange: (value: string) => void;
}

/** Raw-Markdown textarea with a sanitized preview toggle (ADR-0004). */
export function MarkdownEditor({ label, value, onChange }: Props) {
  const [mode, setMode] = useState<'write' | 'preview'>('write');

  return (
    <Stack gap="xs">
      {label && <Text size="sm" fw={500}>{label}</Text>}
      <SegmentedControl
        size="xs"
        value={mode}
        onChange={(v) => setMode(v as 'write' | 'preview')}
        data={[
          { label: 'Write', value: 'write' },
          { label: 'Preview', value: 'preview' },
        ]}
      />
      {mode === 'write' ? (
        <Textarea
          value={value}
          onChange={(e) => onChange(e.currentTarget.value)}
          autosize
          minRows={4}
          maxRows={14}
          placeholder="Markdown supported"
        />
      ) : (
        <Box
          p="sm"
          style={{
            border: '1px solid var(--mantine-color-default-border)',
            borderRadius: 'var(--mantine-radius-default)',
            minHeight: 100,
          }}
        >
          {value.trim() ? (
            <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
              {value}
            </Markdown>
          ) : (
            <Text c="dimmed" size="sm">
              Nothing to preview
            </Text>
          )}
        </Box>
      )}
    </Stack>
  );
}
