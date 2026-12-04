export interface AuthState {
  configured: boolean;
  authenticated: boolean;
  username: string;
  csrf: string;
  version: string;
  homepage_url: string;
  legacy_env_auth: boolean;
}

export interface GroupLayout {
  tab: string;
  tabIcon: string;
  style: '' | 'row' | 'column';
  columns: number | null;
  header: boolean;
  useEqualHeights: boolean;
  initiallyCollapsed: boolean;
  icon: string;
  iconsOnly: boolean;
  useGroupColumns: boolean;
  extra: string;
}

export interface ServiceWidgetConfig {
  type: string;
  original_index: number;
  fields: Record<string, any>;
  secret_saved: Record<string, boolean>;
  selected_fields: string[];
  clear_secrets?: string[];
  extra: string;
}

export interface NestedServiceChild {
  index: number;
  name: string;
  href: string;
  icon: string;
  description: string;
}

export interface ServiceItem {
  index: number;
  name: string;
  nested: boolean;
  nested_items?: NestedServiceChild[];
  invalid: boolean;
  href: string;
  icon: string;
  description: string;
  target: string;
  siteMonitor: string;
  ping: string;
  server: string;
  container: string;
  proxmoxNode: string;
  proxmoxVMID: string;
  proxmoxType: string;
  widgets: ServiceWidgetConfig[];
  extra: string;
}

export interface BookmarkLink {
  href: string;
  abbr: string;
  icon: string;
  description: string;
}

export interface BookmarkItem {
  index: number;
  name: string;
  invalid: boolean;
  href: string;
  abbr: string;
  icon: string;
  description: string;
  extra_links: BookmarkLink[];
  extra: string;
}

export interface StudioGroup {
  id: string;
  kind: 'services' | 'bookmarks' | 'layout';
  index: number;
  name: string;
  ambiguous: boolean;
  layout: GroupLayout;
  items: (ServiceItem | BookmarkItem)[];
}

export interface StudioTab {
  name: string;
  icon: string;
  group_count: number;
}

export interface StudioState {
  revision: string;
  config_dir?: string;
  tabs: StudioTab[];
  groups: StudioGroup[];
  navigation_icons: Record<string, string>;
  docker_servers: string[];
  proxmox_nodes: string[];
  global_settings: {
    title: string;
    maxGroupColumns: number | null;
    maxBookmarkGroupColumns: number | null;
    headerStyle: string;
    useEqualHeights: boolean;
    bookmarksStyle: string;
  };
  backup_id?: string | null;
}

export interface WidgetFieldSchema {
  name: string;
  label: string;
  kind: 'text' | 'secret' | 'number' | 'bool' | 'select' | 'yaml';
  placeholder?: string;
  help?: string;
  required?: boolean;
  options?: string[];
}

export interface ServiceWidgetSchema {
  label: string;
  category: string;
  description: string;
  docs: string;
  icon?: string;
  test?: string;
  notice?: string;
  allowed_fields?: string[];
  default_allowed_fields?: string[];
  field_variants?: Record<string, any>;
  fields?: WidgetFieldSchema[];
  source_mode?: string;
}

export interface InfoWidgetItem {
  index: number;
  type: string;
  title: string;
  category: string;
  right_aligned: boolean;
  summary: string;
  config: Record<string, any>;
  secret_saved: Record<string, boolean>;
  yaml: string;
}

export interface InfoWidgetCatalogItem {
  id: string;
  title: string;
  title_zh: string;
  category: string;
  description: string;
  doc: string;
  right_aligned?: boolean;
  count: number;
}

export interface BackupEntry {
  id: string;
  kind: string;
  kind_label: string;
  created_at: string;
  actor: string;
  action: string;
  note: string;
  files: string[];
  size_bytes: number;
  size_label: string;
  pinned: boolean;
  legacy?: boolean;
}

export interface AuditEntry {
  time: string;
  actor: string;
  action: string;
  filename: string;
  backup_id: string | null;
}
