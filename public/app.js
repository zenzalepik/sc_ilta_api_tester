const STORAGE_KEY = 'ilta_api_state';
const COLL_KEY = 'ilta_api_collections';
const SIDEBAR_KEY = 'ilta_api_sidebar';
const GLOBAL_VARS_KEY = 'ilta_api_global_vars';

let saveTimer = null;
let lastSentRequest = null;

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function getDefaultState() {
  return {
    method: 'GET', url: '', params: [],
    headers: [{ key: 'Content-Type', value: 'application/json', enabled: true }],
    bodyType: 'none', rawBody: '',
    formData: [], formEncoded: [], sections: {}, history: [],
    authType: 'none', authToken: '', authUsername: '', authPassword: '',
    authApiKeyName: '', authApiKeyValue: '',
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    return { ...getDefaultState(), ...JSON.parse(raw) };
  } catch { return getDefaultState(); }
}

function saveState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(collectAllState()));
      saveGlobalVars();
    } catch {}
  }, 150);
}

function collectAllState() {
  const sections = {};
  document.querySelectorAll('.section-body').forEach(el => { sections[el.id] = el.style.display !== 'none'; });
  return {
    method: document.getElementById('method-select').value,
    url: document.getElementById('url-input').value,
    params: collectKVArr('#params-list'),
    headers: collectKVArr('#headers-list'),
    bodyType: document.getElementById('body-type').value,
    rawBody: document.getElementById('raw-body').value,
    formData: collectKVArr('#form-body'),
    formEncoded: collectKVArr('#form-encoded-body'),
    sections, history: getState().history,
    authType: document.getElementById('auth-type').value,
    authToken: document.getElementById('auth-token').value,
    authUsername: document.getElementById('auth-username').value,
    authPassword: document.getElementById('auth-password').value,
    authApiKeyName: document.getElementById('auth-apikey-name').value,
    authApiKeyValue: document.getElementById('auth-apikey-value').value,
  };
}

function getState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : getDefaultState();
  } catch { return getDefaultState(); }
}

/* ========== Global Variables ========== */

function loadGlobalVars() {
  try { return JSON.parse(localStorage.getItem(GLOBAL_VARS_KEY) || '[]'); } catch { return []; }
}

function saveGlobalVars() {
  const vars = collectKVArr('#variables-list');
  localStorage.setItem(GLOBAL_VARS_KEY, JSON.stringify(vars));
}

function renderGlobalVars() {
  const container = document.getElementById('variables-list');
  const vars = loadGlobalVars();
  container.innerHTML = '';
  vars.forEach(v => addKVRowTo('#variables-list', v.key, v.value, v.enabled));
  if (vars.length === 0) addVariableRow('', '', true);
}

/* ========== Auth ========== */

function onAuthChange() {
  const type = document.getElementById('auth-type').value;
  ['auth-bearer', 'auth-basic', 'auth-apikey'].forEach(id => {
    document.getElementById(id).style.display = 'none';
  });
  if (type === 'bearer') document.getElementById('auth-bearer').style.display = 'flex';
  else if (type === 'basic') document.getElementById('auth-basic').style.display = 'flex';
  else if (type === 'api-key') document.getElementById('auth-apikey').style.display = 'flex';
  applyAuthToHeaders();
  saveState();
}

function getAuthHeader() {
  const type = document.getElementById('auth-type').value;
  if (type === 'bearer') {
    const token = document.getElementById('auth-token').value;
    if (token) return { key: 'Authorization', value: 'Bearer ' + token };
  } else if (type === 'basic') {
    const user = document.getElementById('auth-username').value;
    const pass = document.getElementById('auth-password').value;
    if (user && pass) return { key: 'Authorization', value: 'Basic ' + btoa(user + ':' + pass) };
  } else if (type === 'api-key') {
    const name = document.getElementById('auth-apikey-name').value;
    const val = document.getElementById('auth-apikey-value').value;
    if (name && val) return { key: name, value: val };
  }
  return null;
}

function onAuthFieldChange() {
  applyAuthToHeaders();
  saveState();
}

function applyAuthToHeaders() {
  const type = document.getElementById('auth-type').value;
  const list = document.getElementById('headers-list');

  // Remove existing auto-auth header rows
  list.querySelectorAll('.auth-header-row').forEach(el => el.remove());

  if (type === 'bearer') {
    const token = document.getElementById('auth-token').value;
    if (token) {
      const row = createKVRow('Authorization', 'Bearer ' + token, true);
      row.classList.add('auth-header-row');
      row.querySelector('.kv-key').style.color = 'var(--accent)';
      row.querySelector('.remove-btn').remove();
      list.prepend(row);
    }
  } else if (type === 'basic') {
    const user = document.getElementById('auth-username').value;
    const pass = document.getElementById('auth-password').value;
    if (user && pass) {
      const encoded = btoa(user + ':' + pass);
      const row = createKVRow('Authorization', 'Basic ' + encoded, true);
      row.classList.add('auth-header-row');
      row.querySelector('.kv-key').style.color = 'var(--accent)';
      row.querySelector('.remove-btn').remove();
      list.prepend(row);
    }
  } else if (type === 'api-key') {
    const name = document.getElementById('auth-apikey-name').value;
    const val = document.getElementById('auth-apikey-value').value;
    if (name && val) {
      const row = createKVRow(name, val, true);
      row.classList.add('auth-header-row');
      row.querySelector('.kv-key').style.color = 'var(--accent)';
      row.querySelector('.remove-btn').remove();
      list.prepend(row);
    }
  }
}

