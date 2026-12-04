import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Activity,
  Archive,
  ArrowDown,
  ArrowUp,
  Blocks,
  Bookmark,
  Box,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Layers,
  LayoutGrid,
  List,
  PanelTop,
  Pencil,
  Plus,
  Search,
  Server,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type {
  BookmarkItem,
  InfoWidgetItem,
  ServiceItem,
  ServiceWidgetSchema,
  StudioGroup,
  StudioState,
} from '@/types';
import { ServiceIcon } from '@/components/ServiceIcon';
import { SegmentedControl } from '@/components/SegmentedControl';
import { GroupDrawer } from '@/components/GroupDrawer';
import { ServiceDrawer, type ServicePrefill } from '@/components/ServiceDrawer';
import { BookmarkDrawer } from '@/components/BookmarkDrawer';
import { TabManagerModal } from '@/components/TabManagerModal';
import { ConfirmDialog } from '@/components/ConfirmDialog';

function displayHost(href: string): string {
  try {
    const u = new URL(href);
    return u.host + (u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '');
  } catch {
    return href;
  }
}

function previewFieldsForWidget(
  widget: ServiceItem['widgets'][number],
  catalog: Record<string, ServiceWidgetSchema>
): string[] {
  if (widget.selected_fields && widget.selected_fields.length > 0) {
    return widget.selected_fields.slice(0, 4);
  }
  const schema = catalog[widget.type];
  const defaults = schema?.default_allowed_fields || schema?.allowed_fields || [];
  if (defaults.length > 0) return defaults.slice(0, 3);
  return ['status', 'metrics'];
}

interface CardVisualProps {
  group: StudioGroup;
  item: ServiceItem | BookmarkItem;
  catalog: Record<string, ServiceWidgetSchema>;
  isOverlay?: boolean;
}

