import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  rectSortingStrategy,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  ArrowRightLeft,
  Blocks,
  Bookmark,
  Box,
  CheckSquare,
  FolderPlus,
  GripVertical,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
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
  StudioTab,
} from '@/types';
import {
  Badge,
  Button,
  Callout,
  cn,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
  Page,
  PageHeader,
  Segmented,
  Select,
  useConfirm,
} from '@/ui';
import { GroupEditor } from '@/features/studio/GroupEditor';
import { ServiceEditor, type ServicePrefill } from '@/features/studio/ServiceEditor';
import { BookmarkEditor } from '@/features/studio/BookmarkEditor';
import { TabEditor, TabNavIcon } from '@/features/studio/TabEditor';
import { HeaderWidgetsStrip, type InfoWidgetsState } from '@/features/studio/HeaderWidgetsStrip';
import {
  CardVisualBody,
  DroppableGroupBody,
  DroppableUnassignedTab,
  SortableGroupSection,
  SortableItemCard,
  SortableTabPill,
} from '@/features/studio/StudioCanvasPieces';

interface StudioLocationState {
  openNewGroup?: boolean;
  editItem?: { kind: 'services' | 'bookmarks'; groupIndex: number; itemIndex: number };
  prefillService?: ServicePrefill;
}

/**
 * Type-scoped collision detection:
 * - Dragging a tab ONLY collides with other tabs (never jumps down into groups/cards).
 * - Dragging a group prefers tab drop targets under the pointer, otherwise sorts among groups.
 * - Dragging an item ONLY collides with items or group bodies of the same kind (services vs bookmarks).
 */
const studioCollisionDetection: CollisionDetection = (args) => {
  const activeId = String(args.active.id);

  if (activeId.startsWith('tab:')) {
    const tabContainers = args.droppableContainers.filter((c) => String(c.id).startsWith('tab:'));
    return closestCenter({ ...args, droppableContainers: tabContainers });
  }

  if (activeId.startsWith('group:')) {
    const tabTargets = args.droppableContainers.filter((c) => {
      const id = String(c.id);
      return id.startsWith('tab:') || id === 'tab-common';
    });
    const pointerHitTab = pointerWithin({ ...args, droppableContainers: tabTargets });
    if (pointerHitTab.length > 0) return pointerHitTab;

    const groupContainers = args.droppableContainers.filter((c) => String(c.id).startsWith('group:'));
    return closestCenter({ ...args, droppableContainers: groupContainers });
  }

  if (activeId.startsWith('item:')) {
    const kind = activeId.split(':')[1];
    const itemContainers = args.droppableContainers.filter((c) => String(c.id).startsWith(`item:${kind}:`));
    const dropContainers = args.droppableContainers.filter((c) => String(c.id).startsWith(`group-drop:${kind}:`));

    const pointerItems = pointerWithin({ ...args, droppableContainers: itemContainers });
    if (pointerItems.length > 0) return pointerItems;

    const pointerGroup = pointerWithin({ ...args, droppableContainers: dropContainers });
    if (pointerGroup.length > 0) return pointerGroup;

    return closestCenter({ ...args, droppableContainers: [...itemContainers, ...dropContainers] });
  }

  return closestCenter(args);
};

