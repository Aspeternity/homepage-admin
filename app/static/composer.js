(() => {
  const studio = document.querySelector('[data-composer]');
  if (!studio) return;
  if (location.pathname === '/bookmarks' && location.hash === '#homepage-shortcuts') {
    const shortcuts = document.querySelector('[data-node-kind="bookmarks"][data-node-name="快捷入口"]');
    if (shortcuts) location.replace(shortcuts.href);
  }
  const list = studio.querySelector('[data-content-list]');
  const moveDialog = document.querySelector('#move-group');
  const moveForm = moveDialog.querySelector('form');
  let draggedEntry;
  let draggedGroup;

  function syncDestinations(name) {
    for (const option of moveForm.elements.before.options) {
      option.hidden = !!option.value && (option.dataset.tab !== moveForm.elements.tab.value || option.value === name);
    }
  }
  function setGroup(kind, index, name, tab) {
    moveForm.elements.kind.value = kind;
    moveForm.elements.index.value = index;
    moveForm.elements.tab.value = tab;
    moveForm.elements.before.value = '';
    moveForm.dataset.name = name;
    syncDestinations(name);
  }
  for (const button of studio.querySelectorAll('[data-move-group]')) {
    button.addEventListener('click', () => {
      setGroup(button.dataset.kind, button.dataset.moveGroup, button.dataset.name, button.dataset.tab);
      moveDialog.showModal();
    });
  }
  moveForm.elements.tab.addEventListener('input', () => {
    moveForm.elements.before.value = '';
    syncDestinations(moveForm.dataset.name);
  });

  async function moveEntry(source, targetGroup, position) {
    try {
      const response = await fetch('/api/' + list.dataset.kind + '/move', {
        method: 'POST',
        headers: {'content-type': 'application/json', 'x-csrf-token': document.body.dataset.csrf},
        body: JSON.stringify({
          revision: studio.dataset.revision, source_group: Number(list.dataset.index), source_index: source,
          target_group: Number(targetGroup), target_index: position
        })
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || '移动失败');
      location.assign('/compose?kind=' + list.dataset.kind + '&group=' + Number(targetGroup));
    } catch (error) { window.alert(error.message); }
  }
  for (const form of studio.querySelectorAll('[data-move-entry]')) {
    form.addEventListener('submit', event => {
      event.preventDefault();
      const position = form.elements.position.valueAsNumber;
      moveEntry(Number(form.dataset.source), form.elements.destination.value, Number.isFinite(position) ? position - 1 : 2147483647);
    });
  }
  document.addEventListener('dragstart', event => {
    const entry = event.target.closest('[data-entry]');
    const group = event.target.closest('[data-group-kind][draggable=true]');
    if (!entry && !group) return;
    draggedEntry = entry;
    draggedGroup = group;
    event.dataTransfer.setData('text/plain', entry ? entry.dataset.entry : group.dataset.groupName);
    event.dataTransfer.effectAllowed = 'move';
  });
  function targetFor(event) {
    if (draggedGroup) return event.target.closest('[data-group-kind], [data-tab].tab-section, [data-node-kind]');
    if (draggedEntry) {
      const target = event.target.closest('[data-entry], [data-node-kind]');
      return target && (!target.dataset.nodeKind || target.dataset.nodeKind === list.dataset.kind) ? target : null;
    }
  }
  document.addEventListener('dragover', event => {
    const target = targetFor(event);
    if (target) { event.preventDefault(); target.classList.add('drop-target'); }
  });
  document.addEventListener('dragleave', event => {
    const target = event.target.closest('.drop-target');
    if (target && !target.contains(event.relatedTarget)) target.classList.remove('drop-target');
  });
  document.addEventListener('drop', event => {
    const target = targetFor(event);
    if (!target) return;
    event.preventDefault();
    if (draggedGroup && target !== draggedGroup) {
      const tab = target.dataset.nodeTab ?? target.closest('[data-tab].tab-section')?.dataset.tab ?? '';
      setGroup(draggedGroup.dataset.groupKind, draggedGroup.dataset.groupIndex, draggedGroup.dataset.groupName, tab);
      moveForm.elements.before.value = target.dataset.groupName || target.dataset.nodeName || '';
      moveForm.requestSubmit();
    } else if (draggedEntry && target !== draggedEntry) {
      const source = Number(draggedEntry.dataset.entry);
      let position = 2147483647;
      if (target.dataset.entry !== undefined) {
        const rect = target.getBoundingClientRect();
        position = Number(target.dataset.entry) + Number(event.clientY > rect.top + rect.height / 2);
        if (position > source) position--;
      }
      moveEntry(source, target.dataset.nodeIndex ?? list.dataset.index, position);
    }
  });
  document.addEventListener('dragend', () => {
    draggedEntry = draggedGroup = null;
    document.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target'));
  });
  const properties = document.querySelector('#properties .property-form');
  if (properties) {
    const preview = properties.querySelector('.layout-preview');
    function renderPreview() {
      preview.style.setProperty('--columns', properties.elements.style.value === 'column' ? 1 : Math.min(12, Math.max(1, properties.elements.columns.valueAsNumber || 3)));
    }
    properties.addEventListener('input', renderPreview);
    renderPreview();
  }
  const bookmark = document.querySelector('#bookmark-editor');
  for (const link of studio.querySelectorAll('[data-bookmark-editor]')) {
    link.addEventListener('click', async event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      try {
        const response = await fetch(link.href);
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const form = doc.querySelector('form.editor-form');
        if (!form) throw new Error();
        bookmark.querySelector('h2').textContent = doc.querySelector('h1').textContent;
        bookmark.querySelector('[data-bookmark-fields]').replaceChildren(form);
        form.querySelector('.sticky-actions a').addEventListener('click', e => { e.preventDefault(); bookmark.close(); });
        bookmark.showModal();
      } catch { location.assign(link.href); }
    });
  }
  const scrollKey = 'compose-scroll:' + location.pathname + location.search.split('&ok=')[0];
  try {
    window.scrollTo(0, Number(sessionStorage.getItem(scrollKey)) || 0);
    window.addEventListener('pagehide', () => sessionStorage.setItem(scrollKey, String(window.scrollY)));
  } catch {}
})();