/* ========== Collections ========== */

function loadCollections() {
  try { return JSON.parse(localStorage.getItem(COLL_KEY) || '[]'); } catch { return []; }
}

function saveCollections(cols) {
  localStorage.setItem(COLL_KEY, JSON.stringify(cols));
  renderCollections();
}

function createCollection() {
  const name = prompt('Collection name:');
  if (!name || !name.trim()) return;
  const cols = loadCollections();
  cols.push({ id: uid(), name: name.trim(), requests: [] });
  saveCollections(cols);
  if (!document.getElementById('col-sidebar').classList.contains('open')) toggleCollections();
}

function deleteCollection(id) {
  if (!confirm('Delete this collection and all its requests?')) return;
  const cols = loadCollections().filter(c => c.id !== id);
  saveCollections(cols);
}

function renameCollection(id) {
  const cols = loadCollections();
  const col = cols.find(c => c.id === id);
  if (!col) return;
  const name = prompt('Rename collection:', col.name);
  if (!name || !name.trim()) return;
  col.name = name.trim();
  saveCollections(cols);
}

function getCurrentRequest() {
  return {
    method: document.getElementById('method-select').value,
    url: document.getElementById('url-input').value,
    params: collectKVArr('#params-list'),
    headers: collectKVArr('#headers-list'),
    bodyType: document.getElementById('body-type').value,
    rawBody: document.getElementById('raw-body').value,
    formData: collectKVArr('#form-body'),
    formEncoded: collectKVArr('#form-encoded-body'),
    authType: document.getElementById('auth-type').value,
    authToken: document.getElementById('auth-token').value,
    authUsername: document.getElementById('auth-username').value,
    authPassword: document.getElementById('auth-password').value,
    authApiKeyName: document.getElementById('auth-apikey-name').value,
    authApiKeyValue: document.getElementById('auth-apikey-value').value,
  };
}

function mergeOldVariables(vars) {
  if (!vars || !vars.length) return;
  const globalVars = loadGlobalVars();
  let changed = false;
  vars.forEach(v => {
    if (v.enabled && v.key && !globalVars.some(g => g.key === v.key)) {
      globalVars.push(v);
      changed = true;
    }
  });
  if (changed) {
    localStorage.setItem(GLOBAL_VARS_KEY, JSON.stringify(globalVars));
    renderGlobalVars();
  }
}

function loadRequestToUI(req) {
  document.getElementById('method-select').value = req.method;
  document.getElementById('url-input').value = req.url || '';
  syncUrlPreview();

  mergeOldVariables(req.variables);

  document.querySelectorAll('#params-list .kv-row').forEach(r => r.remove());
  (req.params || []).forEach(p => addParamRow(p.key, p.value, p.enabled));
  if (!req.params || req.params.length === 0) addParamRow('', '', true);

  document.querySelectorAll('#headers-list .kv-row').forEach(r => r.remove());
  if (req.headers && req.headers.length) {
    req.headers.forEach(h => addHeaderRow(h.key, h.value, h.enabled));
  } else {
    addHeaderRow('Content-Type', 'application/json', true);
  }

  // Variables are global — do NOT overwrite them

  document.getElementById('body-type').value = req.bodyType || 'none';
  document.getElementById('raw-body').value = req.rawBody || '';
  toggleBodyType();

  if (req.bodyType === 'form-data') {
    document.querySelectorAll('#form-body .kv-row').forEach(r => r.remove());
    (req.formData || []).forEach(f => addKVRowTo('#form-body', f.key, f.value, f.enabled));
  } else if (req.bodyType === 'x-www-form-urlencoded') {
    const c = document.getElementById('form-body');
    c.innerHTML = '<div id="form-encoded-body"></div>';
    (req.formEncoded || []).forEach(f => addKVRowTo('#form-encoded-body', f.key, f.value, f.enabled));
  }

  // Restore auth
  document.getElementById('auth-type').value = req.authType || 'none';
  document.getElementById('auth-token').value = req.authToken || '';
  document.getElementById('auth-username').value = req.authUsername || '';
  document.getElementById('auth-password').value = req.authPassword || '';
  document.getElementById('auth-apikey-name').value = req.authApiKeyName || '';
  document.getElementById('auth-apikey-value').value = req.authApiKeyValue || '';
  onAuthChange();

  updateHighlight(document.getElementById('raw-body'), 'raw-body-bg');
  onMethodChange();
  saveState();
}