export function StudioPage() {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [studio, setStudio] = useState<StudioState | null>(null);
  const [catalog, setCatalog] = useState<Record<string, ServiceWidgetSchema>>({});
  const [infoState, setInfoState] = useState<InfoWidgetsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [activeTab, setActiveTab] = useState<string>('');
  const [kindFilter, setKindFilter] = useState<'all' | 'services' | 'bookmarks'>(() => {
    if (location.pathname === '/services') return 'services';
    if (location.pathname === '/bookmarks') return 'bookmarks';
    return 'all';
  });
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('studio-view') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const [batchMode, setBatchMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [batchMoveGroup, setBatchMoveGroup] = useState<string>('');

  const [draggingState, setDraggingState] = useState<
    | null
    | { kind: 'item'; group: StudioGroup; item: ServiceItem | BookmarkItem; width?: number }
    | { kind: 'group'; group: StudioGroup }
    | { kind: 'tab'; tab: StudioTab }
  >(null);

  const [groupEditor, setGroupEditor] = useState<{
    open: boolean;
    group: StudioGroup | null;
    defaultKind?: 'services' | 'bookmarks';
  }>({ open: false, group: null });
  const [serviceEditor, setServiceEditor] = useState<{
    open: boolean;
    groupIndex: number;
    item: ServiceItem | null;
    prefill?: ServicePrefill | null;
  }>({ open: false, groupIndex: 0, item: null, prefill: null });
  const [bookmarkEditor, setBookmarkEditor] = useState<{
    open: boolean;
    groupIndex: number;
    item: BookmarkItem | null;
  }>({ open: false, groupIndex: 0, item: null });
  const [tabEditor, setTabEditor] = useState<{ open: boolean; tab: StudioTab | null }>({
    open: false,
    tab: null,
  });
  const [moveItemModal, setMoveItemModal] = useState<{
    open: boolean;
    kind: 'services' | 'bookmarks';
    sourceGroup: number;
    sourceIndex: number;
    name: string;
    targetGroup: string;
  }>({ open: false, kind: 'services', sourceGroup: 0, sourceIndex: 0, name: '', targetGroup: '' });
  const [moveGroupModal, setMoveGroupModal] = useState<{
    open: boolean;
    group: StudioGroup | null;
    targetTab: string;
  }>({ open: false, group: null, targetTab: '' });

  const [seedingDemo, setSeedingDemo] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  useEffect(() => {
    if (location.pathname === '/services') setKindFilter('services');
    else if (location.pathname === '/bookmarks') setKindFilter('bookmarks');
  }, [location.pathname]);

  const syncActiveTab = useCallback((next: StudioState, preferred?: string) => {
    setActiveTab((prev) => {
      const candidate = preferred !== undefined ? preferred : prev;
      if (candidate === '__common__') {
        const hasCommon = next.groups.some((g) => !g.layout.tab);
        if (hasCommon) return '__common__';
      }
      if (candidate && next.tabs.some((t) => t.name === candidate)) return candidate;
      if (next.tabs.length > 0) return next.tabs[0].name;
      return '*';
    });
  }, []);

  const selectSection = useCallback((nextSection: string) => {
    setActiveTab(nextSection);
    setKindFilter('all');
    setBatchMode(false);
    setSelectedKeys(new Set());
  }, []);

  const loadAll = useCallback(async () => {
    setLoadError('');
    try {
      const [st, cat, info] = await Promise.all([
        apiFetch<StudioState>('/studio'),
        apiFetch<{ catalog: Record<string, ServiceWidgetSchema> }>('/widgets/catalog'),
        apiFetch<InfoWidgetsState>('/widgets/info'),
      ]);
      setStudio(st);
      syncActiveTab(st);
      setCatalog(cat.catalog || {});
      setInfoState(info);
    } catch (err: any) {
      const msg = err?.message || '加载首页编排失败。';
      setLoadError(msg);
      pushToast({ kind: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  }, [pushToast, syncActiveTab]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle CommandPalette / Docker / WidgetCenter navigation state & query params
  useEffect(() => {
    if (!studio) return;
    const action = searchParams.get('action');
    const prefillWidget = searchParams.get('prefill_widget');
    const editParam = searchParams.get('edit');
    const state = location.state as StudioLocationState | null;

    if (state?.openNewGroup || action === 'new-group') {
      setGroupEditor({ open: true, group: null, defaultKind: 'services' });
      if (action) setSearchParams({}, { replace: true });
      if (state?.openNewGroup) navigate(location.pathname, { replace: true, state: null });
      return;
    }

    if (action === 'new-tab') {
      setTabEditor({ open: true, tab: null });
      setSearchParams({}, { replace: true });
      return;
    }

    if (state?.editItem || editParam) {
      let kind: string | undefined;
      let gi = 0;
      let ii = 0;
      if (state?.editItem) {
        kind = state.editItem.kind;
        gi = state.editItem.groupIndex;
        ii = state.editItem.itemIndex;
      } else if (editParam) {
        const parts = editParam.split(':');
        kind = parts[0];
        gi = Number(parts[1]);
        ii = Number(parts[2]);
      }
      const g = studio.groups.find((x) => x.kind === kind && x.index === gi);
      const it = g?.items.find((x) => x.index === ii);
      if (g && it) {
        if (g.layout.tab) setActiveTab(g.layout.tab);
        if (kind === 'services') {
          const svc = it as ServiceItem;
          if (svc.nested || svc.invalid) navigate('/yaml/services.yaml');
          else setServiceEditor({ open: true, groupIndex: g.index, item: svc, prefill: null });
        } else if (kind === 'bookmarks') {
          setBookmarkEditor({ open: true, groupIndex: g.index, item: it as BookmarkItem });
        }
      }
      if (editParam) setSearchParams({}, { replace: true });
      if (state?.editItem) navigate(location.pathname, { replace: true, state: null });
      return;
    }

    if (prefillWidget || state?.prefillService) {
      const firstSvcGroup = studio.groups.find((g) => g.kind === 'services');
      if (!firstSvcGroup) {
        pushToast({ kind: 'info', message: '请先创建一个服务分组，再添加应用卡片。' });
        setGroupEditor({ open: true, group: null, defaultKind: 'services' });
        if (prefillWidget) setSearchParams({}, { replace: true });
        if (state?.prefillService) navigate('/compose', { replace: true, state: null });
        return;
      }
      const prefill: ServicePrefill = state?.prefillService || { widgetType: prefillWidget || '' };
      setServiceEditor({
        open: true,
        groupIndex: prefill.groupIndex ?? firstSvcGroup.index,
        item: null,
        prefill,
      });
      if (prefillWidget) setSearchParams({}, { replace: true });
      if (state?.prefillService) navigate('/compose', { replace: true, state: null });
    }
  }, [studio, searchParams, location.state, location.pathname, navigate, pushToast, setSearchParams]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleViewMode = (next: 'grid' | 'list') => {
    setViewMode(next);
    try {
      localStorage.setItem('studio-view', next);
    } catch {}
  };

  const stats = useMemo(() => {
    if (!studio) return { services: 0, bookmarks: 0, groups: 0 };
    let services = 0;
    let bookmarks = 0;
    for (const g of studio.groups) {
      if (g.kind === 'services') services += g.items.length;
      else if (g.kind === 'bookmarks') bookmarks += g.items.length;
    }
    return { services, bookmarks, groups: studio.groups.length };
  }, [studio]);

  const commonGroups = useMemo(() => (studio ? studio.groups.filter((g) => !g.layout.tab) : []), [studio]);

  // Scoped counts for the currently selected tab view (or all tabs while searching)
  const scopedKindStats = useMemo(() => {
    if (!studio) return { services: 0, bookmarks: 0, serviceGroups: 0, bookmarkGroups: 0, groups: 0 };
    const q = query.trim();
    let services = 0;
    let bookmarks = 0;
    let serviceGroups = 0;
    let bookmarkGroups = 0;
    let groups = 0;
    for (const g of studio.groups) {
      if (!q) {
        if (activeTab === '__common__' && g.layout.tab) continue;
        if (activeTab && activeTab !== '*' && activeTab !== '__common__' && activeTab !== '__header__' && g.layout.tab !== activeTab) continue;
      }
      groups += 1;
      if (g.kind === 'services') {
        serviceGroups += 1;
        services += g.items.length;
      } else if (g.kind === 'bookmarks') {
        bookmarkGroups += 1;
        bookmarks += g.items.length;
      }
    }
    return { services, bookmarks, serviceGroups, bookmarkGroups, groups };
  }, [studio, activeTab, query]);

  const visibleGroups = useMemo(() => {
    if (!studio) return [];
    const q = query.trim().toLowerCase();
    return studio.groups
      .filter((g) => {
        if (kindFilter !== 'all' && g.kind !== kindFilter) return false;
        if (!q) {
          if (activeTab === '__common__') return !g.layout.tab;
          if (activeTab && activeTab !== '*') return g.layout.tab === activeTab;
        }
        return true;
      })
      .map((g) => {
        if (!q) return g;
        const groupMatch = g.name.toLowerCase().includes(q) || g.layout.tab.toLowerCase().includes(q);
        if (groupMatch) return g;
        const filteredItems = g.items.filter(
          (it) =>
            it.name.toLowerCase().includes(q) ||
            it.description.toLowerCase().includes(q) ||
            it.href.toLowerCase().includes(q)
        );
        return { ...g, items: filteredItems };
      })
      .filter((g) => {
        if (!q) return true;
        return g.name.toLowerCase().includes(q) || g.layout.tab.toLowerCase().includes(q) || g.items.length > 0;
      });
  }, [studio, kindFilter, activeTab, query]);

  const currentTabObj = useMemo(
    () =>
      studio && activeTab && activeTab !== '*' && activeTab !== '__common__' && activeTab !== '__header__'
        ? studio.tabs.find((t) => t.name === activeTab) || null
        : null,
    [studio, activeTab]
  );

  /* ───────────────────────── Mutations (with Optimistic DnD Updates) ───────────────────────── */

  const handleReorderTabs = async (orderedTabs: string[]) => {
    if (!studio) return;
    // Optimistically update tab order so there's zero snap-back flicker
    const map = new Map(studio.tabs.map((t) => [t.name, t]));
    const optimisticTabs = orderedTabs.map((n) => map.get(n)!).filter(Boolean);
    setStudio({ ...studio, tabs: optimisticTabs });

    try {
      const next = await apiFetch<StudioState>('/studio/tabs', {
        method: 'POST',
        body: { revision: studio.revision, action: 'reorder', ordered_tabs: orderedTabs },
      });
      setStudio(next);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '调整标签顺序失败。' });
      loadAll();
    }
  };

  const handleReorderGroupsList = async (orderedNames: string[], movedName?: string, targetTab?: string) => {
    if (!studio) return;
    // Optimistic reorder
    const gMap = new Map(studio.groups.map((g) => [g.name, g]));
    const optimisticGroups = orderedNames
      .map((n) => {
        const g = gMap.get(n);
        if (!g) return null;
        if (movedName === n && targetTab !== undefined) {
          return { ...g, layout: { ...g.layout, tab: targetTab } };
        }
        return g;
      })
      .filter(Boolean) as StudioGroup[];
    setStudio({ ...studio, groups: optimisticGroups });

    try {
      const next = await apiFetch<StudioState>('/studio/groups/reorder', {
        method: 'POST',
        body: {
          revision: studio.revision,
          ordered_names: orderedNames,
          moved_name: movedName ?? null,
          target_tab: targetTab !== undefined ? targetTab : null,
        },
      });
      setStudio(next);
      if (targetTab !== undefined) syncActiveTab(next, targetTab || '__common__');
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '调整分组失败。' });
      loadAll();
    }
  };

  const handleMoveGroupDir = async (group: StudioGroup, dir: -1 | 1) => {
    if (!studio) return;
    const visIdx = visibleGroups.findIndex((g) => g.id === group.id);
    const swapTarget = visibleGroups[visIdx + dir];
    if (!swapTarget) return;
    const allNames = studio.groups.map((g) => g.name);
    const a = allNames.indexOf(group.name);
    const b = allNames.indexOf(swapTarget.name);
    if (a < 0 || b < 0) return;
    await handleReorderGroupsList(arrayMove(allNames, a, b));
  };

  const handleMoveGroupToTab = async (group: StudioGroup, targetTab: string) => {
    if (!studio) return;
    if ((group.layout.tab || '') === targetTab) return;
    const allNames = studio.groups.map((g) => g.name);
    await handleReorderGroupsList(allNames, group.name, targetTab);
  };

  const handleMoveItem = async (
    kind: 'services' | 'bookmarks',
    sourceGroup: number,
    sourceIndex: number,
    targetGroup: number,
    targetIndex: number
  ) => {
    if (!studio) return;
    // Optimistically move item in local state for smooth drop feel
    const nextGroups = studio.groups.map((g) => ({ ...g, items: [...g.items] }));
    const srcG = nextGroups.find((g) => g.kind === kind && g.index === sourceGroup);
    const dstG = nextGroups.find((g) => g.kind === kind && g.index === targetGroup);
    if (srcG && dstG) {
      const sPos = srcG.items.findIndex((it) => it.index === sourceIndex);
      if (sPos >= 0) {
        const [moved] = srcG.items.splice(sPos, 1);
        const dstPos =
          sourceGroup === targetGroup
            ? Math.min(dstG.items.length, Math.max(0, targetIndex))
            : Math.min(dstG.items.length, Math.max(0, targetIndex));
        dstG.items.splice(dstPos, 0, moved);
        srcG.items = srcG.items.map((it, i) => ({ ...it, index: i }));
        dstG.items = dstG.items.map((it, i) => ({ ...it, index: i }));
        setStudio({ ...studio, groups: nextGroups });
      }
    }

    try {
      const next = await apiFetch<StudioState>(`/studio/items/${kind}/move`, {
        method: 'POST',
        body: {
          revision: studio.revision,
          source_group: sourceGroup,
          source_index: sourceIndex,
          target_group: targetGroup,
          target_index: Math.max(0, targetIndex),
        },
      });
      setStudio(next);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '移动卡片失败。' });
      loadAll();
    }
  };

  const handleDuplicate = async (kind: 'services' | 'bookmarks', groupIndex: number, itemIndex: number) => {
    if (!studio) return;
    try {
      const next = await apiFetch<StudioState>(`/studio/items/${kind}/${groupIndex}/${itemIndex}/duplicate`, {
        method: 'POST',
        body: { revision: studio.revision },
      });
      setStudio(next);
      pushToast({ kind: 'success', message: '已复制卡片。', undoBackupId: next.backup_id, onUndoSuccess: loadAll });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '复制失败。' });
    }
  };

  const handleDeleteItem = async (
    kind: 'services' | 'bookmarks',
    groupIndex: number,
    itemIndex: number,
    name: string
  ) => {
    if (!studio) return;
    const ok = await confirm({
      title: `删除「${name}」？`,
      message: '卡片将从配置文件中移除，删除前会自动备份，可随时在备份中心恢复。',
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    try {
      const next = await apiFetch<StudioState>(`/studio/items/${kind}/${groupIndex}/${itemIndex}`, {
        method: 'DELETE',
        body: { revision: studio.revision },
      });
      setStudio(next);
      pushToast({
        kind: 'success',
        message: `已删除「${name}」。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除失败。' });
    }
  };

  const openEditItem = (group: StudioGroup, item: ServiceItem | BookmarkItem) => {
    if (group.kind === 'services') {
      const svc = item as ServiceItem;
      if (svc.nested || svc.invalid) navigate('/yaml/services.yaml');
      else setServiceEditor({ open: true, groupIndex: group.index, item: svc, prefill: null });
    } else if (group.kind === 'bookmarks') {
      setBookmarkEditor({ open: true, groupIndex: group.index, item: item as BookmarkItem });
    }
  };

  const openMoveGroupDialog = (group: StudioGroup) => {
    const currentTab = group.layout.tab || '';
    const firstOtherTab = studio?.tabs.find((t) => t.name !== currentTab)?.name ?? '';
    setMoveGroupModal({
      open: true,
      group,
      targetTab: firstOtherTab,
    });
  };

  const confirmMoveGroupModal = async () => {
    const targetGroup = moveGroupModal.group;
    const nextTab = moveGroupModal.targetTab;
    setMoveGroupModal((prev) => ({ ...prev, open: false }));
    if (!targetGroup || (targetGroup.layout.tab || '') === nextTab) return;
    await handleMoveGroupToTab(targetGroup, nextTab);
  };

  const openMoveItemDialog = (group: StudioGroup, item: ServiceItem | BookmarkItem) => {
    if (group.kind === 'layout') return;
    setMoveItemModal({
      open: true,
      kind: group.kind,
      sourceGroup: group.index,
      sourceIndex: item.index,
      name: item.name,
      targetGroup: String(group.index),
    });
  };

  const confirmMoveItemModal = async () => {
    if (!studio || !moveItemModal.targetGroup) return;
    const dstIdx = Number(moveItemModal.targetGroup);
    const dstGroup = studio.groups.find((g) => g.kind === moveItemModal.kind && g.index === dstIdx);
    setMoveItemModal((prev) => ({ ...prev, open: false }));
    if (dstIdx === moveItemModal.sourceGroup) return;
    await handleMoveItem(
      moveItemModal.kind,
      moveItemModal.sourceGroup,
      moveItemModal.sourceIndex,
      dstIdx,
      dstGroup?.items.length || 0
    );
  };

  /* ───────────────────────── DnD Handlers ───────────────────────── */

  const handleDragStart = (event: DragStartEvent) => {
    if (!studio) return;
    const rawId = String(event.active.id);
    if (rawId.startsWith('tab:')) {
      const tab = studio.tabs.find((t) => t.name === rawId.slice(4));
      if (tab) setDraggingState({ kind: 'tab', tab });
      return;
    }
    if (rawId.startsWith('group:')) {
      const g = studio.groups.find((x) => x.name === rawId.slice(6));
      if (g) setDraggingState({ kind: 'group', group: g });
      return;
    }
    if (rawId.startsWith('item:')) {
      const d = event.active.data.current as { kind?: string; groupIndex?: number; itemIndex?: number } | undefined;
      if (d?.kind && d.groupIndex !== undefined && d.itemIndex !== undefined) {
        const g = studio.groups.find((x) => x.kind === d.kind && x.index === d.groupIndex);
        const it = g?.items.find((x) => x.index === d.itemIndex);
        if (g && it) {
          const rectWidth = event.active.rect.current.initial?.width;
          setDraggingState({ kind: 'item', group: g, item: it, width: rectWidth });
        }
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingState(null);
    const { active, over } = event;
    if (!over || active.id === over.id || !studio) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    if (activeId.startsWith('tab:') && overId.startsWith('tab:')) {
      const names = studio.tabs.map((t) => t.name);
      const oldIdx = names.indexOf(activeId.slice(4));
      const newIdx = names.indexOf(overId.slice(4));
      if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
        handleReorderTabs(arrayMove(names, oldIdx, newIdx));
      }
      return;
    }

    if (activeId.startsWith('group:')) {
      const movedName = activeId.slice(6);
      if (overId.startsWith('tab:')) {
        const targetTab = overId.slice(4);
        const grp = studio.groups.find((g) => g.name === movedName);
        if (grp && grp.layout.tab !== targetTab) handleMoveGroupToTab(grp, targetTab);
        return;
      }
      if (overId === 'tab-common') {
        const grp = studio.groups.find((g) => g.name === movedName);
        if (grp && grp.layout.tab) handleMoveGroupToTab(grp, '');
        return;
      }
      if (overId.startsWith('group:')) {
        const allNames = studio.groups.map((g) => g.name);
        const oldIdx = allNames.indexOf(movedName);
        const newIdx = allNames.indexOf(overId.slice(6));
        if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
          handleReorderGroupsList(arrayMove(allNames, oldIdx, newIdx));
        }
        return;
      }
    }

    if (!activeId.startsWith('item:')) return;
    const src = active.data.current as { kind?: 'services' | 'bookmarks'; groupIndex?: number; itemIndex?: number } | undefined;
    if (!src?.kind || src.groupIndex === undefined || src.itemIndex === undefined) return;
    const kind = src.kind;

    if (overId.startsWith(`item:${kind}:`)) {
      const dst = over.data.current as { kind?: string; groupIndex?: number; itemIndex?: number } | undefined;
      if (dst?.kind === kind && dst.groupIndex !== undefined && dst.itemIndex !== undefined) {
        handleMoveItem(kind, src.groupIndex, src.itemIndex, dst.groupIndex, dst.itemIndex);
      }
    } else if (overId.startsWith(`group-drop:${kind}:`)) {
      const targetGroupIdx = Number(overId.split(':')[2]);
      const dstGroup = studio.groups.find((g) => g.kind === kind && g.index === targetGroupIdx);
      handleMoveItem(kind, src.groupIndex, src.itemIndex, targetGroupIdx, dstGroup?.items.length || 0);
    }
  };

  /* ───────────────────────── Batch & Workspace Actions ───────────────────────── */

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
    if (action === 'delete') {
      const ok = await confirm({
        title: `批量删除 ${items.length} 个条目？`,
        message: '所选应用或书签将从配置文件中移除，删除前会自动备份，可随时在备份中心恢复。',
        confirmText: `删除 ${items.length} 项`,
        danger: true,
      });
      if (!ok) return;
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
      syncActiveTab(next, next.tabs[0]?.name || '*');
      const info = await apiFetch<InfoWidgetsState>('/widgets/info');
      setInfoState(info);
      pushToast({
        kind: 'success',
        message: '已加载 Homelab 示例模板！',
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '加载示例模板失败。' });
    } finally {
      setSeedingDemo(false);
    }
  };

  if (loading) {
    return (
      <Page width="wide">
        <LoadingBlock label="正在加载首页编排…" />
      </Page>
    );
  }

  if (loadError || !studio) {
    return (
      <Page width="wide">
        <Callout
          tone="bad"
          title="无法加载首页编排"
          action={
            <Button size="sm" variant="secondary" onClick={loadAll}>
              重试
            </Button>
          }
        >
          {loadError || '请检查后端连接状态后重试。'}
        </Callout>
      </Page>
    );
  }

  const selectedKinds = new Set(Array.from(selectedKeys).map((k) => k.split(':')[0]));
  const batchSingleKind = selectedKinds.size === 1 ? Array.from(selectedKinds)[0] : null;
  const tabIds = studio.tabs.map((t) => `tab:${t.name}`);
  const groupIds = visibleGroups.map((g) => `group:${g.name}`);
  // Stable content-based IDs per item so DragOverlay glides smoothly to the exact new slot after reorder
  const stableItemIds = (() => {
    const seen = new Map<string, number>();
    const map = new Map<string, string>();
    for (const g of studio.groups) {
      if (g.kind === 'layout') continue;
      for (const it of g.items) {
        const base = `item:${g.kind}:${it.name}|${it.href || ''}`;
        const n = seen.get(base) || 0;
        seen.set(base, n + 1);
        map.set(`${g.kind}:${g.index}:${it.index}`, `${base}#${n}`);
      }
    }
    return map;
  })();
  const isGroupDragging = draggingState?.kind === 'group';
  const defaultNewGroupTab = activeTab && activeTab !== '*' && activeTab !== '__common__' ? activeTab : '';
  const hasMixedKinds = scopedKindStats.serviceGroups > 0 && scopedKindStats.bookmarkGroups > 0;
  const hasAnyItemsInScope = scopedKindStats.services + scopedKindStats.bookmarks > 0;
  const showToolbar = studio.groups.length > 0 && (scopedKindStats.groups > 0 || Boolean(query));

  const effectiveCols = (group: StudioGroup) => {
    if (group.layout.style === 'column') return 1;
    if (group.layout.columns) return group.layout.columns;
    if (group.kind === 'bookmarks' && studio.global_settings.maxBookmarkGroupColumns) {
      return studio.global_settings.maxBookmarkGroupColumns;
    }
    if (studio.global_settings.maxGroupColumns) return studio.global_settings.maxGroupColumns;
    return 4;
  };

  const gridColsClassFor = (cols: number, iconsOnly: boolean) => {
    if (iconsOnly) return 'grid-cols-3 @md:grid-cols-4 @2xl:grid-cols-6';
    if (cols <= 1) return 'grid-cols-1';
    if (cols === 2) return 'grid-cols-1 @lg:grid-cols-2';
    if (cols === 3) return 'grid-cols-1 @lg:grid-cols-2 @4xl:grid-cols-3';
    if (cols === 4) return 'grid-cols-1 @lg:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4';
    if (cols === 5) return 'grid-cols-1 @lg:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-5';
    return 'grid-cols-1 @lg:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-6';
  };

  return (
    <Page width="wide">
      {/* Clean Page Title */}
      <PageHeader
        title={studio.global_settings.title || 'My Homepage'}
        description={`${studio.tabs.length} 个导航标签 · ${stats.groups} 个分组 · ${stats.services} 个应用 · ${stats.bookmarks} 个书签`}
      />

      {/* Block 1: Distinct Global Header Widgets Card */}
      <HeaderWidgetsStrip data={infoState} onChange={setInfoState} onReload={loadAll} />

      {/* Block 2: Unified Tabbed Workspace Card (Folder-style Tabs directly connected to Groups below) */}
      <DndContext
        sensors={sensors}
        collisionDetection={studioCollisionDetection}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggingState(null)}
      >
        <section
          aria-label="导航标签与分组内容"
          className="bg-raised border border-line rounded-2xl shadow-card overflow-hidden"
        >
          {/* Connected Folder Tab Strip */}
          <div className="bg-sunken/55 border-b border-line px-6 pt-3.5 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-1.5 min-w-0 flex-1">
              <SortableContext items={tabIds} strategy={horizontalListSortingStrategy}>
                {studio.tabs.map((tab) => (
                  <SortableTabPill
                    key={tab.name}
                    tab={tab}
                    active={activeTab === tab.name}
                    isGroupDragging={isGroupDragging}
                    onSelect={() => selectSection(tab.name)}
                    onEdit={() => setTabEditor({ open: true, tab })}
                  />
                ))}
              </SortableContext>

              <button
                type="button"
                onClick={() => setTabEditor({ open: true, tab: null })}
                className="inline-flex items-center gap-1.5 h-10 px-4 mb-1.5 ml-1 rounded-xl border border-dashed border-accent/55 text-accent hover:bg-accent-soft text-[15px] font-medium whitespace-nowrap cursor-pointer transition-colors shrink-0"
              >
                <Plus className="size-4" />
                新建标签
              </button>

              {studio.tabs.length > 0 && (commonGroups.length > 0 || isGroupDragging) && (
                <>
                  <span className="h-6 w-px bg-line-2 mx-2 mb-3 shrink-0" aria-hidden />
                  <DroppableUnassignedTab
                    active={activeTab === '__common__'}
                    count={commonGroups.length}
                    isGroupDragging={isGroupDragging}
                    onSelect={() => selectSection('__common__')}
                  />
                </>
              )}
            </div>
          </div>

          {/* Connected Workspace Body for Active Tab */}
          <div className="@container p-6 sm:p-7 space-y-6">
            {isGroupDragging && (
              <Callout tone="ok">
                将分组拖放到上方任意导航标签页签上，即可直接移入该标签。
              </Callout>
            )}

            {activeTab === '__common__' && commonGroups.length > 0 && !isGroupDragging && (
              <Callout tone="info">
                以下分组未归属到具体标签，Homepage 会在每个标签页都显示它们。可拖动分组到上方目标标签，或在分组设置中指定标签。
              </Callout>
            )}

            {/* Single Minimal Toolbar inside the Tab Body (only shows applicable controls) */}
            {showToolbar && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex items-center flex-1 min-w-[220px] max-w-md">
                  <Search className="absolute left-3.5 size-4 text-faint pointer-events-none" />
                  <input
                    ref={searchRef}
                    className="field-control pl-10 pr-9"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索分组、应用或书签… ( / )"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="清空搜索"
                      onClick={() => setQuery('')}
                      className="absolute right-2 size-7 grid place-items-center rounded-lg text-faint hover:text-fg hover:bg-hover cursor-pointer"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {query && <Badge tone="accent">全局搜索结果</Badge>}

                  {hasMixedKinds && (
                    <Segmented
                      size="sm"
                      value={kindFilter}
                      onChange={setKindFilter}
                      options={[
                        { value: 'all', label: '所有类型' },
                        { value: 'services', label: `服务 (${scopedKindStats.services})` },
                        { value: 'bookmarks', label: `书签 (${scopedKindStats.bookmarks})` },
                      ]}
                    />
                  )}

                  {hasAnyItemsInScope && (
                    <>
                      <Button
                        size="sm"
                        variant={batchMode ? 'primary' : 'secondary'}
                        icon={CheckSquare}
                        onClick={() => {
                          setBatchMode((prev) => !prev);
                          setSelectedKeys(new Set());
                        }}
                      >
                        {batchMode ? '退出批量' : '批量'}
                      </Button>

                      <Segmented
                        size="sm"
                        value={viewMode}
                        onChange={toggleViewMode}
                        options={[
                          { value: 'grid', label: '卡片', icon: LayoutGrid },
                          { value: 'list', label: '列表', icon: List },
                        ]}
                      />
                    </>
                  )}

                  <Button
                    size="sm"
                    variant="primary"
                    icon={FolderPlus}
                    onClick={() => setGroupEditor({ open: true, group: null, defaultKind: 'services' })}
                  >
                    新建分组
                  </Button>
                </div>
              </div>
            )}

            {/* Groups & App Cards */}
            {visibleGroups.length === 0 ? (
              query ? (
                <EmptyState
                  icon={Search}
                  title="没有匹配的分组或应用"
                  description="清空搜索词即可恢复当前标签下的所有内容。"
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setQuery('');
                        setKindFilter('all');
                      }}
                    >
                      清空搜索
                    </Button>
                  }
                />
              ) : studio.groups.length === 0 && studio.tabs.length === 0 ? (
                <div className="space-y-6">
                  <EmptyState
                    icon={Sparkles}
                    title="当前配置目录还没有任何导航标签与分组"
                    description={
                      <>
                        正在读取配置目录 <code>{studio.config_dir || '/config'}</code>
                        。可以先创建第一个标签，或一键载入示例模板。
                      </>
                    }
                    action={
                      <>
                        <Button variant="primary" icon={Plus} onClick={() => setTabEditor({ open: true, tab: null })}>
                          新建第一个标签
                        </Button>
                        <Button variant="secondary" icon={Wand2} loading={seedingDemo} onClick={handleSeedDemo}>
                          载入示例模板
                        </Button>
                      </>
                    }
                  />

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[
                      {
                        icon: Layers,
                        title: '1. 创建导航标签',
                        desc: '如「本地服务」「邮箱与 AI」，Homepage 导航栏立即出现同级标签。',
                        onClick: () => setTabEditor({ open: true, tab: null }),
                      },
                      {
                        icon: Box,
                        title: '2. 从 Docker 导入',
                        desc: '自动识别常见自托管应用图标与 Widget 一键生成卡片。',
                        onClick: () => navigate('/docker'),
                      },
                      {
                        icon: Blocks,
                        title: '3. 从模板库创建',
                        desc: '按 160+ 官方 Service Widget 模板快速创建服务。',
                        onClick: () => navigate('/widget-center'),
                      },
                    ].map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.title}
                          type="button"
                          onClick={card.onClick}
                          className="bg-canvas/60 border border-line hover:border-accent/50 rounded-2xl p-6 text-left space-y-3 cursor-pointer transition-all"
                        >
                          <span className="size-11 rounded-xl bg-accent-soft text-accent grid place-items-center">
                            <Icon className="size-5" />
                          </span>
                          <div className="text-[16.5px] font-semibold text-fg">{card.title}</div>
                          <p className="text-[14.5px] text-dim leading-relaxed">{card.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <EmptyState
                  icon={FolderPlus}
                  title={currentTabObj ? `「${currentTabObj.name}」下还没有分组` : '当前视图下暂无分组'}
                  description={
                    currentTabObj
                      ? `新建分组，或将其他标签的分组拖放到上方「${currentTabObj.name}」页签。添加首个分组后，该标签会自动写入 settings.yaml 并在 Homepage 导航栏显示。`
                      : '新建一个服务分组或书签分组，即可开始添加应用卡片。'
                  }
                  action={
                    <>
                      <Button
                        variant="primary"
                        icon={FolderPlus}
                        onClick={() => setGroupEditor({ open: true, group: null, defaultKind: 'services' })}
                      >
                        新建服务分组
                      </Button>
                      <Button
                        variant="secondary"
                        icon={Bookmark}
                        onClick={() => setGroupEditor({ open: true, group: null, defaultKind: 'bookmarks' })}
                      >
                        新建书签分组
                      </Button>
                    </>
                  }
                />
              )
            ) : (
              <div className="space-y-6">
                <SortableContext items={groupIds} strategy={verticalListSortingStrategy}>
                  {visibleGroups.map((group, gIdx) => {
                    const isCollapsed = Boolean(collapsedGroups[group.id]) && !query;
                    const cols = effectiveCols(group);
                    const gridColsClass = gridColsClassFor(cols, Boolean(group.layout.iconsOnly));
                    const equalHeight = Boolean(
                      group.layout.useEqualHeights || studio.global_settings.useEqualHeights
                    );
                    const itemIds = group.items.map(
                      (it) => stableItemIds.get(`${group.kind}:${group.index}:${it.index}`) || `item:${group.kind}:${group.index}:${it.index}`
                    );

                    return (
                      <SortableGroupSection
                        key={group.id}
                        group={group}
                        gIdx={gIdx}
                        totalGroups={visibleGroups.length}
                        isCollapsed={isCollapsed}
                        canMoveToTab={studio.tabs.length > 0}
                        showTabBadge={activeTab === '*' || Boolean(query)}
                        onToggleCollapse={() =>
                          setCollapsedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                        }
                        onAddItem={() => {
                          if (group.kind === 'services') {
                            setServiceEditor({ open: true, groupIndex: group.index, item: null, prefill: null });
                          } else {
                            setBookmarkEditor({ open: true, groupIndex: group.index, item: null });
                          }
                        }}
                        onMoveDir={(dir) => handleMoveGroupDir(group, dir)}
                        onOpenMoveToTab={() => openMoveGroupDialog(group)}
                        onEditGroup={() => setGroupEditor({ open: true, group })}
                      >
                        {!isCollapsed && (
                          <DroppableGroupBody group={group} viewMode={viewMode}>
                            {group.kind === 'layout' ? (
                              <div className="text-[15px] text-dim">
                                此分组仅在 <code className="font-mono">settings.yaml</code> 中定义了布局。
                              </div>
                            ) : group.items.length === 0 ? (
                              <EmptyState
                                compact
                                title={`该分组下还没有${group.kind === 'services' ? '服务应用' : '书签'}`}
                                description="可将其他分组的卡片直接拖入此处，或点击下方按钮添加。"
                                action={
                                  <Button
                                    variant="secondary"
                                    icon={Plus}
                                    onClick={() => {
                                      if (group.kind === 'services') {
                                        setServiceEditor({
                                          open: true,
                                          groupIndex: group.index,
                                          item: null,
                                          prefill: null,
                                        });
                                      } else {
                                        setBookmarkEditor({ open: true, groupIndex: group.index, item: null });
                                      }
                                    }}
                                  >
                                    添加第一个{group.kind === 'services' ? '应用' : '书签'}
                                  </Button>
                                }
                              />
                            ) : (
                              <SortableContext
                                items={itemIds}
                                strategy={viewMode === 'grid' ? rectSortingStrategy : verticalListSortingStrategy}
                              >
                                <div
                                  className={
                                    viewMode === 'grid'
                                      ? cn('grid', group.kind === 'bookmarks' ? 'gap-2.5' : 'gap-4', gridColsClass)
                                      : ''
                                  }
                                >
                                  {group.items.map((item, idx) => {
                                    const key = `${group.kind}:${group.index}:${item.index}`;
                                    const dndId = stableItemIds.get(key) || `item:${key}`;
                                    return (
                                      <SortableItemCard
                                        key={dndId}
                                        id={dndId}
                                        dragData={{
                                          kind: group.kind as 'services' | 'bookmarks',
                                          groupIndex: group.index,
                                          itemIndex: item.index,
                                        }}
                                        group={group}
                                        item={item}
                                        catalog={catalog}
                                        viewMode={viewMode}
                                        batchMode={batchMode}
                                        batchSelected={selectedKeys.has(key)}
                                        equalHeight={equalHeight}
                                        iconsOnly={Boolean(group.layout.iconsOnly)}
                                        onToggleBatch={() => toggleSelectKey(key)}
                                        onEdit={() => openEditItem(group, item)}
                                        onDuplicate={() =>
                                          handleDuplicate(
                                            group.kind as 'services' | 'bookmarks',
                                            group.index,
                                            item.index
                                          )
                                        }
                                        onMoveToGroup={() => openMoveItemDialog(group, item)}
                                        onDelete={() =>
                                          handleDeleteItem(
                                            group.kind as 'services' | 'bookmarks',
                                            group.index,
                                            item.index,
                                            item.name
                                          )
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
                      </SortableGroupSection>
                    );
                  })}
                </SortableContext>
              </div>
            )}
          </div>
        </section>

        {/* Portal DragOverlay directly to document.body so coordinates NEVER drift */}
        {createPortal(
          <DragOverlay dropAnimation={{ duration: 160, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
            {draggingState?.kind === 'item' && (
              <div
                style={draggingState.width ? { width: draggingState.width } : undefined}
                className={cn(
                  'bg-raised border-2 border-accent rounded-xl shadow-overlay',
                  viewMode === 'list'
                    ? 'px-5 py-3.5'
                    : draggingState.group.kind === 'bookmarks' && !draggingState.group.layout.iconsOnly
                      ? 'px-3 py-2'
                      : 'p-5'
                )}
              >
                <CardVisualBody
                  group={draggingState.group}
                  item={draggingState.item}
                  catalog={catalog}
                  iconsOnly={viewMode === 'grid' && Boolean(draggingState.group.layout.iconsOnly)}
                  isOverlay
                />
              </div>
            )}
            {draggingState?.kind === 'group' && (
              <div className="bg-raised border-2 border-accent rounded-2xl px-5 py-3.5 shadow-overlay flex items-center gap-3">
                <GripVertical className="size-5 text-accent" />
                <span className="text-[16.5px] font-semibold text-fg">{draggingState.group.name}</span>
                <Badge tone="accent">{draggingState.group.items.length} 项</Badge>
              </div>
            )}
            {draggingState?.kind === 'tab' && (
              <div className="h-12 px-4 rounded-xl bg-accent text-on-accent shadow-overlay inline-flex items-center gap-2.5 text-[16px] font-semibold">
                <TabNavIcon icon={draggingState.tab.icon} className="size-[18px]" />
                <span>{draggingState.tab.name}</span>
              </div>
            )}
          </DragOverlay>,
          document.body
        )}
      </DndContext>

      {/* Floating Batch Action Pill Bar */}
      {batchMode && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[min(640px,calc(100vw-24px))] bg-raised border border-line-2 rounded-2xl shadow-overlay px-5 py-3 flex flex-wrap items-center justify-between gap-3 animate-rise">
          <div className="flex items-center gap-2 text-[14px] text-fg">
            <Badge tone="accent" mono>
              {selectedKeys.size}
            </Badge>
            <span>项已选</span>
            {selectedKeys.size > 0 && (
              <Button size="xs" variant="ghost" onClick={() => setSelectedKeys(new Set())}>
                清空
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {batchSingleKind && (
              <>
                <Select
                  className="!h-9 w-48 text-[13.5px]"
                  value={batchMoveGroup}
                  onChange={(e) => setBatchMoveGroup(e.target.value)}
                >
                  <option value="">移动到分组…</option>
                  {studio.groups
                    .filter((g) => g.kind === batchSingleKind)
                    .map((g) => (
                      <option key={g.id} value={g.index}>
                        {g.layout.tab ? `[${g.layout.tab}] ` : ''}
                        {g.name}
                      </option>
                    ))}
                </Select>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!batchMoveGroup || selectedKeys.size === 0}
                  onClick={() => runBatchAction('move')}
                >
                  批量移动
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="outline-danger"
              icon={Trash2}
              disabled={selectedKeys.size === 0}
              onClick={() => runBatchAction('delete')}
            >
              批量删除
            </Button>
          </div>
        </div>
      )}

      {/* Editors & Modals */}
      <GroupEditor
        open={groupEditor.open}
        studio={studio}
        editingGroup={groupEditor.group}
        defaultTab={defaultNewGroupTab}
        defaultKind={groupEditor.defaultKind || 'services'}
        onSaved={(next, selectTab) => {
          setStudio(next);
          syncActiveTab(next, selectTab);
        }}
        onClose={() => setGroupEditor({ open: false, group: null })}
      />

      <ServiceEditor
        open={serviceEditor.open}
        studio={studio}
        groupIndex={serviceEditor.groupIndex}
        editingItem={serviceEditor.item}
        prefill={serviceEditor.prefill}
        catalog={catalog}
        onSaved={setStudio}
        onClose={() => setServiceEditor((prev) => ({ ...prev, open: false }))}
      />

      <BookmarkEditor
        open={bookmarkEditor.open}
        studio={studio}
        groupIndex={bookmarkEditor.groupIndex}
        editingItem={bookmarkEditor.item}
        onSaved={setStudio}
        onClose={() => setBookmarkEditor((prev) => ({ ...prev, open: false }))}
      />

      <TabEditor
        open={tabEditor.open}
        studio={studio}
        editingTab={tabEditor.tab}
        onSaved={(next, selectTab) => {
          setStudio(next);
          syncActiveTab(next, selectTab);
        }}
        onClose={() => setTabEditor({ open: false, tab: null })}
      />

      <Modal
        open={moveGroupModal.open}
        onClose={() => setMoveGroupModal((prev) => ({ ...prev, open: false }))}
        size="sm"
        icon={ArrowRightLeft}
        title={moveGroupModal.group ? `移动分组「${moveGroupModal.group.name}」到其他标签` : '移动分组'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setMoveGroupModal((prev) => ({ ...prev, open: false }))}>
              取消
            </Button>
            <Button
              variant="primary"
              onClick={confirmMoveGroupModal}
              disabled={!moveGroupModal.group || (moveGroupModal.group.layout.tab || '') === moveGroupModal.targetTab}
            >
              确认移动
            </Button>
          </>
        }
      >
        <Field label="选择目标标签页">
          <Select
            value={moveGroupModal.targetTab}
            onChange={(e) => setMoveGroupModal((prev) => ({ ...prev, targetTab: e.target.value }))}
          >
            {studio.tabs.map((t) => {
              const isCurrent = moveGroupModal.group?.layout.tab === t.name;
              return (
                <option key={t.name} value={t.name} disabled={isCurrent}>
                  {t.name}
                  {isCurrent ? '（当前）' : ''}
                </option>
              );
            })}
            <option value="" disabled={!moveGroupModal.group?.layout.tab}>
              未归属标签（全局显示）{!moveGroupModal.group?.layout.tab ? '（当前）' : ''}
            </option>
          </Select>
        </Field>
      </Modal>

      <Modal
        open={moveItemModal.open}
        onClose={() => setMoveItemModal((prev) => ({ ...prev, open: false }))}
        size="sm"
        icon={ArrowRightLeft}
        title={`移动「${moveItemModal.name}」到其他分组`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setMoveItemModal((prev) => ({ ...prev, open: false }))}>
              取消
            </Button>
            <Button variant="primary" onClick={confirmMoveItemModal} disabled={!moveItemModal.targetGroup}>
              确认移动
            </Button>
          </>
        }
      >
        <Field label="选择目标分组">
          <Select
            value={moveItemModal.targetGroup}
            onChange={(e) => setMoveItemModal((prev) => ({ ...prev, targetGroup: e.target.value }))}
          >
            {studio.groups
              .filter((g) => g.kind === moveItemModal.kind)
              .map((g) => (
                <option key={g.id} value={g.index}>
                  {g.layout.tab ? `[${g.layout.tab}] ` : ''}
                  {g.name} ({g.items.length} 项)
                </option>
              ))}
          </Select>
        </Field>
      </Modal>
    </Page>
  );
}
