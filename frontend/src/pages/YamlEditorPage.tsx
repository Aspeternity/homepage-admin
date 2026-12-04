import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, FileCode2, Save } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import {
  Badge,
  Button,
  Callout,
  cn,
  DiffModal,
  Kbd,
  LoadingBlock,
  Select,
  StatusDot,
  useConfirm,
} from '@/ui';
import { CodeEditor, type CodeLanguage } from '@/ui/code-editor';

function languageOf(filename: string): CodeLanguage {
  if (filename.endsWith('.css')) return 'css';
  if (filename.endsWith('.js')) return 'javascript';
  if (filename.endsWith('.yaml') || filename.endsWith('.yml')) return 'yaml';
  return 'text';
}

export function YamlEditorPage() {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { filename: routeFilename } = useParams<{ filename?: string }>();
  const [searchParams] = useSearchParams();

  const initialFile = routeFilename || searchParams.get('file') || 'services.yaml';

  const [files, setFiles] = useState<any[]>([]);
  const [activeFile, setActiveFile] = useState<string>(initialFile);
  const [content, setContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [revision, setRevision] = useState('');
  const [masked, setMasked] = useState(true);
  const [reveal, setReveal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [diffModal, setDiffModal] = useState<{ open: boolean; diff: string; changed: boolean }>({
    open: false,
    diff: '',
    changed: false,
  });

  const dirty = content !== originalContent;

  // Sync if URL param changes externally
  useEffect(() => {
    const paramFile = routeFilename || searchParams.get('file');
    if (paramFile && paramFile !== activeFile) {
      setActiveFile(paramFile);
    }
  }, [routeFilename, searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadFiles = useCallback(async () => {
    try {
      const res = await apiFetch<{ files: any[] }>('/yaml');
      setFiles(res.files || []);
    } catch {}
  }, []);

  const loadFile = useCallback(
    async (filename: string, showReveal: boolean) => {
      setLoading(true);
      setLoadError('');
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
        const msg = err?.message || `读取 ${filename} 失败。`;
        setLoadError(msg);
        pushToast({ kind: 'error', message: msg });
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
    if (loading || saving) return;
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
  }, [activeFile, content, masked, loading, saving, pushToast]);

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

  const switchFile = async (name: string) => {
    if (name === activeFile) return;
    if (dirty) {
      const ok = await confirm({
        title: `放弃 ${activeFile} 的未保存修改？`,
        message: `当前文件有未保存内容，切换到 ${name} 后这些改动将会丢失。`,
        confirmText: '放弃并切换',
        danger: true,
      });
      if (!ok) return;
    }
    navigate(`/yaml/${encodeURIComponent(name)}`, { replace: true });
    setActiveFile(name);
  };

  const handleRevealSecrets = async () => {
    const ok = await confirm({
      title: '临时显示真实敏感值？',
      message: `确定明文读取 ${activeFile} 中的密码、Token 和 API Key？请确保周围环境安全。`,
      confirmText: '显示明文',
      danger: true,
    });
    if (!ok) return;
    await loadFile(activeFile, true);
  };

  const lang = languageOf(activeFile);
  const isYaml = lang === 'yaml';

  return (
    <div className="h-[calc(100vh-var(--shell-h))] p-5 sm:p-8 min-h-0 overflow-hidden">
      <div className="h-full max-w-[1800px] mx-auto bg-raised border border-line rounded-2xl shadow-card flex flex-col md:flex-row min-h-0 overflow-hidden">
      {/* Left 256px File List (Desktop) */}
      <aside className="hidden md:flex flex-col w-[256px] shrink-0 border-r border-line bg-canvas/45 min-h-0">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <span className="text-[14px] font-semibold text-dim">配置文件</span>
          <span className="font-mono text-[13px] text-faint">{files.length}</span>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="配置文件列表">
          {files.map((f) => {
            const active = f.name === activeFile;
            return (
              <button
                key={f.name}
                type="button"
                onClick={() => switchFile(f.name)}
                className={cn(
                  'w-full flex items-center gap-2.5 h-11 px-3.5 rounded-xl text-left font-mono text-[15px] cursor-pointer transition-colors',
                  active ? 'bg-accent-soft text-accent font-semibold' : 'text-dim hover:text-fg hover:bg-hover'
                )}
              >
                <FileCode2 className="size-[18px] shrink-0" />
                <span className="flex-1 truncate">{f.name}</span>
                {active && dirty && <StatusDot tone="accent" />}
              </button>
            );
          })}
        </nav>
        <div className="px-4 py-3 border-t border-line bg-sunken/40 text-[13px] text-faint flex items-center justify-between">
          <span>预览保存</span>
          <Kbd>Ctrl S</Kbd>
        </div>
      </aside>

      {/* Right Editor Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0 bg-raised">
        {/* Top Editor Bar */}
        <header className="shrink-0 px-4 sm:px-6 py-3 border-b border-line bg-raised flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mobile File Select */}
            <Select
              className="md:hidden h-10 w-44 font-mono text-[14.5px]"
              aria-label="选择配置文件"
              value={activeFile}
              onChange={(e) => switchFile(e.target.value)}
              options={files.map((f) => f.name)}
            />
            <span className="hidden md:inline-flex items-center gap-2.5 font-mono text-[16px] font-semibold text-fg">
              <FileCode2 className="size-5 text-accent" />
              {activeFile}
            </span>
            <Badge mono>{lang.toUpperCase()}</Badge>
            {dirty && (
              <Badge tone="warn" dot>
                未保存
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isYaml &&
              (reveal ? (
                <Button size="sm" variant="secondary" icon={EyeOff} onClick={() => loadFile(activeFile, false)}>
                  重新遮挡密钥
                </Button>
              ) : (
                <Button size="sm" variant="outline-danger" icon={Eye} onClick={handleRevealSecrets}>
                  临时显示明文
                </Button>
              ))}
            <Button
              size="sm"
              variant="primary"
              icon={Save}
              loading={saving}
              disabled={loading}
              onClick={handlePreviewDiff}
            >
              校验并预览
            </Button>
          </div>
        </header>

        {/* Contextual Security Callouts */}
        {(activeFile === 'custom.css' || (masked && isYaml) || (reveal && isYaml) || loadError) && (
          <div className="shrink-0 px-3 sm:px-4 py-2 space-y-2 border-b border-line bg-canvas/50">
            {loadError && (
              <Callout
                tone="bad"
                action={
                  <Button size="xs" variant="secondary" onClick={() => loadFile(activeFile, reveal)}>
                    重试
                  </Button>
                }
              >
                {loadError}
              </Callout>
            )}
            {activeFile === 'custom.css' && (
              <Callout tone="warn">
                <strong>Homepage 2.x 安全提示：</strong>启用内置认证后 <code>custom.css</code> 仍在未登录状态公开加载，请勿在 CSS 中写入敏感地址或 Token。
              </Callout>
            )}
            {masked && isYaml && (
              <Callout tone="info">
                敏感字段已自动遮挡为 <code>__HOMEPAGE_ADMIN_SECRET_xxxx__</code>，保存时自动恢复原值且保留键顺序与注释。
              </Callout>
            )}
            {reveal && isYaml && (
              <Callout tone="bad">
                当前正在明文查看敏感凭据，请勿截图或粘贴到公开位置。
              </Callout>
            )}
          </div>
        )}

        {/* Full-Height CodeMirror Editor */}
        <div className="flex-1 min-h-0 overflow-hidden">
          {loading ? (
            <div className="h-full grid place-items-center">
              <LoadingBlock label={`正在读取 ${activeFile}…`} />
            </div>
          ) : (
            <CodeEditor
              value={content}
              onChange={setContent}
              language={lang}
              height="100%"
              className="h-full"
            />
          )}
        </div>
      </div>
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
    </div>
  );
}