function showSaveModal() {
  const cols = loadCollections();
  const modal = document.getElementById('save-modal');
  const colSelect = document.getElementById('save-col-select');
  const nameInput = document.getElementById('save-req-name');

  const method = document.getElementById('method-select').value;
  const url = document.getElementById('url-input').value;
  const path = url ? '/' + url.split('/').pop().split('?')[0] : '';
  nameInput.value = (method + ' ' + path).trim();

  colSelect.innerHTML = cols.map(c => `<option value="${c.id}">${escHtml(c.name)}</option>`).join('');
  if (!cols.length) colSelect.innerHTML = '<option value="">-- no collections --</option>';

  modal.style.display = 'flex';
  setTimeout(() => nameInput.select(), 100);
}

function closeSaveModal() {
  document.getElementById('save-modal').style.display = 'none';
}

function createCollectionFromModal() {
  const name = prompt('New collection name:');
  if (!name || !name.trim()) return;
  const cols = loadCollections();
  const col = { id: uid(), name: name.trim(), requests: [] };
  cols.push(col);
  saveCollections(cols);
  const colSelect = document.getElementById('save-col-select');
  colSelect.innerHTML += `<option value="${col.id}">${escHtml(col.name)}</option>`;
  colSelect.value = col.id;
  if (!document.getElementById('col-sidebar').classList.contains('open')) toggleCollections();
}

function confirmSave() {
  const name = document.getElementById('save-req-name').value.trim();
  if (!name) { alert('Please enter a request name'); return; }
  const colId = document.getElementById('save-col-select').value;
  if (!colId) { alert('Please select a collection'); return; }
  const cols = loadCollections();
  const col = cols.find(c => c.id === colId);
  if (!col) { alert('Collection not found'); return; }
  const req = getCurrentRequest();
  const entry = { id: uid(), name, savedAt: Date.now(), request: req };
  const existing = col.requests.findIndex(r => r.name === name);
  if (existing >= 0) {
    if (!confirm(`"${name}" already exists in "${col.name}". Overwrite?`)) return;
    col.requests[existing] = entry;
  } else {
    col.requests.push(entry);
  }
  saveCollections(cols);
  closeSaveModal();
}

function addRequestToCollection(colId) {
  const name = prompt('Request name:');
  if (!name || !name.trim()) return;
  const cols = loadCollections();
  const col = cols.find(c => c.id === colId);
  if (!col) return;
  col.requests.push({ id: uid(), name: name.trim(), savedAt: Date.now(), request: getCurrentRequest() });
  saveCollections(cols);
}

function deleteRequest(colId, reqId) {
  if (!confirm('Delete this request?')) return;
  const cols = loadCollections();
  const col = cols.find(c => c.id === colId);
  if (!col) return;
  col.requests = col.requests.filter(r => r.id !== reqId);
  saveCollections(cols);
}

/* ========== Collections UI ========== */

function toggleCollections() {
  const sb = document.getElementById('col-sidebar');
  const btn = document.getElementById('col-toggle-btn');
  const isOpen = sb.classList.toggle('open');
  btn.classList.toggle('active', isOpen);
  localStorage.setItem(SIDEBAR_KEY, isOpen ? '1' : '0');
}

function updatePerbaruiButton() {
  const btn = document.getElementById('perbarui-btn');
  const method = document.getElementById('method-select').value;
  const url = document.getElementById('url-input').value;
  btn.disabled = !url || !loadCollections().some(c => c.requests.some(r => r.request.method === method && r.request.url === url));
}

function perbaruiRequest() {
  const method = document.getElementById('method-select').value;
  const url = document.getElementById('url-input').value;
  const cols = loadCollections();
  for (const col of cols) {
    const idx = col.requests.findIndex(r => r.request.method === method && r.request.url === url);
    if (idx >= 0) {
      col.requests[idx].request = getCurrentRequest();
      col.requests[idx].savedAt = Date.now();
      saveCollections(cols);
      return;
    }
  }
}

function renderCollections() {
  const cols = loadCollections();
  const container = document.getElementById('col-list');
  container.innerHTML = cols.map((col, ci) => `
    <div class="col-item" draggable="true"
      data-drag-type="collection" data-col-id="${col.id}" data-col-idx="${ci}"
      ondragstart="handleDragStart(event)" ondragend="handleDragEnd(event)"
      ondragover="handleDragOver(event)" ondrop="handleDrop(event)">
      <div class="col-item-header" onclick="toggleColReqs('${col.id}')">
        <span class="col-arrow open">&#9654;</span>
        <span class="col-name">${escHtml(col.name)}</span>
        <span class="col-count">(${col.requests.length})</span>
        <span class="col-actions">
          <button class="col-act-btn" onclick="event.stopPropagation(); addRequestToCollection('${col.id}')" title="Buat Request">&#43;</button>
          <button class="col-act-btn" onclick="event.stopPropagation(); renameCollection('${col.id}')" title="Rename">&#9998;</button>
          <button class="col-act-btn" onclick="event.stopPropagation(); deleteCollection('${col.id}')" title="Delete">&#128465;</button>
        </span>
      </div>
      <div class="col-reqs open" id="col-reqs-${col.id}">
        ${col.requests.map((r, ri) => `
          <div class="col-req" draggable="true"
            data-drag-type="request" data-col-id="${col.id}" data-req-id="${r.id}" data-req-idx="${ri}"
            ondragstart="handleDragStart(event)" ondragend="handleDragEnd(event)"
            onclick="loadRequestToUI(${JSON.stringify(r.request).replace(/"/g, '&quot;')})">
            <span class="req-method" style="color:${methodColor(r.request.method)}">${r.request.method}</span>
            <span class="req-name">${escHtml(r.name)}</span>
            <button class="req-del" onclick="event.stopPropagation(); deleteRequest('${col.id}','${r.id}')" title="Delete">&#10005;</button>
          </div>
        `).join('')}
        <div class="drop-zone" data-col-id="${col.id}" data-pos="end"
          ondragover="handleDragOver(event)" ondrop="handleDrop(event)"></div>
      </div>
    </div>
  `).join('');
  updatePerbaruiButton();
}

