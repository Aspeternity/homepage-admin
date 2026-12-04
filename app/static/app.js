(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const csrf = () => document.body.dataset.csrf || '';

  const systemTheme = () => window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  const currentThemeMode = () => document.documentElement.dataset.themeMode || 'dark';
  const resolveTheme = (mode) => mode === 'system' ? systemTheme() : (mode === 'light' ? 'light' : 'dark');

  const applyThemeMode = (mode, persist = true) => {
    const nextMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'dark';
    const resolved = resolveTheme(nextMode);
    document.documentElement.dataset.themeMode = nextMode;
    document.documentElement.dataset.theme = resolved;
    if (persist) {
      try { localStorage.setItem('homepage-admin-theme', nextMode); } catch (_) {}
    }
    $$('[data-theme-icon]').forEach((icon) => {
      icon.textContent = resolved === 'light' ? '☀' : '☾';
    });
    $$('[data-theme-choice]').forEach((button) => {
      const active = button.dataset.themeChoice === nextMode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    $$('[data-theme-menu-toggle], [data-theme-cycle]').forEach((button) => {
      const names = { light: '浅色模式', dark: '深色模式', system: '跟随系统' };
      button.title = `主题：${names[nextMode]}`;
      button.setAttribute('aria-label', `主题：${names[nextMode]}`);
    });
  };

  applyThemeMode(currentThemeMode(), false);

  const themeMedia = window.matchMedia('(prefers-color-scheme: light)');
  const systemThemeChanged = () => {
    if (currentThemeMode() === 'system') applyThemeMode('system', false);
  };
  if (themeMedia.addEventListener) themeMedia.addEventListener('change', systemThemeChanged);
  else if (themeMedia.addListener) themeMedia.addListener(systemThemeChanged);

  $$('[data-theme-choice]').forEach((button) => {
    button.addEventListener('click', () => {
      applyThemeMode(button.dataset.themeChoice);
      const menu = button.closest('[data-theme-menu]');
      const popover = menu?.querySelector('[data-theme-popover]');
      const trigger = menu?.querySelector('[data-theme-menu-toggle]');
      if (popover) popover.hidden = true;
      trigger?.setAttribute('aria-expanded', 'false');
    });
  });

  $$('[data-theme-cycle]').forEach((button) => {
    button.addEventListener('click', () => {
      applyThemeMode(resolveTheme(currentThemeMode()) === 'light' ? 'dark' : 'light');
    });
  });

  $$('[data-theme-menu-toggle]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const menu = button.closest('[data-theme-menu]');
      const popover = menu?.querySelector('[data-theme-popover]');
      if (!popover) return;
      const opening = popover.hidden;
      $$('[data-theme-popover]').forEach((other) => { other.hidden = true; });
      $$('[data-theme-menu-toggle]').forEach((other) => other.setAttribute('aria-expanded', 'false'));
      popover.hidden = !opening;
      button.setAttribute('aria-expanded', opening ? 'true' : 'false');
    });
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-theme-menu]')) return;
    $$('[data-theme-popover]').forEach((popover) => { popover.hidden = true; });
    $$('[data-theme-menu-toggle]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    $$('[data-theme-popover]').forEach((popover) => { popover.hidden = true; });
    $$('[data-theme-menu-toggle]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  });

  const sidebarToggle = $('[data-sidebar-toggle]');
  function toggleSidebar(open) {
    document.body.classList.toggle('sidebar-open', open);
    sidebarToggle?.setAttribute('aria-expanded', String(open));
    if (!open) sidebarToggle?.focus();
  }
  sidebarToggle?.addEventListener('click', () => toggleSidebar(!document.body.classList.contains('sidebar-open')));
  $('[data-sidebar-close]')?.addEventListener('click', () => toggleSidebar(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]') && document.body.classList.contains('sidebar-open')) {
      toggleSidebar(false);
    }
  });

  $$('[data-dialog-open]').forEach((button) => {
    button.addEventListener('click', () => {
      const dialog = document.getElementById(button.dataset.dialogOpen);
      dialog?.showModal();
      dialog?.querySelector('input:not([type=hidden])')?.focus();
    });
  });
  $$('[data-dialog-close]').forEach((button) => {
    button.addEventListener('click', () => button.closest('dialog')?.close());
  });
  $$('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      const rect = dialog.getBoundingClientRect();
      const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (!inside) dialog.close();
    });
  });

  $$('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      if (!window.confirm(form.dataset.confirm)) event.preventDefault();
    });
  });

  $('[data-secret-reveal]')?.addEventListener('click', (event) => {
    if (!window.confirm('将临时显示 API Key、Token、Password 等真实敏感值。请避免截图或复制到公开位置。继续吗？')) {
      event.preventDefault();
    }
  });

  $$('textarea').forEach((textarea) => {
    textarea.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      event.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      textarea.value = textarea.value.slice(0, start) + '  ' + textarea.value.slice(end);
      textarea.selectionStart = textarea.selectionEnd = start + 2;
    });
  });

  async function postJson(url, payload) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-csrf-token': csrf(),
      },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || '操作失败');
    return data;
  }

  // Service/bookmark card drag-and-drop, including cross-group moves.
  let dragState = null;
  $$('.item-card[draggable=true]').forEach((card) => {
    card.addEventListener('dragstart', (event) => {
      dragState = {
        source_group: Number(card.dataset.groupIndex),
        source_index: Number(card.dataset.itemIndex),
      };
      card.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.stopPropagation();
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
      $$('.drop-zone').forEach((zone) => zone.classList.remove('drag-over'));
    });
  });

  $$('.drop-zone').forEach((zone) => {
    zone.addEventListener('dragover', (event) => {
      if (!dragState) return;
      event.preventDefault();
      event.stopPropagation();
      zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', (event) => {
      if (!zone.contains(event.relatedTarget)) zone.classList.remove('drag-over');
    });
    zone.addEventListener('drop', async (event) => {
      if (!dragState) return;
      event.preventDefault();
      event.stopPropagation();
      zone.classList.remove('drag-over');
      const cards = $$('.item-card', zone).filter((card) => !card.classList.contains('dragging'));
      let targetIndex = cards.length;
      const targetCard = event.target.closest('.item-card');
      if (targetCard) {
        const rect = targetCard.getBoundingClientRect();
        const before = event.clientY < rect.top + rect.height / 2;
        const cardPosition = cards.indexOf(targetCard);
        targetIndex = Math.max(0, cardPosition + (before ? 0 : 1));
      }
      const payload = {
        ...dragState,
        target_group: Number(zone.dataset.groupIndex),
        target_index: targetIndex,
      };
      try {
        await postJson(`/api/${zone.dataset.kind}/move`, payload);
        window.location.reload();
      } catch (error) {
        window.alert(error.message);
      } finally {
        dragState = null;
      }
    });
  });

  // Whole group drag-and-drop. The dedicated handle avoids fighting with item-card dragging.
  let groupDrag = null;
  $$('[data-group-drag]').forEach((handle) => {
    handle.addEventListener('dragstart', (event) => {
      const panel = handle.closest('[data-group-panel]');
      if (!panel) return;
      groupDrag = {
        kind: panel.dataset.kind,
        source_index: Number(panel.dataset.groupIndex),
      };
      panel.classList.add('group-dragging');
      event.dataTransfer.effectAllowed = 'move';
    });
    handle.addEventListener('dragend', () => {
      handle.closest('[data-group-panel]')?.classList.remove('group-dragging');
      $$('[data-group-panel]').forEach((panel) => panel.classList.remove('group-drag-over'));
      groupDrag = null;
    });
  });

  $$('[data-group-panel]').forEach((panel) => {
    panel.addEventListener('dragover', (event) => {
      if (!groupDrag || groupDrag.kind !== panel.dataset.kind) return;
      event.preventDefault();
      panel.classList.add('group-drag-over');
    });
    panel.addEventListener('dragleave', (event) => {
      if (!panel.contains(event.relatedTarget)) panel.classList.remove('group-drag-over');
    });
    panel.addEventListener('drop', async (event) => {
      if (!groupDrag || groupDrag.kind !== panel.dataset.kind) return;
      event.preventDefault();
      panel.classList.remove('group-drag-over');
      const rect = panel.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      const targetIndex = Number(panel.dataset.groupIndex) + (after ? 1 : 0);
      try {
        await postJson(`/api/${groupDrag.kind}/group/reorder`, {
          source_index: groupDrag.source_index,
          target_index: targetIndex,
        });
        window.location.reload();
      } catch (error) {
        window.alert(error.message);
      } finally {
        groupDrag = null;
      }
    });
  });

  // Top widget drag-and-drop.
  let widgetDrag = null;
  $$('[data-widget-drag]').forEach((handle) => {
    handle.addEventListener('dragstart', (event) => {
      const row = handle.closest('[data-widget-row]');
      if (!row) return;
      widgetDrag = Number(row.dataset.widgetIndex);
      row.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
    });
    handle.addEventListener('dragend', () => {
      handle.closest('[data-widget-row]')?.classList.remove('dragging');
      widgetDrag = null;
    });
  });
  $$('[data-widget-row]').forEach((row) => {
    row.addEventListener('dragover', (event) => {
      if (widgetDrag === null) return;
      event.preventDefault();
      row.classList.add('widget-drag-over');
    });
    row.addEventListener('dragleave', () => row.classList.remove('widget-drag-over'));
    row.addEventListener('drop', async (event) => {
      if (widgetDrag === null) return;
      event.preventDefault();
      row.classList.remove('widget-drag-over');
      const rect = row.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      const targetIndex = Number(row.dataset.widgetIndex) + (after ? 1 : 0);
      try {
        await postJson('/api/widgets/reorder', { source_index: widgetDrag, target_index: targetIndex });
        window.location.reload();
      } catch (error) {
        window.alert(error.message);
      } finally {
        widgetDrag = null;
      }
    });
  });

  // Widget-specific service form fields. Hidden schemas are disabled so duplicate field names never submit.
  const widgetTypeInput = $('[data-widget-type-input]');
  if (widgetTypeInput) {
    const syncWidgetSchema = () => {
      const selected = widgetTypeInput.value.trim().toLowerCase();
      $$('[data-widget-schema]').forEach((schema) => {
        const active = schema.dataset.widgetSchema === selected;
        schema.hidden = !active;
        schema.disabled = !active;
      });
    };
    widgetTypeInput.addEventListener('input', syncWidgetSchema);
    widgetTypeInput.addEventListener('change', syncWidgetSchema);
    syncWidgetSchema();
  }

  // v0.4.0 Docker multi-host discovery controls.
  const dockerHostFilter = $('[data-docker-host-filter]');
  dockerHostFilter?.addEventListener('change', () => dockerHostFilter.form?.submit());

  const dockerSearch = $('[data-docker-search]');
  const dockerStateFilter = $('[data-docker-state-filter]');
  const dockerAddedFilter = $('[data-docker-added-filter]');
  if (dockerSearch || dockerStateFilter || dockerAddedFilter) {
    const filterDockerCards = () => {
      const query = (dockerSearch?.value || '').trim().toLowerCase();
      const state = dockerStateFilter?.value || 'all';
      const added = dockerAddedFilter?.value || 'all';
      let shown = 0;
      $$('[data-docker-card]').forEach((card) => {
        const searchOk = !query || (card.dataset.search || '').includes(query);
        const stateValue = card.dataset.state || '';
        const stateOk = state === 'all' || (state === 'running' ? stateValue === 'running' : stateValue !== 'running');
        const addedValue = card.dataset.added === '1';
        const addedOk = added === 'all' || (added === 'added' ? addedValue : !addedValue);
        card.hidden = !(searchOk && stateOk && addedOk);
        if (!card.hidden) shown += 1;
      });
      const empty = $('[data-docker-filter-empty]');
      if (empty) empty.hidden = shown !== 0;
    };
    dockerSearch?.addEventListener('input', filterDockerCards);
    dockerStateFilter?.addEventListener('change', filterDockerCards);
    dockerAddedFilter?.addEventListener('change', filterDockerCards);
    filterDockerCards();
  }

  const renderDockerHostTest = (target, ok, message) => {
    if (!target) return;
    target.hidden = false;
    target.classList.toggle('ok', Boolean(ok));
    target.classList.toggle('error', !ok);
    target.textContent = message;
  };
  const testDockerHost = async ({hostId = '', url = '', discoveryOverride = '', homepageServer = '', publicHost = '', button, result}) => {
    const original = button?.textContent || '';
    if (button) { button.disabled = true; button.textContent = '测试中…'; }
    renderDockerHostTest(result, true, '正在连接 Docker API…');
    try {
      const body = new URLSearchParams({csrf: csrf()});
      if (hostId) body.set('host_id', hostId);
      else {
        body.set('url', url);
        body.set('discovery_override', discoveryOverride || '');
        body.set('homepage_server', homepageServer || 'test-server');
        body.set('public_host', publicHost || '');
      }
      const response = await fetch('/api/docker/hosts/test', {method: 'POST', body});
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.message || '连接测试失败');
      renderDockerHostTest(result, true, payload.message);
    } catch (error) {
      renderDockerHostTest(result, false, error.message || String(error));
    } finally {
      if (button) { button.disabled = false; button.textContent = original; }
    }
  };

  $$('[data-docker-host-test]').forEach((button) => {
    button.addEventListener('click', () => {
      const hostId = button.dataset.hostId || '';
      const result = document.querySelector(`[data-host-test-result="${CSS.escape(hostId)}"]`);
      testDockerHost({hostId, button, result});
    });
  });

  const dockerHostForm = $('[data-docker-host-form]');
  if (dockerHostForm) {
    const button = $('[data-docker-host-form-test]', dockerHostForm);
    button?.addEventListener('click', () => testDockerHost({
      url: $('[data-docker-host-url]', dockerHostForm)?.value.trim() || '',
      discoveryOverride: $('[data-docker-discovery-override]', dockerHostForm)?.value.trim() || '',
      homepageServer: $('[data-docker-homepage-server]', dockerHostForm)?.value.trim() || '',
      publicHost: $('[data-docker-public-host]', dockerHostForm)?.value.trim() || '',
      button,
      result: $('[data-docker-host-form-result]', dockerHostForm),
    }));
  }

  // Docker import group strategy. "auto" lets the wizard choose a group from the recognized service type.
  const importGroup = $('[data-docker-import-group]');
  if (importGroup) {
    const storageKey = 'homepage-admin-docker-import-group-v2';
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null && [...importGroup.options].some((option) => option.value === saved)) importGroup.value = saved;
    } catch (_) {}
    const syncImportLinks = () => {
      $$('[data-docker-import-link]').forEach((link) => {
        const base = link.dataset.importBase || link.getAttribute('href').split('?')[0];
        link.href = importGroup.value === 'auto'
          ? base
          : `${base}?group=${encodeURIComponent(importGroup.value)}`;
      });
    };
    importGroup.addEventListener('change', () => {
      try { localStorage.setItem(storageKey, importGroup.value); } catch (_) {}
      syncImportLinks();
    });
    syncImportLinks();
  }
  // Docker import wizard: live Homepage card + non-sensitive YAML preview.
  const wizard = $('[data-import-wizard]');
  if (wizard) {
    const field = (name) => $(`[data-wizard-field="${name}"]`, wizard);
    const staticField = (name) => $(`[data-wizard-static="${name}"]`, wizard)?.value || '';
    const yamlQuote = (value) => {
      const text = String(value ?? '');
      if (!text) return "''";
      if (/^[A-Za-z0-9_./:@-]+$/.test(text)) return text;
      return JSON.stringify(text);
    };
    const renderWizard = () => {
      const name = field('name')?.value.trim() || '未命名服务';
      const href = field('href')?.value.trim() || '';
      const icon = field('icon')?.value.trim() || '';
      const description = field('description')?.value.trim() || '';
      const siteMonitor = field('siteMonitor')?.value.trim() || '';
      const ping = field('ping')?.value.trim() || '';
      const widgetType = field('widget_type')?.value.trim() || '';
      const widgetUrl = field('widget_url')?.value.trim() || '';
      const groupSelect = field('group');
      const groupName = groupSelect?.selectedOptions?.[0]?.textContent?.trim() || 'Group';
      const previewName = $('[data-preview-name]', wizard);
      const previewDescription = $('[data-preview-description]', wizard);
      const previewIcon = $('[data-preview-icon]', wizard);
      const previewIconImage = $('[data-preview-icon-image]', wizard);
      const previewIconFallback = $('[data-preview-icon-fallback]', wizard);
      const previewWidget = $('[data-preview-widget]', wizard);
      if (previewName) previewName.textContent = name;
      if (previewDescription) previewDescription.textContent = description || href || '暂无说明';
      if (previewIcon) previewIcon.title = icon || '默认首字母图标';
      if (previewIconImage && previewIconFallback) {
        let imageUrl = '';
        let mdiPreview = false;
        if (/^https?:\/\//i.test(icon)) imageUrl = icon;
        else if (/^sh-[a-z0-9._-]+$/i.test(icon)) {
          const slug = icon.slice(3).toLowerCase();
          imageUrl = `https://cdn.jsdelivr.net/gh/selfhst/icons/png/${encodeURIComponent(slug)}.png`;
        } else if (/^mdi-[a-z0-9._-]+$/i.test(icon)) {
          const slug = icon.slice(4).toLowerCase();
          imageUrl = `https://cdn.jsdelivr.net/npm/@mdi/svg@7.4.47/svg/${encodeURIComponent(slug)}.svg`;
          mdiPreview = true;
        }
        previewIconImage.classList.toggle('mdi-preview', mdiPreview);
        previewIconFallback.textContent = icon
          ? icon.replace(/^(sh|mdi)-/, '').slice(0, 2).toUpperCase()
          : name.slice(0, 1).toUpperCase();
        previewIconImage.onerror = () => {
          previewIconImage.hidden = true;
          previewIconFallback.hidden = false;
        };
        if (imageUrl) {
          previewIconFallback.hidden = true;
          previewIconImage.hidden = false;
          previewIconImage.src = imageUrl;
        } else {
          previewIconImage.hidden = true;
          previewIconImage.removeAttribute('src');
          previewIconFallback.hidden = false;
        }
      }
      if (previewWidget) previewWidget.hidden = !widgetType;

      const lines = [`- ${groupName}:`, `    - ${name}:`];
      const push = (key, value) => { if (value) lines.push(`        ${key}: ${yamlQuote(value)}`); };
      push('icon', icon);
      push('href', href);
      push('description', description);
      push('siteMonitor', siteMonitor);
      push('ping', ping);
      push('server', staticField('server'));
      push('container', staticField('container'));
      if (widgetType) {
        lines.push('        widget:');
        lines.push(`          type: ${yamlQuote(widgetType)}`);
        if (widgetUrl) lines.push(`          url: ${yamlQuote(widgetUrl)}`);
      }
      const yaml = $('[data-wizard-yaml]', wizard);
      if (yaml) yaml.textContent = lines.join('\n');
    };
    $$('[data-wizard-field]', wizard).forEach((input) => {
      input.addEventListener('input', renderWizard);
      input.addEventListener('change', renderWizard);
    });
    renderWizard();
  }


  // v0.3.2 Widget Center filters (official Schema-driven catalog).
  const widgetSearch = $('[data-widget-search]');
  const widgetCategory = $('[data-widget-category]');
  if (widgetSearch || widgetCategory) {
    const filterWidgetCenter = () => {
      const query = (widgetSearch?.value || '').trim().toLowerCase();
      const category = widgetCategory?.value || '';
      let visible = 0;
      $$('[data-widget-card]').forEach((card) => {
        const matchesText = !query || (card.dataset.widgetName || '').includes(query);
        const matchesCategory = !category || card.dataset.widgetCategory === category;
        card.hidden = !(matchesText && matchesCategory);
        if (!card.hidden) visible += 1;
      });
      const empty = $('[data-widget-center-empty]');
      if (empty) empty.hidden = visible !== 0;
    };
    widgetSearch?.addEventListener('input', filterWidgetCenter);
    widgetCategory?.addEventListener('change', filterWidgetCenter);
    filterWidgetCenter();
  }

  // v0.3.0 metadata-driven multi-widget editor.
  const serviceEditor = $('[data-service-editor]');
  if (serviceEditor) {
    // v0.4.5 discovery-backed runtime integrations. The visible selects never
    // submit raw names directly; hidden fields remain compatible with Homepage YAML.
    const dockerIntegration = $('[data-service-docker-integration]', serviceEditor);
    if (dockerIntegration) {
      const hostSelect = $('[data-service-docker-host]', dockerIntegration);
      const containerSelect = $('[data-service-docker-container]', dockerIntegration);
      const serverValue = $('[data-service-docker-server-value]', dockerIntegration);
      const containerValue = $('[data-service-docker-container-value]', dockerIntegration);
      const status = $('[data-service-docker-status]', dockerIntegration);
      const currentServer = dockerIntegration.dataset.currentServer || '';
      const currentContainer = dockerIntegration.dataset.currentContainer || '';
      let firstLoad = true;

      const syncDockerHidden = () => {
        const option = hostSelect?.selectedOptions?.[0];
        const server = option?.dataset?.server || '';
        const container = containerSelect?.value || '';
        if (serverValue) serverValue.value = container ? server : '';
        if (containerValue) containerValue.value = container || '';
      };

      const resetDockerContainers = (message = '请先选择 Docker 主机') => {
        if (!containerSelect) return;
        containerSelect.innerHTML = '';
        const option = document.createElement('option');
        option.value = ''; option.textContent = message;
        containerSelect.appendChild(option);
        containerSelect.disabled = true;
      };

      const loadDockerContainers = async () => {
        if (!hostSelect || !containerSelect) return;
        const hostId = hostSelect.value;
        const selected = hostSelect.selectedOptions?.[0];
        const server = selected?.dataset?.server || '';
        const preserveCurrent = firstLoad && server && server === currentServer && currentContainer;
        firstLoad = false;
        if (!hostId || !server) {
          resetDockerContainers();
          if (serverValue) serverValue.value = '';
          if (containerValue) containerValue.value = '';
          if (status) status.textContent = '选择主机后自动读取容器列表。';
          return;
        }
        if (!preserveCurrent) {
          if (serverValue) serverValue.value = '';
          if (containerValue) containerValue.value = '';
        }
        containerSelect.disabled = true;
        containerSelect.innerHTML = '<option value="">正在读取容器…</option>';
        if (status) status.textContent = '正在通过 Docker 发现读取容器列表…';
        try {
          const response = await fetch(`/api/docker/host/${encodeURIComponent(hostId)}/service-options`);
          const data = await response.json();
          if (!response.ok || !data.ok) throw new Error(data.error || '无法读取 Docker 容器');
          containerSelect.innerHTML = '';
          const blank = document.createElement('option');
          blank.value = ''; blank.textContent = '不绑定 Docker 容器';
          containerSelect.appendChild(blank);
          (data.containers || []).forEach((item) => {
            const option = document.createElement('option');
            option.value = item.name;
            option.textContent = `${item.name} · ${item.image || '未知镜像'} · ${item.state || 'unknown'}`;
            if (preserveCurrent && item.name === currentContainer) option.selected = true;
            containerSelect.appendChild(option);
          });
          if (preserveCurrent && ![...containerSelect.options].some((item) => item.value === currentContainer)) {
            const option = document.createElement('option');
            option.value = currentContainer; option.textContent = `${currentContainer}（当前配置，未在发现列表中）`; option.selected = true;
            containerSelect.appendChild(option);
          }
          containerSelect.disabled = false;
          syncDockerHidden();
          if (status) status.textContent = `已读取 ${data.containers?.length || 0} 个容器。`;
        } catch (error) {
          containerSelect.innerHTML = '';
          if (preserveCurrent) {
            const option = document.createElement('option');
            option.value = currentContainer; option.textContent = `${currentContainer}（当前配置）`; option.selected = true;
            containerSelect.appendChild(option);
            containerSelect.disabled = false;
            if (serverValue) serverValue.value = currentServer;
            if (containerValue) containerValue.value = currentContainer;
          } else {
            resetDockerContainers('读取失败，请重新选择主机');
          }
          if (status) status.textContent = `Docker 发现失败：${error.message}`;
        }
      };
      hostSelect?.addEventListener('change', loadDockerContainers);
      containerSelect?.addEventListener('change', syncDockerHidden);
      if (hostSelect?.value) loadDockerContainers();
    }

    const proxmoxIntegration = $('[data-service-proxmox-integration]', serviceEditor);
    if (proxmoxIntegration) {
      const connectionSelect = $('[data-service-proxmox-connection]', proxmoxIntegration);
      const resourceSelect = $('[data-service-proxmox-resource]', proxmoxIntegration);
      const nodeValue = $('[data-service-proxmox-node-value]', proxmoxIntegration);
      const vmidValue = $('[data-service-proxmox-vmid-value]', proxmoxIntegration);
      const typeValue = $('[data-service-proxmox-type-value]', proxmoxIntegration);
      const status = $('[data-service-proxmox-status]', proxmoxIntegration);
      const currentNode = proxmoxIntegration.dataset.currentNode || '';
      const currentVmid = proxmoxIntegration.dataset.currentVmid || '';
      const currentType = proxmoxIntegration.dataset.currentType || 'qemu';
      let firstLoad = true;

      const syncProxmoxHidden = () => {
        const option = resourceSelect?.selectedOptions?.[0];
        if (!option?.value) {
          if (nodeValue) nodeValue.value = '';
          if (vmidValue) vmidValue.value = '';
          if (typeValue) typeValue.value = '';
          return;
        }
        if (nodeValue) nodeValue.value = option.dataset.node || '';
        if (vmidValue) vmidValue.value = option.dataset.vmid || '';
        if (typeValue) typeValue.value = option.dataset.type || 'qemu';
      };

      const resetProxmoxResources = (message = '请先选择 Proxmox 连接') => {
        if (!resourceSelect) return;
        resourceSelect.innerHTML = '';
        const option = document.createElement('option');
        option.value = ''; option.textContent = message;
        resourceSelect.appendChild(option);
        resourceSelect.disabled = true;
      };

      const loadProxmoxResources = async () => {
        if (!connectionSelect || !resourceSelect) return;
        const server = connectionSelect.value;
        const preserveCurrent = firstLoad && server && server === currentNode && currentVmid;
        firstLoad = false;
        if (!server) {
          resetProxmoxResources();
          if (nodeValue) nodeValue.value = '';
          if (vmidValue) vmidValue.value = '';
          if (typeValue) typeValue.value = '';
          if (status) status.textContent = '选择连接后自动读取 VM / LXC 列表。';
          return;
        }
        if (!preserveCurrent) {
          if (nodeValue) nodeValue.value = '';
          if (vmidValue) vmidValue.value = '';
          if (typeValue) typeValue.value = '';
        }
        resourceSelect.disabled = true;
        resourceSelect.innerHTML = '<option value="">正在读取 VM / LXC…</option>';
        if (status) status.textContent = '正在通过 Proxmox 发现读取资源…';
        try {
          const response = await fetch(`/api/proxmox/service-options?server=${encodeURIComponent(server)}`);
          const data = await response.json();
          if (!response.ok || !data.ok) throw new Error(data.error || '无法读取 Proxmox 资源');
          resourceSelect.innerHTML = '';
          const blank = document.createElement('option');
          blank.value = ''; blank.textContent = '不绑定 VM / LXC';
          resourceSelect.appendChild(blank);
          let matched = false;
          (data.resources || []).forEach((item) => {
            const option = document.createElement('option');
            option.value = `${item.node}:${item.type}:${item.vmid}`;
            option.dataset.node = item.node;
            option.dataset.vmid = String(item.vmid);
            option.dataset.type = item.type || 'qemu';
            const available = item.connection_available !== false;
            option.disabled = !available;
            option.textContent = `${item.name} · ${(item.type || 'qemu').toUpperCase()} ${item.vmid} · ${item.node} · ${item.status || 'unknown'}${available ? '' : ' · 缺少同名 proxmox.yaml 连接'}`;
            if (available && preserveCurrent && item.node === currentNode && String(item.vmid) === String(currentVmid) && (item.type || 'qemu') === currentType) { option.selected = true; matched = true; }
            resourceSelect.appendChild(option);
          });
          if (preserveCurrent && !matched) {
            const option = document.createElement('option');
            option.value = 'current'; option.dataset.node = currentNode; option.dataset.vmid = currentVmid; option.dataset.type = currentType;
            option.textContent = `${currentType.toUpperCase()} ${currentVmid} · ${currentNode}（当前配置，未在发现列表中）`; option.selected = true;
            resourceSelect.appendChild(option);
          }
          resourceSelect.disabled = false;
          syncProxmoxHidden();
          if (status) status.textContent = `已读取 ${data.resources?.length || 0} 个 VM / LXC。`;
        } catch (error) {
          resourceSelect.innerHTML = '';
          if (preserveCurrent) {
            const option = document.createElement('option');
            option.value = 'current'; option.dataset.node = currentNode; option.dataset.vmid = currentVmid; option.dataset.type = currentType;
            option.textContent = `${currentType.toUpperCase()} ${currentVmid} · ${currentNode}（当前配置）`; option.selected = true;
            resourceSelect.appendChild(option);
            resourceSelect.disabled = false;
            if (nodeValue) nodeValue.value = currentNode;
            if (vmidValue) vmidValue.value = currentVmid;
            if (typeValue) typeValue.value = currentType;
          } else {
            resetProxmoxResources('读取失败，请重新选择连接');
          }
          if (status) status.textContent = `Proxmox 发现失败：${error.message}`;
        }
      };
      connectionSelect?.addEventListener('change', loadProxmoxResources);
      resourceSelect?.addEventListener('change', syncProxmoxHidden);
      if (connectionSelect?.value) loadProxmoxResources();
    }

    let catalog = {};
    try { catalog = JSON.parse($('#widget-catalog-data')?.textContent || '{}'); } catch (_) {}
    const list = $('[data-service-widgets]', serviceEditor);
    const empty = $('[data-widget-empty]', serviceEditor);
    const slotsInput = $('[data-widget-slots]', serviceEditor);
    const template = $('#service-widget-template');
    const sourceGroup = serviceEditor.querySelector('[name="source_group_index"]')?.value || '0';
    const sourceItem = serviceEditor.querySelector('[name="source_item_index"]')?.value || '';
    let nextSlot = Math.max(0, ...$$('[data-service-widget]', serviceEditor).map((block) => Number(block.dataset.slot) + 1));

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

    const syncWidgetSlots = () => {
      const blocks = $$('[data-service-widget]', serviceEditor);
      if (slotsInput) slotsInput.value = blocks.map((block) => block.dataset.slot).join(',');
      if (empty) empty.hidden = blocks.length > 0;
      blocks.forEach((block, index) => {
        const small = block.querySelector('.service-widget-head small');
        if (small) small.textContent = `Widget #${index + 1}`;
      });
    };

    const initialData = (block) => {
      const script = $('[data-widget-initial]', block);
      try { return JSON.parse(script?.textContent || '{}'); } catch (_) { return {}; }
    };

    const renderWidgetFields = (block, initial = null) => {
      const slot = block.dataset.slot;
      const typeInput = $('[data-widget-type]', block);
      const type = (typeInput?.value || '').trim().toLowerCase();
      const schema = catalog[type];
      const container = $('[data-widget-dynamic-fields]', block);
      const title = $('[data-widget-title]', block);
      if (!container) return;
      if (title) title.textContent = schema?.label || type || '新 Widget';
      if (!schema) {
        container.innerHTML = type
          ? '<div class="alert warning">该类型尚未加入 Widget 中心。可在“Widget 其他配置”里继续使用 YAML；连接测试不可用。</div>'
          : '<div class="widget-schema-placeholder">选择 Widget 类型后显示专属字段。</div>';
        return;
      }
      const values = initial?.fields || {};
      const secretSaved = initial?.secret_saved || {};
      const selectedFields = new Set(initial?.selected_fields || []);
      if (schema.enhanced === false) {
        const docs = escapeHtml(schema.docs || 'https://gethomepage.dev/widgets/services/');
        container.innerHTML = `<div class="widget-schema-head"><div><strong>${escapeHtml(schema.label)}</strong><span class="role-pill">${escapeHtml(schema.category || 'Widget')}</span><span class="role-pill">官方索引</span></div><a href="${docs}" target="_blank" rel="noopener">官方文档 ↗</a></div><div class="alert info">此类型已收录到官方 Widget 索引，但当前版本暂未提供专属字段表单。请在下方“Widget 其他配置（YAML 映射）”中填写除 <code>type</code> 以外的官方配置字段；连接测试当前仅做配置级校验。</div>`;
        return;
      }
      const fields = schema.fields || [];
      const rows = fields.map((field) => {
        const name = String(field.name || '');
        const label = escapeHtml(field.label || name);
        const value = values[name] ?? '';
        const required = field.required ? '<em class="required-mark">必填</em>' : '';
        const help = field.help
          ? `<small class="field-help">${escapeHtml(field.help)}</small>`
          : '<small class="field-help empty" aria-hidden="true">占位</small>';
        const fieldLabel = `<span class="widget-schema-field-label">${label}${required}</span>`;
        const baseName = `widgets_${slot}_field_${name}`;
        if (field.kind === 'secret') {
          const placeholder = secretSaved[name] ? '已保存；留空保持原值' : (field.placeholder || '没有则留空');
          return `<label class="widget-schema-field">${fieldLabel}<input type="password" name="${escapeHtml(baseName)}" data-widget-field-name="${escapeHtml(name)}" placeholder="${escapeHtml(placeholder)}" autocomplete="new-password">${help}</label>`;
        }
        if (field.kind === 'bool') {
          const current = value === true ? 'true' : value === false ? 'false' : '';
          return `<label class="widget-schema-field">${fieldLabel}<select name="${escapeHtml(baseName)}" data-widget-field-name="${escapeHtml(name)}"><option value="" ${current === '' ? 'selected' : ''}>使用 Homepage 默认值</option><option value="true" ${current === 'true' ? 'selected' : ''}>true</option><option value="false" ${current === 'false' ? 'selected' : ''}>false</option></select>${help}</label>`;
        }
        if (field.kind === 'yaml') {
          return `<label class="widget-schema-field widget-schema-field-yaml span-2">${fieldLabel}<textarea name="${escapeHtml(baseName)}" data-widget-field-name="${escapeHtml(name)}" rows="${Number(field.rows || 6)}" spellcheck="false" placeholder="${escapeHtml(field.placeholder || '')}">${escapeHtml(value)}</textarea>${help}</label>`;
        }
        if (field.kind === 'select') {
          const options = (field.options || []).map((option) => `<option value="${escapeHtml(option)}" ${String(value) === String(option) ? 'selected' : ''}>${escapeHtml(option)}</option>`).join('');
          return `<label class="widget-schema-field">${fieldLabel}<select name="${escapeHtml(baseName)}" data-widget-field-name="${escapeHtml(name)}"><option value="">使用默认值</option>${options}</select>${help}</label>`;
        }
        const inputMode = field.kind === 'number' ? ' inputmode="decimal"' : '';
        return `<label class="widget-schema-field">${fieldLabel}<input name="${escapeHtml(baseName)}" data-widget-field-name="${escapeHtml(name)}" value="${escapeHtml(value)}" placeholder="${escapeHtml(field.placeholder || '')}"${inputMode}>${help}</label>`;
      }).join('');
      const fieldPicker = '<div class="widget-field-picker span-2" data-widget-field-picker></div>';
      const notice = schema.notice ? `<div class="alert info span-2">${escapeHtml(schema.notice)}</div>` : '';
      container.innerHTML = `<div class="widget-schema-head"><div><strong>${escapeHtml(schema.label)}</strong><span class="role-pill">${escapeHtml(schema.category || 'Widget')}</span></div><a href="${escapeHtml(schema.docs || '#')}" target="_blank" rel="noopener">官方文档 ↗</a></div><div class="form-grid two">${rows}${fieldPicker}${notice}</div>`;
      updateDisplayFields(block, selectedFields);
    };

    const updateDisplayFields = (block, selected = null) => {
      const picker = block.querySelector('[data-widget-field-picker]');
      if (!picker) return;
      const schema = catalog[block.querySelector('[data-widget-type]').value.trim().toLowerCase()] || {};
      const config = Object.fromEntries([...block.querySelectorAll('[data-widget-field-name]')].map(input => [input.dataset.widgetFieldName,input.value]));
      const variant = (schema.field_variants || []).find(item => item.present ? !!String(config[item.key] || '').trim() : String(config[item.key] || item.default || '') === item.value);
      const allowed = variant?.fields || schema.default_allowed_fields || schema.allowed_fields || [];
      selected = selected || new Set([...picker.querySelectorAll('input:checked')].map(input => input.value));
      const choices = [...new Set([...allowed,...selected])];
      picker.hidden = !choices.length;
      picker.innerHTML = `<div class="field-picker-head"><strong>显示字段</strong><span>按当前版本 / 模式显示；最多选择 4 项。不选择则使用官方默认值。</span></div><div class="checkbox-row">${choices.map(name => `<label class="checkbox compact-check"><input type="checkbox" name="widgets_${block.dataset.slot}_fields" value="${escapeHtml(name)}" ${selected.has(name) ? 'checked' : ''}><span>${escapeHtml(name)}${allowed.includes(name) ? '' : ' · 现有值，需核对'}</span></label>`).join('')}</div>`;
    };

    const syncWidgetCompatWarning = (block) => {
      const type = ($('[data-widget-type]', block)?.value || '').trim().toLowerCase();
      const extra = $('[data-widget-extra]', block);
      const warning = $('[data-widget-compat-warning]', block);
      if (!warning) return;
      const hasHighlight = type === 'customapi' && /(^|\n)\s*highlight\s*:/i.test(extra?.value || '');
      warning.hidden = !hasHighlight;
      warning.textContent = hasHighlight
        ? 'Homepage 2.x 当前不支持 Custom API Widget 的 block highlighting。建议移除 Widget 其他配置中的 highlight，以免产生无效配置。'
        : '';
    };

    const collectWidgetConfig = (block) => {
      const config = {};
      $$('[data-widget-field-name]', block).forEach((input) => { config[input.dataset.widgetFieldName] = input.value; });
      return config;
    };

    const bindWidgetBlock = (block, initial = null) => {
      const typeInput = $('[data-widget-type]', block);
      const testButton = $('[data-widget-test]', block);
      const result = $('[data-widget-test-result]', block);
      renderWidgetFields(block, initial || initialData(block));
      block.addEventListener('input', event => { if (['version','systemId'].includes(event.target.dataset.widgetFieldName)) updateDisplayFields(block); });
      block.addEventListener('change', event => { if (['version','systemId'].includes(event.target.dataset.widgetFieldName)) updateDisplayFields(block); });
      syncWidgetCompatWarning(block);
      typeInput?.addEventListener('change', () => { renderWidgetFields(block, { fields: {}, secret_saved: {}, selected_fields: [] }); syncWidgetCompatWarning(block); });
      typeInput?.addEventListener('input', () => {
        const type = typeInput.value.trim().toLowerCase();
        if (catalog[type]) renderWidgetFields(block, { fields: {}, secret_saved: {}, selected_fields: [] });
        syncWidgetCompatWarning(block);
      });
      $('[data-widget-extra]', block)?.addEventListener('input', () => syncWidgetCompatWarning(block));
      $('[data-widget-remove]', block)?.addEventListener('click', () => { block.remove(); syncWidgetSlots(); });
      $('[data-widget-up]', block)?.addEventListener('click', () => {
        const previous = block.previousElementSibling;
        if (previous) list.insertBefore(block, previous);
        syncWidgetSlots();
      });
      $('[data-widget-down]', block)?.addEventListener('click', () => {
        const next = block.nextElementSibling;
        if (next) list.insertBefore(next, block);
        syncWidgetSlots();
      });
      testButton?.addEventListener('click', async () => {
        const type = (typeInput?.value || '').trim().toLowerCase();
        if (!type) { window.alert('请先选择 Widget 类型。'); return; }
        testButton.disabled = true;
        testButton.textContent = '测试中...';
        if (result) { result.hidden = false; result.className = 'widget-test-result testing'; result.textContent = '正在从 Homepage Admin 容器测试 API 连接...'; }
        try {
          const response = await fetch('/api/widgets/test', {
            method: 'POST',
            headers: {'content-type': 'application/json', 'x-csrf-token': csrf()},
            body: JSON.stringify({
              type,
              config: collectWidgetConfig(block),
              original_index: Number($('[data-widget-original-index]', block)?.value || -1),
              group_index: Number(sourceGroup || 0),
              item_index: sourceItem,
            }),
          });
          const data = await response.json();
          if (!response.ok || !data.ok) throw new Error(data.error || '连接测试失败');
          const metrics = (data.metrics || []).map((metric) => `<span><b>${escapeHtml(metric.label)}</b>${escapeHtml(metric.value)}</span>`).join('');
          if (result) { result.className = 'widget-test-result success'; result.innerHTML = `<strong>✓ ${escapeHtml(data.message)}</strong>${metrics ? `<div class="test-metrics">${metrics}</div>` : ''}<small>测试级别：${escapeHtml(data.level || 'deep')}</small>`; }
        } catch (error) {
          if (result) { result.className = 'widget-test-result danger'; result.innerHTML = `<strong>✕ ${escapeHtml(error.message)}</strong>`; }
        } finally {
          testButton.disabled = false;
          testButton.textContent = '测试连接';
        }
      });
    };

    $$('[data-service-widget]', serviceEditor).forEach((block) => bindWidgetBlock(block));
    $('[data-widget-add]', serviceEditor)?.addEventListener('click', () => {
      if (!template || !list) return;
      const slot = nextSlot++;
      const html = template.innerHTML.replaceAll('__INDEX__', String(slot));
      const wrapper = document.createElement('div');
      wrapper.innerHTML = html.trim();
      const block = wrapper.firstElementChild;
      list.appendChild(block);
      bindWidgetBlock(block, {type:'', fields:{}, secret_saved:{}, selected_fields:[], extra:'', original_index:-1});
      syncWidgetSlots();
      $('[data-widget-type]', block)?.focus();
    });
    syncWidgetSlots();

    // Save-before-diff flow. New secret values are posted to the preview endpoint, but the
    // returned diff is generated from masked YAML and never echoes them back.
    const dialog = $('[data-diff-dialog]');
    const output = $('[data-diff-output]', dialog || document);
    let bypassDiff = false;
    const previewDiff = async () => {
      syncWidgetSlots();
      if (output) output.textContent = '正在生成...';
      dialog?.showModal();
      try {
        const response = await fetch('/api/services/preview', { method: 'POST', body: new FormData(serviceEditor) });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || '无法生成变更预览');
        if (output) output.textContent = data.diff;
        dialog?.classList.toggle('no-change', !data.changed);
      } catch (error) {
        if (output) output.textContent = `预览失败：${error.message}`;
      }
    };
    $('[data-service-preview]', serviceEditor)?.addEventListener('click', previewDiff);
    serviceEditor.addEventListener('submit', (event) => {
      if (bypassDiff) return;
      event.preventDefault();
      previewDiff();
    });
    $$('[data-diff-close]', dialog || document).forEach((button) => button.addEventListener('click', () => dialog?.close()));
    $('[data-diff-confirm]', dialog || document)?.addEventListener('click', () => {
      bypassDiff = true;
      syncWidgetSlots();
      dialog?.close();
      serviceEditor.submit();
    });
  }


  // v0.3.0 advanced editor save-before-diff.
  const yamlDiffForm = $('[data-yaml-diff-form]');
  if (yamlDiffForm) {
    const dialog = $('[data-yaml-diff-dialog]');
    const output = $('[data-yaml-diff-output]', dialog || document);
    const filename = yamlDiffForm.dataset.yamlFilename;
    let bypass = false;
    const preview = async () => {
      if (output) output.textContent = '正在校验并生成 Diff...';
      dialog?.showModal();
      try {
        const response = await fetch(`/api/yaml/${encodeURIComponent(filename)}/diff`, {method:'POST', body:new FormData(yamlDiffForm)});
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || '预览失败');
        if (output) output.textContent = data.diff;
      } catch (error) {
        if (output) output.textContent = `预览失败：${error.message}`;
      }
    };
    $('[data-yaml-preview]', yamlDiffForm)?.addEventListener('click', preview);
    yamlDiffForm.addEventListener('submit', (event) => {
      if (bypass) return;
      event.preventDefault();
      preview();
    });
    $$('[data-yaml-diff-close]', dialog || document).forEach((button) => button.addEventListener('click', () => dialog?.close()));
    $('[data-yaml-diff-confirm]', dialog || document)?.addEventListener('click', () => { bypass = true; dialog?.close(); yamlDiffForm.submit(); });
  }

  // Render ISO timestamps in the browser's local timezone. The Schema cache
  // stores UTC so it is unambiguous across containers and hosts.
  $$('[data-local-datetime]').forEach((node) => {
    const raw = node.getAttribute('datetime') || node.textContent || '';
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return;
    try {
      node.textContent = new Intl.DateTimeFormat(undefined, {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      }).format(parsed);
      node.title = `UTC: ${raw}`;
    } catch (_) {}
  });

  // v0.3.6 manual Widget Schema sync: start a background job and show real progress
  // while official documents are downloaded, parsed, merged, and written to /data.
  const schemaSyncForm = $('[data-schema-sync-form]');
  if (schemaSyncForm) {
    const button = $('[data-schema-sync-button]', schemaSyncForm);
    const panel = $('[data-schema-sync-progress]');
    const stageNode = $('[data-schema-sync-stage]', panel || document);
    const percentNode = $('[data-schema-sync-percent]', panel || document);
    const barNode = $('[data-schema-sync-bar]', panel || document);
    const messageNode = $('[data-schema-sync-message]', panel || document);
    const counterNode = $('[data-schema-sync-counter]', panel || document);
    const stageLabels = {
      queued: '等待开始', waiting: '准备同步', listing: '读取目录', documents: '解析文档',
      registry: '读取注册表', merge: '合并 Schema', finalize: '整理结果', cache: '写入缓存',
      complete: '同步完成', error: '同步失败',
    };
    let pollTimer = null;

    const renderSyncState = (state) => {
      if (!panel) return;
      panel.hidden = false;
      panel.classList.toggle('success', state.stage === 'complete' && !state.running);
      panel.classList.toggle('danger', state.stage === 'error');
      const percent = Math.max(0, Math.min(100, Number(state.percent || 0)));
      if (stageNode) stageNode.textContent = stageLabels[state.stage] || '正在同步';
      if (percentNode) percentNode.textContent = `${percent}%`;
      if (barNode) barNode.style.width = `${percent}%`;
      if (messageNode) messageNode.textContent = state.message || '正在同步…';
      if (counterNode) {
        const current = Number(state.current || 0);
        const total = Number(state.total || 0);
        counterNode.textContent = total > 0 ? `进度 ${current} / ${total}` : '';
      }
    };

    const finishPolling = (state) => {
      if (pollTimer) { window.clearTimeout(pollTimer); pollTimer = null; }
      if (button) { button.disabled = false; button.textContent = '立即同步官方 Schema'; }
      if (state.stage === 'complete' && !state.error) {
        window.setTimeout(() => {
          const result = state.result || {};
          const message = `官方 Widget Schema 已同步：${result.widget_count || 0} 个 Widget，自动字段 ${result.generated_field_count || 0} 个。`;
          window.location.href = `/widget-schema?ok=${encodeURIComponent(message)}`;
        }, 650);
      }
    };

    const pollSync = async () => {
      try {
        const response = await fetch('/api/widget-schema/sync/status', {headers: {'accept': 'application/json'}});
        const state = await response.json();
        if (!response.ok || !state.ok) throw new Error(state.error || '无法读取同步进度');
        renderSyncState(state);
        if (!state.running) { finishPolling(state); return; }
        pollTimer = window.setTimeout(pollSync, 450);
      } catch (error) {
        renderSyncState({stage: 'error', message: error.message, percent: 0, running: false});
        finishPolling({stage: 'error', error: error.message});
      }
    };

    schemaSyncForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button) { button.disabled = true; button.textContent = '同步中…'; }
      renderSyncState({stage: 'queued', message: '正在启动同步任务…', percent: 0, running: true});
      try {
        const response = await fetch('/api/widget-schema/sync/start', {
          method: 'POST',
          headers: {'content-type': 'application/json', 'x-csrf-token': csrf()},
          body: '{}',
        });
        const state = await response.json();
        if (!response.ok || !state.ok) throw new Error(state.error || '无法启动同步任务');
        renderSyncState(state);
        pollSync();
      } catch (error) {
        renderSyncState({stage: 'error', message: error.message, percent: 0, running: false});
        finishPolling({stage: 'error', error: error.message});
      }
    });
  }

  // Widget Schema schedule editor: support interval or a daily wall-clock time.
  const schemaSchedule = $('[data-schema-schedule]');
  if (schemaSchedule) {
    const mode = $('[data-schema-schedule-mode]', schemaSchedule);
    const intervalField = $('[data-schema-interval]', schemaSchedule);
    const dailyField = $('[data-schema-daily-time]', schemaSchedule);
    const timezoneField = $('[data-schema-timezone]', schemaSchedule);
    const timezoneInput = $('[data-schema-timezone-input]', schemaSchedule);
    const refreshScheduleFields = () => {
      const daily = mode?.value === 'daily';
      if (intervalField) intervalField.hidden = daily;
      if (dailyField) dailyField.hidden = !daily;
      if (timezoneField) timezoneField.hidden = !daily;
    };
    mode?.addEventListener('change', refreshScheduleFields);
    $('[data-use-browser-timezone]', schemaSchedule)?.addEventListener('click', () => {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (timezoneInput && zone) timezoneInput.value = zone;
    });
    refreshScheduleFields();
  }

  // v0.4.8 multi-node Proxmox discovery filters.
  const proxmoxFilterRoot = $('[data-proxmox-filter-root]');
  if (proxmoxFilterRoot) {
    const search = $('[data-proxmox-search]', proxmoxFilterRoot);
    const typeFilter = $('[data-proxmox-type-filter]', proxmoxFilterRoot);
    const stateFilter = $('[data-proxmox-state-filter]', proxmoxFilterRoot);
    const cards = $$('[data-proxmox-card]');
    const empty = $('[data-proxmox-filter-empty]');
    const apply = () => {
      const query = (search?.value || '').trim().toLowerCase();
      const type = typeFilter?.value || 'all';
      const state = stateFilter?.value || 'all';
      let shown = 0;
      cards.forEach((card) => {
        const visible = (!query || (card.dataset.search || '').includes(query))
          && (type === 'all' || card.dataset.type === type)
          && (state === 'all' || card.dataset.state === state);
        card.hidden = !visible;
        if (visible) shown += 1;
      });
      if (empty) empty.hidden = shown !== 0;
    };
    search?.addEventListener('input', apply);
    typeFilter?.addEventListener('change', apply);
    stateFilter?.addEventListener('change', apply);
    apply();
  }

  const renderProxmoxNodeTest = (target, ok, message) => {
    if (!target) return;
    target.hidden = false;
    target.classList.toggle('ok', Boolean(ok));
    target.classList.toggle('error', !ok);
    target.textContent = message;
  };
  const testProxmoxNode = async ({originalName = '', name = '', url = '', token = '', secret = '', button, result}) => {
    const original = button?.textContent || '';
    if (button) { button.disabled = true; button.textContent = '测试中…'; }
    renderProxmoxNodeTest(result, true, '正在连接 Proxmox API…');
    try {
      const body = new URLSearchParams({csrf: csrf(), original_name: originalName, name, url, token, secret});
      const response = await fetch('/api/proxmox/nodes/test', {method: 'POST', body});
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.message || '连接测试失败');
      const suffix = payload.name_matches ? '' : ` 注意：当前键名“${name}”不在 API 返回的物理节点列表中。`;
      renderProxmoxNodeTest(result, true, `${payload.message}${suffix}`);
    } catch (error) {
      renderProxmoxNodeTest(result, false, error.message || String(error));
    } finally {
      if (button) { button.disabled = false; button.textContent = original; }
    }
  };

  $$('[data-proxmox-node-test]').forEach((button) => {
    button.addEventListener('click', () => {
      const name = button.dataset.nodeName || '';
      const result = document.querySelector(`[data-proxmox-node-test-result="${CSS.escape(name)}"]`);
      testProxmoxNode({originalName: name, name, button, result});
    });
  });

  const proxmoxNodeForm = $('[data-proxmox-node-form]');
  if (proxmoxNodeForm) {
    const button = $('[data-proxmox-node-form-test]', proxmoxNodeForm);
    button?.addEventListener('click', () => testProxmoxNode({
      originalName: $('input[name="original_name"]', proxmoxNodeForm)?.value.trim() || '',
      name: $('[data-proxmox-node-name]', proxmoxNodeForm)?.value.trim() || '',
      url: $('[data-proxmox-node-url]', proxmoxNodeForm)?.value.trim() || '',
      token: $('[data-proxmox-node-token]', proxmoxNodeForm)?.value.trim() || '',
      secret: $('[data-proxmox-node-secret]', proxmoxNodeForm)?.value || '',
      button,
      result: $('[data-proxmox-node-form-result]', proxmoxNodeForm),
    }));
  }

  // v0.3.7 Proxmox bind helper: surface Docker/Proxmox conflicts before saving.
  document.querySelectorAll('[data-proxmox-bind-form]').forEach((form) => {
    const select = form.querySelector('[data-proxmox-service-select]');
    const group = form.querySelector('input[name="group_index"]');
    const item = form.querySelector('input[name="item_index"]');
    const conflict = form.querySelector('[data-proxmox-docker-conflict]');
    const conflictLabel = form.querySelector('[data-proxmox-docker-label]');
    const refresh = () => {
      const option = select?.selectedOptions?.[0];
      const parts = (select?.value || '').split(':');
      if (group) group.value = parts[0] || '';
      if (item) item.value = parts[1] || '';
      const hasDocker = option?.dataset?.hasDocker === '1';
      if (conflict) conflict.hidden = !hasDocker;
      if (conflictLabel) conflictLabel.textContent = option?.dataset?.dockerLabel || '';
    };
    select?.addEventListener('change', refresh);
    form.addEventListener('submit', (event) => {
      refresh();
      if (!group?.value || !item?.value) {
        event.preventDefault();
        window.alert('请选择要关联的 Homepage 服务');
      }
    });
    refresh();
  });

  // v0.3.2 global back-to-top control for long discovery / Widget pages.
  const backToTop = $('[data-back-to-top]');
  if (backToTop) {
    const updateBackToTop = () => { backToTop.hidden = window.scrollY < 520; };
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    updateBackToTop();
  }

})();

