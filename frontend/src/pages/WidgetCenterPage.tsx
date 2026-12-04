import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Blocks, ExternalLink, Plus, RefreshCw, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { ServiceWidgetSchema } from '@/types';
import { ServiceIcon } from '@/components/ServiceIcon';

export function WidgetCenterPage() {
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [catalog, setCatalog] = useState<Record<string, ServiceWidgetSchema>>({});
  const [categories, setCategories] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ catalog: Record<string, ServiceWidgetSchema>; categories: string[] }>('/widgets/catalog')
      .then((res) => {
        setCatalog(res.catalog || {});
        setCategories(res.categories || []);
      })
      .catch((err) => pushToast({ kind: 'error', message: err?.message || '加载 Widget 模板库失败。' }))
      .finally(() => setLoading(false));
  }, [pushToast]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.entries(catalog).filter(([id, s]) => {
      if (category && s.category !== category) return false;
      if (!q) return true;
      return (
        id.toLowerCase().includes(q) ||
        s.label.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [catalog, query, category]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Service Widget 模板库</h1>
          <p className="text-xs text-muted mt-0.5">
            收录 {Object.keys(catalog).length} 种官方服务卡片组件 Schema，一键带入首页画布创建服务
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => navigate('/widget-schema')}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Schema 同步管理
        </button>
      </header>

      <div className="card p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            className="input pl-8 h-8 text-xs"
            placeholder="搜索 Proxmox / Jellyfin / Sonarr / Portainer / Grafana…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="select w-40 h-8 text-xs"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">全部分类</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted">显示 {items.length} 项</span>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-36 card animate-pulse bg-surface-2" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card p-12 text-center border-dashed text-sm text-muted">
          没有符合当前筛选条件的 Widget 模板。
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map(([id, schema]) => (
            <article key={id} className="card p-4 flex flex-col justify-between gap-3 hover:border-line-strong transition-colors">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ServiceIcon icon={schema.icon || `sh-${id}`} name={schema.label} size="md" />
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-ink truncate">{schema.label}</h2>
                      <code className="text-[11px] text-muted">{id}</code>
                    </div>
                  </div>
                  <span className="badge shrink-0">{schema.category}</span>
                </div>
                <p className="text-xs text-muted line-clamp-2 leading-relaxed">{schema.description}</p>
                {schema.notice && (
                  <div className="text-[11px] px-2 py-1 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                    {schema.notice}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between pt-2.5 border-t border-line">
                <a
                  href={schema.docs}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted hover:text-accent inline-flex items-center gap-1"
                >
                  官方文档 <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => navigate(`/compose?newWidget=${encodeURIComponent(id)}`)}
                >
                  <Plus className="w-3 h-3" />
                  使用此模板
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
