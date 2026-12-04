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
  horizontalListSortingStrategy,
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
  StudioTab,
} from '@/types';
import { ServiceIcon } from '@/components/ServiceIcon';
import { SegmentedControl } from '@/components/SegmentedControl';
import { GroupDrawer } from '@/components/GroupDrawer';
import { ServiceDrawer, type ServicePrefill } from '@/components/ServiceDrawer';
import { BookmarkDrawer } from '@/components/BookmarkDrawer';
import { TabFormModal, TabNavIcon } from '@/components/TabFormModal';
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
    <div className={`space-y-3 ${isOverlay ? 'pointer-events-none' : ''}`}>
      <div className="flex items-start gap-3.5">
        <ServiceIcon
          icon={item.icon}
          name={item.name}
          abbr={bmk?.abbr}
          kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[15.5px] text-ink truncate group-hover:text-accent transition-colors leading-snug">
              {item.name}
            </span>
            {hasHealth && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/12 text-ok border border-emerald-500/25 shrink-0"
                title="已配置运行状态监控"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-ok" />
                {svc?.siteMonitor ? 'HTTP' : svc?.ping ? 'Ping' : '运行中'}
              </span>
            )}
          </div>
          {item.description ? (
            <p className="text-[13.5px] text-muted line-clamp-1 mt-1 leading-snug">{item.description}</p>
          ) : item.href ? (
            <p className="text-[13px] text-subtle truncate mt-1 font-mono">{displayHost(item.href)}</p>
          ) : null}
        </div>
      </div>

      {/* Homepage-faithful simulated Widget stat tiles */}
      {svc && svc.widgets.length > 0 && (
        <div className="space-y-2">
          {svc.widgets.slice(0, 2).map((w, wi) => {
            const fields = previewFieldsForWidget(w, catalog);
            return (
              <div
                key={wi}
                className="rounded-xl bg-surface-2/80 border border-line/80 p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1 px-1">
                  <span className="text-xs font-medium text-accent inline-flex items-center gap-1 truncate">
                    <Blocks className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{catalog[w.type]?.label || w.type}</span>
                  </span>
                  <span className="text-[11px] text-subtle uppercase tracking-wider shrink-0">Widget</span>
                </div>
                <div
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${Math.min(fields.length, 4)}, minmax(0, 1fr))` }}
                >
                  {fields.map((f) => (
                    <div
                      key={f}
                      className="rounded-lg bg-surface/90 border border-line/60 px-1 py-1.5 text-center min-w-0"
                    >
                      <div className="text-[13px] font-semibold text-ink tabular leading-tight">—</div>
                      <div className="text-[11px] text-subtle truncate uppercase mt-0.5">{f}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Runtime / nested badges */}
      {svc && (svc.nested || (svc.server && svc.container) || (svc.proxmoxNode && svc.proxmoxVMID)) && (
        <div className="flex flex-wrap gap-1.5">
          {svc.nested && (
            <span className="badge badge-warn">嵌套子分组 ({svc.nested_items?.length || 0})</span>
          )}
          {svc.server && svc.container && (
            <span className="badge badge-ok">
              <Box className="w-3.5 h-3.5" />
              {svc.container}
            </span>
          )}
          {svc.proxmoxNode && svc.proxmoxVMID && (
            <span className="badge badge-ok">
              <Server className="w-3.5 h-3.5" />
              PVE {svc.proxmoxVMID}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

interface SortableTabPillProps {
  tab: StudioTab;
  active: boolean;
  isGroupDragging: boolean;
  onSelect: () => void;
  onEdit: () => void;
}

function SortableTabPill({ tab, active, isGroupDragging, onSelect, onEdit }: SortableTabPillProps) {
  const id = `tab:${tab.name}`;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } = useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group relative inline-flex items-center gap-1.5 rounded-xl border transition-all shrink-0 select-none ${
        active
          ? 'bg-accent text-white border-accent shadow-[0_4px_16px_-4px_rgba(79,70,229,0.55)]'
          : 'bg-surface border-line text-ink hover:border-line-strong hover:bg-surface-2/60'
      } ${isGroupDragging && isOver ? 'ring-3 ring-emerald-500 border-emerald-500 scale-[1.03]' : ''}`}
    >
      <span
        {...attributes}
        {...listeners}
        className={`pl-2.5 pr-0.5 py-2.5 cursor-grab active:cursor-grabbing ${
          active ? 'text-white/75 hover:text-white' : 'text-subtle hover:text-ink'
        }`}
        title="按住拖动调整 Homepage 标签顺序"
      >
        <GripVertical className="w-4 h-4" />
      </span>

      <button
        type="button"
        onClick={onSelect}
        className="flex items-center gap-2 py-2.5 pr-1 text-[15px] font-semibold whitespace-nowrap cursor-pointer"
      >
        <TabNavIcon icon={tab.icon} className="w-4 h-4 shrink-0" />
        <span>{tab.name}</span>
        <span
          className={`text-xs px-1.5 py-0.5 rounded-full tabular ${
            active ? 'bg-white/20 text-white' : 'bg-surface-2 text-muted'
          }`}
        >
          {tab.group_count}
        </span>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
        className={`mr-1.5 p-1.5 rounded-lg transition-colors ${
          active
            ? 'text-white/80 hover:text-white hover:bg-white/15'
            : 'text-subtle hover:text-ink hover:bg-surface-2 opacity-60 group-hover:opacity-100'
        }`}
        title={`编辑标签「${tab.name}」`}
        aria-label={`编辑标签 ${tab.name}`}
      >
        <Pencil className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function DroppableCommonTab({
  active,
  count,
  isGroupDragging,
  onSelect,
}: {
  active: boolean;
  count: number;
  isGroupDragging: boolean;
  onSelect: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: 'tab-common' });
  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onSelect}
      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-[15px] font-semibold whitespace-nowrap transition-all shrink-0 ${
        active
          ? 'bg-accent text-white border-accent shadow-[0_4px_16px_-4px_rgba(79,70,229,0.55)]'
          : 'bg-surface border-line text-muted hover:text-ink hover:border-line-strong'
      } ${isGroupDragging && isOver ? 'ring-3 ring-emerald-500 border-emerald-500 scale-[1.03]' : ''}`}
      title="未归属任何标签的公共分组（拖入分组可解除标签归属）"
    >
      <span>公共分组</span>
      <span
        className={`text-xs px-1.5 py-0.5 rounded-full tabular ${
          active ? 'bg-white/20 text-white' : 'bg-surface-2 text-muted'
        }`}
      >
        {count}
      </span>
    </button>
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
        className={`group relative card-interactive p-4 flex flex-col justify-between gap-2.5 ${
          selected ? 'border-accent ring-2 ring-accent/25' : ''
        }`}
      >
        {/* Top-left drag handle / batch checkbox */}
        <div className="flex items-start gap-2.5">
          {batchMode ? (
            <button
              type="button"
              onClick={onToggleSelect}
              className="mt-1.5 text-muted hover:text-accent shrink-0"
              aria-label={`选择 ${item.name}`}
            >
              {selected ? (
                <CheckSquare className="w-5 h-5 text-accent" />
              ) : (
                <Square className="w-5 h-5" />
              )}
            </button>
          ) : (
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="mt-2 -ml-1 text-subtle/60 hover:text-ink cursor-grab active:cursor-grabbing shrink-0 opacity-60 group-hover:opacity-100 transition-opacity"
              title="按住拖动排序或跨组移动"
              aria-label={`拖动 ${item.name}`}
            >
              <GripVertical className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => (batchMode ? onToggleSelect() : onEdit())}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <CardVisualBody group={group} item={item} catalog={catalog} />
          </button>
        </div>

        {/* Floating quick-action toolbar on hover */}
        {!batchMode && (
          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-0.5 rounded-xl bg-surface/95 backdrop-blur-md border border-line px-1.5 py-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shadow-sm">
            <button
              type="button"
              onClick={onEdit}
              className="p-1.5 rounded-lg text-muted hover:text-accent hover:bg-surface-2"
              title="编辑卡片"
              aria-label={`编辑 ${item.name}`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
              title="复制卡片"
              aria-label={`复制 ${item.name}`}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-surface-2"
              title="删除卡片"
              aria-label={`删除 ${item.name}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  // Dense List Row Mode
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-3.5 px-4 py-3 border-b border-line last:border-b-0 hover:bg-surface-2/60 transition-colors ${
        selected ? 'bg-accent-soft/45' : ''
      }`}
    >
      {batchMode ? (
        <button type="button" onClick={onToggleSelect} className="text-muted hover:text-accent">
          {selected ? <CheckSquare className="w-5 h-5 text-accent" /> : <Square className="w-5 h-5" />}
        </button>
      ) : (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="text-subtle hover:text-ink cursor-grab active:cursor-grabbing"
          title="拖动排序"
          aria-label={`拖动 ${item.name}`}
        >
          <GripVertical className="w-4 h-4" />
        </button>
      )}

      <ServiceIcon
        icon={item.icon}
        name={item.name}
        abbr={bmk?.abbr}
        kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
        size="sm"
      />

      <button
        type="button"
        onClick={() => (batchMode ? onToggleSelect() : onEdit())}
        className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer"
      >
        <span className="font-semibold text-[15px] text-ink truncate">{item.name}</span>
        {item.description && (
          <span className="text-sm text-muted truncate hidden sm:inline">{item.description}</span>
        )}
        {item.href && (
          <span className="text-xs text-subtle font-mono truncate hidden lg:inline ml-auto">
            {displayHost(item.href)}
          </span>
        )}
      </button>

      {svc && svc.widgets.length > 0 && (
        <span className="badge badge-accent hidden md:inline-flex">
          <Blocks className="w-3.5 h-3.5" />
          {svc.widgets.map((w) => catalog[w.type]?.label || w.type).join(', ')}
        </span>
      )}

      {!batchMode && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => onMoveDir(-1)}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
            aria-label={`上移 ${item.name}`}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={isLast}
            onClick={() => onMoveDir(1)}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
            aria-label={`下移 ${item.name}`}
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="p-1.5 rounded-lg text-muted hover:text-accent hover:bg-surface-2"
            aria-label={`编辑 ${item.name}`}
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
            aria-label={`复制 ${item.name}`}
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-surface-2"
            aria-label={`删除 ${item.name}`}
          >
            <Trash2 className="w-4 h-4" />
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
  const { setNodeRef, isOver } = useDroppable({
    id: `group-drop:${group.kind}:${group.index}`,
    disabled: group.kind === 'layout',
  });
  return (
    <div
      ref={setNodeRef}
      className={`transition-colors ${viewMode === 'grid' ? 'p-4 sm:p-5' : ''} ${
        isOver ? 'bg-accent-soft/35 ring-2 ring-inset ring-accent/50' : ''
      }`}
    >
      {children}
    </div>
  );
}

interface SortableGroupSectionProps {
  group: StudioGroup;
  gIdx: number;
  totalGroups: number;
  isCollapsed: boolean;
  viewMode: 'grid' | 'list';
  tabs: StudioTab[];
  showTabBadge: boolean;
  onToggleCollapse: () => void;
  onAddItem: () => void;
  onMoveDir: (dir: -1 | 1) => void;
  onMoveToTab: (targetTab: string) => void;
  onEditGroup: () => void;
  children: React.ReactNode;
}

function SortableGroupSection({
  group,
  gIdx,
  totalGroups,
  isCollapsed,
  tabs,
  showTabBadge,
  onToggleCollapse,
  onAddItem,
  onMoveDir,
  onMoveToTab,
  onEditGroup,
  children,
}: SortableGroupSectionProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `group:${group.name}`,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <section ref={setNodeRef} style={style} className="card overflow-hidden">
      <header className="px-4 sm:px-5 py-3.5 bg-surface-2/55 border-b border-line flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="p-1.5 -ml-1 rounded-lg text-subtle hover:text-ink hover:bg-surface cursor-grab active:cursor-grabbing"
            title="拖动分组排序，或拖到上方标签页跨标签移动"
            aria-label={`拖动分组 ${group.name}`}
          >
            <GripVertical className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1 rounded-lg text-muted hover:text-ink hover:bg-surface"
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
              className={`w-8 h-8 rounded-xl grid place-items-center shrink-0 border ${
                group.kind === 'bookmarks'
                  ? 'bg-amber-500/12 text-amber-500 border-amber-500/20'
                  : group.kind === 'layout'
                    ? 'bg-surface text-muted border-line'
                    : 'bg-accent-soft text-accent border-accent/20'
              }`}
            >
              {group.kind === 'bookmarks' ? (
                <Bookmark className="w-4 h-4" />
              ) : group.kind === 'layout' ? (
                <Layers className="w-4 h-4" />
              ) : (
                <Server className="w-4 h-4" />
              )}
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="text-[17px] font-bold text-ink truncate">{group.name}</h2>
            <span className="badge tabular">
              {group.kind === 'services' ? '服务' : group.kind === 'bookmarks' ? '书签' : '仅布局'} · {group.items.length}
            </span>
            {showTabBadge && group.layout.tab && (
              <span className="badge badge-accent">标签: {group.layout.tab}</span>
            )}
            {(group.layout.style || group.layout.columns) && (
              <span className="badge">
                {group.layout.columns ? `${group.layout.columns} 列` : group.layout.style}
              </span>
            )}
            {group.ambiguous && <span className="badge badge-warn">重名分组</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.length > 0 && (
            <select
              className="select h-9 w-auto min-w-[126px] text-sm pr-7"
              value={group.layout.tab || ''}
              onChange={(e) => onMoveToTab(e.target.value)}
              aria-label={`移动 ${group.name} 到标签`}
              title="切换此分组所属的 Homepage 标签"
            >
              <option value="">公共分组</option>
              {tabs.map((t) => (
                <option key={t.name} value={t.name}>
                  移至：{t.name}
                </option>
              ))}
            </select>
          )}
          {group.kind !== 'layout' && (
            <button type="button" className="btn btn-sm btn-secondary" onClick={onAddItem}>
              <Plus className="w-4 h-4" />
              添加{group.kind === 'services' ? '卡片' : '书签'}
            </button>
          )}
          <button
            type="button"
            disabled={gIdx === 0}
            onClick={() => onMoveDir(-1)}
            className="p-2 rounded-lg text-muted hover:text-ink hover:bg-surface disabled:opacity-25"
            title="上移分组"
            aria-label={`上移分组 ${group.name}`}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={gIdx === totalGroups - 1}
            onClick={() => onMoveDir(1)}
            className="p-2 rounded-lg text-muted hover:text-ink hover:bg-surface disabled:opacity-25"
            title="下移分组"
            aria-label={`下移分组 ${group.name}`}
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          {group.kind !== 'layout' && !group.ambiguous && (
            <button
              type="button"
              onClick={onEditGroup}
              className="p-2 rounded-lg text-muted hover:text-ink hover:bg-surface"
              title="分组设置（名称/列数/样式）"
              aria-label={`${group.name} 的分组设置`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {children}
    </section>
  );
}

export function StudioPage() {
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [studio, setStudio] = useState<StudioState | null>(null);
  const [catalog, setCatalog] = useState<Record<string, ServiceWidgetSchema>>({});
  const [infoWidgets, setInfoWidgets] = useState<InfoWidgetItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<string>('');
  const [kindFilter, setKindFilter] = useState<'all' | 'services' | 'bookmarks'>('all');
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
    | { kind: 'item'; group: StudioGroup; item: ServiceItem | BookmarkItem }
    | { kind: 'group'; group: StudioGroup }
    | { kind: 'tab'; tab: StudioTab }
  >(null);

  const [groupDrawer, setGroupDrawer] = useState<{
    open: boolean;
    group: StudioGroup | null;
    defaultKind?: 'services' | 'bookmarks';
  }>({ open: false, group: null });
  const [serviceDrawer, setServiceDrawer] = useState<{
    open: boolean;
    groupIndex: number;
    item: ServiceItem | null;
    prefill?: ServicePrefill | null;
  }>({ open: false, groupIndex: 0, item: null, prefill: null });
  const [bookmarkDrawer, setBookmarkDrawer] = useState<{
    open: boolean;
    groupIndex: number;
    item: BookmarkItem | null;
  }>({ open: false, groupIndex: 0, item: null });
  const [tabFormModal, setTabFormModal] = useState<{ open: boolean; tab: StudioTab | null }>({
    open: false,
    tab: null,
  });
  const [tabModalOpen, setTabModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'services' | 'bookmarks';
    groupIndex: number;
    itemIndex: number;
    name: string;
  } | null>(null);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [snapshotting, setSnapshotting] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const syncActiveTab = useCallback((next: StudioState, preferred?: string) => {
    setActiveTab((prev) => {
      const candidate = preferred !== undefined ? preferred : prev;
      if (candidate === '*' || candidate === '__common__') return candidate;
      if (candidate && next.tabs.some((t) => t.name === candidate)) return candidate;
      if (next.tabs.length > 0) return next.tabs[0].name;
      return '*';
    });
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [st, cat, info] = await Promise.all([
        apiFetch<StudioState>('/studio'),
        apiFetch<{ catalog: Record<string, ServiceWidgetSchema> }>('/widgets/catalog'),
        apiFetch<{ items: InfoWidgetItem[] }>('/widgets/info'),
      ]);
      setStudio(st);
      syncActiveTab(st);
      setCatalog(cat.catalog || {});
      setInfoWidgets(info.items || []);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '加载首页工作台失败。' });
    } finally {
      setLoading(false);
    }
  }, [pushToast, syncActiveTab]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle shortcut searchParams from CommandPalette or WidgetCenter / Docker / Proxmox
  useEffect(() => {
    if (!studio) return;
    const action = searchParams.get('action');
    const prefillWidget = searchParams.get('prefill_widget');
    const editParam = searchParams.get('edit');
    const state = location.state as { prefillService?: ServicePrefill } | null;

    if (action === 'new-group') {
      setGroupDrawer({ open: true, group: null, defaultKind: 'services' });
      setSearchParams({}, { replace: true });
      return;
    }
    if (action === 'new-tab') {
      setTabFormModal({ open: true, tab: null });
      setSearchParams({}, { replace: true });
      return;
    }
    if (editParam) {
      const [kind, gi, ii] = editParam.split(':');
      const g = studio.groups.find((x) => x.kind === kind && x.index === Number(gi));
      const it = g?.items.find((x) => x.index === Number(ii));
      if (g && it) {
        if (g.layout.tab) setActiveTab(g.layout.tab);
        if (kind === 'services') {
          setServiceDrawer({ open: true, groupIndex: g.index, item: it as ServiceItem, prefill: null });
        } else if (kind === 'bookmarks') {
          setBookmarkDrawer({ open: true, groupIndex: g.index, item: it as BookmarkItem });
        }
      }
      setSearchParams({}, { replace: true });
      return;
    }
    if (prefillWidget || state?.prefillService) {
      const firstSvcGroup = studio.groups.find((g) => g.kind === 'services');
      if (!firstSvcGroup) {
        pushToast({ kind: 'info', message: '请先创建一个服务分组，再添加服务卡片。' });
        setGroupDrawer({ open: true, group: null, defaultKind: 'services' });
        setSearchParams({}, { replace: true });
        return;
      }
      const prefill: ServicePrefill = state?.prefillService || { widgetType: prefillWidget || '' };
      setServiceDrawer({
        open: true,
        groupIndex: firstSvcGroup.index,
        item: null,
        prefill,
      });
      setSearchParams({}, { replace: true });
      if (state?.prefillService) {
        navigate('/compose', { replace: true, state: null });
      }
    }
  }, [studio, searchParams, location.state, navigate, pushToast, setSearchParams]);

  // Keyboard shortcuts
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

  const commonGroups = useMemo(
    () => (studio ? studio.groups.filter((g) => !g.layout.tab) : []),
    [studio]
  );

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
        return (
          g.name.toLowerCase().includes(q) ||
          g.layout.tab.toLowerCase().includes(q) ||
          g.items.length > 0
        );
      });
  }, [studio, kindFilter, activeTab, query]);

  const currentTabObj = useMemo(
    () => (studio && activeTab && activeTab !== '*' && activeTab !== '__common__'
      ? studio.tabs.find((t) => t.name === activeTab) || null
      : null),
    [studio, activeTab]
  );

  const handleReorderTabs = async (orderedTabs: string[]) => {
    if (!studio) return;
    try {
      const next = await apiFetch<StudioState>('/studio/tabs', {
        method: 'POST',
        body: { revision: studio.revision, action: 'reorder', ordered_tabs: orderedTabs },
      });
      setStudio(next);
      pushToast({
        kind: 'success',
        message: '标签顺序已更新，Homepage 标签栏将同步变化。',
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '调整标签顺序失败。' });
    }
  };

  const handleReorderGroupsList = async (
    orderedNames: string[],
    movedName?: string,
    targetTab?: string
  ) => {
    if (!studio) return;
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
      if (targetTab !== undefined) {
        syncActiveTab(next, targetTab || '__common__');
      }
      pushToast({
        kind: 'success',
        message:
          targetTab !== undefined
            ? `已将分组「${movedName}」移至「${targetTab || '公共分组'}」。`
            : '分组顺序已同步更新。',
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '调整分组失败。' });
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
    const reordered = arrayMove(allNames, a, b);
    await handleReorderGroupsList(reordered);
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
    try {
      const next = await apiFetch<StudioState>('/studio/items/move', {
        method: 'POST',
        body: {
          revision: studio.revision,
          kind,
          source_group: sourceGroup,
          source_index: sourceIndex,
          target_group: targetGroup,
          target_index: Math.max(0, targetIndex),
        },
      });
      setStudio(next);
      pushToast({
        kind: 'success',
        message: '卡片顺序已更新。',
        undoBackupId: next.backup_id,
        onUndoSuccess: loadAll,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '移动卡片失败。' });
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    if (!studio) return;
    const rawId = String(event.active.id);
    if (rawId.startsWith('tab:')) {
      const tabName = rawId.slice(4);
      const tab = studio.tabs.find((t) => t.name === tabName);
      if (tab) setDraggingState({ kind: 'tab', tab });
      return;
    }
    if (rawId.startsWith('group:')) {
      const gName = rawId.slice(6);
      const g = studio.groups.find((x) => x.name === gName);
      if (g) setDraggingState({ kind: 'group', group: g });
      return;
    }
    const parts = rawId.split(':');
    if (parts[0] === 'item') {
      const g = studio.groups.find((x) => x.kind === parts[1] && x.index === Number(parts[2]));
      const it = g?.items.find((x) => x.index === Number(parts[3]));
      if (g && it) setDraggingState({ kind: 'item', group: g, item: it });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingState(null);
    const { active, over } = event;
    if (!over || active.id === over.id || !studio) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    // 1. Reorder Tabs horizontally
    if (activeId.startsWith('tab:') && overId.startsWith('tab:')) {
      const fromTab = activeId.slice(4);
      const toTab = overId.slice(4);
      const names = studio.tabs.map((t) => t.name);
      const oldIdx = names.indexOf(fromTab);
      const newIdx = names.indexOf(toTab);
      if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
        handleReorderTabs(arrayMove(names, oldIdx, newIdx));
      }
      return;
    }

    // 2. Drag Group -> reorder within groups OR drop onto a Tab to move cross-tab!
    if (activeId.startsWith('group:')) {
      const movedName = activeId.slice(6);
      if (overId.startsWith('tab:')) {
        const targetTab = overId.slice(4);
        const grp = studio.groups.find((g) => g.name === movedName);
        if (grp && grp.layout.tab !== targetTab) {
          handleMoveGroupToTab(grp, targetTab);
        }
        return;
      }
      if (overId === 'tab-common') {
        const grp = studio.groups.find((g) => g.name === movedName);
        if (grp && grp.layout.tab) {
          handleMoveGroupToTab(grp, '');
        }
        return;
      }
      if (overId.startsWith('group:')) {
        const targetName = overId.slice(6);
        const allNames = studio.groups.map((g) => g.name);
        const oldIdx = allNames.indexOf(movedName);
        const newIdx = allNames.indexOf(targetName);
        if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
          handleReorderGroupsList(arrayMove(allNames, oldIdx, newIdx));
        }
        return;
      }
    }

    // 3. Drag Item card within or across groups
    const activeParts = activeId.split(':');
    const overParts = overId.split(':');
    if (activeParts[0] !== 'item') return;
    const kind = activeParts[1] as 'services' | 'bookmarks';

    if (overParts[0] === 'item' && overParts[1] === kind) {
      handleMoveItem(
        kind,
        Number(activeParts[2]),
        Number(activeParts[3]),
        Number(overParts[2]),
        Number(overParts[3])
      );
    } else if (overParts[0] === 'group-drop' && overParts[1] === kind) {
      const targetGroupIdx = Number(overParts[2]);
      const dstGroup = studio.groups.find((g) => g.kind === kind && g.index === targetGroupIdx);
      handleMoveItem(
        kind,
        Number(activeParts[2]),
        Number(activeParts[3]),
        targetGroupIdx,
        dstGroup?.items.length || 0
      );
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
      pushToast({ kind: 'success', message: '已复制卡片。', undoBackupId: next.backup_id, onUndoSuccess: loadAll });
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
      syncActiveTab(next, next.tabs[0]?.name || '*');
      const info = await apiFetch<{ items: InfoWidgetItem[] }>('/widgets/info');
      setInfoWidgets(info.items || []);
      pushToast({
        kind: 'success',
        message: '已加载 Homelab 示例模板！可以直接拖动标签、分组和卡片。',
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
        <div className="h-24 card animate-pulse" />
        <div className="h-72 card animate-pulse" />
      </div>
    );
  }

  const selectedKinds = new Set(Array.from(selectedKeys).map((k) => k.split(':')[0]));
  const batchSingleKind = selectedKinds.size === 1 ? Array.from(selectedKinds)[0] : null;
  const tabIds = studio.tabs.map((t) => `tab:${t.name}`);
  const groupIds = visibleGroups.map((g) => `group:${g.name}`);
  const isGroupDragging = draggingState?.kind === 'group';
  const defaultNewGroupTab = activeTab && activeTab !== '*' && activeTab !== '__common__' ? activeTab : '';

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_310px] gap-6 items-start">
      <div className="space-y-5 min-w-0">
        {/* Page Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-ink flex items-center gap-3">
              <span>{studio.global_settings.title || 'Homepage'}</span>
              <span className="badge badge-accent font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                所见即所得画布
              </span>
            </h1>
            <p className="text-[15px] text-muted mt-1.5">
              标签 → 服务分组 → 卡片 与你的 Homepage 一一对应 · 直接拖动即可实时同步顺序
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setTabFormModal({ open: true, tab: null })}
            >
              <Plus className="w-4 h-4" />
              新建标签
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setGroupDrawer({ open: true, group: null, defaultKind: 'services' })}
            >
              <FolderPlus className="w-4 h-4" />
              {currentTabObj ? `在「${currentTabObj.name}」新建分组` : '新建分组'}
            </button>
          </div>
        </header>

        {/* Live Homepage Top Header Preview Bar */}
        {infoWidgets.length > 0 && (
          <div className="card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-500/[0.06] via-transparent to-sky-500/[0.06]">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-subtle inline-flex items-center gap-1.5 mr-1">
                <PanelTop className="w-4 h-4 text-accent" />
                页头组件
              </span>
              {infoWidgets.map((w) => (
                <button
                  key={w.index}
                  type="button"
                  onClick={() => navigate('/widgets')}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface border border-line hover:border-accent/50 text-sm text-ink transition-colors"
                  title="点击前往顶部组件编辑"
                >
                  {w.type === 'datetime' ? (
                    <Clock className="w-4 h-4 text-sky-500" />
                  ) : w.type === 'search' ? (
                    <Search className="w-4 h-4 text-indigo-500" />
                  ) : w.type === 'resources' || w.type === 'glances' ? (
                    <Cpu className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-violet-500" />
                  )}
                  <span className="font-medium">{w.title}</span>
                  <span className="text-muted text-xs max-w-[160px] truncate">{w.summary}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigate('/widgets')}
              className="text-sm font-medium text-accent hover:underline shrink-0"
            >
              编辑页头 →
            </button>
          </div>
        )}

        {/* Unified DndContext: Tab Dragging + Group Dragging (within & onto Tabs) + Card Dragging */}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setDraggingState(null)}
        >
          {/* 1:1 Homepage Stage Panel: Top Tab Bar + Active Tab's Groups & Cards */}
          <div className="card overflow-hidden border-line-strong/80">
            {/* Stage Tab Bar (mirrors Homepage's Tab strip 1:1) */}
            <div className="px-4 sm:px-5 py-3.5 bg-surface-2/65 border-b border-line space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 min-w-0 flex-1">
                  <SortableContext items={tabIds} strategy={horizontalListSortingStrategy}>
                    {studio.tabs.map((tab) => (
                      <SortableTabPill
                        key={tab.name}
                        tab={tab}
                        active={activeTab === tab.name}
                        isGroupDragging={isGroupDragging}
                        onSelect={() => setActiveTab(tab.name)}
                        onEdit={() => setTabFormModal({ open: true, tab })}
                      />
                    ))}
                  </SortableContext>

                  {(commonGroups.length > 0 || isGroupDragging) && (
                    <DroppableCommonTab
                      active={activeTab === '__common__'}
                      count={commonGroups.length}
                      isGroupDragging={isGroupDragging}
                      onSelect={() => setActiveTab('__common__')}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => setTabFormModal({ open: true, tab: null })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-dashed border-accent/50 text-accent hover:bg-accent-soft text-[15px] font-semibold whitespace-nowrap transition-colors shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    新建标签
                  </button>
                </div>

                {/* All-Tabs overview switch */}
                {studio.tabs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab(activeTab === '*' ? studio.tabs[0].name : '*')}
                    className={`px-3.5 py-2 rounded-xl border text-sm font-medium whitespace-nowrap transition-all shrink-0 ${
                      activeTab === '*'
                        ? 'bg-accent-soft border-accent text-accent'
                        : 'bg-surface border-line text-muted hover:text-ink'
                    }`}
                  >
                    {activeTab === '*' ? '✓ 全部标签平铺' : `查看全部 (${studio.groups.length} 组)`}
                  </button>
                )}
              </div>

              {/* Filter & View Bar inside Stage Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <SegmentedControl
                    value={kindFilter}
                    onChange={setKindFilter}
                    options={[
                      { value: 'all', label: '全部', count: stats.services + stats.bookmarks },
                      { value: 'services', label: '服务', count: stats.services },
                      { value: 'bookmarks', label: '书签', count: stats.bookmarks },
                    ]}
                  />
                  {isGroupDragging && (
                    <span className="badge badge-ok animate-pulse">
                      提示：将分组拖到上方任意标签上，即可直接移入该标签
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:flex-initial justify-end">
                  <div className="relative flex-1 sm:w-64 sm:flex-initial">
                    <Search className="w-4 h-4 text-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      ref={searchRef}
                      className="input pl-9 h-9 text-sm"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="搜索服务、书签或分组…"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                        aria-label="清空搜索"
                      >
                        <X className="w-4 h-4" />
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
                    <CheckSquare className="w-4 h-4" />
                    {batchMode ? '退出批量' : '批量管理'}
                  </button>

                  <SegmentedControl
                    value={viewMode}
                    onChange={toggleViewMode}
                    options={[
                      { value: 'grid', label: '画布', icon: <LayoutGrid className="w-4 h-4" /> },
                      { value: 'list', label: '列表', icon: <List className="w-4 h-4" /> },
                    ]}
                  />
                </div>
              </div>
            </div>

            {/* Batch Action Bar */}
            {batchMode && (
              <div className="px-5 py-3 border-b border-accent/30 bg-accent-soft/45 flex flex-wrap items-center justify-between gap-3 anim-fade">
                <span className="text-sm font-medium text-ink">
                  已选择 <b className="tabular">{selectedKeys.size}</b> 个卡片
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {batchSingleKind && (
                    <>
                      <select
                        className="select h-9 w-48 text-sm"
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
                    <Trash2 className="w-4 h-4" />
                    批量删除
                  </button>
                </div>
              </div>
            )}

            {/* Stage Body: Groups belonging to Active Tab */}
            <div className="p-4 sm:p-6 space-y-6 bg-canvas/45">
              {visibleGroups.length === 0 ? (
                query ? (
                  <div className="card p-12 text-center space-y-3 border-dashed">
                    <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent grid place-items-center mx-auto">
                      <Search className="w-6 h-6" />
                    </div>
                    <h2 className="text-lg font-semibold text-ink">没有匹配的分组或卡片</h2>
                    <p className="text-sm text-muted">清空搜索词即可恢复当前标签内容。</p>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setQuery('');
                        setKindFilter('all');
                      }}
                    >
                      清空搜索
                    </button>
                  </div>
                ) : studio.groups.length === 0 ? (
                  <div className="card p-6 sm:p-8 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-line">
                      <div className="space-y-2 max-w-2xl">
                        <span className="badge badge-accent">
                          <Sparkles className="w-3.5 h-3.5" />
                          快速开始引导
                        </span>
                        <h2 className="text-xl font-bold text-ink">当前配置目录中还没有 Homepage 标签与分组</h2>
                        <p className="text-[15px] text-muted leading-relaxed">
                          正在读取目录：
                          <code className="mx-1.5 px-2.5 py-0.5 rounded-lg bg-surface-2 border border-line text-ink text-sm font-mono">
                            {studio.config_dir || '/config'}
                          </code>
                          。通过环境变量 <code>HOMEPAGE_CONFIG_DIR</code> 指向你的真实 Homepage 目录，或者先一键加载示例模板体验完整「标签 → 分组 → 卡片」工作台：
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
                        onClick={() => setTabFormModal({ open: true, tab: null })}
                        className="card-interactive p-5 text-left space-y-2.5 bg-surface"
                      >
                        <span className="w-11 h-11 rounded-xl bg-accent-soft text-accent border border-accent/25 grid place-items-center">
                          <Layers className="w-5 h-5" />
                        </span>
                        <div className="text-base font-bold text-ink">1. 新建第一个标签</div>
                        <p className="text-sm text-muted leading-relaxed">
                          如「本地服务」「邮箱与 AI」，同步在 Homepage 导航栏创建标签并附带首个分组。
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('/docker')}
                        className="card-interactive p-5 text-left space-y-2.5 bg-surface"
                      >
                        <span className="w-11 h-11 rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400 border border-cyan-500/25 grid place-items-center">
                          <Box className="w-5 h-5" />
                        </span>
                        <div className="text-base font-bold text-ink">2. 从 Docker 容器导入</div>
                        <p className="text-sm text-muted leading-relaxed">
                          连接只读 Docker Proxy，自动识别 40+ 常见应用图标与 Widget 一键生成卡片。
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('/widget-center')}
                        className="card-interactive p-5 text-left space-y-2.5 bg-surface"
                      >
                        <span className="w-11 h-11 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 border border-violet-500/25 grid place-items-center">
                          <Blocks className="w-5 h-5" />
                        </span>
                        <div className="text-base font-bold text-ink">3. 从 160+ Widget 模板创建</div>
                        <p className="text-sm text-muted leading-relaxed">
                          按官方 Service Widget 目录挑选 Jellyfin、Proxmox、Portainer 等卡片模板。
                        </p>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="card p-10 text-center space-y-3 border-dashed">
                    <h2 className="text-lg font-semibold text-ink">当前筛选下暂无分组</h2>
                    <p className="text-sm text-muted">可以在当前标签下直接添加新的服务分组或书签分组。</p>
                    <div className="flex justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setGroupDrawer({ open: true, group: null, defaultKind: 'services' })}
                      >
                        <FolderPlus className="w-4 h-4" />
                        新建服务分组
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setKindFilter('all')}
                      >
                        显示全部类型
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <>
                  <SortableContext items={groupIds} strategy={verticalListSortingStrategy}>
                    <div className="space-y-5">
                      {visibleGroups.map((group, gIdx) => {
                        const isCollapsed = Boolean(collapsedGroups[group.id]) && !query;
                        const cols = group.layout.columns || 4;
                        const gridColsClass =
                          cols <= 1
                            ? 'grid-cols-1'
                            : cols === 2
                              ? 'grid-cols-1 sm:grid-cols-2'
                              : cols === 3
                                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 min-[1800px]:grid-cols-4';
                        const itemIds = group.items.map(
                          (item) => `item:${group.kind}:${group.index}:${item.index}`
                        );

                        return (
                          <SortableGroupSection
                            key={group.id}
                            group={group}
                            gIdx={gIdx}
                            totalGroups={visibleGroups.length}
                            isCollapsed={isCollapsed}
                            viewMode={viewMode}
                            tabs={studio.tabs}
                            showTabBadge={activeTab === '*'}
                            onToggleCollapse={() =>
                              setCollapsedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                            }
                            onAddItem={() => {
                              if (group.kind === 'services') {
                                setServiceDrawer({
                                  open: true,
                                  groupIndex: group.index,
                                  item: null,
                                  prefill: null,
                                });
                              } else {
                                setBookmarkDrawer({ open: true, groupIndex: group.index, item: null });
                              }
                            }}
                            onMoveDir={(dir) => handleMoveGroupDir(group, dir)}
                            onMoveToTab={(targetTab) => handleMoveGroupToTab(group, targetTab)}
                            onEditGroup={() => setGroupDrawer({ open: true, group })}
                          >
                            {!isCollapsed && (
                              <DroppableGroupBody group={group} viewMode={viewMode}>
                                {group.kind === 'layout' ? (
                                  <div className="p-4 text-sm text-muted">
                                    此分组仅在 <code>settings.yaml</code> 中定义了布局。
                                  </div>
                                ) : group.items.length === 0 ? (
                                  <div className="rounded-xl border border-dashed border-line-strong/70 p-8 text-center space-y-3">
                                    <p className="text-sm text-muted">
                                      该分组下还没有{group.kind === 'services' ? '服务卡片' : '书签'} — 可直接将其他分组的卡片拖入此处，或点击下方添加。
                                    </p>
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-primary"
                                      onClick={() => {
                                        if (group.kind === 'services') {
                                          setServiceDrawer({
                                            open: true,
                                            groupIndex: group.index,
                                            item: null,
                                            prefill: null,
                                          });
                                        } else {
                                          setBookmarkDrawer({ open: true, groupIndex: group.index, item: null });
                                        }
                                      }}
                                    >
                                      <Plus className="w-4 h-4" />
                                      添加第一个{group.kind === 'services' ? '服务卡片' : '书签'}
                                    </button>
                                  </div>
                                ) : (
                                  <SortableContext
                                    items={itemIds}
                                    strategy={viewMode === 'grid' ? rectSortingStrategy : verticalListSortingStrategy}
                                  >
                                    <div className={viewMode === 'grid' ? `grid gap-3.5 ${gridColsClass}` : ''}>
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

                                      {/* Quick inline "+ Add card" ghost tile */}
                                      {viewMode === 'grid' && !batchMode && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (group.kind === 'services') {
                                              setServiceDrawer({
                                                open: true,
                                                groupIndex: group.index,
                                                item: null,
                                                prefill: null,
                                              });
                                            } else {
                                              setBookmarkDrawer({ open: true, groupIndex: group.index, item: null });
                                            }
                                          }}
                                          className="min-h-[82px] rounded-2xl border border-dashed border-line-strong/80 hover:border-accent hover:bg-accent-soft/30 text-muted hover:text-accent flex items-center justify-center gap-2 text-sm font-medium transition-all"
                                        >
                                          <Plus className="w-4 h-4" />
                                          添加{group.kind === 'services' ? '服务卡片' : '书签'}
                                        </button>
                                      )}
                                    </div>
                                  </SortableContext>
                                )}
                              </DroppableGroupBody>
                            )}
                          </SortableGroupSection>
                        );
                      })}
                    </div>
                  </SortableContext>

                  {/* Contextual Bottom Action: Add Group directly into the Active Tab */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setGroupDrawer({ open: true, group: null, defaultKind: 'services' })
                      }
                      className="flex-1 min-w-[240px] py-3.5 px-4 rounded-2xl border border-dashed border-line-strong hover:border-accent hover:bg-accent-soft/30 text-muted hover:text-accent text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-all"
                    >
                      <FolderPlus className="w-5 h-5" />
                      {currentTabObj
                        ? `在「${currentTabObj.name}」标签中添加服务分组`
                        : '新建服务分组'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGroupDrawer({ open: true, group: null, defaultKind: 'bookmarks' })
                      }
                      className="py-3.5 px-5 rounded-2xl border border-dashed border-line-strong hover:border-amber-500 hover:bg-amber-500/10 text-muted hover:text-amber-600 dark:hover:text-amber-400 text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-all"
                    >
                      <Bookmark className="w-4 h-4" />
                      {currentTabObj ? `添加到「${currentTabObj.name}」书签分组` : '新建书签分组'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Floating Glass DragOverlay */}
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
            {draggingState?.kind === 'item' && (
              <div className="glass-panel rounded-2xl p-4 w-80 border-accent/60 shadow-2xl rotate-[1deg]">
                <CardVisualBody
                  group={draggingState.group}
                  item={draggingState.item}
                  catalog={catalog}
                  isOverlay
                />
              </div>
            )}
            {draggingState?.kind === 'group' && (
              <div className="glass-panel rounded-2xl px-5 py-3.5 border-accent/70 shadow-2xl flex items-center gap-3">
                <GripVertical className="w-4 h-4 text-accent" />
                <span className="text-base font-bold text-ink">{draggingState.group.name}</span>
                <span className="badge badge-accent">{draggingState.group.items.length} 张卡片</span>
              </div>
            )}
            {draggingState?.kind === 'tab' && (
              <div className="rounded-xl px-4 py-2.5 bg-accent text-white shadow-2xl flex items-center gap-2 text-[15px] font-semibold">
                <TabNavIcon icon={draggingState.tab.icon} className="w-4 h-4" />
                <span>{draggingState.tab.name}</span>
              </div>
            )}
          </DragOverlay>
        </DndContext>

        {/* Drawers & Modals */}
        <GroupDrawer
          open={groupDrawer.open}
          studio={studio}
          editingGroup={groupDrawer.group}
          defaultTab={defaultNewGroupTab}
          defaultKind={groupDrawer.defaultKind || 'services'}
          onSaved={(next) => {
            setStudio(next);
            syncActiveTab(next);
          }}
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

        <TabFormModal
          open={tabFormModal.open}
          studio={studio}
          editingTab={tabFormModal.tab}
          onSaved={(next, selectTab) => {
            setStudio(next);
            syncActiveTab(next, selectTab);
          }}
          onClose={() => setTabFormModal({ open: false, tab: null })}
        />

        <TabManagerModal
          open={tabModalOpen}
          studio={studio}
          onUpdated={(next) => {
            setStudio(next);
            syncActiveTab(next);
          }}
          onClose={() => setTabModalOpen(false)}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title={`删除「${deleteTarget?.name || ''}」？`}
          description="卡片将从配置文件中移除，删除后可在右上角通知栏一键撤销。"
          confirmLabel="删除"
          onConfirm={handleDeleteItem}
          onClose={() => setDeleteTarget(null)}
        />
      </div>

      {/* Docked Right Studio Inspector Panel */}
      <aside className="hidden xl:flex flex-col gap-4 sticky top-20">
        {/* Workspace Status */}
        <section className="card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15.5px] font-bold text-ink flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-accent" />
              配置工作区
            </h2>
            <span className="badge badge-ok">实时同步</span>
          </div>
          <div className="rounded-xl bg-surface-2 border border-line px-3.5 py-2.5 text-xs font-mono text-ink break-all">
            {studio.config_dir || '/config'}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              className="btn btn-sm btn-secondary w-full"
              disabled={snapshotting}
              onClick={handleQuickSnapshot}
            >
              <Archive className="w-4 h-4" />
              {snapshotting ? '备份中…' : '创建快照'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary w-full"
              onClick={() => navigate('/yaml?file=services.yaml')}
            >
              <Code2 className="w-4 h-4" />
              编辑 YAML
            </button>
          </div>
        </section>

        {/* Hierarchical Structure Tree: Tabs -> Groups */}
        <section className="card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15.5px] font-bold text-ink">首页层级大纲</h2>
            <span className="text-sm text-muted tabular">
              {studio.tabs.length} 标签 · {studio.groups.length} 组
            </span>
          </div>

          {studio.groups.length === 0 ? (
            <div className="text-sm text-muted py-2 space-y-3">
              <p>还没有标签与分组。点击下方即可体验完整示例：</p>
              <button
                type="button"
                className="btn btn-sm btn-primary w-full"
                disabled={seedingDemo}
                onClick={handleSeedDemo}
              >
                <Wand2 className="w-4 h-4" />
                {seedingDemo ? '加载中…' : '加载示例模板'}
              </button>
            </div>
          ) : (
            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {studio.tabs.map((tab) => {
                const tabGroups = studio.groups.filter((g) => g.layout.tab === tab.name);
                const isSelectedTab = activeTab === tab.name;
                return (
                  <div
                    key={tab.name}
                    className={`rounded-xl border p-2.5 space-y-1.5 transition-colors ${
                      isSelectedTab
                        ? 'border-accent/45 bg-accent-soft/25'
                        : 'border-line bg-surface-2/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTab(tab.name)}
                      className="w-full flex items-center justify-between gap-2 px-1.5 py-1 text-left"
                    >
                      <span
                        className={`text-sm font-bold flex items-center gap-2 truncate ${
                          isSelectedTab ? 'text-accent' : 'text-ink'
                        }`}
                      >
                        <TabNavIcon icon={tab.icon} className="w-4 h-4 shrink-0" />
                        <span className="truncate">{tab.name}</span>
                      </span>
                      <span className="text-xs text-muted tabular shrink-0">{tabGroups.length} 组</span>
                    </button>
                    <div className="space-y-1 pl-2">
                      {tabGroups.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(tab.name);
                            if (g.kind !== 'layout' && !g.ambiguous) {
                              setGroupDrawer({ open: true, group: g });
                            }
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-surface text-left transition-colors"
                        >
                          <span className="text-sm text-ink truncate">{g.name}</span>
                          <span className="text-xs text-muted tabular shrink-0">{g.items.length} 卡</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}

              {commonGroups.length > 0 && (
                <div
                  className={`rounded-xl border p-2.5 space-y-1.5 ${
                    activeTab === '__common__'
                      ? 'border-accent/45 bg-accent-soft/25'
                      : 'border-line bg-surface-2/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab('__common__')}
                    className="w-full flex items-center justify-between px-1.5 py-1 text-left"
                  >
                    <span className="text-sm font-bold text-ink">公共分组</span>
                    <span className="text-xs text-muted tabular">{commonGroups.length} 组</span>
                  </button>
                  <div className="space-y-1 pl-2">
                    {commonGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setActiveTab('__common__');
                          if (g.kind !== 'layout' && !g.ambiguous) {
                            setGroupDrawer({ open: true, group: g });
                          }
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-surface text-left transition-colors"
                      >
                        <span className="text-sm text-ink truncate">{g.name}</span>
                        <span className="text-xs text-muted tabular shrink-0">{g.items.length} 卡</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Quick Integration Links */}
        <section className="card p-5 space-y-2">
          <h2 className="text-[15.5px] font-bold text-ink mb-2">快捷入口</h2>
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
                className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl hover:bg-surface-2 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 text-muted shrink-0" />
                  <span className="text-sm font-medium text-ink truncate">{row.label}</span>
                </div>
                <span className="text-xs text-subtle shrink-0">{row.sub}</span>
              </button>
            );
          })}
        </section>
      </aside>
    </div>
  );
}
