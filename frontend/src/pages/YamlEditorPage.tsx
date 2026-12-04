import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { yaml } from '@codemirror/lang-yaml';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { Eye, EyeOff, FileCode2, Save } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { DiffModal } from '@/components/DiffModal';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export function YamlEditorPage() {
  const { resolved } = useTheme();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [files, setFiles] = useState<any[]>([]);
  const [activeFile, setActiveFile] = useState<string>(searchParams.get('file') || 'services.yaml');
  const [content, setContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [revision, setRevision] = useState('');
  const [masked, setMasked] = useState(true);
  const [reveal, setReveal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revealConfirm, setRevealConfirm] = useState(false);
  const [diffModal, setDiffModal] = useState<{ open: boolean; diff: string; changed: boolean }>({
    open: false,
    diff: '',
    changed: false,
  });

  const dirty = content !== originalContent;

  const loadFiles = useCallback(async () => {
    try {
      const res = await apiFetch<{ files: any[] }>('/yaml');
      setFiles(res.files || []);
    } catch {}
  }, []);

  const loadFile = useCallback(
    async (filename: string, showReveal: boolean) => {
      setLoading(true);
      try {
        const res = await apiFetch<any>(
          `/yaml/${encodeURIComponent(filename)}?reveal=${showReveal ? 'true' : 'false'}`
        );
        setActiveFile(res.filename);
        setContent(res.content);
        setOriginalContent(res.content);
        setRevision(res.revision);
        setMasked(Boolean(res.masked));
        setReveal(showReveal);
      } catch (err: any) {
        pushToast({ kind: 'error', message: err?.message || `读取 ${filename} 失败。` });
      } finally {
        setLoading(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  useEffect(() => {
    loadFile(activeFile, false);
  }, [activeFile, loadFile]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  const handlePreviewDiff = useCallback(async () => {
    setSaving(true);
    try {
      const res = await apiFetch<any>(`/yaml/${encodeURIComponent(activeFile)}/diff`, {
        method: 'POST',
        body: { content, masked },
      });
      setDiffModal({ open: true, diff: res.diff, changed: res.changed });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || 'YAML 语法校验失败。' });
    } finally {
      setSaving(false);
    }
  }, [activeFile, content, masked, pushToast]);

  const handleCommit = async () => {
    setSaving(true);
    try {
      const res = await apiFetch<any>(`/yaml/${encodeURIComponent(activeFile)}`, {
        method: 'PUT',
        body: { revision, content, masked },
      });
      setDiffModal({ open: false, diff: '', changed: false });
      setRevision(res.revision);
      setOriginalContent(content);
      pushToast({
        kind: 'success',
        message: res.changed ? `${activeFile} 已校验并保存。` : `${activeFile} 没有实际变化。`,
        undoBackupId: res.backup_id,
        onUndoSuccess: () => loadFile(activeFile, reveal),
      });
      loadFiles();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存失败。' });
    } finally {
      setSaving(false);
    }
  };

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handlePreviewDiff();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handlePreviewDiff]);

  const switchFile = (name: string) => {
    if (name === activeFile) return;
    if (dirty && !window.confirm(`当前 ${activeFile} 有未保存修改，确定切换到 ${name}？`)) return;
    setSearchParams({ file: name }, { replace: true });
    setActiveFile(name);
  };

  const extensions = activeFile.endsWith('.css')
    ? [css()]
    : activeFile.endsWith('.js')
      ? [javascript()]
      : [yaml()];

  const isYaml = activeFile.endsWith('.yaml') || activeFile.endsWith('.yml');

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">配置文件编辑器</h1>
          <p className="text-xs text-muted mt-0.5">
            CodeMirror 语法高亮与行号 · 按 <kbd className="px-1 py-0.5 rounded bg-surface-2 border border-line text-[10px]">Ctrl+S</kbd> 校验并预览变更 · 保存前自动原子备份
          </p>
        </div>
        <div className="flex items-center gap-2">
          {dirty && <span className="badge badge-warn">未保存</span>}
          {isYaml &&
            (reveal ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => loadFile(activeFile, false)}
              >
                <EyeOff className="w-3.5 h-3.5" />
                重新遮挡敏感值
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => setRevealConfirm(true)}
              >
                <Eye className="w-3.5 h-3.5" />
                临时显示明文密钥
              </button>
            ))}
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || loading}
            onClick={handlePreviewDiff}
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? '校验中…' : '校验并保存'}
          </button>
        </div>
      </header>

      {activeFile === 'custom.css' && (
        <div className="text-xs px-3.5 py-2.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
          <strong>Homepage 2.x 安全提示：</strong>启用内置认证后 <code>custom.css</code> 仍在未登录状态公开加载（用于登录页样式），请勿在 CSS 中写入敏感地址或 Token。
        </div>
      )}

      {masked && isYaml && (
        <div className="text-xs px-3.5 py-2 rounded-lg bg-accent-soft/60 text-ink border border-accent/25">
          敏感字段已自动遮挡为 <code>__HOMEPAGE_ADMIN_SECRET_xxxx__</code>，保存时自动恢复原值且保留键顺序与注释。
        </div>
      )}

      {reveal && isYaml && (
        <div className="text-xs px-3.5 py-2 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25">
          当前正在明文查看敏感凭据（本次操作已记录审计日志），请勿截图或粘贴到公开位置。
        </div>
      )}

      {/* File tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {files.map((f) => (
          <button
            key={f.name}
            type="button"
            onClick={() => switchFile(f.name)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              activeFile === f.name
                ? 'bg-accent text-white shadow-xs'
                : 'bg-surface border border-line text-muted hover:text-ink hover:bg-surface-2'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            {f.name}
          </button>
        ))}
      </div>

      {/* CodeMirror 6 Editor */}
      <div className="card overflow-hidden border-line-strong">
        {loading ? (
          <div className="h-[520px] animate-pulse bg-surface-2" />
        ) : (
          <CodeMirror
            value={content}
            height="calc(100vh - 300px)"
            minHeight="420px"
            theme={resolved === 'dark' ? oneDark : 'light'}
            extensions={extensions}
            onChange={(val) => setContent(val)}
            basicSetup={{
              lineNumbers: true,
              foldGutter: true,
              highlightActiveLine: true,
              tabSize: 2,
            }}
          />
        )}
      </div>

      <DiffModal
        open={diffModal.open}
        title={`${activeFile} 保存前变更预览`}
        diff={diffModal.diff}
        changed={diffModal.changed}
        loading={saving}
        onConfirm={handleCommit}
        onClose={() => setDiffModal((prev) => ({ ...prev, open: false }))}
      />

      <ConfirmDialog
        open={revealConfirm}
        title="临时显示真实敏感值？"
        description={`确定明文读取 ${activeFile} 中的密码、Token 和 API Key？本次查看操作将写入审计日志。`}
        confirmLabel="显示明文"
        onConfirm={() => {
          setRevealConfirm(false);
          loadFile(activeFile, true);
        }}
        onClose={() => setRevealConfirm(false)}
      />
    </div>
  );
}
