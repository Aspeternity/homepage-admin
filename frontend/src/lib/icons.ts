export interface IconOption {
  value: string;
  label: string;
  category: string;
}

export const POPULAR_ICONS: IconOption[] = [
  // Media
  { value: 'sh-jellyfin', label: 'Jellyfin', category: '媒体' },
  { value: 'sh-plex', label: 'Plex', category: '媒体' },
  { value: 'sh-emby', label: 'Emby', category: '媒体' },
  { value: 'sh-sonarr', label: 'Sonarr', category: '媒体' },
  { value: 'sh-radarr', label: 'Radarr', category: '媒体' },
  { value: 'sh-prowlarr', label: 'Prowlarr', category: '媒体' },
  { value: 'sh-bazarr', label: 'Bazarr', category: '媒体' },
  { value: 'sh-jellyseerr', label: 'Jellyseerr', category: '媒体' },
  { value: 'sh-overseerr', label: 'Overseerr', category: '媒体' },
  { value: 'sh-navidrome', label: 'Navidrome', category: '媒体' },
  { value: 'sh-audiobookshelf', label: 'Audiobookshelf', category: '媒体' },
  { value: 'sh-immich', label: 'Immich', category: '媒体' },
  { value: 'sh-komga', label: 'Komga', category: '媒体' },
  { value: 'sh-calibre-web', label: 'Calibre-Web', category: '媒体' },
  { value: 'sh-tautulli', label: 'Tautulli', category: '媒体' },
  // Downloads
  { value: 'sh-qbittorrent', label: 'qBittorrent', category: '下载' },
  { value: 'sh-transmission', label: 'Transmission', category: '下载' },
  { value: 'sh-sabnzbd', label: 'SABnzbd', category: '下载' },
  { value: 'sh-deluge', label: 'Deluge', category: '下载' },
  { value: 'sh-aria2', label: 'Aria2', category: '下载' },
  { value: 'sh-metube', label: 'MeTube', category: '下载' },
  // Infrastructure
  { value: 'sh-proxmox', label: 'Proxmox VE', category: '基础设施' },
  { value: 'sh-portainer', label: 'Portainer', category: '基础设施' },
  { value: 'sh-docker', label: 'Docker', category: '基础设施' },
  { value: 'sh-1panel', label: '1Panel', category: '基础设施' },
  { value: 'sh-unraid', label: 'Unraid', category: '基础设施' },
  { value: 'sh-truenas-scale', label: 'TrueNAS', category: '基础设施' },
  { value: 'sh-synology-dsm', label: 'Synology DSM', category: '基础设施' },
  { value: 'sh-vmware', label: 'VMware ESXi', category: '基础设施' },
  { value: 'sh-kubernetes', label: 'Kubernetes', category: '基础设施' },
  { value: 'sh-coolify', label: 'Coolify', category: '基础设施' },
  { value: 'sh-cockpit', label: 'Cockpit', category: '基础设施' },
  { value: 'sh-homepage', label: 'Homepage', category: '基础设施' },
  // Network & Security
  { value: 'sh-nginx-proxy-manager', label: 'Nginx Proxy Manager', category: '网络与安全' },
  { value: 'sh-traefik', label: 'Traefik', category: '网络与安全' },
  { value: 'sh-caddy', label: 'Caddy', category: '网络与安全' },
  { value: 'sh-cloudflare', label: 'Cloudflare', category: '网络与安全' },
  { value: 'sh-pi-hole', label: 'Pi-hole', category: '网络与安全' },
  { value: 'sh-adguard-home', label: 'AdGuard Home', category: '网络与安全' },
  { value: 'sh-tailscale', label: 'Tailscale', category: '网络与安全' },
  { value: 'sh-wireguard', label: 'WireGuard', category: '网络与安全' },
  { value: 'sh-opnsense', label: 'OPNsense', category: '网络与安全' },
  { value: 'sh-openwrt', label: 'OpenWrt', category: '网络与安全' },
  { value: 'sh-unifi', label: 'UniFi', category: '网络与安全' },
  { value: 'sh-vaultwarden', label: 'Vaultwarden', category: '网络与安全' },
  { value: 'sh-authentik', label: 'Authentik', category: '网络与安全' },
  { value: 'sh-authelia', label: 'Authelia', category: '网络与安全' },
  // Monitoring
  { value: 'sh-grafana', label: 'Grafana', category: '监控' },
  { value: 'sh-prometheus', label: 'Prometheus', category: '监控' },
  { value: 'sh-uptime-kuma', label: 'Uptime Kuma', category: '监控' },
  { value: 'sh-beszel', label: 'Beszel', category: '监控' },
  { value: 'sh-glances', label: 'Glances', category: '监控' },
  { value: 'sh-netdata', label: 'Netdata', category: '监控' },
  { value: 'sh-speedtest-tracker', label: 'Speedtest Tracker', category: '监控' },
  { value: 'sh-dozzle', label: 'Dozzle', category: '监控' },
  // Smart Home
  { value: 'sh-home-assistant', label: 'Home Assistant', category: '智能家居' },
  { value: 'sh-frigate', label: 'Frigate', category: '智能家居' },
  { value: 'sh-esphome', label: 'ESPHome', category: '智能家居' },
  { value: 'sh-zigbee2mqtt', label: 'Zigbee2MQTT', category: '智能家居' },
  { value: 'sh-node-red', label: 'Node-RED', category: '智能家居' },
  // Storage & Files
  { value: 'sh-nextcloud', label: 'Nextcloud', category: '文件与存储' },
  { value: 'sh-syncthing', label: 'Syncthing', category: '文件与存储' },
  { value: 'sh-minio', label: 'MinIO', category: '文件与存储' },
  { value: 'sh-paperless-ngx', label: 'Paperless-ngx', category: '文件与存储' },
  { value: 'sh-file-browser', label: 'File Browser', category: '文件与存储' },
  // Dev & Tools
  { value: 'sh-github', label: 'GitHub', category: '开发与工具' },
  { value: 'sh-gitlab', label: 'GitLab', category: '开发与工具' },
  { value: 'sh-gitea', label: 'Gitea', category: '开发与工具' },
  { value: 'sh-forgejo', label: 'Forgejo', category: '开发与工具' },
  { value: 'sh-vscode', label: 'VS Code', category: '开发与工具' },
  { value: 'sh-postgresql', label: 'PostgreSQL', category: '开发与工具' },
  { value: 'sh-mysql', label: 'MySQL', category: '开发与工具' },
  { value: 'sh-redis', label: 'Redis', category: '开发与工具' },
  { value: 'sh-phpmyadmin', label: 'phpMyAdmin', category: '开发与工具' },
  { value: 'sh-n8n', label: 'n8n', category: '开发与工具' },
  { value: 'sh-ollama', label: 'Ollama', category: '开发与工具' },
  { value: 'sh-open-webui', label: 'Open WebUI', category: '开发与工具' },
  { value: 'sh-stirling-pdf', label: 'Stirling PDF', category: '开发与工具' },
  { value: 'sh-rustdesk', label: 'RustDesk', category: '开发与工具' },
  { value: 'sh-mealie', label: 'Mealie', category: '开发与工具' },
  { value: 'sh-memos', label: 'Memos', category: '开发与工具' },
  { value: 'sh-mkdocs', label: 'MkDocs', category: '开发与工具' },
  { value: 'sh-obsidian', label: 'Obsidian', category: '开发与工具' },
  { value: 'sh-notion', label: 'Notion', category: '开发与工具' },
  { value: 'sh-youtube', label: 'YouTube', category: '书签常用' },
  { value: 'sh-reddit', label: 'Reddit', category: '书签常用' },
  { value: 'sh-chatgpt', label: 'ChatGPT', category: '书签常用' },
  { value: 'sh-claude', label: 'Claude', category: '书签常用' },
  { value: 'sh-gmail', label: 'Gmail', category: '书签常用' },
];