// v0.4.2 compatibility helpers for Docker host editor and delete wizard.
(() => {
  const renderResult = (target, ok, message) => {
    if (!target) return;
    target.hidden = false;
    target.classList.toggle('ok', Boolean(ok));
    target.classList.toggle('error', !ok);
    target.textContent = message;
  };
  const testUrl = async (url, button, result) => {
    const original = button?.textContent || '';
    if (button) { button.disabled = true; button.textContent = '测试中…'; }
    renderResult(result, true, '正在连接 Docker API…');
    try {
      const body = new URLSearchParams({
        csrf: document.body.dataset.csrf || '',
        url,
        homepage_server: 'test-server',
        public_host: '',
      });
      const response = await fetch('/api/docker/hosts/test', {method: 'POST', body});
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.message || '连接测试失败');
      renderResult(result, true, payload.message);
    } catch (error) {
      renderResult(result, false, error.message || String(error));
    } finally {
      if (button) { button.disabled = false; button.textContent = original; }
    }
  };

  const form = document.querySelector('[data-docker-yaml-host-form]');
  if (form) {
    const mode = form.querySelector('[data-docker-yaml-mode]');
    const remotes = [...form.querySelectorAll('[data-docker-yaml-remote]')];
    const sockets = [...form.querySelectorAll('[data-docker-yaml-socket]')];
    const syncMode = () => {
      const socketMode = mode?.value === 'socket';
      remotes.forEach((el) => { el.hidden = socketMode; });
      sockets.forEach((el) => { el.hidden = !socketMode; });
    };
    mode?.addEventListener('change', syncMode);
    syncMode();

    const testButton = form.querySelector('[data-docker-yaml-form-test]');
    const result = form.querySelector('[data-docker-yaml-form-result]');
    testButton?.addEventListener('click', async () => {
      if (mode?.value === 'socket') {
        renderResult(result, false, 'Socket 模式不能由 Homepage Admin 直接测试；建议使用只读 Docker Socket Proxy。');
        return;
      }
      const host = form.querySelector('[data-docker-yaml-host]')?.value.trim() || '';
      const port = form.querySelector('[data-docker-yaml-port]')?.value.trim() || '';
      const protocol = form.querySelector('[data-docker-yaml-protocol]')?.value || 'http';
      if (!host || !port) {
        renderResult(result, false, '请先填写 Host 与 Port。');
        return;
      }
      const displayHost = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
      await testUrl(`${protocol}://${displayHost}:${port}`, testButton, result);
    });
  }

  const removeYaml = document.querySelector('[data-remove-docker-yaml]');
  const clearRefs = document.querySelector('[data-clear-docker-refs]');
  if (removeYaml && clearRefs) {
    const sync = () => {
      clearRefs.disabled = !removeYaml.checked;
      if (!removeYaml.checked) clearRefs.checked = false;
    };
    removeYaml.addEventListener('change', sync);
    sync();
  }

  // v0.4.6 settings workspace.
  if (location.pathname === '/settings' && location.hash === '#settings-layout') {
    location.replace('/compose/tabs');
  }
  const settingsEditor = document.querySelector('[data-settings-editor]');
  if (settingsEditor) {
    const provider = settingsEditor.querySelector('[data-quicklaunch-provider]');
    const customPanel = settingsEditor.querySelector('[data-quicklaunch-custom]');
    const syncQuicklaunch = () => {
      if (customPanel) customPanel.hidden = provider?.value !== 'custom';
    };
    provider?.addEventListener('change', syncQuicklaunch);
    syncQuicklaunch();

    const backgroundInput = settingsEditor.querySelector('[data-background-image]');
    const backgroundPreview = settingsEditor.querySelector('[data-background-preview]');
    const syncBackgroundPreview = () => {
      const value = backgroundInput?.value.trim() || '';
      if (!backgroundPreview) return;
      backgroundPreview.hidden = !value;
      backgroundPreview.style.backgroundImage = value ? `url(${JSON.stringify(value)})` : '';
    };
    backgroundInput?.addEventListener('input', syncBackgroundPreview);
    syncBackgroundPreview();

    const cardBlur = settingsEditor.querySelector('[data-card-blur]');
    const backgroundFilters = [...settingsEditor.querySelectorAll('[data-background-filter]')];
    const compatWarning = settingsEditor.querySelector('[data-background-compat]');
    const hasBackgroundFilter = () => backgroundFilters.some((control) => {
      const value = (control.value || '').trim();
      if (control.name === 'background_blur_mode') return !['', '__unset__', '__empty__'].includes(value);
      return value !== '';
    });
    const syncCompatibility = () => {
      if (compatWarning) compatWarning.hidden = !(cardBlur?.value && hasBackgroundFilter());
    };
    cardBlur?.addEventListener('change', syncCompatibility);
    backgroundFilters.forEach((control) => {
      control.addEventListener('change', syncCompatibility);
      control.addEventListener('input', syncCompatibility);
    });
    syncCompatibility();

    const layoutList = settingsEditor.querySelector('[data-settings-layout-list]');
    const layoutRows = () => [...settingsEditor.querySelectorAll('[data-settings-layout-row]')];
    const tabEditor = settingsEditor.querySelector('[data-navigation-tabs]');
    const tabList = tabEditor?.querySelector('[data-navigation-tabs-list]');
    const tabField = (row) => row.querySelector('[data-layout-tab-name]');
    const iconField = (row) => row.querySelector('[data-layout-tab-icon]');
    const draftTabs = new Map();
    const allTabs = '';
    let draggedGroup = null;
    const reindexLayout = () => {
      layoutRows().forEach((row, index) => {
        row.querySelectorAll('[name]').forEach((field) => {
          if (/^layout_\d+_/.test(field.name)) field.name = field.name.replace(/^layout_\d+_/, `layout_${index}_`);
        });
      });
    };
    reindexLayout();

    const makeButton = (label, onClick) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button secondary';
      button.textContent = label;
      button.addEventListener('click', onClick);
      return button;
    };
    const renderTabs = (focusName) => {
      if (!tabList) return;
      const rowsByTab = new Map();
      layoutRows().forEach((row) => {
        const name = tabField(row).value.trim();
        if (!rowsByTab.has(name)) rowsByTab.set(name, []);
        rowsByTab.get(name).push(row);
      });
      for (const name of draftTabs.keys()) {
        if (!rowsByTab.has(name)) rowsByTab.set(name, []);
      }
      if (!rowsByTab.has(allTabs)) rowsByTab.set(allTabs, []);
      const names = [...rowsByTab.keys()].filter(Boolean);
      const iconFor = (name) => rowsByTab.get(name).map((row) => iconField(row).value).find(Boolean) || draftTabs.get(name) || '';
      const moveGroup = (group, name, before) => {
        const previous = tabField(group).value.trim();
        if (previous !== name) {
          const previousIcon = iconFor(previous);
          iconField(group).value = name ? iconFor(name) : '';
          tabField(group).value = name;
          if (previous && rowsByTab.get(previous).length === 1) draftTabs.set(previous, previousIcon);
        }
        const siblings = rowsByTab.get(name).filter((item) => item !== group);
        const after = siblings.at(-1);
        if (before && before !== group) layoutList.insertBefore(group, before);
        else if (after) layoutList.insertBefore(group, after.nextSibling);
        else layoutList.append(group);
        reindexLayout();
        renderTabs();
      };
      tabEditor.hidden = false;
      let nextFocus;
      tabList.replaceChildren(...[...names, allTabs].map((name, index) => {
        const section = document.createElement('section');
        section.className = 'navigation-tab';
        const row = document.createElement('div');
        row.className = 'inline-actions navigation-tab-row';
        const input = document.createElement('input');
        input.value = name;
        input.setAttribute('aria-label', `标签名称：${name}`);
        const members = rowsByTab.get(name);
        const count = document.createElement('span');
        count.className = 'role-pill';
        count.textContent = `${members.length} 组`;
        const rename = () => {
          const newName = input.value.trim();
          if (!newName) {
            input.setCustomValidity('请输入标签名称');
            input.reportValidity();
            return;
          }
          if (newName !== name && rowsByTab.has(newName)) {
            input.setCustomValidity('已存在同名标签。请用分组旁的下拉框移动分组。');
            input.reportValidity();
            return;
          }
          if (!members.length) draftTabs.set(newName, iconFor(name));
          if (newName !== name) draftTabs.delete(name);
          members.forEach((item) => { tabField(item).value = newName; });
          renderTabs(newName);
        };
        input.addEventListener('input', () => input.setCustomValidity(''));
        input.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' || event.isComposing) return;
          event.preventDefault();
          rename();
        });
        const move = (offset) => {
          const reordered = [...names];
          [reordered[index], reordered[index + offset]] = [reordered[index + offset], name];
          const nextRows = reordered.flatMap((key) => rowsByTab.get(key)).values();
          const rows = layoutRows();
          layoutList.append(...rows.map((item) => tabField(item)?.value.trim() ? nextRows.next().value : item));
          reindexLayout();
          renderTabs(name);
        };
        const up = makeButton('上移', () => move(-1));
        up.setAttribute('aria-label', `上移标签：${name}`);
        up.disabled = index === 0 || !members.length || !rowsByTab.get(names[index - 1])?.length;
        const down = makeButton('下移', () => move(1));
        down.setAttribute('aria-label', `下移标签：${name}`);
        down.disabled = !members.length || !rowsByTab.get(names[index + 1])?.length;
        if (name) {
          const iconOptions = tabEditor.querySelector('[data-tab-icon-options]').content.firstElementChild.cloneNode(true);
          iconOptions.setAttribute('aria-label', `导航图标：${name}`);
          iconOptions.value = iconFor(name);
          iconOptions.addEventListener('change', () => {
            draftTabs.set(name, iconOptions.value);
            members.forEach((item) => { iconField(item).value = iconOptions.value; });
          });
          row.append(input, makeButton('改名', rename), iconOptions, count, up, down);
        } else {
          const label = document.createElement('strong');
          label.textContent = '所有标签页';
          row.append(label, count);
        }
        if (focusName === name) nextFocus = input;
        section.append(row);
        section.addEventListener('dragover', (event) => { if (draggedGroup) event.preventDefault(); });
        section.addEventListener('drop', (event) => {
          if (!draggedGroup) return;
          event.preventDefault();
          moveGroup(draggedGroup, name);
          draggedGroup = null;
        });
        for (const [memberIndex, member] of members.entries()) {
          const groupName = member.querySelector('[name="layout_name"]').value;
          const group = document.createElement('div');
          group.className = 'inline-actions navigation-group';
          group.draggable = true;
          group.addEventListener('dragstart', (event) => {
            draggedGroup = member;
            event.dataTransfer.setData('text/plain', groupName);
            event.dataTransfer.effectAllowed = 'move';
          });
          group.addEventListener('dragend', () => { draggedGroup = null; });
          group.addEventListener('drop', (event) => {
            if (!draggedGroup) return;
            event.preventDefault();
            event.stopPropagation();
            if (draggedGroup === member) return;
            moveGroup(draggedGroup, name, member);
            draggedGroup = null;
          });
          const label = document.createElement('strong');
          label.textContent = groupName;
          const styleValue = member.querySelector('[name$="_style"]').value;
          const columns = member.querySelector('[name$="_columns"]').value;
          const note = document.createElement('span');
          note.className = 'role-pill';
          note.textContent = [styleValue === 'row' ? '横向' : styleValue ? '纵向' : '默认', columns ? `${columns} 列` : ''].filter(Boolean).join(' · ');
          const destination = document.createElement('select');
          destination.setAttribute('aria-label', `移动分组：${groupName}`);
          destination.append(...[...names, allTabs].map((target) => new Option(target || '所有标签页', target)));
          destination.value = name;
          destination.addEventListener('change', () => moveGroup(member, destination.value));
          const style = document.createElement('details');
          const summary = document.createElement('summary');
          summary.textContent = '样式';
          const styleLabel = document.createElement('label');
          styleLabel.append('布局');
          const styleOptions = member.querySelector('[name$="_style"]').cloneNode(true);
          styleOptions.removeAttribute('name');
          styleOptions.setAttribute('aria-label', '布局');
          styleOptions.value = styleValue;
          const columnsLabel = document.createElement('label');
          columnsLabel.append('列数');
          const columnsInput = member.querySelector('[name$="_columns"]').cloneNode(true);
          columnsInput.removeAttribute('name');
          columnsInput.setAttribute('aria-label', '列数');
          columnsInput.value = columns;
          const customLabel = document.createElement('label');
          customLabel.className = 'checkbox';
          const customColumns = document.createElement('input');
          customColumns.type = 'checkbox';
          customColumns.checked = member.querySelector('[data-layout-group-columns]').value === '1';
          customLabel.append(customColumns, ' 在自定义首页使用此组列数');
          styleLabel.append(styleOptions);
          columnsLabel.append(columnsInput);
          style.append(summary, styleLabel, columnsLabel, customLabel, makeButton('应用样式', () => {
            if (!columnsInput.reportValidity()) return;
            member.querySelector('[name$="_style"]').value = styleOptions.value;
            member.querySelector('[name$="_columns"]').value = columnsInput.value;
            member.querySelector('[data-layout-group-columns]').value = customColumns.checked ? '1' : '0';
            renderTabs();
          }));
          const earlier = makeButton('↑', () => moveGroup(member, name, members[memberIndex - 1]));
          earlier.disabled = memberIndex === 0;
          earlier.setAttribute('aria-label', `上移分组：${groupName}`);
          const later = makeButton('↓', () => moveGroup(member, name, members[memberIndex + 2]));
          later.disabled = memberIndex === members.length - 1;
          later.setAttribute('aria-label', `下移分组：${groupName}`);
          group.append(label, note, destination, earlier, later, style);
          section.append(group);
        }
        return section;
      }));
      nextFocus?.focus({preventScroll:true});
    };
    const newTab = tabEditor?.querySelector('[data-new-navigation-tab]');
    const addTab = () => {
      const name = newTab.value.trim();
      if (!name) return;
      if (layoutRows().some(row => tabField(row).value.trim() === name) || draftTabs.has(name)) {
        newTab.setCustomValidity('已存在同名标签');
        newTab.reportValidity();
        return;
      }
      draftTabs.set(name, '');
      newTab.value = '';
      renderTabs(name);
    };
    tabEditor?.querySelector('[data-add-navigation-tab]')?.addEventListener('click', addTab);
    newTab?.addEventListener('input', () => newTab.setCustomValidity(''));
    newTab?.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      addTab();
    });
    renderTabs();
    layoutList?.addEventListener('change', (event) => {
      if (event.target.matches('[data-layout-tab-name],[name$="_style"],[name$="_columns"]')) renderTabs();
    });

    let draggedLayout = null;
    layoutRows().forEach((row) => {
      row.addEventListener('dragstart', (event) => {
        if (!event.target.closest('[data-layout-drag]')) {
          event.preventDefault();
          return;
        }
        draggedLayout = row;
        row.classList.add('dragging');
        event.dataTransfer.effectAllowed = 'move';
      });
      row.addEventListener('dragend', () => {
        row.classList.remove('dragging');
        layoutRows().forEach((item) => item.classList.remove('drag-over'));
        draggedLayout = null;
        reindexLayout();
      });
      row.addEventListener('dragover', (event) => {
        if (!draggedLayout || draggedLayout === row) return;
        event.preventDefault();
        row.classList.add('drag-over');
      });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', (event) => {
        if (!draggedLayout || draggedLayout === row || !layoutList) return;
        event.preventDefault();
        row.classList.remove('drag-over');
        const rect = row.getBoundingClientRect();
        const before = event.clientY < rect.top + rect.height / 2;
        layoutList.insertBefore(draggedLayout, before ? row : row.nextSibling);
        reindexLayout();
        renderTabs();
      });
    });

    const dialog = document.querySelector('[data-settings-diff-dialog]');
    const output = dialog?.querySelector('[data-settings-diff-output]');
    let bypassPreview = false;
    const previewSettings = async () => {
      reindexLayout();
      if (output) output.textContent = '正在校验并生成 Diff...';
      dialog?.showModal();
      try {
        const response = await fetch('/api/settings/preview', {method:'POST', body:new FormData(settingsEditor)});
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || '无法生成变更预览');
        if (output) output.textContent = data.diff;
        dialog?.classList.toggle('no-change', !data.changed);
      } catch (error) {
        if (output) output.textContent = `预览失败：${error.message}`;
      }
    };
    settingsEditor.querySelector('[data-settings-preview]')?.addEventListener('click', previewSettings);
    settingsEditor.addEventListener('submit', (event) => {
      reindexLayout();
      if (bypassPreview) return;
      event.preventDefault();
      previewSettings();
    });
    dialog?.querySelectorAll('[data-settings-diff-close]').forEach((button) => button.addEventListener('click', () => dialog.close()));
    dialog?.querySelector('[data-settings-diff-confirm]')?.addEventListener('click', () => {
      bypassPreview = true;
      reindexLayout();
      dialog.close();
      settingsEditor.submit();
    });
  }

})();

