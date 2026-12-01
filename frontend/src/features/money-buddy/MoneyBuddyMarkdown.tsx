import React from 'react';

interface MoneyBuddyMarkdownProps {
  content: string;
  isUser?: boolean;
}

interface InlineToken {
  type: 'text' | 'bold' | 'code';
  val: string;
}

function parseInlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', val: text.substring(lastIdx, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', val: raw.slice(2, -2) });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', val: raw.slice(1, -1) });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push({ type: 'text', val: text.substring(lastIdx) });
  }

  return tokens;
}

export const MoneyBuddyMarkdown: React.FC<MoneyBuddyMarkdownProps> = ({ content, isUser = false }) => {
  if (!content) return null;

  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let currentList: { type: 'ul' | 'ol'; items: string[] } | null = null;

  const flushList = (keyPrefix: number) => {
    if (!currentList) return;
    if (currentList.type === 'ul') {
      elements.push(
        <ul key={`ul-${keyPrefix}`} className="my-1.5 space-y-1">
          {currentList.items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className={`shrink-0 font-bold select-none ${isUser ? 'text-blue-200' : 'text-purple-600'}`}>•</span>
              <span className="flex-1">{renderInline(item, isUser)}</span>
            </li>
          ))}
        </ul>
      );
    } else {
      elements.push(
        <ol key={`ol-${keyPrefix}`} className="my-1.5 space-y-1 list-decimal list-inside">
          {currentList.items.map((item, idx) => (
            <li key={idx}>
              <span>{renderInline(item, isUser)}</span>
            </li>
          ))}
        </ol>
      );
    }
    currentList = null;
  };

  const renderInline = (text: string, isUserMsg: boolean) => {
    const tokens = parseInlineTokens(text);
    return tokens.map((t, idx) => {
      if (t.type === 'bold') {
        return (
          <strong
            key={idx}
            className={`font-bold ${isUserMsg ? 'text-white' : 'text-slate-900'}`}
          >
            {t.val}
          </strong>
        );
      }
      if (t.type === 'code') {
        return (
          <code
            key={idx}
            className={`rounded px-1.5 py-0.5 text-xs font-mono ${
              isUserMsg ? 'bg-blue-700/60 text-white' : 'bg-slate-200/70 text-slate-800'
            }`}
          >
            {t.val}
          </code>
        );
      }
      return <React.Fragment key={idx}>{t.val}</React.Fragment>;
    });
  };

  lines.forEach((line, lineIdx) => {
    const trimmed = line.trim();

    if (!trimmed) {
      flushList(lineIdx);
      return;
    }

    // Headings
    if (trimmed.startsWith('#### ')) {
      flushList(lineIdx);
      elements.push(
        <h4
          key={`h4-${lineIdx}`}
          className={`text-xs font-bold uppercase tracking-wider mt-3 mb-1.5 first:mt-0 ${
            isUser ? 'text-blue-100' : 'text-slate-700'
          }`}
        >
          {renderInline(trimmed.slice(5), isUser)}
        </h4>
      );
      return;
    }

    if (trimmed.startsWith('### ')) {
      flushList(lineIdx);
      elements.push(
        <h3
          key={`h3-${lineIdx}`}
          className={`text-sm font-extrabold mt-3 mb-1.5 first:mt-0 ${
            isUser ? 'text-white' : 'text-slate-900'
          }`}
        >
          {renderInline(trimmed.slice(4), isUser)}
        </h3>
      );
      return;
    }

    if (trimmed.startsWith('## ')) {
      flushList(lineIdx);
      elements.push(
        <h2
          key={`h2-${lineIdx}`}
          className={`text-base font-extrabold mt-3 mb-1.5 first:mt-0 ${
            isUser ? 'text-white' : 'text-slate-900'
          }`}
        >
          {renderInline(trimmed.slice(3), isUser)}
        </h2>
      );
      return;
    }

    if (trimmed.startsWith('# ')) {
      flushList(lineIdx);
      elements.push(
        <h1
          key={`h1-${lineIdx}`}
          className={`text-lg font-black mt-4 mb-2 first:mt-0 ${
            isUser ? 'text-white' : 'text-slate-900'
          }`}
        >
          {renderInline(trimmed.slice(2), isUser)}
        </h1>
      );
      return;
    }

    // Unordered list item: '• ', '- ', '* '
    if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const itemText = trimmed.slice(2).trim();
      if (!currentList || currentList.type !== 'ul') {
        flushList(lineIdx);
        currentList = { type: 'ul', items: [itemText] };
      } else {
        currentList.items.push(itemText);
      }
      return;
    }

    // Ordered list item: e.g. '1. ', '2. '
    const orderedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (orderedMatch) {
      const itemText = orderedMatch[2].trim();
      if (!currentList || currentList.type !== 'ol') {
        flushList(lineIdx);
        currentList = { type: 'ol', items: [itemText] };
      } else {
        currentList.items.push(itemText);
      }
      return;
    }

    // Normal paragraph line
    flushList(lineIdx);
    elements.push(
      <p key={`p-${lineIdx}`} className="my-1.5 leading-relaxed">
        {renderInline(trimmed, isUser)}
      </p>
    );
  });

  flushList(lines.length);

  return <div className="space-y-1">{elements}</div>;
};