function CardVisualBody({ group, item, catalog, isOverlay = false }: CardVisualProps) {
  const isService = group.kind === 'services';
  const svc = isService ? (item as ServiceItem) : null;
  const bmk = !isService ? (item as BookmarkItem) : null;
  const hasHealth = Boolean(
    svc && ((svc.server && svc.container) || (svc.proxmoxNode && svc.proxmoxVMID) || svc.siteMonitor || svc.ping)
  );

  return (
    <div className={`space-y-2.5 ${isOverlay ? 'pointer-events-none' : ''}`}>
      <div className="flex items-start gap-3">
        <ServiceIcon
          icon={item.icon}
          name={item.name}
          abbr={bmk?.abbr}
          kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
          size="md"
        />
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-[13.5px] text-ink truncate group-hover:text-accent transition-colors">
              {item.name}
            </span>
            {hasHealth && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-ok shrink-0 shadow-[0_0_8px_var(--status-ok)]"
                title="已配置运行状态监控"
              />
            )}
          </div>
          {item.description ? (
            <p className="text-[11.5px] text-muted line-clamp-1 mt-0.5">{item.description}</p>
          ) : item.href ? (
            <p className="text-[11px] text-subtle truncate mt-0.5 font-mono">{displayHost(item.href)}</p>
          ) : null}
        </div>
      </div>

      {/* Homepage-faithful simulated Widget stat tiles */}
      {svc && svc.widgets.length > 0 && (
        <div className="space-y-1.5">
          {svc.widgets.slice(0, 2).map((w, wi) => {
            const fields = previewFieldsForWidget(w, catalog);
            return (
              <div
                key={wi}
                className="rounded-lg bg-surface-2/75 border border-line/80 p-1.5 space-y-1"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-medium text-accent inline-flex items-center gap-1">
                    <Blocks className="w-2.5 h-2.5" />
                    {catalog[w.type]?.label || w.type}
                  </span>
                  <span className="text-[9.5px] text-subtle uppercase tracking-wider">Widget</span>
                </div>
                <div
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${Math.min(fields.length, 4)}, minmax(0, 1fr))` }}
                >
                  {fields.map((f) => (
                    <div
                      key={f}
                      className="rounded-md bg-surface/80 border border-line/60 px-1.5 py-1 text-center"
                    >
                      <div className="text-[11px] font-semibold text-ink tabular leading-tight">—</div>
                      <div className="text-[9.5px] text-subtle truncate uppercase mt-0.5">{f}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Runtime / nested badges */}
      {svc && (svc.nested || (svc.server && svc.container) || (svc.proxmoxNode && svc.proxmoxVMID) || svc.siteMonitor || svc.ping) && (
        <div className="flex flex-wrap gap-1">
          {svc.nested && (
            <span className="badge badge-warn">嵌套子分组 ({svc.nested_items?.length || 0})</span>
          )}
          {svc.server && svc.container && (
            <span className="badge badge-ok">
              <Box className="w-2.5 h-2.5" />
              {svc.container}
            </span>
          )}
          {svc.proxmoxNode && svc.proxmoxVMID && (
            <span className="badge badge-ok">
              <Server className="w-2.5 h-2.5" />
              PVE {svc.proxmoxVMID}
            </span>
          )}
          {(svc.siteMonitor || svc.ping) && (
            <span className="badge">
              <Activity className="w-2.5 h-2.5" />
              {svc.siteMonitor ? 'HTTP' : 'Ping'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

interface SortableItemCardProps {
  id: string;
  group: StudioGroup;
  item: ServiceItem | BookmarkItem;
  catalog: Record<string, ServiceWidgetSchema>;
  viewMode: 'grid' | 'list';
  batchMode: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMoveDir: (dir: -1 | 1) => void;
  isFirst: boolean;
  isLast: boolean;
}

function SortableItemCard({
  id,
  group,
  item,
  catalog,
  viewMode,
  batchMode,
  selected,
  onToggleSelect,
  onEdit,
  onDuplicate,
  onDelete,
  onMoveDir,
  isFirst,
  isLast,
}: SortableItemCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.25 : 1,
  };

  const isService = group.kind === 'services';
  const svc = isService ? (item as ServiceItem) : null;
  const bmk = !isService ? (item as BookmarkItem) : null;

  if (viewMode === 'grid') {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={`group relative card-interactive p-3.5 flex flex-col justify-between gap-2.5 ${
          selected ? 'border-accent ring-2 ring-accent/25' : ''
        }`}
      >
        {/* Top-right batch checkbox OR bottom-right floating hover actions (never covers title) */}
        {batchMode ? (
          <div className="absolute top-2.5 right-2.5 z-10">
            <button
              type="button"
              onClick={onToggleSelect}
              className="p-1 rounded-md text-accent"
              aria-label={`选择 ${item.name}`}
            >
              {selected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-muted" />}
            </button>
          </div>
        ) : (
          <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity glass-panel rounded-lg p-0.5 shadow-md">
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="p-1 rounded text-muted hover:text-ink cursor-grab active:cursor-grabbing"
              title="拖动排序或跨组移动"
              aria-label={`拖动 ${item.name}`}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="p-1 rounded text-muted hover:text-accent"
              title="编辑"
              aria-label={`编辑 ${item.name}`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              className="p-1 rounded text-muted hover:text-ink"
              title="复制"
              aria-label={`复制 ${item.name}`}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            {item.href && item.href.startsWith('http') && (
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1 rounded text-muted hover:text-accent"
                title={item.href}
                aria-label={`打开 ${item.name}`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onDelete}
              className="p-1 rounded text-muted hover:text-danger"
              title="删除"
              aria-label={`删除 ${item.name}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Clickable main body */}
        <button
          type="button"
          onClick={batchMode ? onToggleSelect : onEdit}
          className="text-left w-full focus:outline-none"
        >
          <CardVisualBody group={group} item={item} catalog={catalog} />
        </button>
      </div>
    );
  }

  // Compact list view
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-2.5 px-3.5 py-2.5 border-t border-line first:border-t-0 hover:bg-surface-2/50 transition-colors ${
        selected ? 'bg-accent-soft/45' : ''
      }`}
    >
      {batchMode ? (
        <button type="button" onClick={onToggleSelect} className="text-accent shrink-0">
          {selected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-muted" />}
        </button>
      ) : (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="p-1 text-subtle hover:text-ink cursor-grab active:cursor-grabbing shrink-0"
          title="拖动排序"
          aria-label={`拖动 ${item.name}`}
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={batchMode ? onToggleSelect : onEdit}
        className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
      >
        <ServiceIcon
          icon={item.icon}
          name={item.name}
          abbr={bmk?.abbr}
          kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[13.5px] text-ink truncate group-hover:text-accent">
              {item.name}
            </span>
            {svc?.widgets.map((w, wi) => (
              <span key={wi} className="hidden sm:inline-flex badge badge-accent">
                {w.type}
              </span>
            ))}
            {svc?.server && svc?.container && (
              <span className="hidden md:inline-flex badge badge-ok">{svc.container}</span>
            )}
            {svc?.proxmoxNode && svc?.proxmoxVMID && (
              <span className="hidden md:inline-flex badge badge-ok">PVE {svc.proxmoxVMID}</span>
            )}
          </div>
          {item.description && <div className="text-xs text-muted truncate">{item.description}</div>}
        </div>
      </button>

      {item.href && item.href.startsWith('http') && (
        <a
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden lg:inline-flex items-center gap-1 text-xs text-subtle hover:text-accent max-w-[220px] truncate font-mono"
          title={item.href}
        >
          <span className="truncate">{displayHost(item.href)}</span>
          <ExternalLink className="w-3 h-3 shrink-0" />
        </a>
      )}

      {!batchMode && (
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => onMoveDir(-1)}
            className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
            aria-label="上移"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={isLast}
            onClick={() => onMoveDir(1)}
            className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
            aria-label="下移"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="p-1.5 rounded text-muted hover:text-accent hover:bg-surface-2"
            aria-label={`编辑 ${item.name}`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="p-1.5 rounded text-muted hover:text-ink hover:bg-surface-2"
            aria-label={`复制 ${item.name}`}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1.5 rounded text-muted hover:text-danger hover:bg-surface-2"
            aria-label={`删除 ${item.name}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function DroppableGroupBody({
  group,
  viewMode,
  children,
}: {
  group: StudioGroup;
  viewMode: 'grid' | 'list';
  children: React.ReactNode;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `group-drop:${group.kind}:${group.index}` });
  return (
    <div
      ref={setNodeRef}
      className={`transition-colors ${viewMode === 'grid' ? 'p-4' : ''} ${
        isOver ? 'bg-accent-soft/35 ring-2 ring-inset ring-accent/40' : ''
      }`}
    >
      {children}
    </div>
  );
}

export function StudioPage() {
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [studio, setStudio] = useState<StudioState | null>(null);
  const [infoWidgets, setInfoWidgets] = useState<InfoWidgetItem[]>([]);
  const [catalog, setCatalog] = useState<Record<string, ServiceWidgetSchema>>({});
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<string>(searchParams.get('tab') || '*');
  const [kindFilter, setKindFilter] = useState<'all' | 'services' | 'bookmarks'>('all');
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('studio-view-mode') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [batchMode, setBatchMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [batchMoveGroup, setBatchMoveGroup] = useState<string>('');
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [snapshotting, setSnapshotting] = useState(false);
  const [draggingItem, setDraggingItem] = useState<{
    group: StudioGroup;
    item: ServiceItem | BookmarkItem;
  } | null>(null);

  // Drawers & modals
  const [groupDrawer, setGroupDrawer] = useState<{ open: boolean; group: StudioGroup | null }>({
    open: false,
    group: null,
  });
  const [serviceDrawer, setServiceDrawer] = useState<{
    open: boolean;
    groupIndex: number;
    item: ServiceItem | null;
    prefill?: ServicePrefill | null;
  }>({ open: false, groupIndex: 0, item: null });
  const [bookmarkDrawer, setBookmarkDrawer] = useState<{
    open: boolean;
    groupIndex: number;
    item: BookmarkItem | null;
  }>({ open: false, groupIndex: 0, item: null });
  const [tabModalOpen, setTabModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'services' | 'bookmarks';
    groupIndex: number;
    itemIndex: number;
    name: string;
  } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const loadAll = useCallback(async () => {
    try {
      const [s, cat, info] = await Promise.all([
        apiFetch<StudioState>('/studio'),
        apiFetch<{ catalog: Record<string, ServiceWidgetSchema> }>('/widgets/catalog'),
        apiFetch<{ items: InfoWidgetItem[] }>('/widgets/info'),
      ]);
      setStudio(s);
      setCatalog(cat.catalog || {});
      setInfoWidgets(info.items || []);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '加载首页内容失败。' });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle incoming prefill or Command Palette actions
  useEffect(() => {
    if (!studio) return;
    const state = location.state as {
      prefillService?: ServicePrefill;
      openNewGroup?: boolean;
      editItem?: { kind: 'services' | 'bookmarks'; groupIndex: number; itemIndex: number };
    } | null;
    const widgetParam = searchParams.get('newWidget');

    if (state?.openNewGroup) {
      setGroupDrawer({ open: true, group: null });
      navigate(location.pathname, { replace: true, state: null });
    } else if (state?.editItem) {
      const { kind, groupIndex, itemIndex } = state.editItem;
      const g = studio.groups.find((x) => x.kind === kind && x.index === groupIndex);
      const it = g?.items.find((x) => x.index === itemIndex);
      if (it) {
        if (kind === 'services') {
          setServiceDrawer({ open: true, groupIndex, item: it as ServiceItem, prefill: null });
        } else {
          setBookmarkDrawer({ open: true, groupIndex, item: it as BookmarkItem });
        }
      }
      navigate(location.pathname, { replace: true, state: null });
    } else if (state?.prefillService) {
      const svcGroups = studio.groups.filter((g) => g.kind === 'services');
      const targetIdx = state.prefillService.groupIndex ?? svcGroups[0]?.index ?? 0;
      setServiceDrawer({ open: true, groupIndex: targetIdx, item: null, prefill: state.prefillService });
      navigate(location.pathname, { replace: true, state: null });
    } else if (widgetParam) {
      const svcGroups = studio.groups.filter((g) => g.kind === 'services');
      setServiceDrawer({
        open: true,
        groupIndex: svcGroups[0]?.index ?? 0,
        item: null,
        prefill: { widgetType: widgetParam },
      });
      searchParams.delete('newWidget');
      setSearchParams(searchParams, { replace: true });
    }
  }, [studio, location.state, location.pathname, navigate, searchParams, setSearchParams]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setGroupDrawer({ open: true, group: null });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('studio-view-mode', mode);
    } catch {}
  };

  const stats = useMemo(() => {
    if (!studio) return { services: 0, bookmarks: 0, widgets: 0, groups: 0 };
    let services = 0;
    let bookmarks = 0;
    let widgets = 0;
    for (const g of studio.groups) {
      if (g.kind === 'services') {
        services += g.items.length;
        for (const it of g.items as ServiceItem[]) {
          widgets += it.widgets?.length || 0;
        }
      } else if (g.kind === 'bookmarks') {
        bookmarks += g.items.length;
      }
    }
    return { services, bookmarks, widgets, groups: studio.groups.length };
  }, [studio]);

  const hasCommonGroups = useMemo(
    () => Boolean(studio?.groups.some((g) => !g.layout.tab)),
    [studio]
  );

  const visibleGroups = useMemo(() => {
    if (!studio) return [];
    const term = query.trim().toLowerCase();
    return studio.groups
      .filter((g) => {
        if (kindFilter !== 'all' && g.kind !== kindFilter) return false;
        if (activeTab === '__common__' && g.layout.tab !== '') return false;
        if (activeTab !== '*' && activeTab !== '__common__' && g.layout.tab !== activeTab)
          return false;
        if (!term) return true;
        if (g.name.toLowerCase().includes(term)) return true;
        return g.items.some(
          (item) =>
            item.name.toLowerCase().includes(term) ||
            (item.description || '').toLowerCase().includes(term) ||
            (item.href || '').toLowerCase().includes(term)
        );
      })
      .map((g) => {
        if (!term || g.name.toLowerCase().includes(term)) return g;
        return {
          ...g,
          items: g.items.filter(
            (item) =>
              item.name.toLowerCase().includes(term) ||
              (item.description || '').toLowerCase().includes(term) ||
              (item.href || '').toLowerCase().includes(term)
          ),
        };
      });
  }, [studio, kindFilter, activeTab, query]);

  const handleMoveGroupDir = async (group: StudioGroup, dir: -1 | 1) => {
    if (!studio) return;
    const allNames = studio.groups.map((g) => g.name);
    const visibleIdx = visibleGroups.findIndex((g) => g.id === group.id);
    const swapWith = visibleGroups[visibleIdx + dir];
    if (!swapWith) return;
    const idxA = allNames.indexOf(group.name);
    const idxB = allNames.indexOf(swapWith.name);
    if (idxA < 0 || idxB < 0) return;
    const ordered = arrayMove(allNames, idxA, idxB);

    const prev = studio;
    setStudio({ ...studio, groups: arrayMove(studio.groups, idxA, idxB) });
    try {
      const next = await apiFetch<StudioState>('/studio/groups/reorder', {
        method: 'POST',
        body: { revision: studio.revision, ordered_names: ordered },
      });
      setStudio(next);
    } catch (err: any) {
      setStudio(prev);
      pushToast({ kind: 'error', message: err?.message || '调整分组顺序失败。' });
    }
  };

  const handleMoveItem = async (
    kind: 'services' | 'bookmarks',
    sourceGroup: number,
    sourceIndex: number,
    targetGroup: number,
    targetIndex: number
  ) => {
    if (!studio) return;
    if (sourceGroup === targetGroup && sourceIndex === targetIndex) return;
    const prev = studio;

    const nextGroups = studio.groups.map((g) => ({ ...g, items: [...g.items] }));
    const srcG = nextGroups.find((g) => g.kind === kind && g.index === sourceGroup);
    const dstG = nextGroups.find((g) => g.kind === kind && g.index === targetGroup);
    if (srcG && dstG && srcG.items[sourceIndex]) {
      const [moved] = srcG.items.splice(sourceIndex, 1);
      dstG.items.splice(Math.max(0, Math.min(targetIndex, dstG.items.length)), 0, moved);
      srcG.items = srcG.items.map((it, idx) => ({ ...it, index: idx }));
      dstG.items = dstG.items.map((it, idx) => ({ ...it, index: idx }));
      setStudio({ ...studio, groups: nextGroups });
    }

    try {
      const next = await apiFetch<StudioState>(`/studio/items/${kind}/move`, {
        method: 'POST',
        body: {
          revision: studio.revision,
          source_group: sourceGroup,
          source_index: sourceIndex,
          target_group: targetGroup,
          target_index: targetIndex,
        },
      });
      setStudio(next);
    } catch (err: any) {
      setStudio(prev);
      pushToast({ kind: 'error', message: err?.message || '移动条目失败。' });
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    if (!studio) return;
    const parts = String(event.active.id).split(':');
    if (parts[0] === 'item') {
      const g = studio.groups.find((x) => x.kind === parts[1] && x.index === Number(parts[2]));
      const it = g?.items.find((x) => x.index === Number(parts[3]));
      if (g && it) setDraggingItem({ group: g, item: it });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingItem(null);
    const { active, over } = event;
    if (!over || active.id === over.id || !studio) return;

    const activeParts = String(active.id).split(':');
    const overParts = String(over.id).split(':');
    if (activeParts[0] !== 'item') return;
    const kind = activeParts[1] as 'services' | 'bookmarks';

    if (overParts[0] === 'item' && overParts[1] === kind) {
      handleMoveItem(kind, Number(activeParts[2]), Number(activeParts[3]), Number(overParts[2]), Number(overParts[3]));
    } else if (overParts[0] === 'group-drop' && overParts[1] === kind) {
      const targetGroupIdx = Number(overParts[2]);
      const dstGroup = studio.groups.find((g) => g.kind === kind && g.index === targetGroupIdx);
      handleMoveItem(kind, Number(activeParts[2]), Number(activeParts[3]), targetGroupIdx, dstGroup?.items.length || 0);
    }
  };

  const handleDuplicate = async (kind: 'services' | 'bookmarks', groupIndex: number, itemIndex: number) => {
    if (!studio) return;
    try {
      const next = await apiFetch<StudioState>(
        `/studio/items/${kind}/${groupIndex}/${itemIndex}/duplicate`,
        { method: 'POST', body: { revision: studio.revision } }
      );
      setStudio(next);
      pushToast({ kind: 'success', message: '已复制条目。', undoBackupId: next.backup_id, onUndoSuccess: loadAll });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '复制失败。' });
    }
  };

  const handleDeleteItem = async () => {
    if (!studio || !deleteTarget) return;
    try {
      const next = await apiFetch<StudioState>(
        `/studio/items/${deleteTarget.kind}/${deleteTarget.groupIndex}/${deleteTarget.itemIndex}`,
        { method: 'DELETE', body: { revision: studio.revision } }
      );
      setStudio(next);
      const deletedName = deleteTarget.name;
      setDeleteTarget(null);
      pushToast({
        kind: 'success',
        message: `已删除「${deletedName}」。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除失败。' });
    }
  };

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const runBatchAction = async (action: 'delete' | 'move') => {
    if (!studio || selectedKeys.size === 0) return;
    const items = Array.from(selectedKeys).map((k) => {
      const [kind, gi, ii] = k.split(':');
      return { kind: kind as 'services' | 'bookmarks', group_index: Number(gi), item_index: Number(ii) };
    });
    if (action === 'move' && !batchMoveGroup) {
      pushToast({ kind: 'error', message: '请先选择目标分组。' });
      return;
    }
    try {
      const next = await apiFetch<StudioState>('/studio/items/batch', {
        method: 'POST',
        body: {
          revision: studio.revision,
          action,
          items,
          target_group: action === 'move' ? Number(batchMoveGroup) : null,
        },
      });
      setStudio(next);
      setSelectedKeys(new Set());
      setBatchMode(false);
      pushToast({
        kind: 'success',
        message: action === 'delete' ? `已批量删除 ${items.length} 个条目。` : `已批量移动 ${items.length} 个条目。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '批量操作失败。' });
    }
  };

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    try {
      const next = await apiFetch<StudioState>('/studio/seed-demo', { method: 'POST' });
      setStudio(next);
      const info = await apiFetch<{ items: InfoWidgetItem[] }>('/widgets/info');
      setInfoWidgets(info.items || []);
      pushToast({
        kind: 'success',
        message: '已加载 Homelab 示例模板！所有卡片均可直接点击编辑或拖拽。',
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '加载示例模板失败。' });
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleQuickSnapshot = async () => {
    setSnapshotting(true);
    try {
      const res = await apiFetch<any>('/backups/snapshot', {
        method: 'POST',
        body: { note: 'Studio 快捷快照' },
      });
      pushToast({ kind: 'success', message: `已创建完整配置快照 ${res.backup_id}。` });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '创建快照失败。' });
    } finally {
      setSnapshotting(false);
    }
  };

  if (loading || !studio) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 card animate-pulse" />
          ))}
        </div>
        <div className="h-56 card animate-pulse" />
      </div>
    );
  }

  const selectedKinds = new Set(Array.from(selectedKeys).map((k) => k.split(':')[0]));
  const batchSingleKind = selectedKinds.size === 1 ? Array.from(selectedKinds)[0] : null;

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
      <div className="space-y-5 min-w-0">
      {/* Header Row */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink flex items-center gap-2.5">
            <span>{studio.global_settings.title || 'Homepage'}</span>
            <span className="badge badge-accent font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              Studio 画布
            </span>
          </h1>
          <p className="text-sm text-muted mt-1">
            点击任意卡片即时抽屉编辑 · 拖动卡片跨组重排 · 按 <kbd className="px-1.5 py-0.5 rounded bg-surface-2 border border-line text-xs">⌘K</kbd> 全局搜索
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button type="button" className="btn btn-secondary" onClick={() => setTabModalOpen(true)}>
            <Layers className="w-4 h-4" />
            管理标签 ({studio.tabs.length})
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setGroupDrawer({ open: true, group: null })}
          >
            <FolderPlus className="w-4 h-4" />
            新建分组
          </button>
        </div>
      </header>

      {/* Bento Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: '服务卡片',
            val: stats.services,
            icon: Server,
            color: 'text-indigo-500 bg-indigo-500/12 border-indigo-500/20',
            onClick: () => setKindFilter(kindFilter === 'services' ? 'all' : 'services'),
            active: kindFilter === 'services',
          },
          {
            label: '书签入口',
            val: stats.bookmarks,
            icon: Bookmark,
            color: 'text-amber-500 bg-amber-500/12 border-amber-500/20',
            onClick: () => setKindFilter(kindFilter === 'bookmarks' ? 'all' : 'bookmarks'),
            active: kindFilter === 'bookmarks',
          },
          {
            label: '已挂服务组件',
            val: stats.widgets,
            icon: Blocks,
            color: 'text-violet-500 bg-violet-500/12 border-violet-500/20',
            onClick: () => navigate('/widget-center'),
            active: false,
          },
          {
            label: '分组与标签',
            val: `${stats.groups} 组 · ${studio.tabs.length} 标签`,
            icon: Layers,
            color: 'text-sky-500 bg-sky-500/12 border-sky-500/20',
            onClick: () => setTabModalOpen(true),
            active: false,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className={`card-interactive p-3.5 flex items-center gap-3 text-left ${
                card.active ? 'border-accent ring-2 ring-accent/20' : ''
              }`}
            >
              <span className={`w-10 h-10 rounded-xl border grid place-items-center shrink-0 ${card.color}`}>
                <Icon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] text-muted">{card.label}</div>
                <div className="text-base font-semibold text-ink tabular truncate mt-0.5">{card.val}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Homepage Header Bar Preview (Top Info Widgets) */}
      {infoWidgets.length > 0 && (
        <div className="card px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-500/[0.06] via-transparent to-sky-500/[0.06]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-subtle inline-flex items-center gap-1 mr-1">
              <PanelTop className="w-3.5 h-3.5 text-accent" />
              页头组件预览
            </span>
            {infoWidgets.map((w) => (
              <button
                key={w.index}
                type="button"
                onClick={() => navigate('/widgets')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface/80 border border-line hover:border-accent/40 text-xs text-ink transition-colors"
                title="点击前往顶部组件编辑"
              >
                {w.type === 'datetime' ? (
                  <Clock className="w-3 h-3 text-sky-500" />
                ) : w.type === 'search' ? (
                  <Search className="w-3 h-3 text-indigo-500" />
                ) : w.type === 'resources' || w.type === 'glances' ? (
                  <Cpu className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Sparkles className="w-3 h-3 text-violet-500" />
                )}
                <span className="font-medium">{w.title}</span>
                <span className="text-muted text-[11px] max-w-[140px] truncate">{w.summary}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => navigate('/widgets')}
            className="text-xs text-accent hover:underline shrink-0"
          >
            编辑页头 →
          </button>
        </div>
      )}

      {/* Homepage Tab Strip */}
      {(studio.tabs.length > 0 || hasCommonGroups) && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('*')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
              activeTab === '*'
                ? 'bg-accent text-white shadow-[0_4px_14px_-3px_rgba(99,102,241,0.55)]'
                : 'card hover:border-line-strong text-muted hover:text-ink'
            }`}
          >
            全部标签 <span className="ml-1 opacity-80 tabular">{studio.groups.length}</span>
          </button>
          {hasCommonGroups && studio.tabs.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('__common__')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                activeTab === '__common__'
                  ? 'bg-accent text-white shadow-[0_4px_14px_-3px_rgba(99,102,241,0.55)]'
                  : 'card hover:border-line-strong text-muted hover:text-ink'
              }`}
            >
              公共分组
            </button>
          )}
          {studio.tabs.map((tab) => (
            <button
              key={tab.name}
              type="button"
              onClick={() => setActiveTab(tab.name)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                activeTab === tab.name
                  ? 'bg-accent text-white shadow-[0_4px_14px_-3px_rgba(99,102,241,0.55)]'
                  : 'card hover:border-line-strong text-muted hover:text-ink'
              }`}
            >
              {tab.name}
              <span className="ml-1.5 opacity-80 tabular">{tab.group_count}</span>
            </button>
          ))}
        </div>
      )}

      {/* Filter & View Bar */}
      <div className="card p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <SegmentedControl
          value={kindFilter}
          onChange={setKindFilter}
          options={[
            { value: 'all', label: '全部', count: stats.services + stats.bookmarks },
            { value: 'services', label: '服务', count: stats.services },
            { value: 'bookmarks', label: '书签', count: stats.bookmarks },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              className="input pl-8 h-8 text-xs"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="过滤当前画布…"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                aria-label="清空搜索"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setBatchMode((prev) => !prev);
              setSelectedKeys(new Set());
            }}
            className={`btn btn-sm ${batchMode ? 'btn-primary' : 'btn-secondary'}`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {batchMode ? '退出批量' : '批量管理'}
          </button>

          <SegmentedControl
            value={viewMode}
            onChange={toggleViewMode}
            options={[
              { value: 'grid', label: '画布', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
              { value: 'list', label: '列表', icon: <List className="w-3.5 h-3.5" /> },
            ]}
          />
        </div>
      </div>

      {/* Batch Action Bar */}
      {batchMode && (
        <div className="card px-4 py-2.5 border-accent/40 bg-accent-soft/45 flex flex-wrap items-center justify-between gap-3 anim-fade">
          <span className="text-xs font-medium text-ink">
            已选择 <b className="tabular">{selectedKeys.size}</b> 个条目
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {batchSingleKind && (
              <>
                <select
                  className="select h-8 w-44 text-xs"
                  value={batchMoveGroup}
                  onChange={(e) => setBatchMoveGroup(e.target.value)}
                >
                  <option value="">移动到分组…</option>
                  {studio.groups
                    .filter((g) => g.kind === batchSingleKind)
                    .map((g) => (
                      <option key={g.id} value={g.index}>
                        {g.name}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={!batchMoveGroup || selectedKeys.size === 0}
                  onClick={() => runBatchAction('move')}
                >
                  批量移动
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn-sm btn-danger-outline"
              disabled={selectedKeys.size === 0}
              onClick={() => runBatchAction('delete')}
            >
              <Trash2 className="w-3.5 h-3.5" />
              批量删除
            </button>
          </div>
        </div>
      )}

      {/* Groups Canvas */}
      {visibleGroups.length === 0 ? (
        query ? (
          <div className="card p-12 text-center space-y-3 border-dashed">
            <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent grid place-items-center mx-auto">
              <Search className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-ink">没有匹配的分组或条目</h2>
            <p className="text-sm text-muted">清空筛选词即可恢复全部内容。</p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setQuery('');
                setKindFilter('all');
                setActiveTab('*');
              }}
            >
              重置筛选
            </button>
          </div>
        ) : (
          <div className="card p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-line">
              <div className="space-y-1.5 max-w-xl">
                <span className="badge badge-accent">
                  <Sparkles className="w-3 h-3" />
                  快速开始引导
                </span>
                <h2 className="text-lg font-bold text-ink">当前配置目录中还没有 Homepage 分组</h2>
                <p className="text-sm text-muted leading-relaxed">
                  正在读取目录：
                  <code className="mx-1 px-2 py-0.5 rounded-md bg-surface-2 border border-line text-ink text-xs font-mono">
                    {studio.config_dir || '/config'}
                  </code>
                  。如果你已有 Homepage 配置文件，请通过环境变量 <code>HOMEPAGE_CONFIG_DIR</code> 指向真实目录；也可以立即从下方快速开始：
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={seedingDemo}
                onClick={handleSeedDemo}
              >
                <Wand2 className="w-4 h-4" />
                {seedingDemo ? '正在填充模板…' : '一键加载 Homelab 示例模板'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => setGroupDrawer({ open: true, group: null })}
                className="card-interactive p-5 text-left space-y-2.5 bg-surface-2/40"
              >
                <span className="w-10 h-10 rounded-xl bg-accent-soft text-accent border border-accent/25 grid place-items-center">
                  <FolderPlus className="w-5 h-5" />
                </span>
                <div className="text-sm font-semibold text-ink">1. 新建空白分组</div>
                <p className="text-xs text-muted leading-relaxed">
                  手动创建服务或书签分组，配置多标签页、列数与卡片布局。
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate('/docker')}
                className="card-interactive p-5 text-left space-y-2.5 bg-surface-2/40"
              >
                <span className="w-10 h-10 rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400 border border-cyan-500/25 grid place-items-center">
                  <Box className="w-5 h-5" />
                </span>
                <div className="text-sm font-semibold text-ink">2. 从 Docker 容器导入</div>
                <p className="text-xs text-muted leading-relaxed">
                  连接只读 Docker Proxy，自动识别 40+ 常见应用图标与 Widget 一键导入。
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate('/widget-center')}
                className="card-interactive p-5 text-left space-y-2.5 bg-surface-2/40"
              >
                <span className="w-10 h-10 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 border border-violet-500/25 grid place-items-center">
                  <Blocks className="w-5 h-5" />
                </span>
                <div className="text-sm font-semibold text-ink">3. 从 160+ Widget 模板创建</div>
                <p className="text-xs text-muted leading-relaxed">
                  按官方 Service Widget 目录挑选 Jellyfin、Proxmox、Portainer 等卡片模板。
                </p>
              </button>
            </div>
          </div>
        )
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setDraggingItem(null)}
        >
          <div className="space-y-5">
            {visibleGroups.map((group, gIdx) => {
              const isCollapsed = Boolean(collapsedGroups[group.id]) && !query;
              const cols = group.layout.columns || (group.kind === 'bookmarks' ? 4 : 3);
              const gridColsClass =
                cols <= 1
                  ? 'grid-cols-1'
                  : cols === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : cols === 3
                      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';
              const itemIds = group.items.map(
                (item) => `item:${group.kind}:${group.index}:${item.index}`
              );

              return (
                <section key={group.id} className="card overflow-hidden">
                  <header className="px-4 py-3 bg-surface-2/45 border-b border-line flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                        }
                        className="p-1 rounded-md text-muted hover:text-ink hover:bg-surface-2"
                        aria-label={isCollapsed ? '展开分组' : '折叠分组'}
                      >
                        {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>

                      {group.layout.icon ? (
                        <ServiceIcon
                          icon={group.layout.icon}
                          name={group.name}
                          kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
                          size="sm"
                        />
                      ) : (
                        <span
                          className={`w-7 h-7 rounded-lg grid place-items-center shrink-0 border ${
                            group.kind === 'bookmarks'
                              ? 'bg-amber-500/12 text-amber-500 border-amber-500/20'
                              : group.kind === 'layout'
                                ? 'bg-surface-2 text-muted border-line'
                                : 'bg-accent-soft text-accent border-accent/20'
                          }`}
                        >
                          {group.kind === 'bookmarks' ? (
                            <Bookmark className="w-3.5 h-3.5" />
                          ) : group.kind === 'layout' ? (
                            <Layers className="w-3.5 h-3.5" />
                          ) : (
                            <Server className="w-3.5 h-3.5" />
                          )}
                        </span>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <h2 className="text-[14px] font-semibold text-ink truncate">{group.name}</h2>
                        <span className="badge tabular">
                          {group.kind === 'services' ? '服务' : group.kind === 'bookmarks' ? '书签' : '仅布局'} · {group.items.length}
                        </span>
                        {group.layout.tab && <span className="badge badge-accent">Tab: {group.layout.tab}</span>}
                        {(group.layout.style || group.layout.columns) && (
                          <span className="badge">
                            {group.layout.style || 'auto'}
                            {group.layout.columns ? ` · ${group.layout.columns}列` : ''}
                          </span>
                        )}
                        {group.ambiguous && <span className="badge badge-warn">重名分组</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {group.kind !== 'layout' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => {
                            if (group.kind === 'services') {
                              setServiceDrawer({ open: true, groupIndex: group.index, item: null, prefill: null });
                            } else {
                              setBookmarkDrawer({ open: true, groupIndex: group.index, item: null });
                            }
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          添加{group.kind === 'services' ? '服务' : '书签'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={gIdx === 0}
                        onClick={() => handleMoveGroupDir(group, -1)}
                        className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
                        title="上移分组"
                        aria-label={`上移分组 ${group.name}`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={gIdx === visibleGroups.length - 1}
                        onClick={() => handleMoveGroupDir(group, 1)}
                        className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
                        title="下移分组"
                        aria-label={`下移分组 ${group.name}`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {group.kind !== 'layout' && !group.ambiguous && (
                        <button
                          type="button"
                          onClick={() => setGroupDrawer({ open: true, group })}
                          className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
                          title="分组设置"
                          aria-label={`${group.name} 的分组设置`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </header>

                  {!isCollapsed && (
                    <DroppableGroupBody group={group} viewMode={viewMode}>
                      {group.kind === 'layout' ? (
                        <div className="p-4 text-xs text-muted">
                          此分组仅在 <code>settings.yaml</code> 中定义了布局。
                        </div>
                      ) : group.items.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-line-strong/60 p-7 text-center text-xs text-muted">
                          暂无{group.kind === 'services' ? '服务' : '书签'} — 可直接将其他分组的卡片拖入此处，或点击右上角添加。
                        </div>
                      ) : (
                        <SortableContext
                          items={itemIds}
                          strategy={viewMode === 'grid' ? rectSortingStrategy : verticalListSortingStrategy}
                        >
                          <div className={viewMode === 'grid' ? `grid gap-3 ${gridColsClass}` : ''}>
                            {group.items.map((item, idx) => {
                              const key = `${group.kind}:${group.index}:${item.index}`;
                              return (
                                <SortableItemCard
                                  key={`item:${key}`}
                                  id={`item:${key}`}
                                  group={group}
                                  item={item}
                                  catalog={catalog}
                                  viewMode={viewMode}
                                  batchMode={batchMode}
                                  selected={selectedKeys.has(key)}
                                  onToggleSelect={() => toggleSelectKey(key)}
                                  onEdit={() => {
                                    if (group.kind === 'services') {
                                      const svc = item as ServiceItem;
                                      if (svc.nested || svc.invalid) {
                                        navigate('/yaml?file=services.yaml');
                                      } else {
                                        setServiceDrawer({
                                          open: true,
                                          groupIndex: group.index,
                                          item: svc,
                                          prefill: null,
                                        });
                                      }
                                    } else {
                                      setBookmarkDrawer({
                                        open: true,
                                        groupIndex: group.index,
                                        item: item as BookmarkItem,
                                      });
                                    }
                                  }}
                                  onDuplicate={() =>
                                    handleDuplicate(group.kind as 'services' | 'bookmarks', group.index, item.index)
                                  }
                                  onDelete={() =>
                                    setDeleteTarget({
                                      kind: group.kind as 'services' | 'bookmarks',
                                      groupIndex: group.index,
                                      itemIndex: item.index,
                                      name: item.name,
                                    })
                                  }
                                  onMoveDir={(dir) =>
                                    handleMoveItem(
                                      group.kind as 'services' | 'bookmarks',
                                      group.index,
                                      item.index,
                                      group.index,
                                      item.index + dir
                                    )
                                  }
                                  isFirst={idx === 0}
                                  isLast={idx === group.items.length - 1}
                                />
                              );
                            })}
                          </div>
                        </SortableContext>
                      )}
                    </DroppableGroupBody>
                  )}
                </section>
              );
            })}
          </div>

          {/* Floating Glass DragOverlay */}
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
            {draggingItem && (
              <div className="glass-panel rounded-xl p-3.5 w-72 border-accent/60 shadow-2xl rotate-[1deg]">
                <CardVisualBody group={draggingItem.group} item={draggingItem.item} catalog={catalog} isOverlay />
              </div>
            )}
          </DragOverlay>
        </DndContext>
      )}

      {/* Drawers & Modals */}
      <GroupDrawer
        open={groupDrawer.open}
        studio={studio}
        editingGroup={groupDrawer.group}
        defaultTab={activeTab !== '*' && activeTab !== '__common__' ? activeTab : ''}
        onSaved={setStudio}
        onClose={() => setGroupDrawer({ open: false, group: null })}
      />

      <ServiceDrawer
        open={serviceDrawer.open}
        studio={studio}
        groupIndex={serviceDrawer.groupIndex}
        editingItem={serviceDrawer.item}
        prefill={serviceDrawer.prefill}
        catalog={catalog}
        onSaved={setStudio}
        onClose={() => setServiceDrawer((prev) => ({ ...prev, open: false }))}
      />

      <BookmarkDrawer
        open={bookmarkDrawer.open}
        studio={studio}
        groupIndex={bookmarkDrawer.groupIndex}
        editingItem={bookmarkDrawer.item}
        onSaved={setStudio}
        onClose={() => setBookmarkDrawer((prev) => ({ ...prev, open: false }))}
      />

      <TabManagerModal
        open={tabModalOpen}
        studio={studio}
        onUpdated={setStudio}
        onClose={() => setTabModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`删除「${deleteTarget?.name || ''}」？`}
        description="条目将从配置文件中移除，删除后可在右上角通知栏一键撤销。"
        confirmLabel="删除"
        onConfirm={handleDeleteItem}
        onClose={() => setDeleteTarget(null)}
      />
      </div>

      {/* Docked Right Studio Inspector Panel (fills wide screens cleanly with live context & quick actions) */}
      <aside className="hidden xl:flex flex-col gap-4 sticky top-20">
        {/* Workspace Status */}
        <section className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-accent" />
              配置工作区
            </h2>
            <span className="badge badge-ok">实时同步</span>
          </div>
          <div className="rounded-lg bg-surface-2 border border-line px-3 py-2 text-xs font-mono text-ink break-all">
            {studio.config_dir || '/config'}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn btn-sm btn-secondary w-full"
              disabled={snapshotting}
              onClick={handleQuickSnapshot}
            >
              <Archive className="w-3.5 h-3.5" />
              {snapshotting ? '备份中…' : '创建快照'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary w-full"
              onClick={() => navigate('/yaml?file=services.yaml')}
            >
              <Code2 className="w-3.5 h-3.5" />
              编辑 YAML
            </button>
          </div>
        </section>

        {/* Live Structure Outline */}
        <section className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">结构大纲</h2>
            <span className="text-xs text-muted tabular">{studio.groups.length} 组</span>
          </div>
          {studio.groups.length === 0 ? (
            <div className="text-xs text-muted py-3 space-y-2.5">
              <p>尚未创建分组。你可以点击左侧「一键加载 Homelab 示例模板」快速体验完整画布。</p>
              <button
                type="button"
                className="btn btn-sm btn-primary w-full"
                disabled={seedingDemo}
                onClick={handleSeedDemo}
              >
                <Wand2 className="w-3.5 h-3.5" />
                {seedingDemo ? '加载中…' : '加载示例模板'}
              </button>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
              {studio.groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    if (g.kind !== 'layout' && !g.ambiguous) {
                      setGroupDrawer({ open: true, group: g });
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-surface-2 border border-transparent hover:border-line text-left transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        g.kind === 'bookmarks'
                          ? 'bg-amber-500'
                          : g.kind === 'layout'
                            ? 'bg-subtle'
                            : 'bg-accent'
                      }`}
                    />
                    <span className="text-xs font-medium text-ink truncate">{g.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {g.layout.tab && (
                      <span className="text-[10.5px] text-accent bg-accent-soft px-1.5 py-0.5 rounded">
                        {g.layout.tab}
                      </span>
                    )}
                    <span className="text-xs text-muted tabular">{g.items.length}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Quick Integration Links */}
        <section className="card p-4 space-y-2">
          <h2 className="text-sm font-semibold text-ink mb-2">快捷入口</h2>
          {[
            { label: '顶部页头组件', sub: `${infoWidgets.length} 个已启用`, to: '/widgets', icon: PanelTop },
            { label: 'Docker 容器发现', sub: `${studio.docker_servers.length} 台主机`, to: '/docker', icon: Box },
            { label: 'Proxmox 资源', sub: `${studio.proxmox_nodes.length} 个节点`, to: '/proxmox', icon: Server },
            { label: 'Widget 模板库', sub: '160+ 官方组件', to: '/widget-center', icon: Blocks },
          ].map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.to}
                type="button"
                onClick={() => navigate(row.to)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-surface-2 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 text-muted shrink-0" />
                  <span className="text-xs font-medium text-ink truncate">{row.label}</span>
                </div>
                <span className="text-[11px] text-subtle shrink-0">{row.sub}</span>
              </button>
            );
          })}
        </section>
      </aside>
    </div>
  );
}