/* ========== Drag & Drop ========== */

function handleDragStart(e) {
  const el = e.target.closest('[data-drag-type]');
  if (!el) return;
  const data = {
    type: el.dataset.dragType, colId: el.dataset.colId, reqId: el.dataset.reqId || '',
    colIdx: parseInt(el.dataset.colIdx || '-1'), reqIdx: parseInt(el.dataset.reqIdx || '-1'),
  };
  e.dataTransfer.setData('text/plain', JSON.stringify(data));
  e.dataTransfer.effectAllowed = 'move';
  el.classList.add('dragging');
}

function handleDragEnd(e) {
  document.querySelectorAll('.dragging, .drag-over, .drag-over-request, .drop-zone-active').forEach(el => {
    el.classList.remove('dragging', 'drag-over', 'drag-over-request', 'drop-zone-active');
  });
}

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const raw = e.dataTransfer.getData('text/plain');
  if (!raw) return;
  const src = JSON.parse(raw);
  const target = e.target.closest('.col-req, .col-item, .drop-zone');
  if (!target) return;
  if (target.classList.contains('col-item')) {
    if (src.type === 'request') target.classList.add('drag-over-request');
    else if (src.type === 'collection') target.classList.add('drag-over');
  } else {
    target.classList.add('drag-over');
  }
}

function handleDrop(e) {
  e.preventDefault();
  document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
  const raw = e.dataTransfer.getData('text/plain');
  if (!raw) return;
  const src = JSON.parse(raw);
  const dropTarget = e.target.closest('.col-item, .col-req, .drop-zone');
  if (!dropTarget) return;
  if (dropTarget.classList.contains('col-item')) {
    if (src.type === 'collection') reorderCollection(src.colIdx, parseInt(dropTarget.dataset.colIdx));
    else if (src.type === 'request') moveRequest(src.colId, src.reqId, dropTarget.dataset.colId, -1);
    return;
  }
  if (dropTarget.classList.contains('drop-zone')) {
    if (src.type === 'request') moveRequest(src.colId, src.reqId, dropTarget.dataset.colId, -1);
    return;
  }
  if (dropTarget.classList.contains('col-req')) {
    if (src.type === 'request') moveRequest(src.colId, src.reqId, dropTarget.dataset.colId, parseInt(dropTarget.dataset.reqIdx));
    return;
  }
}

function reorderCollection(fromIdx, toIdx) {
  if (fromIdx === toIdx) return;
  const cols = loadCollections();
  const [moved] = cols.splice(fromIdx, 1);
  cols.splice(toIdx, 0, moved);
  saveCollections(cols);
}

function moveRequest(srcColId, reqId, destColId, destReqIdx) {
  const cols = loadCollections();
  const srcCol = cols.find(c => c.id === srcColId);
  const destCol = cols.find(c => c.id === destColId);
  if (!srcCol || !destCol) return;
  const reqIdx = srcCol.requests.findIndex(r => r.id === reqId);
  if (reqIdx === -1) return;
  const [moved] = srcCol.requests.splice(reqIdx, 1);
  if (destReqIdx < 0 || destReqIdx >= destCol.requests.length) {
    destCol.requests.push(moved);
  } else {
    destCol.requests.splice(destReqIdx, 0, moved);
  }
  saveCollections(cols);
}

function methodColor(m) {
  const c = { GET: '#4ec9b0', POST: '#cca700', PUT: '#0078d4', PATCH: '#c586c0', DELETE: '#f44747', HEAD: '#888', OPTIONS: '#888' };
  return c[m] || '#ccc';
}

function toggleColReqs(colId) {
  const el = document.getElementById('col-reqs-' + colId);
  const arrow = el.previousElementSibling.querySelector('.col-arrow');
  if (!el) return;
  const isOpen = el.classList.toggle('open');
  if (arrow) arrow.classList.toggle('open', isOpen);
}

/* ========== Init ========== */

function init() {
  importAllCollectionVars();
  renderGlobalVars();
  restoreState();
  renderHistory();
  renderCollections();
  setupHighlighting();
  setupEventListeners();
  setupAutoSave();
  restoreSidebar();
  updatePerbaruiButton();
}