// v0.4.7 Information Widget catalog and specialized editor helpers.
(() => {
  const search = document.querySelector('[data-info-widget-search]');
  const category = document.querySelector('[data-info-widget-category]');
  const cards = [...document.querySelectorAll('[data-info-widget-card]')];
  const empty = document.querySelector('[data-info-widget-empty]');
  const applyCatalogFilter = () => {
    if (!cards.length) return;
    const q = (search?.value || '').trim().toLowerCase();
    const cat = category?.value || '';
    let visible = 0;
    cards.forEach((card) => {
      const matchesQuery = !q || (card.dataset.search || '').toLowerCase().includes(q);
      const matchesCategory = !cat || card.dataset.category === cat;
      card.hidden = !(matchesQuery && matchesCategory);
      if (!card.hidden) visible += 1;
    });
    if (empty) empty.hidden = visible !== 0;
  };
  search?.addEventListener('input', applyCatalogFilter);
  category?.addEventListener('change', applyCatalogFilter);

  const typeSelect = document.querySelector('[data-info-widget-type-select]');
  typeSelect?.addEventListener('change', () => {
    const type = encodeURIComponent(typeSelect.value);
    window.location.assign(`/widgets/new?type=${type}`);
  });

  const searchForm = document.querySelector('[data-info-search-form]');
  if (searchForm) {
    const provider = searchForm.querySelector('[data-info-search-provider]');
    const multiple = searchForm.querySelector('[data-info-search-multiple]');
    const custom = searchForm.querySelector('[data-info-search-custom]');
    const syncProviderPanels = () => {
      const value = provider?.value || '';
      if (multiple) multiple.hidden = value !== 'multiple';
      if (custom) custom.hidden = value !== 'custom';
    };
    provider?.addEventListener('change', syncProviderPanels);
    syncProviderPanels();
  }

  // v0.5.0 Backup Center: client-side filtering and masked restore diff preview.
  const backupCards = [...document.querySelectorAll('[data-backup-card]')];
  if (backupCards.length) {
    const search = document.querySelector('[data-backup-search]');
    const kind = document.querySelector('[data-backup-kind-filter]');
    const file = document.querySelector('[data-backup-file-filter]');
    const empty = document.querySelector('[data-backup-filter-empty]');
    const applyBackupFilter = () => {
      const q = (search?.value || '').trim().toLowerCase();
      const k = kind?.value || '';
      const f = file?.value || '';
      let visible = 0;
      backupCards.forEach((card) => {
        const matchesQuery = !q || (card.dataset.search || '').toLowerCase().includes(q);
        const matchesKind = !k || card.dataset.kind === k;
        const matchesFile = !f || (card.dataset.files || '').split(/\s+/).includes(f);
        card.hidden = !(matchesQuery && matchesKind && matchesFile);
        if (!card.hidden) visible += 1;
      });
      if (empty) empty.hidden = visible !== 0;
    };
    search?.addEventListener('input', applyBackupFilter);
    kind?.addEventListener('change', applyBackupFilter);
    file?.addEventListener('change', applyBackupFilter);
  }

  const backupDiffDialog = document.querySelector('[data-backup-diff-dialog]');
  if (backupDiffDialog) {
    const output = backupDiffDialog.querySelector('[data-backup-diff-output]');
    const title = backupDiffDialog.querySelector('[data-backup-diff-title]');
    document.querySelectorAll('[data-backup-diff]').forEach((button) => {
      button.addEventListener('click', async () => {
        const backupId = button.dataset.backupId || '';
        const filename = button.dataset.backupFile || '';
        if (title) title.textContent = `${filename} · 当前 → 恢复后`;
        if (output) output.textContent = '正在读取并生成差异...';
        backupDiffDialog.showModal();
        try {
          const response = await fetch(`/api/backups/${encodeURIComponent(backupId)}/${encodeURIComponent(filename)}/diff`);
          const data = await response.json();
          if (!response.ok || !data.ok) throw new Error(data.error || '生成差异失败');
          if (output) output.textContent = data.diff;
        } catch (error) {
          if (output) output.textContent = `生成差异失败：${error.message}`;
        }
      });
    });
    backupDiffDialog.querySelectorAll('[data-backup-diff-close]').forEach((button) => button.addEventListener('click', () => backupDiffDialog.close()));
  }

})();