export const ICON_CATEGORIES = Array.from(new Set(POPULAR_ICONS.map((i) => i.category)));

/**
 * Resolve Homepage icon syntax (`sh-*`, `si-*`, `mdi-*`, `*.png/svg`, or full URL) into a preview URL.
 * Mirrors Homepage's official icon resolution without breaking if offline (img onError falls back to initials).
 */
export function resolveHomepageIconUrl(icon: string | undefined | null): string | null {
  const raw = (icon || '').trim();
  if (!raw) return null;
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  if (raw.startsWith('/')) {
    return null;
  }
  if (raw.startsWith('sh-')) {
    const slug = raw.slice(3).replace(/\.(svg|png|webp)$/i, '');
    if (!slug) return null;
    return `https://cdn.jsdelivr.net/gh/selfhst/icons@main/svg/${encodeURIComponent(slug)}.svg`;
  }
  if (raw.startsWith('si-')) {
    const slug = raw.slice(3).split('-#')[0];
    if (!slug) return null;
    return `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${encodeURIComponent(slug)}.svg`;
  }
  if (raw.startsWith('mdi-')) {
    const slug = raw.slice(4).split('-#')[0];
    if (!slug) return null;
    return `https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/${encodeURIComponent(slug)}.svg`;
  }
  if (/^[a-z0-9._-]+\.(png|svg|webp|jpg|jpeg)$/i.test(raw)) {
    const ext = raw.split('.').pop()?.toLowerCase() || 'png';
    const dir = ext === 'svg' ? 'svg' : ext === 'webp' ? 'webp' : 'png';
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/${dir}/${encodeURIComponent(raw)}`;
  }
  return null;
}
