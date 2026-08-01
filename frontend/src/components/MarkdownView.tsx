import { TypographyStylesProvider } from '@mantine/core';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';

/** Sanitized, GitHub-flavored Markdown render with Mantine typography styles. */
export function MarkdownView({ children }: { children: string }) {
  return (
    <TypographyStylesProvider>
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
        {children}
      </Markdown>
    </TypographyStylesProvider>
  );
}
