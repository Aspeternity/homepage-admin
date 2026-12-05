import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Clock,
  CloudSun,
  Code2,
  Cpu,
  ExternalLink,
  GripVertical,
  KeyRound,
  PanelTop,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { InfoWidgetCatalogItem, InfoWidgetItem } from '@/types';
import {
  Badge,
  Button,
  Callout,
  cn,
  EmptyState,
  Field,
  IconButton,
  IconPicker,
  Input,
  LoadingBlock,
  Modal,
  SearchInput,
  SectionTitle,
  Segmented,
  Select,
  Sheet,
  Switch,
  Textarea,
  useConfirm,
} from '@/ui';

const LazyCodeEditor = lazy(() =>
  import('@/ui/code-editor').then((m) => ({ default: m.CodeEditor }))
);

export interface InfoWidgetsState {
  revision: string;
  items: InfoWidgetItem[];
  catalog: InfoWidgetCatalogItem[];
  categories: string[];
  prerequisites: Record<string, boolean>;
  options: {
    text_sizes: string[];
    targets: string[];
    search_providers: string[];
  };
  backup_id?: string | null;
}

const STRUCTURED_TYPES = [
  'greeting',
  'search',
  'datetime',
  'resources',
  'glances',
  'openmeteo',
  'openweathermap',
  'logo',
  'stocks',
  'customapi',
];

function widgetTypeIcon(type: string) {
  if (type === 'datetime') return Clock;
  if (type === 'search') return Search;
  if (type === 'resources' || type === 'glances') return Cpu;
  if (type === 'openmeteo' || type === 'openweathermap') return CloudSun;
  if (type === 'stocks') return TrendingUp;
  if (type === 'customapi') return Code2;
  return Sparkles;
}

function HeaderCardVisual({
  item,
  onEdit,
  onDelete,
  isOverlay = false,
}: {
  item: InfoWidgetItem;
  onEdit?: () => void;
  onDelete?: () => void;
  isOverlay?: boolean;
}) {
  const Icon = widgetTypeIcon(item.type);
  return (
    <>
      <GripVertical className="size-4 text-faint shrink-0" />
      <span className="size-8 rounded-lg bg-accent-soft text-accent grid place-items-center shrink-0">
        <Icon className="size-[18px]" />
      </span>
      <span className="text-[15.5px] font-semibold">{item.title}</span>
      {item.summary && item.summary !== item.title && (
        <span className="text-dim text-[14px] max-w-[220px] truncate">{item.summary}</span>
      )}
      {!isOverlay && onEdit && onDelete && (
        <span
          className="inline-flex items-center gap-0.5 ml-1"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <IconButton icon={Pencil} label={`编辑 ${item.title}`} size="xs" onClick={onEdit} />
          <IconButton icon={Trash2} label={`移除 ${item.title}`} size="xs" tone="danger" onClick={onDelete} />
        </span>
      )}
    </>
  );
}

function SortableHeaderCard({
  uid,
  item,
  onEdit,
  onDelete,
}: {
  uid: string;
  item: InfoWidgetItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: uid,
  });
  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.2 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onEdit}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onEdit();
        }
      }}
      className="group inline-flex items-center gap-3 h-12 pl-3.5 pr-2.5 rounded-xl bg-raised border border-line-2/80 hover:border-accent/60 hover:shadow-xs text-fg cursor-grab active:cursor-grabbing whitespace-nowrap transition-[border-color,box-shadow] shrink-0 select-none"
    >
      <HeaderCardVisual item={item} onEdit={onEdit} onDelete={onDelete} />
    </div>
  );
}

