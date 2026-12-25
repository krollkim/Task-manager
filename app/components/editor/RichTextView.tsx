import React from 'react';
import type { ContentBlock, TaskContent, TextRun } from '@/types/project';
import { isSafeHref } from '@/lib/projectRules';
import { CONTENT_CLASS } from './contentStyles';
import { DEFAULT_HEADING_BASE } from './contentDom';

// Read-only ticket content (decision 9): our blocks as React elements — never innerHTML. Text goes in as
// text, links only when isSafeHref (http / https / mailto) and open in a new tab without access back.

export interface RichTextViewProps {
  content: TaskContent | null | undefined;
  /** Heading level 1 → h{base}; default 4 (h4 / h5 / h6), below the drawer's own headings */
  headingBase?: number;
  /** Shown when there is no content (nothing by default) */
  empty?: React.ReactNode;
  className?: string;
}

function RunText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, i) => (
        <React.Fragment key={i}>
          {i > 0 && <br />}
          {line}
        </React.Fragment>
      ))}
    </>
  );
}

function Run({ run }: { run: TextRun }) {
  let node: React.ReactNode = <RunText text={run.text} />;
  if (run.underline) node = <u>{node}</u>;
  if (run.italic) node = <em>{node}</em>;
  if (run.bold) node = <strong>{node}</strong>;
  if (run.href && isSafeHref(run.href)) {
    node = (
      <a href={run.href} target="_blank" rel="noopener noreferrer">
        {node}
      </a>
    );
  }
  return <>{node}</>;
}

function Runs({ runs }: { runs: readonly TextRun[] }) {
  return (
    <>
      {runs.map((run, i) => (
        <Run key={i} run={run} />
      ))}
    </>
  );
}

function Block({ block, headingBase }: { block: ContentBlock; headingBase: number }) {
  switch (block.type) {
    case 'paragraph':
      // An empty paragraph is a blank line the author left
      return block.runs.length > 0 ? (
        <p dir="auto">
          <Runs runs={block.runs} />
        </p>
      ) : (
        <p aria-hidden="true">
          <br />
        </p>
      );
    case 'heading': {
      const Tag = `h${Math.min(6, Math.max(1, headingBase + block.level - 1))}` as 'h4';
      return (
        <Tag dir="auto">
          <Runs runs={block.runs} />
        </Tag>
      );
    }
    case 'quote':
      return (
        <blockquote dir="auto">
          <Runs runs={block.runs} />
        </blockquote>
      );
    case 'bullet':
    case 'numbered': {
      const List = block.type === 'bullet' ? 'ul' : 'ol';
      return (
        <List>
          {block.items.map((item, i) => (
            <li key={i} dir="auto">
              <Runs runs={item} />
            </li>
          ))}
        </List>
      );
    }
    default:
      return null;
  }
}

export default function RichTextView({ content, headingBase = DEFAULT_HEADING_BASE, empty = null, className = '' }: RichTextViewProps) {
  const blocks = content?.blocks ?? [];
  if (blocks.length === 0) return <>{empty}</>;
  return (
    <div className={`${CONTENT_CLASS} ${className}`}>
      {blocks.map((block, i) => (
        <Block key={i} block={block} headingBase={headingBase} />
      ))}
    </div>
  );
}