// v0.5.4 First-run setup experience: password visibility, strength, match and submit state.
(() => {
  const form = document.querySelector('[data-setup-form]');
  if (!form) return;

  const password = form.querySelector('input[name="password"]');
  const confirmation = form.querySelector('input[name="password_confirm"]');
  const strength = form.querySelector('[data-password-strength]');
  const strengthText = form.querySelector('[data-password-strength-text]');
  const matchText = form.querySelector('[data-password-match]');
  const capsLock = form.querySelector('[data-caps-lock]');
  const submitButton = form.querySelector('[data-setup-submit]');
  const submitLabel = form.querySelector('.setup-submit-label');

  form.querySelectorAll('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.passwordToggle || '');
      if (!input) return;
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      button.textContent = reveal ? '隐藏' : '显示';
      button.setAttribute('aria-label', reveal ? '隐藏密码' : '显示密码');
      button.title = reveal ? '隐藏密码' : '显示密码';
      input.focus({preventScroll: true});
    });
  });

  const passwordScore = (value) => {
    if (!value) return 0;
    let score = value.length >= 10 ? 1 : 0;
    if (value.length >= 14) score += 1;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
    if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
    return Math.min(4, score);
  };

  const syncStrength = () => {
    const value = password?.value || '';
    const level = passwordScore(value);
    if (strength) strength.dataset.level = String(level);
    if (!strengthText) return;
    const labels = [
      '至少 10 个字符，建议 14 个以上并混合字母、数字或符号。',
      '密码强度：较弱',
      '密码强度：一般',
      '密码强度：良好',
      '密码强度：很强',
    ];
    strengthText.textContent = labels[level];
  };

  const syncMatch = () => {
    if (!matchText || !confirmation) return;
    const value = confirmation.value;
    if (!value) {
      matchText.textContent = '请再次输入密码。';
      matchText.dataset.state = '';
      confirmation.setCustomValidity('');
      return;
    }
    const matches = value === (password?.value || '');
    matchText.textContent = matches ? '两次输入的密码一致。' : '两次输入的密码不一致。';
    matchText.dataset.state = matches ? 'ok' : 'error';
    confirmation.setCustomValidity(matches ? '' : '两次输入的密码不一致');
  };

  const syncCapsLock = (event) => {
    if (!capsLock || typeof event.getModifierState !== 'function') return;
    capsLock.hidden = !event.getModifierState('CapsLock');
  };

  password?.addEventListener('input', () => {
    syncStrength();
    syncMatch();
  });
  confirmation?.addEventListener('input', syncMatch);
  [password, confirmation].forEach((input) => {
    input?.addEventListener('keyup', syncCapsLock);
    input?.addEventListener('keydown', syncCapsLock);
  });

  form.addEventListener('submit', (event) => {
    syncMatch();
    if (!form.checkValidity()) {
      event.preventDefault();
      form.reportValidity();
      return;
    }
    form.classList.add('is-submitting');
    if (submitButton) submitButton.disabled = true;
    if (submitLabel) submitLabel.textContent = '正在创建管理员账号…';
  });

  syncStrength();
  syncMatch();
})();
