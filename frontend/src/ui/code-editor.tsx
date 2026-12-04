import React, { useMemo } from 'react';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { yaml } from '@codemirror/lang-yaml';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { cn } from './core';

/**
 * Theme driven entirely by CSS variables, so it follows light/dark automatically.
 */
const graphiteTheme = EditorView.theme({
  '&': {
    color: 'var(--c-fg)',
    backgroundColor: 'var(--c-raised)',
    fontSize: '15px',
    height: '100%',
  },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.7' },
  '.cm-content': { caretColor: 'var(--c-accent)', padding: '14px 0' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--c-accent)', borderLeftWidth: '2px' },
  '&.cm-focused': { outline: 'none' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: 'color-mix(in srgb, var(--c-accent) 22%, transparent) !important',
  },
  '.cm-activeLine': { backgroundColor: 'var(--c-hover)' },
  '.cm-gutters': {
    backgroundColor: 'var(--c-sunken)',
    color: 'var(--c-faint)',
    border: 'none',
    borderRight: '1px solid var(--c-line)',
  },
  '.cm-activeLineGutter': { backgroundColor: 'var(--c-hover)', color: 'var(--c-fg)' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 14px' },
  '.cm-foldPlaceholder': { backgroundColor: 'var(--c-sunken)', border: '1px solid var(--c-line)', color: 'var(--c-dim)' },
  '.cm-matchingBracket': { backgroundColor: 'color-mix(in srgb, var(--c-accent) 18%, transparent)', outline: 'none' },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb, var(--c-warn) 30%, transparent)' },
  '.cm-panels': { backgroundColor: 'var(--c-sunken)', color: 'var(--c-fg)', borderColor: 'var(--c-line)' },
  '.cm-tooltip': { backgroundColor: 'var(--c-raised)', border: '1px solid var(--c-line-2)', color: 'var(--c-fg)' },
});

const graphiteHighlight = HighlightStyle.define([
  { tag: [t.propertyName, t.definition(t.propertyName), t.attributeName], color: 'var(--c-accent)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--c-ok)' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--c-info)' },
  { tag: [t.keyword, t.operator, t.modifier], color: 'var(--c-warn)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--c-faint)', fontStyle: 'italic' },
  { tag: [t.typeName, t.className, t.tagName], color: 'var(--c-info)' },
  { tag: [t.variableName, t.labelName], color: 'var(--c-fg)' },
  { tag: [t.punctuation, t.separator, t.bracket], color: 'var(--c-dim)' },
  { tag: t.invalid, color: 'var(--c-bad)' },
]);

export type CodeLanguage = 'yaml' | 'css' | 'javascript' | 'text';

export function CodeEditor({
  value,
  onChange,
  language = 'yaml',
  height = '100%',
  minHeight,
  readOnly,
  className,
  placeholder,
  onKeyDown,
}: {
  value: string;
  onChange?: (v: string) => void;
  language?: CodeLanguage;
  height?: string;
  minHeight?: string;
  readOnly?: boolean;
  className?: string;
  placeholder?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
}) {
  const extensions = useMemo(() => {
    const lang = language === 'yaml' ? [yaml()] : language === 'css' ? [css()] : language === 'javascript' ? [javascript()] : [];
    return [...lang, graphiteTheme, syntaxHighlighting(graphiteHighlight), EditorView.lineWrapping];
  }, [language]);

  return (
    <div className={cn('min-h-0 overflow-hidden', className)} onKeyDown={onKeyDown}>
      <CodeMirror
        value={value}
        onChange={onChange}
        extensions={extensions}
        theme="none"
        height={height}
        minHeight={minHeight}
        readOnly={readOnly}
        editable={!readOnly}
        placeholder={placeholder}
        basicSetup={{ highlightActiveLine: true, foldGutter: true, autocompletion: false }}
        style={{ height }}
      />
    </div>
  );
}