function importAllCollectionVars() {
  const cols = loadCollections();
  const globalVars = loadGlobalVars();
  let changed = false;
  cols.forEach(col => {
    col.requests.forEach(req => {
      if (req.request && req.request.variables) {
        req.request.variables.forEach(v => {
          if (v.enabled && v.key && !globalVars.some(g => g.key === v.key)) {
            globalVars.push({ key: v.key, value: v.value, enabled: true });
            changed = true;
          }
        });
      }
    });
  });
  if (changed) {
    localStorage.setItem(GLOBAL_VARS_KEY, JSON.stringify(globalVars));
  }
}

function restoreSidebar() {
  if (localStorage.getItem(SIDEBAR_KEY) === '1') {
    document.getElementById('col-sidebar').classList.add('open');
    document.getElementById('col-toggle-btn').classList.add('active');
  }
}

function restoreState() {
  const s = loadState();
  document.getElementById('method-select').value = s.method;
  document.getElementById('url-input').value = s.url;
  syncUrlPreview();
  document.getElementById('body-type').value = s.bodyType;
  document.getElementById('raw-body').value = s.rawBody || '';
  updateHighlight(document.getElementById('raw-body'), 'raw-body-bg');

  s.params.forEach(p => addParamRow(p.key, p.value, p.enabled));
  if (s.params.length === 0) addParamRow('', '', true);

  if (s.headers.length === 0) {
    addHeaderRow('Content-Type', 'application/json', true);
  } else {
    s.headers.forEach(h => addHeaderRow(h.key, h.value, h.enabled));
  }

  if (s.bodyType === 'form-data') {
    toggleBodyType();
    s.formData.forEach(f => addKVRowTo('#form-body', f.key, f.value, f.enabled));
    if (s.formData.length === 0) addKVRowTo('#form-body', '', '', true);
  } else if (s.bodyType === 'x-www-form-urlencoded') {
    toggleBodyType();
    const c = document.getElementById('form-body');
    c.innerHTML = '<div id="form-encoded-body"></div>';
    s.formEncoded.forEach(f => addKVRowTo('#form-encoded-body', f.key, f.value, f.enabled));
    if (s.formEncoded.length === 0) addKVRowTo('#form-encoded-body', '', '', true);
  }

  // Restore auth
  document.getElementById('auth-type').value = s.authType || 'none';
  document.getElementById('auth-token').value = s.authToken || '';
  document.getElementById('auth-username').value = s.authUsername || '';
  document.getElementById('auth-password').value = s.authPassword || '';
  document.getElementById('auth-apikey-name').value = s.authApiKeyName || '';
  document.getElementById('auth-apikey-value').value = s.authApiKeyValue || '';

  if (s.sections) {
    Object.entries(s.sections).forEach(([id, visible]) => {
      const el = document.getElementById(id);
      if (el) {
        el.style.display = visible ? 'block' : 'none';
        const arrow = el.previousElementSibling?.querySelector('span');
        if (arrow) arrow.textContent = visible ? '\u25BC' : '\u25B6';
      }
    });
  }

  onMethodChange();
  onAuthChange();
}

function highlightVarPatterns(text) {
  if (!text) return '';
  return escHtml(text).replace(/\{\{(\w+)\}\}/g, '<span class="var-hl">{{$1}}</span>');
}

function updateHighlight(inputEl, bgId) {
  const bg = document.getElementById(bgId);
  if (!bg) return;
  const val = inputEl.value || inputEl.textContent || '';
  bg.innerHTML = highlightVarPatterns(val) + (inputEl.tagName === 'TEXTAREA' ? '\n' : '');
}

function setupHighlighting() {
  const bodyTA = document.getElementById('raw-body');
  function syncBodyHL() {
    updateHighlight(bodyTA, 'raw-body-bg');
    const bg = document.getElementById('raw-body-bg');
    if (bg) bg.scrollTop = bodyTA.scrollTop;
  }
  bodyTA.addEventListener('input', syncBodyHL);
  bodyTA.addEventListener('scroll', () => {
    const bg = document.getElementById('raw-body-bg');
    if (bg) bg.scrollTop = bodyTA.scrollTop;
  });
  syncBodyHL();
}

function setupEventListeners() {
  document.getElementById('send-btn').addEventListener('click', sendRequest);
  document.getElementById('url-input').addEventListener('keydown', e => { if (e.key === 'Enter') sendRequest(); });
  document.getElementById('url-input').addEventListener('input', syncUrlPreview);
  document.getElementById('body-type').addEventListener('change', () => { toggleBodyType(); saveState(); });
  document.getElementById('method-select').addEventListener('change', () => { onMethodChange(); saveState(); });
  document.getElementById('save-btn').addEventListener('click', showSaveModal);
}

