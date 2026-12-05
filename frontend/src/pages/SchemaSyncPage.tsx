import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Database, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import {
  Button,
  Callout,
  Field,
  Input,
  LoadingBlock,
  Page,
  PageHeader,
  Panel,
  Select,
  Stat,
  Switch,
  Textarea,
  useConfirm,
} from '@/ui';

function formatChinaTime(iso?: string | null): string {
  const raw = (iso || '').trim();
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
}

export function SchemaSyncPage() {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [state, setState] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [importText, setImportText] = useState('');
  const [schedule, setSchedule] = useState({
    auto_sync: true,
    mode: 'interval',
    interval_hours: 24,
    daily_time: '03:00',
    timezone: 'Asia/Shanghai',
  });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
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
      const msg = err?.message || '读取 Schema 状态失败。';
      setLoadError(msg);
      pushToast({ kind: 'error', message: msg });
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
    const ok = await confirm({
      title: '重置为内置稳定版 Schema？',
      message: '将清除本地同步或导入的 Schema 缓存，恢复到镜像随附的内置快照。',
      confirmText: '确认重置',
      danger: true,
    });
    if (!ok) return;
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

  if (loading) {
    return (
      <Page>
        <LoadingBlock label="正在读取 Schema 同步状态…" />
      </Page>
    );
  }

  if (loadError || !state) {
    return (
      <Page>
        <Callout
          tone="bad"
          title="读取 Schema 状态失败"
          action={
            <Button size="sm" variant="secondary" onClick={load}>
              重试
            </Button>
          }
        >
          {loadError}
        </Callout>
      </Page>
    );
  }

  const st = state.status || {};
  const job = state.job || {};
  const syncedAtDisplay = formatChinaTime(st.synced_at || st.updated_at);

  const logLines = [
    `source:    ${st.source || 'bundled'}`,
    `ref:       ${st.ref || '-'}`,
    `widgets:   ${st.widget_count || 0} (generated_fields: ${st.generated_field_count || 0})`,
    `synced_at: ${syncedAtDisplay === '—' ? '-' : `${syncedAtDisplay} (北京时间)`}`,
    `schedule:  ${st.sync_schedule_label || 'disabled'}`,
    job.message ? `job:       ${job.message} (${job.percent ?? 0}%)` : null,
    job.error ? `job_error: ${job.error}` : null,
    st.last_error ? `last_err:  ${st.last_error}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <Page width="wide">
      <PageHeader
        title="Widget Schema 同步"
        description="从 Homepage 官方仓库自动解析 Service Widget 字段，支持后台定时同步与离线导入。"
        actions={
          <>
            <Button variant="secondary" icon={RotateCcw} disabled={busy} onClick={handleReset}>
              重置为内置
            </Button>
            <Button variant="primary" icon={RefreshCw} loading={Boolean(job.running)} onClick={startSync}>
              {job.running ? `同步中 ${job.percent || 0}%` : '立即在线同步'}
            </Button>
          </>
        }
      />

      <div className="space-y-5">
        {job.running && (
          <Panel className="border-accent/40">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[14.5px]">
                <span className="font-medium text-fg">{job.message || '正在同步…'}</span>
                <span className="font-mono text-dim">{job.percent || 0}%</span>
              </div>
              <div className="h-1.5 rounded-xs bg-sunken overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${Math.max(4, job.percent || 0)}%` }}
                />
              </div>
            </div>
          </Panel>
        )}

        {st.last_error && (
          <Callout tone="warn" title="最近一次同步异常">
            {st.last_error}（系统已启用指数退避重试，内置缓存仍可正常使用）
          </Callout>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="当前来源 / Ref" value={st.source || 'bundled'} hint={st.ref || '内置快照'} icon={Database} />
          <Stat label="收录组件" value={st.widget_count || 0} hint={`自动解析 ${st.generated_field_count || 0} 个字段`} tone="accent" />
          <Stat label="同步计划" value={st.sync_schedule_label || '已关闭'} icon={Clock} />
          <Stat label="上次同步时间" value={syncedAtDisplay} hint="北京时间 (UTC+8)" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Panel
            title="自动同步计划"
            description="配置后台定时拉取官方 Homepage 仓库 Schema 的频率"
            footer={
              <Button type="submit" form="schema-schedule-form" variant="primary" loading={busy}>
                保存计划
              </Button>
            }
          >
            <form id="schema-schedule-form" onSubmit={saveSchedule} className="space-y-4">
              <div className="p-3.5 rounded-xl border border-line bg-sunken/40">
                <Switch
                  checked={schedule.auto_sync}
                  label="启用后台自动同步"
                  description="按下方周期在后台更新 Widget Schema 缓存"
                  onChange={(next) => setSchedule({ ...schedule, auto_sync: next })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="同步模式" htmlFor="schema-mode">
                  <Select
                    id="schema-mode"
                    value={schedule.mode}
                    onChange={(e) => setSchedule({ ...schedule, mode: e.target.value })}
                    options={[
                      { value: 'interval', label: '固定间隔（小时）' },
                      { value: 'daily', label: '每天固定时间' },
                    ]}
                  />
                </Field>

                {schedule.mode === 'interval' ? (
                  <Field label="间隔小时（1–720）" htmlFor="schema-hours">
                    <Input
                      id="schema-hours"
                      mono
                      type="number"
                      min={1}
                      max={720}
                      value={schedule.interval_hours}
                      onChange={(e) => setSchedule({ ...schedule, interval_hours: Number(e.target.value) })}
                    />
                  </Field>
                ) : (
                  <>
                    <Field label="每天时间 (HH:MM)" htmlFor="schema-time">
                      <Input
                        id="schema-time"
                        mono
                        value={schedule.daily_time}
                        onChange={(e) => setSchedule({ ...schedule, daily_time: e.target.value })}
                        placeholder="03:00"
                      />
                    </Field>
                    <Field label="IANA 时区" htmlFor="schema-tz" className="sm:col-span-2">
                      <Input
                        id="schema-tz"
                        mono
                        value={schedule.timezone}
                        onChange={(e) => setSchedule({ ...schedule, timezone: e.target.value })}
                        placeholder="Asia/Shanghai"
                      />
                    </Field>
                  </>
                )}
              </div>
            </form>
          </Panel>

          <Panel
            title="离线导入 Schema JSON"
            description="无法访问 GitHub 时，可粘贴离线生成的 widget-schema-cache.json 内容"
            footer={
              <Button
                type="submit"
                form="schema-import-form"
                variant="secondary"
                icon={Upload}
                loading={busy}
                disabled={!importText.trim()}
              >
                校验并导入
              </Button>
            }
          >
            <form id="schema-import-form" onSubmit={handleImport}>
              <Textarea
                mono
                rows={7}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='{"widgets": {...}}'
                spellCheck={false}
              />
            </form>
          </Panel>
        </div>

        <Panel title="同步状态日志" description="当前 Schema 缓存与最近任务的原始状态">
          <pre className="rounded-xl bg-sunken border border-line p-4 font-mono text-[14px] text-dim overflow-x-auto leading-relaxed whitespace-pre-wrap">
            {logLines}
          </pre>
        </Panel>
      </div>
    </Page>
  );
}
