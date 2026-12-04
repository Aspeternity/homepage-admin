import React, { useMemo } from 'react';
import { GitCompareArrows } from 'lucide-react';
import { Button, cn } from './core';
import { Modal } from './overlay';

/** Renders a unified diff string with +/- coloring and line gutter. */
export function DiffView({ diff, className, emptyText = '无实际变化。' }: { diff: string; className?: string; emptyText?: string }) {
  const { lines, added, removed } = useMemo(() => {
    const ls = (diff || '').split('\n');
    let a = 0;
    let r = 0;
    for (const l of ls) {
      if (l.startsWith('+') && !l.startsWith('+++')) a++;
      else if (l.startsWith('-') && !l.startsWith('---')) r++;
    }
    return { lines: ls, added: a, removed: r };
  }, [diff]);

  if (!diff || !diff.trim()) {
    return <div className={cn('px-4 py-10 text-center text-[13px] text-faint font-mono', className)}>{emptyText}</div>;
  }

  return (
    <div className={cn('font-mono text-[12px] leading-[1.6] bg-sunken', className)}>
      <div className="sticky top-0 z-[1] flex items-center gap-3 px-4 h-8 border-b border-line bg-raised text-[11px]">
        <span className="text-ok">+{added}</span>
        <span className="text-bad">−{removed}</span>
        <span className="text-faint">行变更</span>
      </div>
      <div className="py-1">
        {lines.map((line, idx) => {
          let cls = 'text-dim';
          let mark = ' ';
          if (line.startsWith('+++') || line.startsWith('---')) {
            cls = 'text-faint font-semibold';
          } else if (line.startsWith('+')) {
            cls = 'bg-ok/10 text-fg';
            mark = '+';
          } else if (line.startsWith('-')) {
            cls = 'bg-bad/10 text-fg';
            mark = '−';
          } else if (line.startsWith('@@')) {
            cls = 'text-info bg-info/5';
          }
          return (
            <div key={idx} className={cn('flex', cls)}>
              <span
                className={cn(
                  'w-7 shrink-0 text-center select-none',
                  mark === '+' ? 'text-ok' : mark === '−' ? 'text-bad' : 'text-faint/50'
                )}
              >
                {mark}
              </span>
              <span className="flex-1 pr-4 whitespace-pre-wrap break-all">
                {mark !== ' ' ? line.slice(1) || ' ' : line || ' '}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface DiffModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  diff: string;
  changed?: boolean;
  loading?: boolean;
  confirmLabel?: string;
  onConfirm?: () => void;
  onClose: () => void;
}

/** Preview-before-save dialog. Same contract as the legacy component, new presentation. */
export function DiffModal({
  open,
  title,
  subtitle = '敏感字段已掩码，不会展示真实 Token 或密码。',
  diff,
  changed = true,
  loading = false,
  confirmLabel = '确认保存',
  onConfirm,
  onClose,
}: DiffModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={GitCompareArrows}
      title={title}
      description={subtitle}
      flush
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {onConfirm ? '继续编辑' : '关闭'}
          </Button>
          {onConfirm && (
            <Button variant="primary" loading={loading} disabled={!changed} onClick={onConfirm}>
              {changed ? confirmLabel : '无变更'}
            </Button>
          )}
        </>
      }
    >
      <DiffView diff={diff} className="min-h-[200px]" />
    </Modal>
  );
}