function closeRequest() {
  document.getElementById('method-select').value = 'GET';
  document.getElementById('url-input').value = '';
  document.getElementById('raw-body').value = '';
  document.getElementById('body-type').value = 'none';
  document.getElementById('auth-type').value = 'none';
  document.getElementById('auth-token').value = '';
  document.getElementById('auth-username').value = '';
  document.getElementById('auth-password').value = '';
  document.getElementById('auth-apikey-name').value = '';
  document.getElementById('auth-apikey-value').value = '';
  document.querySelectorAll('#params-list .kv-row').forEach(r => r.remove());
  document.querySelectorAll('#headers-list .kv-row').forEach(r => r.remove());
  document.querySelectorAll('#form-body .kv-row').forEach(r => r.remove());
  document.querySelectorAll('#form-encoded-body .kv-row').forEach(r => r.remove());
  addParamRow('', '', false);
  addHeaderRow('Content-Type', 'application/json', false);
  toggleBodyType();
  onAuthChange();
  syncUrlPreview();
  updatePerbaruiButton();
  saveState();
}

function syncUrlPreview() {
  const preview = document.getElementById('url-preview');
  const val = document.getElementById('url-input').value;
  preview.innerHTML = val ? highlightVarPatterns(val) : '';
}

function setupAutoSave() {
  ['input', 'change'].forEach(ev => {
    document.addEventListener(ev, e => {
      if (e.target.closest('#request-panel') || e.target.closest('#history-bar')) saveState();
    });
  });
}

function onMethodChange() {
  const method = document.getElementById('method-select').value;
  const bodyArea = document.getElementById('body-area');
  bodyArea.style.display = ['GET', 'HEAD', 'DELETE', 'OPTIONS'].includes(method) ? 'none' : 'block';
}

function toggleSection(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const header = el.previousElementSibling;
  const arrow = header?.querySelector('span');
  const isHidden = el.style.display === 'none';
  el.style.display = isHidden ? 'block' : 'none';
  if (arrow) arrow.textContent = isHidden ? '\u25BC' : '\u25B6';
  saveState();
}

function addParamRow(key, value, enabled = true) { addKVRowTo('#params-list', key, value, enabled); }
function addHeaderRow(key, value, enabled = true) { addKVRowTo('#headers-list', key, value, enabled); }
function addVariableRow(key, value, enabled = true) { addKVRowTo('#variables-list', key, value, enabled); }

function addKVRowTo(selector, key, value, enabled = true) {
  const container = document.querySelector(selector);
  if (!container) return;
  container.appendChild(createKVRow(key, value, enabled));
}

function createKVRow(key, value, enabled) {
  const div = document.createElement('div');
  div.className = 'kv-row';
  div.innerHTML = `
    <input type="checkbox" class="kv-checkbox" ${enabled !== false ? 'checked' : ''}>
    <input type="text" class="kv-key" value="${escHtml(key || '')}" placeholder="Key">
    <input type="text" class="kv-value" value="${escHtml(value || '')}" placeholder="Value">
    <button class="remove-btn" onclick="this.parentElement.remove(); saveState()">&times;</button>
  `;
  return div;
}

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function toggleBodyType() {
  const type = document.getElementById('body-type').value;
  const raw = document.getElementById('raw-body');
  const form = document.getElementById('form-body');
  raw.style.display = 'none';
  form.style.display = 'none';
  raw.disabled = true;
  const s = loadState();
  if (type === 'json') {
    raw.style.display = 'block';
    raw.disabled = false;
    updateHighlight(document.getElementById('raw-body'), 'raw-body-bg');
  } else if (type === 'form-data') {
    form.style.display = 'block';
    form.innerHTML = '';
    const items = s.formData.length ? s.formData : [{ key: '', value: '', enabled: true }];
    items.forEach(f => addKVRowTo('#form-body', f.key, f.value, f.enabled));
  } else if (type === 'x-www-form-urlencoded') {
    form.style.display = 'block';
    form.innerHTML = '<div id="form-encoded-body"></div>';
    const items = s.formEncoded.length ? s.formEncoded : [{ key: '', value: '', enabled: true }];
    items.forEach(f => addKVRowTo('#form-encoded-body', f.key, f.value, f.enabled));
  }
}

function collectKV(selector) {
  const rows = document.querySelectorAll(selector + ' .kv-row');
  const result = {};
  rows.forEach(row => {
    const cb = row.querySelector('.kv-checkbox');
    const key = row.querySelector('.kv-key').value.trim();
    const value = row.querySelector('.kv-value').value;
    if (key && cb.checked && !row.classList.contains('auth-header-row')) result[key] = value;
  });
  return result;
}

function collectKVArr(selector) {
  const rows = document.querySelectorAll(selector + ' .kv-row');
  const result = [];
  rows.forEach(row => {
    const cb = row.querySelector('.kv-checkbox');
    const key = row.querySelector('.kv-key').value.trim();
    const value = row.querySelector('.kv-value').value;
    if (!row.classList.contains('auth-header-row')) {
      result.push({ key: key || '', value: value || '', enabled: cb ? cb.checked : true });
    }
  });
  return result;
}

function substituteVars(text) {
  if (!text) return text;
  const vars = loadGlobalVars();
  let result = text;
  vars.forEach(v => {
    if (v.enabled && v.key) {
      const re = new RegExp(escapeRegex('{{' + v.key + '}}'), 'g');
      result = result.replace(re, v.value);
    }
  });
  return result;
}

