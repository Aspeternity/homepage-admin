import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';

export function SchemaSyncPage() {
  const { pushToast } = useToast();
  const [state, setState] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [importText, setImportText] = useState('');
  const [schedule, setSchedule] = useState({
    auto_sync: true,
    mode: 'interval',
    interval_hours: 24,
    daily_time: '03:00',
    timezone: 'UTC',
  });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/widgets/schema');
      setState(res);
      if (res.status) {
        setSchedule({
          auto_sync: Boolean(res.status.auto_sync),
          mode: res.status.sync_mode || 'interval',
          interval_hours: Number(res.status.sync_interval_hours || 24),
          daily_time: res.status.sync_time || '03:00',
          timezone: res.status.sync_timezone || 'UTC',
        });
      }
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '读取 Schema 状态失败。' });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  // Poll while sync job is running
  useEffect(() => {
    if (!state?.job?.running) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await apiFetch<any>('/widgets/schema');
        setState(res);
        if (!res.job?.running) {
          pushToast({
            kind: res.job?.error ? 'error' : 'success',
            message: res.job?.error || res.job?.message || 'Widget Schema 同步已完成。',
          });
        }
      } catch {}
    }, 800);
    return () => window.clearInterval(timer);
  }, [state?.job?.running, pushToast]);

  const startSync = async () => {
    try {
      const res = await apiFetch<any>('/widgets/schema/sync', { method: 'POST' });
      setState((prev: any) => ({ ...prev, job: res.job }));
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '启动同步失败。' });
    }
  };

  const saveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/widgets/schema/schedule', { method: 'POST', body: schedule });
      pushToast({ kind: 'success', message: '自动同步计划已保存。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存计划失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/widgets/schema/import', { method: 'POST', body: { raw_json: importText } });
      setImportText('');
      pushToast({ kind: 'success', message: '离线 Widget Schema JSON 导入成功。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '导入失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      await apiFetch('/widgets/schema/reset', { method: 'POST' });
      pushToast({ kind: 'success', message: '已重置为镜像内置稳定版 Schema。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '重置失败。' });
    } finally {
      setBusy(false);
    }
  };

  if (loading || !state) return <div className="h-48 card animate-pulse bg-surface-2" />;

  const st = state.status || {};
  const job = state.job || {};

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Widget Schema 同步</h1>
          <p className="text-xs text-muted mt-0.5">
            从 Homepage 官方仓库自动解析 Service Widget 字段，支持后台定时同步与离线导入
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={handleReset}>
            <RotateCcw className="w-3.5 h-3.5" />
            恢复内置快照
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={job.running}
            onClick={startSync}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${job.running ? 'animate-spin' : ''}`} />
            {job.running ? `同步中 ${job.percent || 0}%` : '立即在线同步'}
          </button>
        </div>
      </header>

      {job.running && (
        <div className="card p-4 space-y-2 border-accent/40">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink">{job.message || '正在同步…'}</span>
            <span className="text-muted">{job.percent || 0}%</span>
          </div>
          <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
            <div
              className="h-full bg-accent transition-all duration-300"
              style={{ width: `${Math.max(4, job.percent || 0)}%` }}
            />
          </div>
        </div>
      )}

      {st.last_error && (
        <div className="text-xs px-3.5 py-2.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
          最近一次同步异常：{st.last_error}（系统已启用指数退避重试，内置缓存仍可正常使用）
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['收录组件', `${st.widget_count || 0} 个`],
          ['自动解析字段', `${st.generated_field_count || 0} 个`],
          ['当前来源 / Ref', `${st.source || 'bundled'} · ${st.ref || '-'}`],
          ['同步计划', st.sync_schedule_label || '已关闭'],
        ].map(([label, val]) => (
          <div key={label} className="card p-3.5">
            <div className="text-xs text-muted">{label}</div>
            <div className="text-base font-semibold text-ink mt-1 truncate">{val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={saveSchedule} className="card p-4 space-y-3.5">
          <h2 className="text-sm font-semibold text-ink">自动同步计划</h2>
          <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              className="accent-accent w-4 h-4"
              checked={schedule.auto_sync}
              onChange={(e) => setSchedule({ ...schedule, auto_sync: e.target.checked })}
            />
            启用后台自动同步
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">模式</span>
              <select
                className="select"
                value={schedule.mode}
                onChange={(e) => setSchedule({ ...schedule, mode: e.target.value })}
              >
                <option value="interval">固定间隔（小时）</option>
                <option value="daily">每天固定时间</option>
              </select>
            </label>
            {schedule.mode === 'interval' ? (
              <label className="block space-y-1">
                <span className="text-xs text-muted">间隔小时（1–720）</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={720}
                  value={schedule.interval_hours}
                  onChange={(e) => setSchedule({ ...schedule, interval_hours: Number(e.target.value) })}
                />
              </label>
            ) : (
              <>
                <label className="block space-y-1">
                  <span className="text-xs text-muted">每天时间 (HH:MM)</span>
                  <input
                    className="input"
                    value={schedule.daily_time}
                    onChange={(e) => setSchedule({ ...schedule, daily_time: e.target.value })}
                    placeholder="03:00"
                  />
                </label>
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-xs text-muted">IANA 时区</span>
                  <input
                    className="input"
                    value={schedule.timezone}
                    onChange={(e) => setSchedule({ ...schedule, timezone: e.target.value })}
                    placeholder="Asia/Shanghai"
                  />
                </label>
              </>
            )}
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              保存计划
            </button>
          </div>
        </form>

        <form onSubmit={handleImport} className="card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-ink">离线导入 Schema JSON</h2>
          <p className="text-xs text-muted">
            无法访问 GitHub 时，可粘贴离线生成的 <code>widget-schema-cache.json</code> 内容。
          </p>
          <textarea
            className="textarea font-mono text-xs"
            rows={6}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"widgets": {...}}'
            spellCheck={false}
          />
          <div className="flex justify-end">
            <button type="submit" className="btn btn-secondary" disabled={busy || !importText.trim()}>
              <Upload className="w-3.5 h-3.5" />
              校验并导入
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