export function HeaderWidgetsStrip({
  data,
  onChange,
  onReload,
}: {
  data: InfoWidgetsState | null;
  onChange: (next: InfoWidgetsState) => void;
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  // Stable client UIDs per header widget so DragOverlay & React never flicker/remount on reorder
  const uidCounter = useRef(0);
  const [uids, setUids] = useState<string[]>([]);
  const [draggingUid, setDraggingUid] = useState<string | null>(null);

  useEffect(() => {
    const count = data?.items.length || 0;
    setUids((prev) => {
      if (prev.length === count) return prev;
      if (prev.length < count) {
        const added = Array.from({ length: count - prev.length }, () => `hw-uid-${++uidCounter.current}`);
        return [...prev, ...added];
      }
      return prev.slice(0, count);
    });
  }, [data?.items.length]);

  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catSearch, setCatSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');

  const [editorMode, setEditorMode] = useState<'form' | 'yaml'>('form');
  const [drawer, setDrawer] = useState<{
    open: boolean;
    editIndex: number | null;
    editTitle: string;
    type: string;
    config: Record<string, any>;
    extraYaml: string;
    secretSaved: Record<string, boolean>;
    clearSecrets: string[];
  }>({
    open: false,
    editIndex: null,
    editTitle: '',
    type: 'greeting',
    config: {},
    extraYaml: '',
    secretSaved: {},
    clearSecrets: [],
  });
  const [saving, setSaving] = useState(false);

  const groupedCatalog = useMemo(() => {
    if (!data) return [];
    const q = catSearch.trim().toLowerCase();
    const filtered = (data.catalog || []).filter((c) => {
      if (catFilter && c.category !== catFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.title_zh.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
    const map = new Map<string, InfoWidgetCatalogItem[]>();
    for (const item of filtered) {
      const key = item.category || '其他';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return Array.from(map.entries());
  }, [data, catSearch, catFilter]);

  if (!data) return null;

  const openNew = (typeId: string) => {
    setCatalogOpen(false);
    setEditorMode(STRUCTURED_TYPES.includes(typeId) ? 'form' : 'yaml');
    setDrawer({
      open: true,
      editIndex: null,
      editTitle: '',
      type: typeId,
      config: typeId === 'search' ? { provider: 'google' } : typeId === 'stocks' ? { provider: 'finnhub' } : {},
      extraYaml: '',
      secretSaved: {},
      clearSecrets: [],
    });
  };

  const openEdit = (item: InfoWidgetItem) => {
    setEditorMode(STRUCTURED_TYPES.includes(item.type) ? 'form' : 'yaml');
    setDrawer({
      open: true,
      editIndex: item.index,
      editTitle: item.title,
      type: item.type,
      config: { ...item.config },
      extraYaml: '',
      secretSaved: { ...item.secret_saved },
      clearSecrets: [],
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        revision: data.revision,
        type: drawer.type,
        config: drawer.config,
        extra_yaml: drawer.extraYaml,
        clear_secrets: drawer.clearSecrets,
      };
      const next =
        drawer.editIndex !== null
          ? await apiFetch<InfoWidgetsState>(`/widgets/info/${drawer.editIndex}`, {
              method: 'PUT',
              body: payload,
            })
          : await apiFetch<InfoWidgetsState>('/widgets/info', {
              method: 'POST',
              body: payload,
            });
      onChange(next);
      setDrawer((prev) => ({ ...prev, open: false }));
      pushToast({
        kind: 'success',
        message: drawer.editIndex !== null ? '页头组件已更新。' : '已添加页头组件。',
        undoBackupId: next.backup_id,
        onUndoSuccess: onReload,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存页头组件失败。' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteByItem = async (item: InfoWidgetItem) => {
    const ok = await confirm({
      title: `移除页头组件「${item.title || item.type}」？`,
      message: '将从 widgets.yaml 中移除该组件（删除前会自动备份，可随时在备份中心恢复）。',
      confirmText: '确认移除',
      danger: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      const next = await apiFetch<InfoWidgetsState>(`/widgets/info/${item.index}`, {
        method: 'DELETE',
        body: { revision: data.revision },
      });
      onChange(next);
      pushToast({
        kind: 'success',
        message: `已移除页头组件「${item.title || item.type}」。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: onReload,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '移除失败。' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCurrent = async () => {
    if (drawer.editIndex === null) return;
    const ok = await confirm({
      title: `移除页头组件「${drawer.editTitle || drawer.type}」？`,
      message: '将从 widgets.yaml 中移除该组件（删除前会自动备份，可随时在备份中心恢复）。',
      confirmText: '确认移除',
      danger: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      const next = await apiFetch<InfoWidgetsState>(`/widgets/info/${drawer.editIndex}`, {
        method: 'DELETE',
        body: { revision: data.revision },
      });
      onChange(next);
      setDrawer((prev) => ({ ...prev, open: false }));
      pushToast({
        kind: 'success',
        message: `已移除页头组件「${drawer.editTitle || drawer.type}」。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: onReload,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '移除失败。' });
    } finally {
      setSaving(false);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setDraggingUid(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setDraggingUid(null);
    if (!event.over || event.active.id === event.over.id) return;
    const fromIdx = uids.indexOf(String(event.active.id));
    const toIdx = uids.indexOf(String(event.over.id));
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

    const order = data.items.map((_, i) => i);
    const nextOrder = arrayMove(order, fromIdx, toIdx);
    // Reorder UIDs and items in lockstep so React keeps the exact same DOM node & key
    setUids((prev) => arrayMove(prev, fromIdx, toIdx));
    const optimisticItems = arrayMove(data.items, fromIdx, toIdx).map((it, idx) => ({ ...it, index: idx }));
    onChange({ ...data, items: optimisticItems });

    try {
      const next = await apiFetch<InfoWidgetsState>('/widgets/info/reorder', {
        method: 'POST',
        body: { revision: data.revision, order: nextOrder },
      });
      onChange(next);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '调整顺序失败。' });
      onReload();
    }
  };

  const draggingItem = draggingUid ? data.items[uids.indexOf(draggingUid)] || null : null;

  const toggleClearSecret = (key: string) => {
    setDrawer((prev) => {
      const next = new Set(prev.clearSecrets);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { ...prev, clearSecrets: Array.from(next) };
    });
  };

  const setCfg = (key: string, val: any) =>
    setDrawer((prev) => ({ ...prev, config: { ...prev.config, [key]: val } }));
  const meta = data.catalog?.find((c) => c.id === drawer.type);
  const isStructured = STRUCTURED_TYPES.includes(drawer.type);

  return (
    <>
      <section
        aria-label="页头组件"
        className="bg-raised border border-line rounded-2xl shadow-card overflow-hidden mb-7"
      >
        <div className="px-6 py-4 border-b border-line bg-sunken/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="size-9 rounded-xl bg-accent-soft text-accent grid place-items-center shrink-0">
              <PanelTop className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[18px] font-bold text-fg leading-snug">页头组件</h2>
                <Badge mono>{data.items.length}</Badge>
              </div>
              <p className="text-[14px] text-dim leading-snug mt-0.5">
                固定显示在 Homepage 所有标签页最顶部（问候、时间、搜索、天气等）
              </p>
            </div>
          </div>

          <Button size="sm" variant="secondary" icon={Plus} className="shrink-0" onClick={() => setCatalogOpen(true)}>
            添加页头组件
          </Button>
        </div>

        <div className="px-6 py-4 bg-canvas/50">
          {data.items.length === 0 ? (
            <div className="text-[15px] text-faint py-2">
              暂未添加页头组件，点击右侧「添加页头组件」即可配置。
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragCancel={() => setDraggingUid(null)}
            >
              <SortableContext
                items={data.items.map((_, i) => uids[i] || `hw-init-${i}`)}
                strategy={horizontalListSortingStrategy}
              >
                <div className="flex flex-wrap items-center gap-3">
                  {data.items.map((item, idx) => {
                    const uid = uids[idx] || `hw-init-${idx}`;
                    return (
                      <SortableHeaderCard
                        key={uid}
                        uid={uid}
                        item={item}
                        onEdit={() => openEdit(item)}
                        onDelete={() => handleDeleteByItem(item)}
                      />
                    );
                  })}
                </div>
              </SortableContext>
              {createPortal(
                <DragOverlay dropAnimation={{ duration: 160, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
                  {draggingItem && (
                    <div className="inline-flex items-center gap-3 h-12 px-4 rounded-xl bg-raised border-2 border-accent text-fg shadow-overlay whitespace-nowrap select-none cursor-grabbing">
                      <HeaderCardVisual item={draggingItem} isOverlay />
                    </div>
                  )}
                </DragOverlay>,
                document.body
              )}
            </DndContext>
          )}
        </div>
      </section>

      {/* Add Info Widget Catalog Modal */}
      <Modal
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        size="lg"
        icon={PanelTop}
        title="添加页头信息组件"
        description={`共 ${data.catalog?.length || 0} 种官方 Information Widgets，同一类型可添加多个实例`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={catSearch}
              onChange={setCatSearch}
              placeholder="搜索时间、搜索栏、天气、系统资源、Glances…"
              className="flex-1 min-w-[200px]"
              autoFocus
            />
            <Select className="w-44" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              <option value="">全部分类</option>
              {(data.categories || []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>

          {groupedCatalog.length === 0 ? (
            <EmptyState compact title="没有匹配的组件类型" />
          ) : (
            <div className="space-y-5">
              {groupedCatalog.map(([category, items]) => (
                <div key={category}>
                  <SectionTitle>{category}</SectionTitle>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-line bg-canvas/50 p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[14.5px] font-semibold text-fg">{item.title_zh}</strong>
                            {item.count > 0 && <Badge tone="accent">已添加 {item.count}</Badge>}
                          </div>
                          <div className="font-mono text-[12px] text-faint mt-0.5">{item.id}</div>
                          <p className="text-[13px] text-dim mt-1.5 leading-relaxed">{item.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2.5 border-t border-line">
                          <a
                            href={item.doc}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[13px] text-dim hover:text-accent inline-flex items-center gap-1"
                          >
                            文档 <ExternalLink className="size-3.5" />
                          </a>
                          <Button size="xs" variant="primary" icon={Plus} onClick={() => openNew(item.id)}>
                            选择添加
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Edit / Create Info Widget Sheet */}
      <Sheet
        open={drawer.open}
        onClose={() => setDrawer((prev) => ({ ...prev, open: false }))}
        width="md"
        eyebrow={`widgets.yaml · ${drawer.type}`}
        title={
          drawer.editIndex !== null
            ? `编辑页头组件 · ${meta?.title_zh || drawer.type}`
            : `添加页头组件 · ${meta?.title_zh || drawer.type}`
        }
        description={meta?.description}
        headerActions={
          isStructured ? (
            <Segmented
              size="sm"
              value={editorMode}
              onChange={setEditorMode}
              options={[
                { value: 'form', label: '表单' },
                { value: 'yaml', label: 'YAML' },
              ]}
            />
          ) : undefined
        }
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <div>
              {drawer.editIndex !== null && (
                <Button variant="outline-danger" size="sm" icon={Trash2} disabled={saving} onClick={handleDeleteCurrent}>
                  移除组件
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" onClick={() => setDrawer((prev) => ({ ...prev, open: false }))}>
                取消
              </Button>
              <Button type="submit" form="studio-info-widget-form" variant="primary" loading={saving}>
                保存组件
              </Button>
            </div>
          </div>
        }
      >
        <form id="studio-info-widget-form" onSubmit={handleSave} className="space-y-4">
          {editorMode === 'form' && isStructured && (
            <>
              {drawer.type === 'greeting' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="欢迎文字" className="sm:col-span-2">
                    <Input
                      value={drawer.config.text || ''}
                      onChange={(e) => setCfg('text', e.target.value)}
                      placeholder="Good Luck!"
                    />
                  </Field>
                  <Field label="文字大小">
                    <Select
                      value={drawer.config.text_size || ''}
                      placeholder="默认"
                      options={data.options?.text_sizes || []}
                      onChange={(e) => setCfg('text_size', e.target.value)}
                    />
                  </Field>
                  <Field label="跳转链接（可选）">
                    <Input
                      mono
                      value={drawer.config.href || ''}
                      onChange={(e) => setCfg('href', e.target.value)}
                      placeholder="https://..."
                    />
                  </Field>
                </div>
              )}

              {drawer.type === 'search' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="搜索引擎 Provider">
                    <Select
                      value={typeof drawer.config.provider === 'string' ? drawer.config.provider : 'google'}
                      options={[...(data.options?.search_providers || ['google']), 'custom']}
                      onChange={(e) => setCfg('provider', e.target.value)}
                    />
                  </Field>
                  <Field label="打开方式">
                    <Select
                      value={drawer.config.target || ''}
                      placeholder="默认"
                      options={data.options?.targets || []}
                      onChange={(e) => setCfg('target', e.target.value)}
                    />
                  </Field>
                  {drawer.config.provider === 'custom' && (
                    <Field label="自定义搜索 URL" required className="sm:col-span-2">
                      <Input
                        mono
                        required
                        value={drawer.config.url || ''}
                        onChange={(e) => setCfg('url', e.target.value)}
                        placeholder="https://search.example.com/?q="
                      />
                    </Field>
                  )}
                  <div className="p-3 rounded-xl border border-line bg-sunken/40">
                    <Switch
                      checked={Boolean(drawer.config.focus)}
                      label="打开首页自动聚焦搜索框"
                      onChange={(next) => setCfg('focus', next)}
                    />
                  </div>
                  <div className="p-3 rounded-xl border border-line bg-sunken/40">
                    <Switch
                      checked={Boolean(drawer.config.showSearchSuggestions)}
                      label="启用搜索建议"
                      onChange={(next) => setCfg('showSearchSuggestions', next)}
                    />
                  </div>
                </div>
              )}

              {drawer.type === 'datetime' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="文字大小">
                    <Select
                      value={drawer.config.text_size || ''}
                      placeholder="默认"
                      options={data.options?.text_sizes || []}
                      onChange={(e) => setCfg('text_size', e.target.value)}
                    />
                  </Field>
                  <Field label="Locale">
                    <Input
                      mono
                      value={drawer.config.locale || ''}
                      onChange={(e) => setCfg('locale', e.target.value)}
                      placeholder="zh-Hans / en-GB"
                    />
                  </Field>
                  <Field label="日期格式">
                    <Select
                      value={drawer.config.format?.dateStyle || ''}
                      placeholder="不显示"
                      options={['full', 'long', 'medium', 'short']}
                      onChange={(e) =>
                        setCfg('format', { ...(drawer.config.format || {}), dateStyle: e.target.value || undefined })
                      }
                    />
                  </Field>
                  <Field label="时间格式">
                    <Select
                      value={drawer.config.format?.timeStyle || ''}
                      placeholder="不显示"
                      options={['full', 'long', 'medium', 'short']}
                      onChange={(e) =>
                        setCfg('format', { ...(drawer.config.format || {}), timeStyle: e.target.value || undefined })
                      }
                    />
                  </Field>
                  <Field label="IANA 时区" className="sm:col-span-2">
                    <Input
                      mono
                      value={drawer.config.format?.timeZone || ''}
                      onChange={(e) =>
                        setCfg('format', { ...(drawer.config.format || {}), timeZone: e.target.value || undefined })
                      }
                      placeholder="Asia/Shanghai"
                    />
                  </Field>
                </div>
              )}

              {drawer.type === 'resources' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3.5">
                    <Field label="显示标签">
                      <Input value={drawer.config.label || ''} onChange={(e) => setCfg('label', e.target.value)} placeholder="System" />
                    </Field>
                    <Field label="磁盘路径">
                      <Input
                        mono
                        value={typeof drawer.config.disk === 'string' ? drawer.config.disk : ''}
                        onChange={(e) => setCfg('disk', e.target.value)}
                        placeholder="/"
                      />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        ['cpu', 'CPU'],
                        ['memory', '内存'],
                        ['cputemp', 'CPU 温度'],
                        ['uptime', '运行时间'],
                        ['expanded', '展开详情'],
                      ] as const
                    ).map(([k, label]) => (
                      <div key={k} className="p-3 rounded-xl border border-line bg-sunken/40">
                        <Switch checked={Boolean(drawer.config[k])} label={label} onChange={(next) => setCfg(k, next)} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {drawer.type === 'glances' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="Glances URL" required className="sm:col-span-2">
                    <Input
                      mono
                      required
                      value={drawer.config.url || ''}
                      onChange={(e) => setCfg('url', e.target.value)}
                      placeholder="http://192.0.2.20:61208"
                    />
                  </Field>
                  <Field label="API 版本">
                    <Select
                      value={drawer.config.version ?? ''}
                      onChange={(e) => setCfg('version', e.target.value ? Number(e.target.value) : '')}
                      options={[
                        { value: '', label: '默认' },
                        { value: '3', label: 'v3' },
                        { value: '4', label: 'v4' },
                      ]}
                    />
                  </Field>
                  <Field label="标签">
                    <Input value={drawer.config.label || ''} onChange={(e) => setCfg('label', e.target.value)} placeholder="Server" />
                  </Field>
                  <Field label="用户名（可选）">
                    <Input value={drawer.config.username || ''} onChange={(e) => setCfg('username', e.target.value)} />
                  </Field>
                  <Field
                    label="密码（可选）"
                    aside={
                      drawer.secretSaved.password ? (
                        <button
                          type="button"
                          onClick={() => toggleClearSecret('password')}
                          className={cn(
                            'inline-flex items-center gap-0.5 text-[12px] cursor-pointer',
                            drawer.clearSecrets.includes('password') ? 'text-bad font-medium' : 'text-accent hover:underline'
                          )}
                        >
                          <KeyRound className="size-3" />
                          {drawer.clearSecrets.includes('password') ? '将清除（撤销）' : '已保存 · 清除'}
                        </button>
                      ) : undefined
                    }
                  >
                    <Input
                      type="password"
                      disabled={drawer.clearSecrets.includes('password')}
                      value={drawer.config.password || ''}
                      onChange={(e) => setCfg('password', e.target.value)}
                      placeholder={
                        drawer.secretSaved.password
                          ? drawer.clearSecrets.includes('password')
                            ? '保存时将清除'
                            : '已保存；留空保持原值'
                          : ''
                      }
                    />
                  </Field>
                </div>
              )}

              {(drawer.type === 'openmeteo' || drawer.type === 'openweathermap') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="显示标签">
                    <Input value={drawer.config.label || ''} onChange={(e) => setCfg('label', e.target.value)} placeholder="当前位置" />
                  </Field>
                  <Field label="单位">
                    <Select
                      value={drawer.config.units || ''}
                      onChange={(e) => setCfg('units', e.target.value)}
                      options={[
                        { value: '', label: '默认' },
                        { value: 'metric', label: '公制 (metric)' },
                        { value: 'imperial', label: '英制 (imperial)' },
                      ]}
                    />
                  </Field>
                  <Field label="纬度">
                    <Input
                      mono
                      type="number"
                      step="any"
                      value={drawer.config.latitude ?? ''}
                      onChange={(e) => setCfg('latitude', e.target.value ? Number(e.target.value) : '')}
                    />
                  </Field>
                  <Field label="经度">
                    <Input
                      mono
                      type="number"
                      step="any"
                      value={drawer.config.longitude ?? ''}
                      onChange={(e) => setCfg('longitude', e.target.value ? Number(e.target.value) : '')}
                    />
                  </Field>
                  {drawer.type === 'openweathermap' && (
                    <Field
                      label="API Key（可选，或在系统设置配置共享 Provider）"
                      className="sm:col-span-2"
                      aside={
                        drawer.secretSaved.apiKey ? (
                          <button
                            type="button"
                            onClick={() => toggleClearSecret('apiKey')}
                            className={cn(
                              'inline-flex items-center gap-0.5 text-[12px] cursor-pointer',
                              drawer.clearSecrets.includes('apiKey') ? 'text-bad font-medium' : 'text-accent hover:underline'
                            )}
                          >
                            <KeyRound className="size-3" />
                            {drawer.clearSecrets.includes('apiKey') ? '将清除（撤销）' : '已保存 · 清除'}
                          </button>
                        ) : undefined
                      }
                    >
                      <Input
                        mono
                        type="password"
                        disabled={drawer.clearSecrets.includes('apiKey')}
                        value={drawer.config.apiKey || ''}
                        onChange={(e) => setCfg('apiKey', e.target.value)}
                        placeholder={
                          drawer.secretSaved.apiKey
                            ? drawer.clearSecrets.includes('apiKey')
                              ? '保存时将清除'
                              : '已保存；留空保持原值'
                            : ''
                        }
                      />
                    </Field>
                  )}
                </div>
              )}

              {drawer.type === 'logo' && (
                <div className="space-y-3.5">
                  <Field label="自定义 Logo 图标" hint="留空使用 Homepage 默认 Logo">
                    <IconPicker value={drawer.config.icon || ''} onChange={(v) => setCfg('icon', v)} fallbackName="HP" />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Field label="点击链接（可选）">
                      <Input mono value={drawer.config.href || ''} onChange={(e) => setCfg('href', e.target.value)} placeholder="https://..." />
                    </Field>
                    <Field label="打开方式">
                      <Select
                        value={drawer.config.target || ''}
                        placeholder="默认"
                        options={data.options?.targets || []}
                        onChange={(e) => setCfg('target', e.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              )}

              {drawer.type === 'stocks' && (
                <div className="space-y-3.5">
                  {!data.prerequisites?.finnhub && (
                    <Callout tone="warn">请先在「系统设置 → 共享 Providers」中配置 Finnhub API Key。</Callout>
                  )}
                  <div className="grid grid-cols-2 gap-3.5">
                    <Field label="缓存（分钟）">
                      <Input
                        type="number"
                        min={1}
                        value={drawer.config.cache ?? ''}
                        onChange={(e) => setCfg('cache', e.target.value ? Number(e.target.value) : '')}
                        placeholder="1"
                      />
                    </Field>
                    <div className="p-3 rounded-xl border border-line bg-sunken/40 self-end">
                      <Switch checked={Boolean(drawer.config.color)} label="涨跌颜色" onChange={(next) => setCfg('color', next)} />
                    </div>
                  </div>
                  <Field label="股票代码列表" hint="每行一个，最多 8 个">
                    <Textarea
                      mono
                      rows={5}
                      value={Array.isArray(drawer.config.watchlist) ? drawer.config.watchlist.join('\n') : ''}
                      onChange={(e) =>
                        setCfg(
                          'watchlist',
                          e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean)
                        )
                      }
                      placeholder={'AAPL\nMSFT\nNVDA'}
                    />
                  </Field>
                </div>
              )}

              {drawer.type === 'customapi' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="API 地址" required className="sm:col-span-2">
                    <Input
                      mono
                      required
                      value={drawer.config.url || ''}
                      onChange={(e) => setCfg('url', e.target.value)}
                      placeholder="https://api.example.com/status"
                    />
                  </Field>
                  <Field label="显示标签">
                    <Input value={drawer.config.label || ''} onChange={(e) => setCfg('label', e.target.value)} />
                  </Field>
                  <Field label="HTTP 方法">
                    <Select
                      value={drawer.config.method || 'GET'}
                      options={['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']}
                      onChange={(e) => setCfg('method', e.target.value)}
                    />
                  </Field>
                  <Field label="刷新间隔（ms）">
                    <Input
                      mono
                      type="number"
                      min={1000}
                      value={drawer.config.refreshInterval ?? ''}
                      onChange={(e) => setCfg('refreshInterval', e.target.value ? Number(e.target.value) : '')}
                      placeholder="10000"
                    />
                  </Field>
                  <Field label="点击链接">
                    <Input mono value={drawer.config.href || ''} onChange={(e) => setCfg('href', e.target.value)} />
                  </Field>
                </div>
              )}
            </>
          )}

          <Field
            label={isStructured ? '额外 YAML 配置（可选）' : '组件配置（YAML 映射）'}
            hint="保存时会与上方表单合并写入 widgets.yaml"
          >
            <div className="rounded-xl border border-line-2 overflow-hidden">
              <Suspense fallback={<LoadingBlock label="正在加载编辑器…" className="py-10" />}>
                <LazyCodeEditor
                  value={drawer.extraYaml}
                  onChange={(v) => setDrawer((prev) => ({ ...prev, extraYaml: v }))}
                  language="yaml"
                  height={editorMode === 'yaml' || !isStructured ? '260px' : '140px'}
                  placeholder={'# 例如：\ncache: 5\nrefresh: 5000'}
                />
              </Suspense>
            </div>
          </Field>
        </form>
      </Sheet>
    </>
  );
}