function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

async function sendRequest() {
  const btn = document.getElementById('send-btn');
  const spinner = document.getElementById('loading-spinner');
  btn.disabled = true;
  spinner.style.display = 'block';

  const method = document.getElementById('method-select').value;
  let url = document.getElementById('url-input').value.trim();
  if (!url) { alert('Please enter a URL'); btn.disabled = false; spinner.style.display = 'none'; return; }
  url = substituteVars(url);

  const rawParams = collectKV('#params-list');
  const params = {};
  Object.entries(rawParams).forEach(([k, v]) => { params[substituteVars(k)] = substituteVars(String(v)); });

  const rawHeaders = collectKV('#headers-list');
  const headers = {};
  Object.entries(rawHeaders).forEach(([k, v]) => { headers[substituteVars(k)] = substituteVars(String(v)); });

  // Add auth header
  const authHeader = getAuthHeader();
  if (authHeader) {
    headers[substituteVars(authHeader.key)] = substituteVars(authHeader.value);
  }

  const bodyType = document.getElementById('body-type').value;
  let body = '';
  if (bodyType === 'json') {
    body = substituteVars(document.getElementById('raw-body').value);
    try { JSON.parse(body); } catch { body = ''; }
  } else if (bodyType === 'form-data') {
    const fd = collectKVArr('#form-body');
    body = fd.filter(f => f.enabled && f.key).map(p =>
      encodeURIComponent(substituteVars(p.key)) + '=' + encodeURIComponent(substituteVars(p.value))
    ).join('&');
  } else if (bodyType === 'x-www-form-urlencoded') {
    const fe = collectKVArr('#form-encoded-body');
    body = fe.filter(f => f.enabled && f.key).map(p =>
      encodeURIComponent(substituteVars(p.key)) + '=' + encodeURIComponent(substituteVars(p.value))
    ).join('&');
  }

  // Auto-set Content-Type for form bodies
  if (bodyType === 'form-data' || bodyType === 'x-www-form-urlencoded') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  saveToHistory({ method, url, headers, body, bodyType, params });
  lastSentRequest = { method, url, headers, body, bodyType, params };

  try {
    const proxyRes = await fetch('/proxy', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method, url, headers, body, params }),
    });
    displayResponse(await proxyRes.json());
  } catch (err) {
    displayResponse({ status: 0, statusText: 'Request Failed', headers: [], data: err.message, elapsed: 0 });
  } finally {
    btn.disabled = false;
    spinner.style.display = 'none';
  }
}

function displayResponse(res) {
  const statusEl = document.getElementById('response-status');
  const timeEl = document.getElementById('response-time');
  const sizeEl = document.getElementById('response-size');
  const bodyEl = document.getElementById('response-body');
  const headersEl = document.getElementById('response-headers');

  statusEl.textContent = `Status: ${res.status} ${res.statusText}`;
  statusEl.className = '';
  if (res.status === 0) statusEl.className = 'status-error';
  else if (res.status >= 200 && res.status < 300) statusEl.className = 'status-2xx';
  else if (res.status >= 300 && res.status < 400) statusEl.className = 'status-3xx';
  else if (res.status >= 400 && res.status < 500) statusEl.className = 'status-4xx';
  else if (res.status >= 500) statusEl.className = 'status-5xx';

  timeEl.textContent = `Time: ${res.elapsed}ms`;
  sizeEl.textContent = `Size: ${res.data ? res.data.length : 0} bytes`;

  try {
    const parsed = JSON.parse(res.data);
    bodyEl.textContent = JSON.stringify(parsed, null, 2);
  } catch {
    bodyEl.textContent = res.data || '(empty response)';
  }
  headersEl.textContent = res.headers.map(h => `${h.key}: ${h.value}`).join('\n') || '(no headers)';

  // Request log
  const reqLog = document.getElementById('request-log');
  if (lastSentRequest) {
    const r = lastSentRequest;
    const hdrStr = Object.entries(r.headers).map(([k, v]) => `${k}: ${v}`).join('\n');
    reqLog.textContent = `${r.method} ${r.url}\n\n--- Headers ---\n${hdrStr || '(none)'}\n\n--- Body ---\n${r.body || '(empty)'}`;
  } else {
    reqLog.textContent = '-';
  }

  switchTab('body-tab');
}

function switchTab(tabId) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelector(`[data-tab="${tabId}"]`)?.classList.add('active');
  document.getElementById(tabId)?.classList.add('active');
}

function copyResponse() {
  const text = document.getElementById('response-body').textContent;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.getElementById('copy-response-btn');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  });
}

function saveToHistory(entry) {
  const s = getState();
  s.history = s.history.filter(h => h.url !== entry.url || h.method !== entry.method);
  s.history.unshift(entry);
  if (s.history.length > 20) s.history = s.history.slice(0, 20);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  renderHistory();
}

function renderHistory() {
  const s = getState();
  document.getElementById('history-list').innerHTML = s.history.map(h =>
    `<div class="history-item" onclick="loadHistory('${escHtml(h.method)}','${escHtml(h.url)}')">
      <span class="hist-method">${h.method}</span>
      <span class="hist-url">${escHtml(h.url)}</span>
    </div>`
  ).join('');
}

