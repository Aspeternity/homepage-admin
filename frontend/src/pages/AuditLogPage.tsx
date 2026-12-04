import React, { useEffect, useMemo, useState } from 'react';
import { FileClock, RefreshCw, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { AuditEntry } from '@/types';

export function AuditLogPage() {
  const { pushToast } = useToast();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ entries: AuditEntry[] }>('/audit?limit=300');
      setEntries(res.entries || []);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '读取审计日志失败。' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) =>
      `${e.actor} ${e.action} ${e.filename} ${e.backup_id || ''}`.toLowerCase().includes(q)
    );
  }, [entries, query]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">操作审计日志</h1>
          <p className="text-xs text-muted mt-0.5">
            记录所有配置修改、备份恢复、明文敏感查看与凭据变更（来自 <code>/data/audit.jsonl</code>）
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={load} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </header>

      <div className="card p-3 flex items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            className="input pl-8 h-8 text-xs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选操作者、动作、文件名或备份 ID…"
          />
        </div>
        <span className="text-xs text-muted">共 {filtered.length} 条</span>
      </div>

      {filtered.length === 0 && !loading ? (
        <div className="card p-12 text-center border-dashed space-y-2">
          <FileClock className="w-8 h-8 text-muted mx-auto" />
          <p className="text-sm text-muted">暂无审计记录</p>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-line bg-surface-2/50 text-muted">
                <th className="py-2.5 px-3.5 font-medium">时间</th>
                <th className="py-2.5 px-3.5 font-medium">操作者</th>
                <th className="py-2.5 px-3.5 font-medium">动作</th>
                <th className="py-2.5 px-3.5 font-medium">目标文件</th>
                <th className="py-2.5 px-3.5 font-medium">关联备份</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((e, i) => (
                <tr key={i} className="hover:bg-surface-2/30">
                  <td className="py-2 px-3.5 text-muted whitespace-nowrap">
                    {new Date(e.time).toLocaleString()}
                  </td>
                  <td className="py-2 px-3.5 font-medium text-ink">{e.actor}</td>
                  <td className="py-2 px-3.5 text-ink">{e.action}</td>
                  <td className="py-2 px-3.5">
                    <code className="px-1.5 py-0.5 rounded bg-surface-2 text-muted">{e.filename}</code>
                  </td>
                  <td className="py-2 px-3.5">
                    {e.backup_id ? (
                      <code className="text-accent">{e.backup_id}</code>
                    ) : (
                      <span className="text-subtle">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
