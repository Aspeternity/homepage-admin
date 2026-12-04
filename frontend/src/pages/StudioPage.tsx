import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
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
  ArrowDown,
  ArrowUp,
  Blocks,
  Bookmark,
  Box,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FolderPlus,
  GripVertical,
  Layers,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Server,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type {
  BookmarkItem,
  ServiceItem,
  ServiceWidgetSchema,
  StudioGroup,
  StudioState,
} from '@/types';
import { ServiceIcon } from '@/components/ServiceIcon';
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

interface SortableItemCardProps {
  id: string;
  group: StudioGroup;
  item: ServiceItem | BookmarkItem;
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
    opacity: isDragging ? 0.45 : 1,
  };

  const isService = group.kind === 'services';
  const svc = isService ? (item as ServiceItem) : null;
  const bmk = !isService ? (item as BookmarkItem) : null;

  if (viewMode === 'grid') {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={`group relative rounded-xl border p-3.5 bg-surface hover:border-line-strong transition-all flex flex-col gap-2.5 ${
          selected ? 'border-accent ring-2 ring-accent/20' : 'border-line'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {batchMode ? (
            <button
              type="button"
              onClick={onToggleSelect}
              className="mt-1 text-accent shrink-0"
              aria-label={`选择 ${item.name}`}
            >
              {selected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-muted" />}
            </button>
          ) : (
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="mt-1 p-0.5 -ml-1 text-subtle hover:text-ink cursor-grab active:cursor-grabbing shrink-0"
              title="拖动调整顺序"
              aria-label={`拖动 ${item.name}`}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={batchMode ? onToggleSelect : onEdit}
            className="flex items-start gap-2.5 flex-1 min-w-0 text-left"
          >
            <ServiceIcon
              icon={item.icon}
              name={item.name}
              abbr={bmk?.abbr}
              kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[13.5px] text-ink truncate group-hover:text-accent transition-colors">
                {item.name}
              </div>
              {item.description ? (
                <div className="text-xs text-muted line-clamp-1 mt-0.5">{item.description}</div>
              ) : item.href ? (
                <div className="text-[11px] text-subtle truncate mt-0.5">{displayHost(item.href)}</div>
              ) : null}
            </div>
          </button>

          {item.href && item.href.startsWith('http') && (
            <a
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1 rounded-md text-subtle hover:text-accent hover:bg-surface-2 shrink-0"
              title={item.href}
              aria-label={`打开 ${item.name}`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {/* Rich telemetry / integration badges */}
        {svc && (
          <div className="flex flex-wrap gap-1">
            {svc.nested && <span className="badge badge-warn">嵌套子分组 ({svc.nested_items?.length || 0})</span>}
            {svc.widgets.map((w, wi) => (
              <span key={wi} className="badge badge-accent">
                <Blocks className="w-2.5 h-2.5" />
                {w.type}
              </span>
            ))}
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
                {svc.siteMonitor ? 'HTTP 监控' : 'Ping'}
              </span>
            )}
          </div>
        )}

        {/* Quick actions bar */}
        {!batchMode && (
          <div className="flex items-center justify-between pt-1.5 border-t border-line/60 opacity-85 group-hover:opacity-100">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => onMoveDir(-1)}
                className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
                title="前移"
                aria-label="前移"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={isLast}
                onClick={() => onMoveDir(1)}
                className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
                title="后移"
                aria-label="后移"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onEdit}
                className="p-1 rounded text-muted hover:text-accent hover:bg-surface-2"
                title="编辑"
                aria-label={`编辑 ${item.name}`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onDuplicate}
                className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2"
                title="复制"
                aria-label={`复制 ${item.name}`}
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onDelete}
                className="p-1 rounded text-muted hover:text-danger hover:bg-surface-2"
                title="删除"
                aria-label={`删除 ${item.name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Compact list row view
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-2.5 px-3 py-2 border-t border-line first:border-t-0 hover:bg-surface-2/50 transition-colors ${
        selected ? 'bg-accent-soft/50' : ''
      }`}
    >
      {batchMode ? (
        <button
          type="button"
          onClick={onToggleSelect}
          className="text-accent shrink-0"
          aria-label={`选择 ${item.name}`}
        >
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
            <span className="font-medium text-sm text-ink truncate group-hover:text-accent">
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
          {item.description && (
            <div className="text-xs text-muted truncate">{item.description}</div>
          )}
        </div>
      </button>

      {item.href && item.href.startsWith('http') && (
        <a
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden lg:inline-flex items-center gap-1 text-xs text-subtle hover:text-accent max-w-[220px] truncate"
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
            title="上移"
            aria-label="上移"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={isLast}
            onClick={() => onMoveDir(1)}
            className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
            title="下移"
            aria-label="下移"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="p-1.5 rounded text-muted hover:text-accent hover:bg-surface-2"
            title="编辑"
            aria-label={`编辑 ${item.name}`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="p-1.5 rounded text-muted hover:text-ink hover:bg-surface-2"
            title="复制"
            aria-label={`复制 ${item.name}`}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1.5 rounded text-muted hover:text-danger hover:bg-surface-2"
            title="删除"
            aria-label={`删除 ${item.name}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export function StudioPage() {
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [studio, setStudio] = useState<StudioState | null>(null);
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
      const [s, cat] = await Promise.all([
        apiFetch<StudioState>('/studio'),
        apiFetch<{ catalog: Record<string, ServiceWidgetSchema> }>('/widgets/catalog'),
      ]);
      setStudio(s);
      setCatalog(cat.catalog || {});
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '加载首页内容失败。' });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle incoming prefill from Widget Center or Docker Discovery
  useEffect(() => {
    if (!studio) return;
    const state = location.state as { prefillService?: ServicePrefill } | null;
    const widgetParam = searchParams.get('newWidget');
    if (state?.prefillService) {
      const svcGroups = studio.groups.filter((g) => g.kind === 'services');
      const targetIdx = state.prefillService.groupIndex ?? svcGroups[0]?.index ?? 0;
      setServiceDrawer({
        open: true,
        groupIndex: targetIdx,
        item: null,
        prefill: state.prefillService,
      });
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

  // Keyboard shortcuts: '/' focuses search, 'n' opens new group when not typing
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

  const totalItems = useMemo(
    () => studio?.groups.reduce((acc, g) => acc + g.items.length, 0) || 0,
    [studio]
  );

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

    // Optimistic reorder
    const prev = studio;
    const reorderedGroups = arrayMove(studio.groups, idxA, idxB);
    setStudio({ ...studio, groups: reorderedGroups });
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

    // Optimistic local state update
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

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !studio) return;
    // Item IDs format: "item:{kind}:{groupIndex}:{itemIndex}"
    const activeParts = String(active.id).split(':');
    const overParts = String(over.id).split(':');
    if (activeParts[0] === 'item' && overParts[0] === 'item') {
      const kind = activeParts[1] as 'services' | 'bookmarks';
      if (overParts[1] !== kind) return;
      handleMoveItem(
        kind,
        Number(activeParts[2]),
        Number(activeParts[3]),
        Number(overParts[2]),
        Number(overParts[3])
      );
    }
  };

  const handleDuplicate = async (
    kind: 'services' | 'bookmarks',
    groupIndex: number,
    itemIndex: number
  ) => {
    if (!studio) return;
    try {
      const next = await apiFetch<StudioState>(
        `/studio/items/${kind}/${groupIndex}/${itemIndex}/duplicate`,
        { method: 'POST', body: { revision: studio.revision } }
      );
      setStudio(next);
      pushToast({
        kind: 'success',
        message: '已复制条目。',
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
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

  const parseSelectedRefs = () =>
    Array.from(selectedKeys).map((k) => {
      const [kind, gi, ii] = k.split(':');
      return {
        kind: kind as 'services' | 'bookmarks',
        group_index: Number(gi),
        item_index: Number(ii),
      };
    });

  const runBatchAction = async (action: 'delete' | 'move') => {
    if (!studio || selectedKeys.size === 0) return;
    const items = parseSelectedRefs();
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

  if (loading || !studio) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-9 w-56 rounded-lg bg-surface-2" />
        <div className="h-12 rounded-xl bg-surface-2" />
        <div className="h-56 rounded-xl bg-surface-2" />
      </div>
    );
  }

  const selectedKinds = new Set(Array.from(selectedKeys).map((k) => k.split(':')[0]));
  const batchSingleKind = selectedKinds.size === 1 ? Array.from(selectedKinds)[0] : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">首页画布 Studio</h1>
          <p className="text-xs text-muted mt-0.5">
            {studio.groups.length} 个分组 · {totalItems} 个条目 · 拖拽即刻保存，按 <kbd className="px-1 py-0.5 rounded bg-surface-2 border border-line text-[10px]">/</kbd> 搜索、<kbd className="px-1 py-0.5 rounded bg-surface-2 border border-line text-[10px]">N</kbd> 新建分组
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setTabModalOpen(true)}
          >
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

      {/* Unified Tab Bar */}
      {(studio.tabs.length > 0 || hasCommonGroups) && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveTab('*')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === '*'
                ? 'bg-accent text-white shadow-xs'
                : 'bg-surface border border-line text-muted hover:text-ink hover:bg-surface-2'
            }`}
          >
            全部标签 ({studio.groups.length})
          </button>
          {hasCommonGroups && studio.tabs.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('__common__')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === '__common__'
                  ? 'bg-accent text-white shadow-xs'
                  : 'bg-surface border border-line text-muted hover:text-ink hover:bg-surface-2'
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
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.name
                  ? 'bg-accent text-white shadow-xs'
                  : 'bg-surface border border-line text-muted hover:text-ink hover:bg-surface-2'
              }`}
            >
              {tab.name}
              <span className="ml-1.5 opacity-75">{tab.group_count}</span>
            </button>
          ))}
        </div>
      )}

      {/* Filter & View Toolbar */}
      <div className="card p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1">
          {(
            [
              ['all', '全部'],
              ['services', '服务'],
              ['bookmarks', '书签'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setKindFilter(val)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                kindFilter === val
                  ? 'bg-accent-soft text-accent'
                  : 'text-muted hover:text-ink hover:bg-surface-2'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              className="input pl-8 h-8 text-xs"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索分组、服务、描述或域名…"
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
            {batchMode ? '退出批量' : '批量操作'}
          </button>

          <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={() => toggleViewMode('grid')}
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'grid' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
              title="画布网格视图"
              aria-label="画布网格视图"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleViewMode('list')}
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'list' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
              title="紧凑列表视图"
              aria-label="紧凑列表视图"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Batch Action Bar */}
      {batchMode && (
        <div className="card px-4 py-2.5 border-accent/40 bg-accent-soft/40 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-ink">
            已选择 <b>{selectedKeys.size}</b> 个条目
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
        <div className="card p-12 text-center space-y-3 border-dashed">
          <div className="w-11 h-11 rounded-xl bg-surface-2 text-muted grid place-items-center mx-auto">
            <Search className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-ink">
            {query ? '没有匹配的分组或条目' : '当前视图下还没有分组'}
          </h2>
          <p className="text-xs text-muted">
            {query ? '可以清空搜索关键词或切换筛选条件。' : '点击「新建分组」开始组织你的 Homepage 导航。'}
          </p>
          {query ? (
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
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setGroupDrawer({ open: true, group: null })}
            >
              <Plus className="w-4 h-4" />
              新建第一个分组
            </button>
          )}
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <div className="space-y-4">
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
                  <header className="px-4 py-3 bg-surface-2/40 border-b border-line flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                        }
                        className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2"
                        aria-label={isCollapsed ? '展开分组' : '折叠分组'}
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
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
                          className={`w-7 h-7 rounded-lg grid place-items-center shrink-0 ${
                            group.kind === 'bookmarks'
                              ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                              : group.kind === 'layout'
                                ? 'bg-surface-2 text-muted'
                                : 'bg-accent-soft text-accent'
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

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="text-sm font-semibold text-ink truncate">{group.name}</h2>
                          <span className="badge">
                            {group.kind === 'services'
                              ? '服务'
                              : group.kind === 'bookmarks'
                                ? '书签'
                                : '仅布局'}
                            · {group.items.length}
                          </span>
                          {group.layout.tab && (
                            <span className="badge badge-accent">Tab: {group.layout.tab}</span>
                          )}
                          {(group.layout.style || group.layout.columns) && (
                            <span className="badge">
                              {group.layout.style || 'auto'}
                              {group.layout.columns ? ` · ${group.layout.columns}列` : ''}
                            </span>
                          )}
                          {group.ambiguous && (
                            <span className="badge badge-warn">重名分组，建议检查 YAML</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {group.kind !== 'layout' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => {
                            if (group.kind === 'services') {
                              setServiceDrawer({
                                open: true,
                                groupIndex: group.index,
                                item: null,
                                prefill: null,
                              });
                            } else {
                              setBookmarkDrawer({
                                open: true,
                                groupIndex: group.index,
                                item: null,
                              });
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
                        className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
                        title="上移分组"
                        aria-label={`上移分组 ${group.name}`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={gIdx === visibleGroups.length - 1}
                        onClick={() => handleMoveGroupDir(group, 1)}
                        className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
                        title="下移分组"
                        aria-label={`下移分组 ${group.name}`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {group.kind !== 'layout' && !group.ambiguous && (
                        <button
                          type="button"
                          onClick={() => setGroupDrawer({ open: true, group })}
                          className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-surface-2"
                          title="分组设置"
                          aria-label={`${group.name} 的分组设置`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </header>

                  {!isCollapsed && (
                    <div className={viewMode === 'grid' ? 'p-3.5' : ''}>
                      {group.kind === 'layout' ? (
                        <div className="p-4 text-xs text-muted">
                          此分组仅在 <code>settings.yaml</code> 的 <code>layout</code> 中定义，尚未在{' '}
                          <code>services.yaml</code> 或 <code>bookmarks.yaml</code> 中添加内容。
                        </div>
                      ) : group.items.length === 0 ? (
                        <div className="p-6 text-center text-xs text-muted">
                          该分组还没有条目，点击右上角「添加{group.kind === 'services' ? '服务' : '书签'}」。
                        </div>
                      ) : (
                        <SortableContext
                          items={itemIds}
                          strategy={
                            viewMode === 'grid' ? rectSortingStrategy : verticalListSortingStrategy
                          }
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
                                    handleDuplicate(
                                      group.kind as 'services' | 'bookmarks',
                                      group.index,
                                      item.index
                                    )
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
                    </div>
                  )}
                </section>
              );
            })}
          </div>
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
        description="条目将从配置文件中移除，删除后可在通知栏一键撤销。"
        confirmLabel="删除"
        onConfirm={handleDeleteItem}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
