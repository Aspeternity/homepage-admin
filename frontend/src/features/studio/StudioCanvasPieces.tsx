import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Blocks,
  Bookmark,
  Box,
  ChevronDown,
  ChevronRight,
  Copy,
  GripVertical,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Server,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type {
  BookmarkItem,
  ServiceItem,
  ServiceWidgetSchema,
  StudioGroup,
  StudioTab,
} from '@/types';
import {
  Badge,
  Button,
  Checkbox,
  cn,
  IconButton,
  Menu,
  ServiceIcon,
  StatusDot,
} from '@/ui';
import { TabNavIcon } from './TabEditor';

export function displayHost(href: string): string {
  try {
    const u = new URL(href);
    return u.host + (u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '');
  } catch {
    return href;
  }
}

export function previewFieldsForWidget(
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

/* ───────────────────────── Card Visual ───────────────────────── */

export function CardVisualBody({
  group,
  item,
  catalog,
  iconsOnly = false,
  isOverlay = false,
}: {
  group: StudioGroup;
  item: ServiceItem | BookmarkItem;
  catalog: Record<string, ServiceWidgetSchema>;
  iconsOnly?: boolean;
  isOverlay?: boolean;
}) {
  const isService = group.kind === 'services';
  const svc = isService ? (item as ServiceItem) : null;
  const bmk = !isService ? (item as BookmarkItem) : null;
  const hasHealth = Boolean(
    svc && ((svc.server && svc.container) || (svc.proxmoxNode && svc.proxmoxVMID) || svc.siteMonitor || svc.ping)
  );

  if (iconsOnly) {
    return (
      <div className={cn('flex flex-col items-center text-center gap-2 py-1.5', isOverlay && 'pointer-events-none')}>
        <ServiceIcon
          icon={item.icon}
          name={item.name}
          abbr={bmk?.abbr}
          kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
          size="md"
        />
        <span className="text-[13.5px] font-medium text-fg truncate max-w-full">{item.name}</span>
      </div>
    );
  }

  if (!isService) {
    const subtext = bmk?.description || (bmk?.href ? displayHost(bmk.href) : '');
    return (
      <div className={cn('flex items-center gap-2.5 min-w-0', isOverlay && 'pointer-events-none')}>
        <ServiceIcon
          icon={item.icon}
          name={item.name}
          abbr={bmk?.abbr}
          kind="bookmarks"
          size="sm"
        />
        <span className="font-semibold text-[14.5px] text-fg truncate shrink-0 max-w-[55%] leading-snug">
          {item.name}
        </span>
        {subtext && (
          <span
            className={cn(
              'text-[12.5px] text-faint truncate ml-auto leading-snug',
              !bmk?.description && 'font-mono'
            )}
          >
            {subtext}
          </span>
        )}
        {bmk && bmk.extra_links && bmk.extra_links.length > 0 && (
          <Badge tone="info" className="shrink-0">
            +{bmk.extra_links.length}
          </Badge>
        )}
      </div>
    );
  }

  return (
    <div className={cn('space-y-3 min-w-0', isOverlay && 'pointer-events-none')}>
      <div className="flex items-center gap-3.5 min-w-0">
        <ServiceIcon
          icon={item.icon}
          name={item.name}
          abbr={bmk?.abbr}
          kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold text-[16.5px] text-fg truncate leading-snug">{item.name}</span>
          </div>
          {item.description ? (
            <p className="text-[14px] text-dim truncate mt-1 leading-snug">{item.description}</p>
          ) : item.href ? (
            <p className="text-[13.5px] text-faint truncate mt-1 font-mono">{displayHost(item.href)}</p>
          ) : null}
        </div>
      </div>

      {hasHealth && !isOverlay && (
        <span
          className="absolute top-2 right-2.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-ok/10 text-ok text-[11px] font-medium leading-none pointer-events-none group-hover:opacity-0 transition-opacity"
          title="已配置运行状态监控"
        >
          <StatusDot tone="ok" className="!size-1.5" />
          {svc?.siteMonitor ? 'HTTP' : svc?.ping ? 'Ping' : '运行中'}
        </span>
      )}

      {/* Widget preview */}
      {svc && svc.widgets.length > 0 && (
        <div className="space-y-2">
          {svc.widgets.slice(0, 2).map((w, wi) => {
            const fields = previewFieldsForWidget(w, catalog);
            return (
              <div key={wi} className="rounded-lg bg-sunken/75 border border-line/80 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[12px] font-medium text-accent inline-flex items-center gap-1 truncate">
                    <Blocks className="size-3.5 shrink-0" />
                    <span className="truncate">{catalog[w.type]?.label || w.type}</span>
                  </span>
                  <span className="text-[11px] text-faint shrink-0">Widget</span>
                </div>
                <div
                  className="grid gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${Math.min(fields.length, 4)}, minmax(0, 1fr))` }}
                >
                  {fields.map((f) => (
                    <div
                      key={f}
                      className="rounded-md bg-raised border border-line/60 px-1.5 py-1 text-center min-w-0"
                    >
                      <div className="font-mono text-[12px] font-semibold text-fg leading-tight">—</div>
                      <div className="font-mono text-[10.5px] text-faint truncate uppercase mt-0.5">{f}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {svc.widgets.length > 2 && (
            <div className="text-[12px] text-faint text-right">+{svc.widgets.length - 2} 个组件</div>
          )}
        </div>
      )}

      {svc && (svc.nested || (svc.server && svc.container) || (svc.proxmoxNode && svc.proxmoxVMID)) && (
        <div className="flex flex-wrap gap-1.5">
          {svc.nested && <Badge tone="warn">嵌套子分组 ({svc.nested_items?.length || 0})</Badge>}
          {svc.server && svc.container && (
            <Badge tone="ok" mono icon={Box}>
              {svc.container}
            </Badge>
          )}
          {svc.proxmoxNode && svc.proxmoxVMID && (
            <Badge tone="ok" mono icon={Server}>
              PVE {svc.proxmoxVMID}
            </Badge>
          )}
        </div>
      )}
      {bmk && bmk.extra_links && bmk.extra_links.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="info">+{bmk.extra_links.length} 个附加链接</Badge>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Connected Folder-Style Draggable Tabs ───────────────────────── */

export function SortableTabPill({
  tab,
  active,
  isGroupDragging,
  onSelect,
  onEdit,
}: {
  tab: StudioTab;
  active: boolean;
  isGroupDragging: boolean;
  onSelect: () => void;
  onEdit: () => void;
}) {
  const id = `tab:${tab.name}`;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } = useSortable({ id });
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
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        'group relative inline-flex items-center gap-2.5 h-12 pl-4 pr-2.5 rounded-t-xl border transition-[border-color,background-color,color,box-shadow] shrink-0 select-none cursor-grab active:cursor-grabbing',
        active
          ? 'bg-raised text-accent border-line border-b-raised -mb-px z-10 font-semibold'
          : 'bg-transparent border-transparent text-dim hover:text-fg hover:bg-raised/65 mb-0',
        isGroupDragging && isOver && 'ring-2 ring-ok border-ok bg-ok/10 text-ok z-20'
      )}
    >
      {active && (
        <span className="absolute top-0 left-3 right-3 h-[3px] rounded-b-full bg-accent" aria-hidden />
      )}
      <TabNavIcon icon={tab.icon} className={cn('size-[18px] shrink-0', active ? 'text-accent' : 'text-faint group-hover:text-dim')} />
      <span className="text-[16px] whitespace-nowrap">{tab.name}</span>

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
        className={cn(
          'size-8 grid place-items-center rounded-lg cursor-pointer transition-all shrink-0',
          active
            ? 'text-accent/75 hover:text-accent hover:bg-accent-soft'
            : 'text-faint/80 hover:text-fg hover:bg-hover'
        )}
        title={`编辑标签「${tab.name}」`}
        aria-label={`编辑标签 ${tab.name}`}
      >
        <Pencil className="size-4" />
      </button>
    </div>
  );
}

export function DroppableUnassignedTab({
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
      className={cn(
        'relative inline-flex items-center gap-2 h-12 px-4 rounded-t-xl border text-[15px] font-medium whitespace-nowrap cursor-pointer transition-all shrink-0',
        active
          ? 'bg-raised text-fg border-line border-b-raised -mb-px z-10 font-semibold'
          : 'bg-transparent border-transparent text-dim hover:text-fg hover:bg-raised/65',
        isGroupDragging && 'border-dashed border-line-2',
        isGroupDragging && isOver && 'ring-2 ring-ok border-ok bg-ok/10 text-ok z-20'
      )}
      title="未归属到具体标签页的分组（Homepage 会在所有标签页显示它们）"
    >
      {active && <span className="absolute top-0 left-3 right-3 h-[3px] rounded-b-full bg-fg/40" aria-hidden />}
      <span>未归属标签</span>
    </button>
  );
}

/* ───────────────────────── Whole-Card Draggable App Item ───────────────────────── */

export function SortableItemCard({
  id,
  dragData,
  group,
  item,
  catalog,
  viewMode,
  batchMode,
  batchSelected,
  equalHeight,
  iconsOnly,
  onToggleBatch,
  onEdit,
  onDuplicate,
  onMoveToGroup,
  onDelete,
  onMoveDir,
  isFirst,
  isLast,
}: {
  id: string;
  dragData?: { kind: 'services' | 'bookmarks'; groupIndex: number; itemIndex: number };
  group: StudioGroup;
  item: ServiceItem | BookmarkItem;
  catalog: Record<string, ServiceWidgetSchema>;
  viewMode: 'grid' | 'list';
  batchMode: boolean;
  batchSelected: boolean;
  equalHeight?: boolean;
  iconsOnly?: boolean;
  onToggleBatch: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onMoveToGroup: () => void;
  onDelete: () => void;
  onMoveDir: (dir: -1 | 1) => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    data: dragData,
    disabled: batchMode,
  });
  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.2 : 1,
  };

  const isService = group.kind === 'services';
  const svc = isService ? (item as ServiceItem) : null;
  const bmk = !isService ? (item as BookmarkItem) : null;

  const menuItems = [
    { label: '编辑详情', icon: Pencil, onSelect: onEdit },
    { label: '复制一份', icon: Copy, onSelect: onDuplicate },
    { label: '移动到其他分组…', icon: ArrowRightLeft, onSelect: onMoveToGroup },
    { label: '删除', icon: Trash2, danger: true, separator: true, onSelect: onDelete },
  ];

  if (viewMode === 'grid') {
    const isCompactBookmark = !isService && !iconsOnly;
    return (
      <div
        ref={setNodeRef}
        style={style}
        {...(!batchMode ? attributes : {})}
        {...(!batchMode ? listeners : {})}
        onClick={() => (batchMode ? onToggleBatch() : onEdit())}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            batchMode ? onToggleBatch() : onEdit();
          }
        }}
        className={cn(
          'group relative bg-raised hover:bg-raised border rounded-xl flex flex-col justify-center transition-[border-color,background-color,box-shadow] select-none shadow-xs',
          isCompactBookmark ? 'px-3 py-2' : 'p-5 justify-between',
          batchMode ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
          equalHeight && 'h-full',
          batchSelected
            ? 'border-accent bg-accent-soft/45 ring-2 ring-accent/20'
            : 'border-line hover:border-accent/50 hover:shadow-card'
        )}
      >
        <div className={cn('flex gap-2.5 min-w-0', isCompactBookmark ? 'items-center' : 'items-start')}>
          {batchMode && (
            <div className={cn('shrink-0', !isCompactBookmark && 'pt-1.5')} onClick={(e) => e.stopPropagation()}>
              <Checkbox checked={batchSelected} onChange={onToggleBatch} />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <CardVisualBody group={group} item={item} catalog={catalog} iconsOnly={iconsOnly} />
          </div>
        </div>

        {!batchMode && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'absolute flex items-center gap-0.5 rounded-xl bg-raised/95 border border-line px-1 py-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shadow-float',
              isCompactBookmark ? 'right-1.5 top-1/2 -translate-y-1/2' : 'bottom-2.5 right-2.5'
            )}
          >
            <IconButton icon={Pencil} label={`编辑 ${item.name}`} size="xs" onClick={onEdit} />
            <Menu
              width={184}
              trigger={({ onClick, open }) => (
                <IconButton
                  icon={MoreHorizontal}
                  label={`${item.name} 更多操作`}
                  size="xs"
                  active={open}
                  onClick={onClick}
                />
              )}
              items={menuItems}
            />
          </div>
        )}
      </div>
    );
  }

  // Clean List Mode
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group flex items-center gap-3.5 px-5 py-3.5 border-b border-line last:border-b-0 transition-colors',
        batchSelected ? 'bg-accent-soft/50' : 'hover:bg-hover'
      )}
    >
      {batchMode ? (
        <Checkbox checked={batchSelected} onChange={onToggleBatch} />
      ) : (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="text-faint hover:text-fg cursor-grab active:cursor-grabbing shrink-0"
          title="拖动排序"
          aria-label={`拖动 ${item.name}`}
        >
          <GripVertical className="size-4" />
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
        onClick={() => (batchMode ? onToggleBatch() : onEdit())}
        className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer"
      >
        <span className="font-semibold text-[15px] text-fg truncate">{item.name}</span>
        {item.description && <span className="text-[13.5px] text-dim truncate hidden sm:inline">{item.description}</span>}
        {item.href && (
          <span className="text-[13px] text-faint font-mono truncate hidden lg:inline ml-auto">
            {displayHost(item.href)}
          </span>
        )}
      </button>

      {svc && svc.widgets.length > 0 && (
        <Badge tone="accent" icon={Blocks} className="hidden md:inline-flex">
          {svc.widgets.map((w) => catalog[w.type]?.label || w.type).join(', ')}
        </Badge>
      )}

      {!batchMode && (
        <div className="flex items-center gap-0.5 shrink-0">
          <IconButton icon={ArrowUp} label={`上移 ${item.name}`} size="xs" disabled={isFirst} onClick={() => onMoveDir(-1)} />
          <IconButton icon={ArrowDown} label={`下移 ${item.name}`} size="xs" disabled={isLast} onClick={() => onMoveDir(1)} />
          <IconButton icon={Pencil} label={`编辑 ${item.name}`} size="xs" onClick={onEdit} />
          <Menu
            width={184}
            trigger={({ onClick, open }) => (
              <IconButton icon={MoreHorizontal} label={`${item.name} 更多操作`} size="xs" active={open} onClick={onClick} />
            )}
            items={menuItems}
          />
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Droppable Group Body & Card ───────────────────────── */

export function DroppableGroupBody({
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
      className={cn(
        'transition-colors rounded-b-2xl',
        viewMode === 'grid' ? (group.kind === 'bookmarks' ? 'p-4' : 'p-6') : '',
        isOver && 'bg-accent-soft/45 ring-2 ring-inset ring-accent/40'
      )}
    >
      {children}
    </div>
  );
}

export function SortableGroupSection({
  group,
  gIdx,
  totalGroups,
  isCollapsed,
  canMoveToTab,
  showTabBadge,
  onToggleCollapse,
  onAddItem,
  onMoveDir,
  onOpenMoveToTab,
  onEditGroup,
  children,
}: {
  group: StudioGroup;
  gIdx: number;
  totalGroups: number;
  isCollapsed: boolean;
  canMoveToTab: boolean;
  showTabBadge: boolean;
  onToggleCollapse: () => void;
  onAddItem: () => void;
  onMoveDir: (dir: -1 | 1) => void;
  onOpenMoveToTab: () => void;
  onEditGroup: () => void;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `group:${group.name}`,
  });
  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.2 : 1,
  };

  const groupMenuItems = [
    { label: '上移分组', icon: ArrowUp, disabled: gIdx === 0, onSelect: () => onMoveDir(-1) },
    { label: '下移分组', icon: ArrowDown, disabled: gIdx === totalGroups - 1, onSelect: () => onMoveDir(1) },
    ...(canMoveToTab
      ? [
          {
            label: '移动至其他标签…',
            icon: ArrowRightLeft,
            separator: true,
            onSelect: onOpenMoveToTab,
          },
        ]
      : []),
  ];

  return (
    <section
      id={`studio-group-${group.id}`}
      ref={setNodeRef}
      style={style}
      className="bg-canvas/75 border border-line-2/80 rounded-2xl overflow-hidden"
    >
      <header className="px-5 py-4 bg-raised border-b border-line flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="size-9 -ml-1.5 grid place-items-center rounded-lg text-faint hover:text-fg hover:bg-hover cursor-grab active:cursor-grabbing shrink-0"
            title="拖动分组调整顺序，或拖到上方导航标签跨标签移动"
            aria-label={`拖动分组 ${group.name}`}
          >
            <GripVertical className="size-5" />
          </button>

          <IconButton
            icon={isCollapsed ? ChevronRight : ChevronDown}
            label={isCollapsed ? '展开分组' : '折叠分组'}
            size="sm"
            onClick={onToggleCollapse}
          />

          {group.layout.icon ? (
            <ServiceIcon
              icon={group.layout.icon}
              name={group.name}
              kind={group.kind === 'bookmarks' ? 'bookmarks' : 'services'}
              size="sm"
            />
          ) : (
            <span
              className={cn(
                'size-8 rounded-xl grid place-items-center shrink-0',
                group.kind === 'bookmarks'
                  ? 'bg-info/10 text-info'
                  : group.kind === 'layout'
                    ? 'bg-sunken text-faint'
                    : 'bg-accent-soft text-accent'
              )}
            >
              {group.kind === 'bookmarks' ? (
                <Bookmark className="size-4" />
              ) : group.kind === 'layout' ? (
                <Layers className="size-4" />
              ) : (
                <Server className="size-4" />
              )}
            </span>
          )}

          <h2 className="text-[19px] font-bold text-fg truncate">{group.name}</h2>

          <Badge tone={group.kind === 'bookmarks' ? 'info' : group.kind === 'services' ? 'accent' : 'neutral'}>
            {group.kind === 'services' ? '服务' : group.kind === 'bookmarks' ? '书签' : '仅布局'} · {group.items.length}
          </Badge>

          {showTabBadge && group.layout.tab && <Badge>{group.layout.tab}</Badge>}
          {(group.layout.columns || group.layout.style) && (
            <Badge mono>
              {group.layout.style === 'column'
                ? '纵排'
                : group.layout.columns
                  ? `${group.layout.columns} 列`
                  : group.layout.style}
            </Badge>
          )}
          {!group.layout.header && <Badge>隐藏标题</Badge>}
          {group.layout.iconsOnly && <Badge>仅图标</Badge>}
          {group.ambiguous && <Badge tone="warn">重名分组</Badge>}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {group.kind !== 'layout' && group.items.length > 0 && (
            <Button size="sm" variant="secondary" icon={Plus} onClick={onAddItem}>
              添加{group.kind === 'services' ? '应用' : '书签'}
            </Button>
          )}
          {group.kind !== 'layout' && !group.ambiguous && (
            <IconButton icon={SlidersHorizontal} label={`${group.name} 分组设置`} size="sm" onClick={onEditGroup} />
          )}
          <Menu
            width={216}
            trigger={({ onClick, open }) => (
              <IconButton icon={MoreHorizontal} label={`${group.name} 更多操作`} size="sm" active={open} onClick={onClick} />
            )}
            items={groupMenuItems}
          />
        </div>
      </header>

      {children}
    </section>
  );
}
