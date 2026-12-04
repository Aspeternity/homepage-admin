import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Blocks, ExternalLink, Plus, RefreshCw } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { ServiceWidgetSchema } from '@/types';
import {
  Badge,
  Button,
  Callout,
  cn,
  EmptyState,
  Page,
  PageHeader,
  SearchInput,
  SectionTitle,
  ServiceIcon,
  Sheet,
  Skeleton,
  Toolbar,
} from '@/ui';

export function WidgetCenterPage() {
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [catalog, setCatalog] = useState<Record<string, ServiceWidgetSchema>>({});
  const [categories, setCategories] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<{ id: string; schema: ServiceWidgetSchema } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiFetch<{ catalog: Record<string, ServiceWidgetSchema>; categories: string[] }>(
        '/widgets/catalog'
      );
      setCatalog(res.catalog || {});
      setCategories(res.categories || []);
    } catch (err: any) {
      const msg = err?.message || '加载 Widget 模板库失败。';
      setLoadError(msg);
      pushToast({ kind: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    load();
  }, [load]);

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

  const createWithTemplate = (id: string, schema: ServiceWidgetSchema) => {
    setSelected(null);
    navigate('/compose', {
      state: {
        prefillService: {
          name: schema.label,
          icon: schema.icon || `sh-${id}`,
          widgetType: id,
        },
      },
    });
  };

  return (
    <Page width="wide">
      <PageHeader
        title="Service Widget 模板库"
        description={`收录 ${Object.keys(catalog).length} 种官方服务卡片组件 Schema，点击卡片查看字段说明或一键创建服务。`}
        actions={
          <Button variant="secondary" icon={RefreshCw} onClick={() => navigate('/widget-schema')}>
            Schema 同步管理
          </Button>
        }
      />

      {loadError && (
        <Callout
          tone="bad"
          title="加载模板库失败"
          className="mb-4"
          action={
            <Button size="sm" variant="secondary" onClick={load}>
              重试
            </Button>
          }
        >
          {loadError}
        </Callout>
      )}

      <div className="space-y-3 mb-5">
        <Toolbar className="mb-0">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="搜索 Proxmox / Jellyfin / Sonarr / Portainer / Grafana…"
            className="flex-1 min-w-[220px] max-w-md"
          />
          <span className="font-mono text-[14px] text-faint ml-auto">
            显示 {items.length} / {Object.keys(catalog).length}
          </span>
        </Toolbar>

        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {['', ...categories].map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat || '__all__'}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'h-10 px-4 rounded-full text-[14.5px] border cursor-pointer transition-colors',
                    active
                      ? 'bg-accent-soft text-accent border-accent/30 font-medium'
                      : 'bg-raised border-line text-dim hover:text-fg hover:border-line-2'
                  )}
                >
                  {cat || '全部分类'}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Blocks}
          title="没有符合条件的 Widget 模板"
          description="尝试更换关键词或清除分类筛选。"
          action={
            (query || category) && (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery('');
                  setCategory('');
                }}
              >
                重置筛选
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {items.map(([id, schema]) => (
            <article
              key={id}
              onClick={() => setSelected({ id, schema })}
              className="bg-raised border border-line hover:border-accent/45 rounded-2xl shadow-card p-4 flex flex-col justify-between gap-3 cursor-pointer transition-all"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ServiceIcon icon={schema.icon || `sh-${id}`} name={schema.label} size="md" />
                    <div className="min-w-0">
                      <h2 className="text-[16.5px] font-semibold text-fg truncate">{schema.label}</h2>
                      <div className="font-mono text-[13px] text-faint truncate">{id}</div>
                    </div>
                  </div>
                  <Badge className="shrink-0">{schema.category}</Badge>
                </div>
                <p className="text-[14.5px] text-dim line-clamp-2 leading-relaxed">{schema.description}</p>
              </div>

              <div
                className="flex items-center justify-between pt-3 border-t border-line"
                onClick={(e) => e.stopPropagation()}
              >
                {schema.docs ? (
                  <a
                    href={schema.docs}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[14px] text-dim hover:text-accent inline-flex items-center gap-1"
                  >
                    文档 <ExternalLink className="size-3.5" />
                  </a>
                ) : (
                  <span className="text-[13.5px] text-faint">{schema.fields?.length || 0} 字段</span>
                )}
                <Button size="xs" variant="secondary" icon={Plus} onClick={() => createWithTemplate(id, schema)}>
                  使用模板
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Template Field Detail Sheet */}
      <Sheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        width="md"
        eyebrow={selected ? `widget · ${selected.id}` : undefined}
        title={selected?.schema.label}
        description={selected?.schema.description}
        footer={
          selected && (
            <div className="w-full flex items-center justify-between gap-2">
              {selected.schema.docs ? (
                <a
                  href={selected.schema.docs}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[12.5px] text-dim hover:text-accent inline-flex items-center gap-1"
                >
                  官方文档 <ExternalLink className="size-3.5" />
                </a>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2 ml-auto">
                <Button variant="ghost" onClick={() => setSelected(null)}>
                  关闭
                </Button>
                <Button
                  variant="primary"
                  icon={Plus}
                  onClick={() => createWithTemplate(selected.id, selected.schema)}
                >
                  用此模板创建服务
                </Button>
              </div>
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <ServiceIcon
                icon={selected.schema.icon || `sh-${selected.id}`}
                name={selected.schema.label}
                size="lg"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge mono>{selected.id}</Badge>
                <Badge>{selected.schema.category}</Badge>
                {selected.schema.source_mode && <Badge tone="info" mono>{selected.schema.source_mode}</Badge>}
              </div>
            </div>

            {selected.schema.notice && <Callout tone="warn">{selected.schema.notice}</Callout>}

            <div>
              <SectionTitle>配置字段 ({selected.schema.fields?.length || 0})</SectionTitle>
              {selected.schema.fields && selected.schema.fields.length > 0 ? (
                <div className="rounded-md border border-line overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>字段名</th>
                        <th>类型</th>
                        <th>必填</th>
                        <th>说明</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.schema.fields.map((f) => (
                        <tr key={f.name}>
                          <td className="font-mono text-[12px] text-fg whitespace-nowrap">{f.name}</td>
                          <td>
                            <Badge mono tone={f.kind === 'secret' ? 'warn' : 'neutral'}>
                              {f.kind}
                            </Badge>
                          </td>
                          <td>
                            {f.required ? (
                              <Badge tone="accent">必填</Badge>
                            ) : (
                              <span className="text-faint text-[12px]">可选</span>
                            )}
                          </td>
                          <td className="text-[12.5px] text-dim">
                            <div>{f.label}</div>
                            {f.help && <div className="text-[11.5px] text-faint mt-0.5">{f.help}</div>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState compact title="无结构化配置字段" description="可在额外 YAML 字段中按官方文档配置。" />
              )}
            </div>

            {selected.schema.allowed_fields && selected.schema.allowed_fields.length > 0 && (
              <div>
                <SectionTitle>可选显示指标 ({selected.schema.allowed_fields.length})</SectionTitle>
                <div className="flex flex-wrap gap-1.5">
                  {selected.schema.allowed_fields.map((af) => (
                    <Badge key={af} mono>
                      {af}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Sheet>
    </Page>
  );
}