function loadHistory(method, url) {
  document.getElementById('method-select').value = method;
  document.getElementById('url-input').value = url;
  syncUrlPreview();
  saveState();
}

function clearHistory() {
  const s = getState();
  s.history = [];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  renderHistory();
}

function exportData() {
  const data = {
    exportedAt: new Date().toISOString(),
    version: 2,
    state: loadState(),
    collections: loadCollections(),
    globalVars: loadGlobalVars(),
    sidebar: localStorage.getItem(SIDEBAR_KEY) || '0',
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ilta_api_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.state && !data.collections) { alert('Invalid backup file'); return; }
      if (data.state) localStorage.setItem(STORAGE_KEY, JSON.stringify(data.state));
      if (data.collections) localStorage.setItem(COLL_KEY, JSON.stringify(data.collections));
      if (data.globalVars) localStorage.setItem(GLOBAL_VARS_KEY, JSON.stringify(data.globalVars));
      if (data.sidebar) localStorage.setItem(SIDEBAR_KEY, data.sidebar);
      alert('Import successful! Reloading...');
      location.reload();
    } catch { alert('Failed to import: invalid file'); }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function copyHTML() {
  const html = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
  navigator.clipboard.writeText(html).then(() => {
    const btn = document.getElementById('copy-html-btn');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy HTML'; }, 2000);
  });
}

function generateHTML() {
  const method = document.getElementById('method-select').value;
  const url = document.getElementById('url-input').value;
  const params = collectKVArr('#params-list');
  const headers = collectKVArr('#headers-list');
  const variables = loadGlobalVars();
  const bodyType = document.getElementById('body-type').value;
  const rawBody = document.getElementById('raw-body').value;
  const formData = collectKVArr('#form-body');
  const formEncoded = collectKVArr('#form-encoded-body');

  const escAttr = s => String(s).replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '&#10;');
  function genKVTable(kvs, label) {
    if (!kvs.length || kvs.every(k => !k.key && !k.value)) return '';
    return `<h3>${label}</h3><table><thead><tr><th></th><th>Key</th><th>Value</th></tr></thead><tbody>${kvs.map(k => `<tr><td>${k.enabled ? '&#10003;' : ''}</td><td>${escAttr(k.key)}</td><td>${escAttr(k.value)}</td></tr>`).join('')}</tbody></table>`;
  }

  let bodyHtml = '';
  if (bodyType === 'json' && rawBody) bodyHtml = `<h3>Body (raw JSON)</h3><pre>${escAttr(rawBody)}</pre>`;
  else if (bodyType === 'form-data') {
    const active = formData.filter(f => f.enabled && f.key);
    if (active.length) bodyHtml = genKVTable(active, 'Body (form-data)');
  } else if (bodyType === 'x-www-form-urlencoded') {
    const active = formEncoded.filter(f => f.enabled && f.key);
    if (active.length) bodyHtml = genKVTable(active, 'Body (x-www-form-urlencoded)');
  }

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>API Request - ${escAttr(method)} ${escAttr(url)}</title>
<style>
body{font-family:'Segoe UI',system-ui,sans-serif;background:#1e1e1e;color:#ccc;padding:20px}
h1{font-size:16px;margin-bottom:12px}
h2{font-size:14px;margin:16px 0 8px;border-bottom:1px solid #333;padding-bottom:4px}
h3{font-size:12px;margin:10px 0 4px;color:#999}
table{width:100%;border-collapse:collapse;margin:4px 0;font-size:12px}
th,td{text-align:left;padding:4px 8px;border:1px solid #333}
th{background:#252526;color:#999;font-weight:600}
td{font-family:Consolas,monospace}
pre{background:#252526;padding:10px;border-radius:4px;overflow-x:auto;font-family:Consolas,monospace;font-size:12px}
.url{background:#252526;padding:8px 12px;border-radius:4px;font-family:Consolas,monospace;font-size:13px;margin:8px 0}
.badge{display:inline-block;padding:2px 8px;border-radius:3px;font-weight:700;font-size:12px}
.badge-GET{background:#1b3a2b;color:#4ec9b0}
.badge-POST{background:#3a3520;color:#cca700}
.badge-PUT{background:#1b2a3a;color:#0078d4}
.badge-PATCH{background:#2a1b3a;color:#c586c0}
.badge-DELETE{background:#3a1b1b;color:#f44747}
</style></head>
<body>
<h1><span class="badge badge-${escAttr(method)}">${escAttr(method)}</span> API Request</h1>
<div class="url">${escAttr(url)}</div>
${variables.length && variables.some(v => v.key) ? genKVTable(variables.filter(v => v.enabled && v.key), 'Variables') : ''}
${genKVTable(params.filter(p => p.enabled && p.key), 'Query Params')}
${genKVTable(headers.filter(h => h.enabled && h.key), 'Headers')}
${bodyHtml}
</body></html>`;
}

document.addEventListener('DOMContentLoaded', init);
