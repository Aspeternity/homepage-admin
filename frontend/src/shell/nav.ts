import {
  Archive,
  Blocks,
  Box,
  Code2,
  LayoutGrid,
  RefreshCw,
  Server,
  SlidersHorizontal,
} from 'lucide-react';
import type { IconType } from '@/ui';

export interface NavLeaf {
  to: string;
  label: string;
  title: string;
  description: string;
  icon: IconType;
  match?: string[];
}

export interface NavSection {
  id: string;
  label: string;
  items: NavLeaf[];
}

export const NAV: NavSection[] = [
  {
    id: 'compose',
    label: '工作区',
    items: [
      {
        to: '/compose',
        label: '首页编排',
        title: '首页编排',
        description: '编排页头组件、导航标签、分组与应用卡片',
        icon: LayoutGrid,
        match: ['/compose', '/services', '/bookmarks', '/widgets'],
      },
      {
        to: '/widget-center',
        label: '组件模板库',
        title: '组件模板库',
        description: '官方 Service Widget 模板与 Schema 同步',
        icon: Blocks,
        match: ['/widget-center', '/widget-schema'],
      },
    ],
  },
  {
    id: 'discovery',
    label: '自动发现',
    items: [
      {
        to: '/docker',
        label: 'Docker 容器',
        title: 'Docker 容器',
        description: '扫描 Docker 容器并导入首页',
        icon: Box,
      },
      {
        to: '/proxmox',
        label: 'Proxmox VE',
        title: 'Proxmox VE',
        description: '查看 VM / LXC 状态并绑定服务卡片',
        icon: Server,
      },
    ],
  },
  {
    id: 'system',
    label: '配置与维护',
    items: [
      {
        to: '/yaml',
        label: '配置文件',
        title: '配置文件编辑器',
        description: '直接编辑 YAML / CSS / JS 配置文件',
        icon: Code2,
      },
      {
        to: '/backups',
        label: '备份中心',
        title: '备份中心',
        description: '快照、对比、恢复与导入导出',
        icon: Archive,
      },
    ],
  },
];

export const SETTINGS_LEAF: NavLeaf = {
  to: '/settings',
  label: '系统设置',
  title: '系统设置',
  description: '站点外观、共享 Providers、Kubernetes 与账号安全',
  icon: SlidersHorizontal,
};

// Extra standalone routes kept in CommandPalette for quick keyboard jump
const EXTRA_LEAVES: NavLeaf[] = [
  { to: '/widget-schema', label: 'Schema 同步', title: 'Widget Schema 同步', description: '同步官方组件字段定义', icon: RefreshCw },
];

export const NAV_LEAVES: NavLeaf[] = [...NAV.flatMap((s) => s.items), SETTINGS_LEAF, ...EXTRA_LEAVES];

function leafMatches(leaf: NavLeaf, path: string) {
  const prefixes = leaf.match || [leaf.to];
  return prefixes.some((p) => path === p || path.startsWith(p + '/'));
}

export function findActive(path: string): { section: { id: string; label: string }; leaf: NavLeaf } | null {
  if (leafMatches(SETTINGS_LEAF, path)) {
    return { section: { id: 'settings', label: '系统' }, leaf: SETTINGS_LEAF };
  }
  for (const section of NAV) {
    for (const leaf of section.items) {
      if (leafMatches(leaf, path)) return { section, leaf };
    }
  }
  return null;
}
