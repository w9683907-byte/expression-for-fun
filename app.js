/* Expression for fun - core logic */

const STORAGE_KEY = 'bap_v1';

const BAP_COLORS = ['#405a8c', '#36766a', '#8a6635', '#6b4a80', '#a04a4a', '#3f6f9d', '#2f6a60', '#172630'];

const MEDIA_TYPES = ['外刊', '播客', '纪录片'];

const MEDIA_STYLES = {
  '外刊': ['#eef1f5', '#4a5d70'],
  '播客': ['#eee8f5', '#6b4a80'],
  '纪录片': ['#e5f1ed', '#2f7d72']
};

const TOPIC_STYLES = {
  '社会': ['#e8eef1', '#4a6270'],
  '科技': ['#e8ecf6', '#495b8c'],
  '环境': ['#e2f0ea', '#347060'],
  '教育': ['#e8eef7', '#41648d'],
  '商业': ['#f3eadb', '#8a6635'],
  '文化': ['#efe7f4', '#6b4a80'],
  '心理': ['#f2e9e5', '#9a5944'],
  '健康': ['#e5f1ed', '#347d6e']
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

let state = loadState();
let ui = {
  view: 'library',
  materialTopic: '全部',
  materialMedia: '全部',
  materialSort: 'new',
  practiceTopic: '全部',
  reviewTopic: '全部',
  depositedTopic: '全部',
  search: '',
  practiceIndex: 0,
  practiceShuffled: false,
  practiceOrder: [],
  showAnswer: false,
  showCheck: false,
  showHint: false,
  detailEditMode: false,
  detailDraft: null,
  reviewHighlightMode: 'smart',
  reviewBrush: null
};
let toastTimer = null;
let draftTimer = null;

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function newId(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function safeColor(color) {
  return /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#405a8c';
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(value) {
  return escapeHtml(value);
}

function topicStyle(topic) {
  const pair = TOPIC_STYLES[topic] || ['#edf0f2', '#52636e'];
  return `--pill-bg:${pair[0]};--pill-color:${pair[1]};`;
}

function mediaStyle(type) {
  const pair = MEDIA_STYLES[type] || MEDIA_STYLES['外刊'];
  return `--pill-bg:${pair[0]};--pill-color:${pair[1]};`;
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

function normalizeHighlights(value) {
  const result = { mine: [], polished: [] };
  ['mine', 'polished'].forEach(side => {
    if (!value || !Array.isArray(value[side])) return;
    result[side] = value[side].map(item => ({
      start: Math.max(0, Number(item.start) || 0),
      end: Math.max(0, Number(item.end) || 0),
      text: String(item.text || ''),
      color: ['coral', 'teal', 'gold'].includes(item.color) ? item.color : 'gold'
    })).filter(item => item.end > item.start);
  });
  return result;
}

function normalizeExpression(entry, materialId, kind, index, legacyMap) {
  const id = entry.id || newId('e');
  legacyMap[`d_${materialId}_${kind}_${index}`] = `d_${materialId}_${kind}_${id}`;
  return {
    id,
    en: String(entry.en || ''),
    zh: String(entry.zh || ''),
    note: String(entry.note || '')
  };
}

function inferMediaType(source, title) {
  const text = `${source || ''} ${title || ''}`.toLowerCase();
  if (/documentar|纪录片|bbc.?documentary|netflix/.test(text)) return '纪录片';
  if (/podcast|播客|npr|audio culture|spotify|apple podcasts?/.test(text)) return '播客';
  return '外刊';
}

function normalizeMediaType(value, source, title) {
  if (value === '文章') {
    const inferred = inferMediaType(source, title);
    return inferred === '外刊' ? '外刊' : inferred;
  }
  return MEDIA_TYPES.includes(value) ? value : inferMediaType(source, title);
}

function normalizeMaterial(item, legacyMap) {
  const materialId = item.id || newId('m');
  const normalizeList = (list, kind) => Array.isArray(list)
    ? list.map((entry, index) => normalizeExpression(entry || {}, materialId, kind, index, legacyMap))
    : [];
  return {
    id: materialId,
    title: item.title || '未命名素材',
    source: item.source || '',
    topic: item.topic || '社会',
    mediaType: normalizeMediaType(item.mediaType, item.source, item.title),
    completed: Boolean(item.completed),
    accent: safeColor(item.accent),
    cover: item.cover || '',
    summary: item.summary || '',
    phrases: normalizeList(item.phrases, 'phrase'),
    sentences: normalizeList(item.sentences, 'sentence'),
    created: item.created || new Date().toISOString()
  };
}

function normalizeState(raw) {
  const base = deepClone(BAP_SEED_DATA);
  const legacyMap = {};
  const sourceMaterials = raw && Array.isArray(raw.materials) ? raw.materials : base.materials;
  base.materials = sourceMaterials.map(item => normalizeMaterial(item || {}, legacyMap));
  base.practiceProgress = {};
  if (!raw || typeof raw !== 'object') return base;

  if (Array.isArray(raw.practices)) {
    const legacySeedIds = ['p-rest', 'p-parks', 'p-busyness', 'p-listening', 'p-attention', 'p-ai-classroom'];
    const materialFingerprints = new Set();
    base.materials.forEach(material => {
      [...material.phrases, ...material.sentences].forEach(entry => {
        const key = expressionFingerprint(entry.en);
        if (key) materialFingerprints.add(key);
      });
    });
    base.practices = raw.practices
      .filter(item => {
        if (!legacySeedIds.includes(item.id)) return true;
        return !materialFingerprints.has(expressionFingerprint(item.en));
      })
      .map(item => ({
        id: item.id || newId('p'),
        topic: item.topic || '社会',
        zh: item.zh || '',
        en: item.en || '',
        keywords: Array.isArray(item.keywords) ? item.keywords : [],
        hint: item.hint || '',
        note: item.note || '',
        draft: item.draft || '',
        mastered: Boolean(item.mastered),
        rating: item.rating || '',
        created: item.created || new Date().toISOString()
      }));
  }

  if (raw.practiceProgress && typeof raw.practiceProgress === 'object' && !Array.isArray(raw.practiceProgress)) {
    Object.keys(raw.practiceProgress).forEach(key => {
      const value = raw.practiceProgress[key] || {};
      const migratedKey = legacyMap[key] || key;
      base.practiceProgress[migratedKey] = {
        draft: typeof value.draft === 'string' ? value.draft : '',
        mastered: Boolean(value.mastered),
        rating: typeof value.rating === 'string' ? value.rating : ''
      };
    });
  }

  if (Array.isArray(raw.reviews)) {
    base.reviews = raw.reviews.map(item => ({
      id: item.id || newId('r'),
      topic: item.topic || '社会',
      mine: item.mine || '',
      polished: item.polished || '',
      note: item.note || '',
      highlights: normalizeHighlights(item.highlights),
      created: item.created || new Date().toISOString()
    }));
  }

  return base;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeState(JSON.parse(raw));
  } catch (error) {
    console.warn('读取本地数据失败，使用示例数据。', error);
  }
  return normalizeState(null);
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error('保存失败', error);
    toast('本地空间不足，建议缩小封面图片');
  }
}

function showToast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2200);
}

function shuffle(array) {
  const result = array.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/* Navigation and shared render */

function setView(view) {
  ui.view = view;
  $$('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  $$('.view').forEach(section => section.classList.toggle('active', section.id === `view-${view}`));
  if (view === 'practice') renderPractice();
  if (view === 'review') renderReview();
  if (view === 'deposited') renderDeposited();
}

function renderCounts() {
  $('#navMaterialCount').textContent = state.materials.length;
  $('#navPracticeCount').textContent = allPracticeItems().length;
  $('#navReviewCount').textContent = state.reviews.length;
  $('#navDepositedCount').textContent = masteredPractices().length;
  $('#pressCount').textContent = state.materials.filter(item => item.mediaType === '外刊' && item.completed).length;
  $('#podcastCount').textContent = state.materials.filter(item => item.mediaType === '播客' && item.completed).length;
  $('#documentaryCount').textContent = state.materials.filter(item => item.mediaType === '纪录片' && item.completed).length;
  $('#phraseCount').textContent = state.materials.reduce((sum, item) => sum + item.phrases.length, 0);
  $('#sentenceCount').textContent = state.materials.reduce((sum, item) => sum + item.sentences.length, 0);
}

function renderTopicSelects() {
  const options = BAP_TOPICS.map(topic => `<option value="${escapeAttr(topic)}">${escapeHtml(topic)}</option>`).join('');
  $('#matTopic').innerHTML = options;
  $('#practiceFormTopic').innerHTML = options;
  $('#reviewFormTopic').innerHTML = options;
  const mediaOptions = MEDIA_TYPES.map(type => `<option value="${escapeAttr(type)}">${escapeHtml(type)}</option>`).join('');
  $('#matMediaType').innerHTML = mediaOptions;
  const docTopic = $('#docTopic');
  if (docTopic) docTopic.innerHTML = options;
  const docMedia = $('#docMediaType');
  if (docMedia) docMedia.innerHTML = mediaOptions;
}

function renderFilterChips(container, topics, current, key) {
  const all = ['全部'].concat(topics);
  container.innerHTML = all.map(topic => `
    <button class="filter-chip ${topic === current ? 'active' : ''}" data-topic="${escapeAttr(topic)}">${escapeHtml(topic)}</button>
  `).join('');
  container.dataset.filterKey = key;
}

function renderAll() {
  renderCounts();
  renderTopicSelects();
  renderMaterialFilters();
  renderPracticeFilters();
  renderReviewFilters();
  renderDepositedFilters();
  renderLibrary();
  renderPractice();
  renderReview();
  renderDeposited();
}

/* Material library */

function renderMaterialFilters() {
  const counts = {};
  state.materials.forEach(item => {
    counts[item.mediaType] = (counts[item.mediaType] || 0) + 1;
  });
  $('#materialMediaFilters').innerHTML = ['全部', ...MEDIA_TYPES].map(type => `
    <button class="filter-chip media-chip ${ui.materialMedia === type ? 'active' : ''}" data-media="${escapeAttr(type)}">
      ${escapeHtml(type)} <b>${type === '全部' ? state.materials.length : (counts[type] || 0)}</b>
    </button>
  `).join('');
  renderFilterChips($('#materialTopicFilters'), BAP_TOPICS, ui.materialTopic, 'material');
}

function materialMatches(material) {
  if (ui.materialMedia !== '全部' && material.mediaType !== ui.materialMedia) return false;
  if (ui.materialTopic !== '全部' && material.topic !== ui.materialTopic) return false;
  if (!ui.search) return true;
  const text = [
    material.title, material.source, material.summary, material.topic,
    ...material.phrases.flatMap(p => [p.en, p.zh, p.note]),
    ...material.sentences.flatMap(s => [s.en, s.zh, s.note])
  ].join(' ').toLowerCase();
  return text.includes(ui.search);
}

function filteredMaterials() {
  const list = state.materials.filter(materialMatches);
  if (ui.materialSort === 'old') return list.sort((a, b) => new Date(a.created) - new Date(b.created));
  if (ui.materialSort === 'title') return list.sort((a, b) => a.title.localeCompare(b.title));
  if (ui.materialSort === 'phrases') {
    return list.sort((a, b) => (b.phrases.length + b.sentences.length) - (a.phrases.length + a.sentences.length));
  }
  return list.sort((a, b) => new Date(b.created) - new Date(a.created));
}

function renderLibrary() {
  const list = filteredMaterials();
  const grid = $('#materialGrid');
  if (!list.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <div>
          <h3>没有找到素材卡</h3>
          <p>换个话题或关键词，或者新建一张属于你的卡片。</p>
        </div>
      </div>`;
    return;
  }
  grid.innerHTML = list.map(material => {
    const cover = material.cover
      ? `<img src="${escapeAttr(material.cover)}" alt="">`
      : '<div class="cover-art"></div>';
    return `
      <article class="material-card" data-material-id="${escapeAttr(material.id)}" style="--card-accent:${safeColor(material.accent)}">
        <div class="card-cover">
          ${cover}
          <span class="cover-word">${escapeHtml(material.topic)} / Field Note</span>
          <span class="cover-badges">
            <span class="cover-type" style="${mediaStyle(material.mediaType)}">${escapeHtml(material.mediaType || '外刊')}</span>
            ${material.completed ? '<span class="cover-done">✓ 已学完</span>' : ''}
          </span>
          <div class="card-actions">
            <button type="button" data-action="edit" title="编辑">修</button>
            <button type="button" data-action="delete" title="删除">删</button>
          </div>
        </div>
        <div class="card-body">
          <div class="card-meta">
            <span class="topic-pill" style="${topicStyle(material.topic)}">${escapeHtml(material.topic)}</span>
            <span class="card-source">${escapeHtml(material.source || '未注明来源')}</span>
          </div>
          <h3>${escapeHtml(material.title)}</h3>
          <p class="card-summary">${escapeHtml(material.summary || '还没有一句话概括。')}</p>
          <div class="card-foot">
            <span><strong>${material.phrases.length}</strong> 组表达 · <strong>${material.sentences.length}</strong> 句佳句</span>
            <span>打开卡片 →</span>
          </div>
        </div>
      </article>`;
  }).join('');
}

function detailReadRow(kind, item, index) {
  void kind; void index;
  return `
    <div class="detail-item">
      <p class="detail-en">${escapeHtml(item.en)}</p>
      <p class="detail-zh">${escapeHtml(item.zh)}</p>
      ${item.note ? `<span class="detail-note">${escapeHtml(item.note)}</span>` : ''}
    </div>`;
}

function detailEditRow(kind, item, index) {
  const isPhrase = kind === 'phrase';
  const englishControl = isPhrase
    ? `<input data-detail-kind="phrase" data-index="${index}" data-detail-field="en" value="${escapeAttr(item.en)}" placeholder="英文表达 / 搭配">`
    : `<textarea rows="2" data-detail-kind="sentence" data-index="${index}" data-detail-field="en" placeholder="英文佳句">${escapeHtml(item.en)}</textarea>`;
  return `
    <div class="detail-edit-item" data-entry-id="${escapeAttr(item.id || '')}">
      <div class="detail-edit-fields">
        ${englishControl}
        <input data-detail-kind="${kind}" data-index="${index}" data-detail-field="zh" value="${escapeAttr(item.zh)}" placeholder="${isPhrase ? '中文含义' : '中文意思'}">
        <input data-detail-kind="${kind}" data-index="${index}" data-detail-field="note" value="${escapeAttr(item.note)}" placeholder="用法提示（可选）">
      </div>
      <div class="detail-mini-actions">
        <button type="button" data-detail-action="remove-${kind}" data-index="${index}">删除这条</button>
      </div>
    </div>`;
}

function renderDetail() {
  const material = ui.detailDraft;
  if (!material) return;
  const cover = material.cover
    ? `<img src="${escapeAttr(material.cover)}" alt="">`
    : '<div class="cover-art"></div>';

  const phraseHtml = ui.detailEditMode
    ? (material.phrases.length
        ? material.phrases.map((item, index) => detailEditRow('phrase', item, index)).join('')
        : '<p class="detail-empty-inline">还没有短语表达，点击下方按钮添加。</p>')
      + '<button type="button" class="detail-add-btn" data-detail-action="add-phrase">＋ 添加短语 / 表达</button>'
    : (material.phrases.length
        ? material.phrases.map((item, index) => detailReadRow('phrase', item, index)).join('')
        : '<p class="detail-zh">这张卡片还没有短语表达。</p>');

  const sentenceHtml = ui.detailEditMode
    ? (material.sentences.length
        ? material.sentences.map((item, index) => detailEditRow('sentence', item, index)).join('')
        : '<p class="detail-empty-inline">还没有作文佳句，点击下方按钮添加。</p>')
      + '<button type="button" class="detail-add-btn" data-detail-action="add-sentence">＋ 添加作文佳句</button>'
    : (material.sentences.length
        ? material.sentences.map((item, index) => detailReadRow('sentence', item, index)).join('')
        : '<p class="detail-zh">这张卡片还没有佳句。</p>');

  const toolbarHtml = ui.detailEditMode
    ? ''
    : `<div class="detail-toolbar">
        <span class="detail-media-pill" style="${mediaStyle(material.mediaType)}">${escapeHtml(material.mediaType || '外刊')}</span>
        <button type="button" class="outline-btn ${material.completed ? 'is-done' : ''}" data-detail-action="toggle-complete">${material.completed ? '✓ 已完成学习 · 点击取消' : '标记为已完成学习'}</button>
        <button type="button" class="outline-btn" data-detail-action="edit-detail">编辑卡片内容</button>
      </div>`;
  const actionsHtml = ui.detailEditMode
    ? `<div class="detail-edit-actions">
        <button type="button" class="outline-btn" data-detail-action="cancel-detail">取消</button>
        <button type="button" class="primary-btn" data-detail-action="save-detail">保存修改</button>
      </div>`
    : '';

  $('#detailContent').innerHTML = `
    <div class="detail-cover" style="--card-accent:${safeColor(material.accent)}">
      ${cover}
      <div class="detail-cover-text">
        <span>${escapeHtml(material.topic)} · ${escapeHtml(material.source || '未注明来源')}</span>
        <h2>${escapeHtml(material.title)}</h2>
      </div>
    </div>
    <div class="detail-body">
      ${toolbarHtml}
      <p class="detail-summary">${escapeHtml(material.summary || '还没有一句话概括。')}</p>
      <div class="detail-columns">
        <section class="detail-column">
          <h3>短语与表达</h3>
          ${phraseHtml}
        </section>
        <section class="detail-column">
          <h3>作文佳句</h3>
          ${sentenceHtml}
        </section>
      </div>
      ${actionsHtml}
    </div>`;
  $('#detailDialog').dataset.materialId = material.id;
}

function openDetail(id) {
  const material = state.materials.find(item => item.id === id);
  if (!material) return;
  ui.detailDraft = deepClone(material);
  ui.detailEditMode = false;
  renderDetail();
  $('#detailDialog').showModal();
}

function startDetailEdit() {
  const material = state.materials.find(item => item.id === $('#detailDialog').dataset.materialId);
  if (!material) return;
  ui.detailDraft = deepClone(material);
  ui.detailEditMode = true;
  renderDetail();
}

function cancelDetailEdit() {
  const material = state.materials.find(item => item.id === $('#detailDialog').dataset.materialId);
  if (!material) return;
  ui.detailDraft = deepClone(material);
  ui.detailEditMode = false;
  renderDetail();
}

function toggleMaterialComplete() {
  const id = $('#detailDialog').dataset.materialId;
  const material = state.materials.find(item => item.id === id);
  if (!material) return;
  material.completed = !material.completed;
  ui.detailDraft = deepClone(material);
  saveState();
  renderDetail();
  renderLibrary();
  renderCounts();
  showToast(material.completed ? '已记为完成学习' : '已取消完成标记');
}

function collectDetailEntries(kind, entries) {
  const rows = $$(`#detailContent .detail-edit-item[data-entry-id]`);
  const relevant = rows.filter(row => {
    const first = row.querySelector(`[data-detail-kind="${kind}"]`);
    return first && first.dataset.detailKind === kind;
  });
  return entries.map((item, index) => {
    const row = relevant[index];
    return {
      id: item.id || (row && row.dataset.entryId) || newId('e'),
      en: String(item.en || '').trim(),
      zh: String(item.zh || '').trim(),
      note: String(item.note || '').trim()
    };
  }).filter(item => item.en || item.zh);
}

function saveDetailDraft() {
  const draft = ui.detailDraft;
  if (!draft) return;
  draft.phrases = collectDetailEntries('phrase', draft.phrases);
  draft.sentences = collectDetailEntries('sentence', draft.sentences);

  const index = state.materials.findIndex(item => item.id === draft.id);
  if (index < 0) return;
  state.materials[index] = deepClone(draft);
  saveState();
  ui.detailEditMode = false;
  renderDetail();
  renderLibrary();
  renderCounts();
  renderPracticeFilters();
  renderPractice();
  renderDepositedFilters();
  renderDeposited();
  showToast('素材内容已保存，练习区已同步');
}

function renderColors(selected) {
  $('#matColors').innerHTML = BAP_COLORS.map(color => `
    <button type="button" class="color-swatch ${color === selected ? 'active' : ''}" data-color="${color}" style="background:${color}" aria-label="选择主题色 ${color}"></button>
  `).join('');
}

function pairRowHtml(kind, item = {}) {
  const isPhrase = kind === 'phrase';
  const englishControl = isPhrase
    ? `<input class="pair-en" value="${escapeAttr(item.en)}" placeholder="英文搭配">`
    : `<textarea class="pair-en" rows="2" placeholder="英文佳句">${escapeHtml(item.en)}</textarea>`;
  return `
    <div class="pair-row" data-kind="${kind}" data-entry-id="${escapeAttr(item.id || '')}">
      ${englishControl}
      <input class="pair-zh" value="${escapeAttr(item.zh)}" placeholder="${isPhrase ? '中文含义' : '中文意思'}">
      <input class="pair-note" value="${escapeAttr(item.note)}" placeholder="用法提示">
      <button type="button" class="remove-row" title="移除">×</button>
    </div>`;
}

function renderPairSection(kind, items) {
  const container = $(`#${kind}Rows`);
  const head = `
    <div class="pair-head">
      <span>${kind === 'phrase' ? '英文搭配' : '英文佳句'}</span>
      <span>${kind === 'phrase' ? '中文含义' : '中文意思'}</span>
      <span>用法提示</span>
      <span></span>
    </div>`;
  const rows = items.length ? items.map(item => pairRowHtml(kind, item)).join('') : pairRowHtml(kind);
  container.innerHTML = head + rows;
}

function addPairRow(kind) {
  $(`#${kind}Rows`).insertAdjacentHTML('beforeend', pairRowHtml(kind));
}

function collectPairs(kind) {
  return $$(`#${kind}Rows .pair-row`).map(row => ({
    id: row.dataset.entryId || newId('e'),
    en: $('.pair-en', row).value.trim(),
    zh: $('.pair-zh', row).value.trim(),
    note: $('.pair-note', row).value.trim()
  })).filter(item => item.en || item.zh);
}

function openMaterialDialog(id = null, draft = null) {
  const material = draft || (id ? state.materials.find(item => item.id === id) : null);
  $('#materialDialogTitle').textContent = draft ? '导入文稿 · 编辑素材卡' : (material ? '编辑素材卡' : '新建素材卡');
  $('#matId').value = material ? material.id : '';
  $('#matTitle').value = material ? material.title : '';
  $('#matTopic').value = material ? material.topic : BAP_TOPICS[0];
  $('#matSource').value = material ? material.source : '';
  $('#matMediaType').value = material ? normalizeMediaType(material.mediaType, material.source, material.title) : '外刊';
  $('#matCompleted').checked = material ? Boolean(material.completed) : false;
  $('#matSummary').value = material ? material.summary : '';
  $('#matCover').value = material && material.cover ? material.cover : '';
  $('#matCoverFile').value = '';
  const accent = safeColor(material ? material.accent : '#405a8c');
  $('#matAccent').value = accent;
  renderColors(accent);
  renderPairSection('phrase', material ? material.phrases : []);
  renderPairSection('sentence', material ? material.sentences : []);
  updateCoverPreview();
  $('#deleteMaterialBtn').hidden = !material || Boolean(draft);
  $('#materialDialog').showModal();
}

function updateCoverPreview() {
  const value = $('#matCover').value.trim();
  $('#matCoverPreview').innerHTML = value
    ? `<img src="${escapeAttr(value)}" alt="封面预览">`
    : '<span>未选择图片，将使用渐变封面</span>';
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('图片解析失败'));
      image.onload = () => {
        const maxSide = 1200;
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* Translation practice */

function practiceMatches(item) {
  if (ui.practiceTopic !== '全部' && item.topic !== ui.practiceTopic) return false;
  if (!ui.search) return true;
  const text = [item.zh, item.en, item.hint, item.note, item.topic, ...(item.keywords || [])].join(' ').toLowerCase();
  return text.includes(ui.search);
}

function derivedPracticeId(materialId, kind, entryId) {
  return `d_${materialId}_${kind}_${entryId}`;
}

function expressionFingerprint(text) {
  return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function buildDerivedPractices() {
  const result = [];
  const seen = new Set();
  state.materials.forEach(material => {
    const push = (kind, list) => {
      (list || []).forEach(entry => {
        if (!entry || (!entry.en && !entry.zh)) return;
        const fingerprint = expressionFingerprint(entry.en || entry.zh);
        if (fingerprint && seen.has(fingerprint)) return;
        if (fingerprint) seen.add(fingerprint);
        result.push({
          id: derivedPracticeId(material.id, kind, entry.id),
          derived: true,
          topic: material.topic,
          zh: entry.zh || entry.en,
          en: entry.en,
          keywords: [],
          hint: `来自素材卡《${material.title}》· ${kind === 'phrase' ? '短语与表达' : '作文佳句'}`,
          note: entry.note || '',
          created: material.created
        });
      });
    };
    push('phrase', material.phrases);
    push('sentence', material.sentences);
  });
  return result;
}

function allPracticeItems() {
  const custom = state.practices.map(item => ({ ...item, derived: false }));
  return [...buildDerivedPractices(), ...custom];
}

function masteredPractices() {
  return allPracticeItems().filter(item => getPracticeField(item, 'mastered'));
}

function getPracticeField(item, field) {
  if (!item.derived) return item[field];
  if (!state.practiceProgress[item.id]) return field === 'mastered' ? false : '';
  return state.practiceProgress[item.id][field];
}

function setPracticeField(item, field, value) {
  if (!item.derived) {
    item[field] = value;
    return;
  }
  if (!state.practiceProgress[item.id]) state.practiceProgress[item.id] = { draft: '', mastered: false, rating: '' };
  state.practiceProgress[item.id][field] = value;
}

function getPracticeList() {
  const list = allPracticeItems().filter(practiceMatches);
  if (!ui.practiceShuffled) return list;
  const map = new Map(list.map(item => [item.id, item]));
  const ordered = ui.practiceOrder.map(id => map.get(id)).filter(Boolean);
  const seen = new Set(ui.practiceOrder);
  return ordered.concat(list.filter(item => !seen.has(item.id)));
}

function refreshPracticeOrder() {
  ui.practiceOrder = ui.practiceShuffled ? allPracticeItems().map(item => item.id) : [];
}

function currentPractice() {
  const list = getPracticeList();
  return list[ui.practiceIndex] || null;
}

function renderPracticeFilters() {
  const counts = {};
  allPracticeItems().forEach(item => {
    counts[item.topic] = (counts[item.topic] || 0) + 1;
  });
  const topics = ['全部'].concat(BAP_TOPICS);
  $('#practiceTabs').innerHTML = topics.map(topic => {
    const count = topic === '全部'
      ? allPracticeItems().length
      : (counts[topic] || 0);
    return `<button class="filter-chip ${topic === ui.practiceTopic ? 'active' : ''}" data-topic="${escapeAttr(topic)}">${escapeHtml(topic)}<b>${count}</b></button>`;
  }).join('');
}

function renderPractice() {
  const list = getPracticeList();
  if (!list.length) {
    ui.practiceIndex = 0;
    $('#practiceProgress').textContent = '第 0 / 0 张';
    $('#practiceCounter').textContent = '0 / 0';
    $('#practiceEmpty').hidden = false;
    $('#practiceBody').hidden = true;
    $('#answerEmpty').hidden = false;
    $('#answerContent').hidden = true;
    $('#letterCompareBlock').hidden = true;
    $('#prevPractice').disabled = true;
    $('#nextPractice').disabled = true;
    return;
  }

  ui.practiceIndex = Math.max(0, Math.min(ui.practiceIndex, list.length - 1));
  const item = list[ui.practiceIndex];
  $('#practiceEmpty').hidden = true;
  $('#practiceBody').hidden = false;
  $('#practiceProgress').textContent = `第 ${ui.practiceIndex + 1} / ${list.length} 张`;
  $('#practiceCounter').textContent = `${ui.practiceIndex + 1} / ${list.length}`;
  const source = $('#practiceSource');
  if (source) source.textContent = item.derived ? (item.hint || '素材库') : '自建练习卡';
  $('#practiceTopic').textContent = item.topic;
  $('#practiceTopic').setAttribute('style', topicStyle(item.topic));
  $('#practiceZh').textContent = item.zh;
  $('#practiceHint').textContent = item.hint || '这张卡片没有额外提示。';
  $('#practiceHint').hidden = !ui.showHint;
  $('#hintBtn').textContent = ui.showHint ? '收起提示' : '查看提示';
  $('#hintBtn').disabled = !item.hint;
  $('#practiceAnswer').value = getPracticeField(item, 'draft') || '';
  $('#masterBtn').textContent = getPracticeField(item, 'mastered') ? '已掌握 · 点击取消' : '标记已掌握';
  $('#revealBtn').textContent = ui.showCheck ? '收起逐字检查' : '检查拼写';
  $('#showAnswerBtn').textContent = ui.showAnswer ? '隐藏答案' : '查看答案';
  $('#prevPractice').disabled = list.length < 2;
  $('#nextPractice').disabled = list.length < 2;
  $('#shufflePractice').textContent = ui.practiceShuffled ? '恢复顺序' : '打乱顺序';

  $('#answerTopic').textContent = item.topic;
  $('#answerTopic').setAttribute('style', topicStyle(item.topic));
  $('#answerEn').textContent = item.en;
  $('#answerKeywords').innerHTML = item.keywords.length
    ? item.keywords.map(keyword => `<span class="keyword">${escapeHtml(keyword)}</span>`).join('')
    : '<span class="keyword">未标注关键表达</span>';
  $('#answerNote').textContent = item.note || '这张卡片还没有拆解笔记。';
  $('#answerEmpty').hidden = ui.showAnswer;
  $('#answerContent').hidden = !ui.showAnswer;
  $$('#ratingRow button').forEach(button => button.classList.toggle('active', button.dataset.rating === getPracticeField(item, 'rating')));
  renderLetterCompare();
}

function letterCheckFlags(typed, reference) {
  const normalize = value => Array.from(String(value || '').replace(/\s+/g, ' ').trim());
  const chars = normalize(typed);
  const ref = normalize(reference);
  return {
    chars,
    flags: chars.map((char, index) => char.toLowerCase() === (ref[index] || '').toLowerCase()),
    correct: chars.filter((char, index) => char.toLowerCase() === (ref[index] || '').toLowerCase()).length,
    total: ref.length
  };
}

function letterCompareMarkup(chars, flags) {
  let html = '';
  let word = [];
  const flush = () => {
    if (!word.length) return;
    const allOk = word.every(entry => entry.ok);
    html += `<span class="lc-word ${allOk ? 'ok' : 'bad'}">${word.map(entry =>
      `<span class="lc-char ${entry.ok ? 'ok' : 'bad'}">${entry.char === ' ' ? '&nbsp;' : escapeHtml(entry.char)}</span>`
    ).join('')}</span>`;
    word = [];
  };
  chars.forEach((char, index) => {
    if (/\s/.test(char)) {
      flush();
      html += '<span class="lc-space"> </span>';
      return;
    }
    word.push({ char, ok: flags[index] });
  });
  flush();
  return html;
}

function renderLetterCompare() {
  const block = $('#letterCompareBlock');
  if (!block) return;
  const item = currentPractice();
  const typed = $('#practiceAnswer') ? $('#practiceAnswer').value : '';
  if (!ui.showCheck || !item || !String(typed).trim()) {
    block.hidden = true;
    return;
  }
  block.hidden = false;
  const result = letterCheckFlags(typed, item.en);
  $('#letterCompare').innerHTML = letterCompareMarkup(result.chars, result.flags);
  const rate = result.total ? Math.round(result.correct / result.total * 100) : 100;
  $('#letterCompareSummary').textContent = `拼写命中 ${result.correct} / ${result.total} 个字母 · 准确率 ${rate}%`;
}

function goPractice(delta) {
  const list = getPracticeList();
  if (list.length < 2) return;
  ui.practiceIndex = (ui.practiceIndex + delta + list.length) % list.length;
  ui.showAnswer = false;
  ui.showCheck = false;
  ui.showHint = false;
  renderPractice();
}

function openPracticeDialog(id = null) {
  const item = id ? state.practices.find(entry => entry.id === id) : null;
  $('#practiceDialogTitle').textContent = item ? '编辑练习卡' : '新建练习卡';
  $('#practiceId').value = item ? item.id : '';
  $('#practiceFormTopic').value = item ? item.topic : ui.practiceTopic === '全部' ? BAP_TOPICS[0] : ui.practiceTopic;
  $('#practiceFormZh').value = item ? item.zh : '';
  $('#practiceFormEn').value = item ? item.en : '';
  $('#practiceFormKeywords').value = item ? item.keywords.join(', ') : '';
  $('#practiceFormHint').value = item ? item.hint : '';
  $('#practiceFormNote').value = item ? item.note : '';
  $('#deletePracticeBtn').hidden = !item;
  $('#practiceDialog').showModal();
}

/* Deposited expressions */

function filteredDeposited() {
  let list = masteredPractices();
  if (ui.depositedTopic !== '全部') list = list.filter(item => item.topic === ui.depositedTopic);
  if (ui.search) {
    const keyword = ui.search.toLowerCase();
    list = list.filter(item => [item.zh, item.en, item.hint, item.note, item.topic, ...(item.keywords || [])]
      .join(' ').toLowerCase().includes(keyword));
  }
  return list.sort((a, b) => new Date(b.created) - new Date(a.created));
}

function renderDepositedFilters() {
  const counts = {};
  masteredPractices().forEach(item => {
    counts[item.topic] = (counts[item.topic] || 0) + 1;
  });
  $('#depositedTopicFilters').innerHTML = ['全部'].concat(BAP_TOPICS).map(topic => {
    const count = topic === '全部' ? masteredPractices().length : (counts[topic] || 0);
    return `<button class="filter-chip ${topic === ui.depositedTopic ? 'active' : ''}" data-topic="${escapeAttr(topic)}">${escapeHtml(topic)}<b>${count}</b></button>`;
  }).join('');
}

function renderDeposited() {
  const list = filteredDeposited();
  $('#depositedSummary').textContent = `共沉淀 ${masteredPractices().length} 张`;
  const grid = $('#depositedGrid');
  if (!list.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <div>
          <h3>还没有沉淀的表达</h3>
          <p>到中文翻译练习里，把已经练好的卡片标记为“已掌握”，它就会出现在这里。</p>
        </div>
      </div>`;
    return;
  }
  grid.innerHTML = list.map(item => {
    const rating = getPracticeField(item, 'rating');
    const draft = getPracticeField(item, 'draft');
    return `
      <article class="deposited-card" data-deposited-id="${escapeAttr(item.id)}">
        <div class="deposited-top">
          <span class="topic-pill" style="${topicStyle(item.topic)}">${escapeHtml(item.topic)}</span>
          <span class="deposited-date">${escapeHtml(formatDate(item.created))}</span>
        </div>
        <p class="deposited-label">中文原句</p>
        <h3 class="deposited-zh">${escapeHtml(item.zh)}</h3>
        <p class="deposited-en">${escapeHtml(item.en)}</p>
        ${draft ? `<p class="deposited-notes"><strong>我的表达：</strong>${escapeHtml(draft)}</p>` : ''}
        ${item.note ? `<p class="deposited-notes"><strong>拆解笔记：</strong>${escapeHtml(item.note)}</p>` : ''}
        <p class="deposited-source">${escapeHtml(item.derived ? (item.hint || '来自素材库') : '自建练习卡')}</p>
        <div class="deposited-foot">
          <span class="deposited-rating">${escapeHtml(rating || '已掌握')}</span>
          <div class="deposited-actions">
            <button type="button" data-action="unmaster" class="unmaster-btn">取消掌握</button>
          </div>
        </div>
      </article>`;
  }).join('');
}

/* Review */

function renderReviewFilters() {
  renderFilterChips($('#reviewTopicFilters'), BAP_TOPICS, ui.reviewTopic, 'review');
}

function filteredReviews() {
  return state.reviews.filter(item => {
    if (ui.reviewTopic !== '全部' && item.topic !== ui.reviewTopic) return false;
    if (!ui.search) return true;
    return [item.mine, item.polished, item.note, item.topic].join(' ').toLowerCase().includes(ui.search);
  }).sort((a, b) => new Date(b.created) - new Date(a.created));
}

const REVIEW_STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'to', 'of', 'in', 'on', 'at', 'for', 'with',
  'and', 'or', 'but', 'that', 'this', 'these', 'those', 'it', 'its', 'as', 'by', 'from', 'into', 'than', 'then',
  'have', 'has', 'had', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'may', 'might', 'not',
  'very', 'more', 'most', 'much', 'many', 'some', 'any', 'all', 'so', 'if', 'we', 'you', 'they', 'i', 'he', 'she'
]);

function tokenize(text) {
  return String(text || '').match(/[\u4e00-\u9fff]|[A-Za-z]+(?:['’][A-Za-z]+)?|\d+(?:[.,]\d+)?|\s+|[^\s]/g) || [];
}

function normalizeToken(token) {
  return token.trim().toLowerCase();
}

function isTrivialToken(token) {
  const value = normalizeToken(token.text !== undefined ? token.text : token);
  if (!value) return true;
  if (/^[\s\W_]+$/.test(value)) return true;
  return REVIEW_STOPWORDS.has(value);
}

function tokenWeight(token) {
  if (isTrivialToken(token)) return 0;
  const value = normalizeToken(token.text !== undefined ? token.text : token);
  if (/^[\u4e00-\u9fff]$/.test(value)) return 0.7;
  const wordMatch = value.match(/[a-z]+/);
  if (wordMatch) return Math.min(3.2, 0.7 + wordMatch[0].length * 0.18);
  return 0.9;
}

function diffTokens(oldText, newText) {
  const oldTokens = tokenize(oldText);
  const newTokens = tokenize(newText);
  const n = oldTokens.length;
  const m = newTokens.length;
  const dp = [];
  for (let i = 0; i <= n; i++) dp.push(new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = normalizeToken(oldTokens[i]) === normalizeToken(newTokens[j])
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const oldOut = [];
  const newOut = [];
  const pairs = [];
  let pendingOld = [];
  let pendingNew = [];
  const flushPair = () => {
    if (pendingOld.length || pendingNew.length) {
      pairs.push({ old: pendingOld.join(''), new: pendingNew.join('') });
      pendingOld = [];
      pendingNew = [];
    }
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (normalizeToken(oldTokens[i]) === normalizeToken(newTokens[j])) {
      flushPair();
      oldOut.push({ text: oldTokens[i], changed: false });
      newOut.push({ text: newTokens[j], changed: false });
      i++; j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      pendingOld.push(oldTokens[i]);
      oldOut.push({ text: oldTokens[i], changed: true });
      i++;
    } else {
      pendingNew.push(newTokens[j]);
      newOut.push({ text: newTokens[j], changed: true });
      j++;
    }
  }
  while (i < n) { pendingOld.push(oldTokens[i]); oldOut.push({ text: oldTokens[i], changed: true }); i++; }
  while (j < m) { pendingNew.push(newTokens[j]); newOut.push({ text: newTokens[j], changed: true }); j++; }
  flushPair();
  return { oldOut, newOut, pairs };
}

function pickSmartIndexes(tokens) {
  const groups = [];
  let current = [];
  tokens.forEach((token, index) => {
    if (token.changed) current.push(index);
    else if (current.length) { groups.push(current); current = []; }
  });
  if (current.length) groups.push(current);
  const scored = groups.map(indexes => ({
    indexes,
    score: indexes.reduce((sum, index) => sum + tokenWeight(tokens[index]), 0)
  })).filter(group => group.score >= 0.9).sort((a, b) => b.score - a.score);
  const picked = new Set();
  scored.slice(0, 2).forEach(group => group.indexes.forEach(index => picked.add(index)));
  return picked;
}

function rangesFromIndexes(tokens, indexes, className) {
  const wanted = new Set(indexes);
  const ranges = [];
  let cursor = 0;
  let start = null;
  let end = null;
  tokens.forEach((token, index) => {
    const tokenStart = cursor;
    const tokenEnd = cursor + (token.text || '').length;
    cursor = tokenEnd;
    if (wanted.has(index)) {
      if (start === null) start = tokenStart;
      end = tokenEnd;
    } else if (start !== null) {
      ranges.push({ start, end, className });
      start = null;
      end = null;
    }
  });
  if (start !== null) ranges.push({ start, end, className });
  return ranges;
}

function autoRangesFor(tokens, mode, side) {
  if (mode === 'off') return [];
  const className = side === 'mine' ? 'diff-old' : 'diff-new';
  if (mode === 'full') {
    const indexes = [];
    tokens.forEach((token, index) => {
      if (token.changed && !isTrivialToken(token)) indexes.push(index);
    });
    return rangesFromIndexes(tokens, indexes, className);
  }
  return rangesFromIndexes(tokens, [...pickSmartIndexes(tokens)], className);
}

function buildDiffHtml(text, tokens, customHighlights, mode, side) {
  const highlights = Array.isArray(customHighlights) ? customHighlights : [];
  const ranges = [
    ...autoRangesFor(tokens, mode, side).map(range => ({ ...range, source: 'auto', priority: 1 })),
    ...highlights.map((item, index) => ({
      start: item.start,
      end: item.end,
      className: `custom-${item.color}`,
      source: 'custom',
      priority: 0,
      index
    }))
  ].sort((a, b) => a.start - b.start || a.priority - b.priority || b.end - a.end);

  let cursor = 0;
  let html = '';
  ranges.forEach(range => {
    if (!isFinite(range.start) || !isFinite(range.end)) return;
    const start = Math.max(0, Math.min(text.length, range.start));
    const end = Math.max(start, Math.min(text.length, range.end));
    if (end <= start || start < cursor) return;
    html += escapeHtml(text.slice(cursor, start));
    const segment = escapeHtml(text.slice(start, end));
    html += range.source === 'custom'
      ? `<mark class="${range.className}" data-custom-index="${range.index}" data-side="${side}" title="点击移除高亮">${segment}</mark>`
      : `<mark class="${range.className}">${segment}</mark>`;
    cursor = end;
  });
  html += escapeHtml(text.slice(cursor));
  return html;
}

function reviewSummary(diff) {
  return diff.pairs.map(pair => {
    const oldText = pair.old.replace(/\s+/g, ' ').trim();
    const newText = pair.new.replace(/\s+/g, ' ').trim();
    const words = newText.match(/[A-Za-z]+|[\u4e00-\u9fff]/g) || [];
    const score = words.filter(word => !REVIEW_STOPWORDS.has(word.toLowerCase())).length + Math.min(2, newText.length / 20);
    return { oldText, newText, score };
  }).filter(pair => pair.newText).sort((a, b) => b.score - a.score).slice(0, 2);
}

function renderReview() {
  const list = filteredReviews();
  const container = $('#reviewList');
  if (!list.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div><h3>还没有复盘记录</h3><p>新增一条，把最初版本和润色版本放在一起看看。</p></div>
      </div>`;
    return;
  }

  const modeButtons = [['smart', '重点'], ['full', '完整'], ['off', '关闭']].map(([mode, label]) => `
    <button type="button" class="mode-btn ${ui.reviewHighlightMode === mode ? 'active' : ''}" data-highlight-mode="${mode}">${label}</button>
  `).join('');
  const brushActive = Boolean(ui.reviewBrush);
  const colorButtons = [
    ['coral', '珊瑚'], ['teal', '青绿'], ['gold', '金黄']
  ].map(([color, label]) => `
    <button type="button" class="brush-dot ${color} ${ui.reviewBrush === color ? 'active' : ''}" data-highlight-color="${color}" title="${label}刷子：选中后点文字即可高亮" aria-label="${label}刷子" aria-pressed="${ui.reviewBrush === color}"><svg class="icon"><use href="#icon-brush"></use></svg></button>
  `).join('');

  container.innerHTML = list.map(item => {
    const diff = diffTokens(item.mine, item.polished);
    const summary = reviewSummary(diff);
    const highlights = item.highlights || { mine: [], polished: [] };
    const hasCustom = highlights.mine.length + highlights.polished.length > 0;
    const summaryHtml = summary.length ? `
      <div class="change-summary">
        <span class="summary-label">核心改动</span>
        <div class="summary-chips">
          ${summary.map(pair => `<span class="change-chip" title="${escapeAttr(pair.oldText)} → ${escapeAttr(pair.newText)}">${escapeHtml(pair.newText)}</span>`).join('')}
        </div>
      </div>` : '';

    return `
      <article class="review-card" data-review-id="${escapeAttr(item.id)}">
        <div class="review-head">
          <div class="review-head-left">
            <span class="topic-pill" style="${topicStyle(item.topic)}">${escapeHtml(item.topic)}</span>
            <span class="review-date">${escapeHtml(formatDate(item.created))}</span>
            <span class="review-count">${diff.pairs.length} 处改动</span>
          </div>
          <div class="review-actions">
            <button class="ghost-btn" data-action="edit">编辑</button>
            <button class="ghost-btn" data-action="delete">删除</button>
          </div>
        </div>
        <div class="review-toolbar">
          <div class="mode-switch" aria-label="自动高亮强度">${modeButtons}</div>
          <span class="highlight-hint ${brushActive ? 'brush-on' : ''}" data-role="brush-note">${brushActive ? '刷子已就绪 · 点一下文字上色，再点一下取消' : '点刷子后，点一下文字上色'}</span>
          <div class="custom-colors">${colorButtons}</div>
          <button class="ghost-btn tiny" data-action="clear-highlights" ${hasCustom ? '' : 'hidden'}>清除自定义</button>
        </div>
        ${summaryHtml}
        <div class="compare-grid">
          <div class="compare-panel">
            <div class="compare-head"><span class="compare-index">01</span><span class="compare-label">我的表达</span></div>
            <p class="compare-text" data-side="mine">${buildDiffHtml(item.mine, diff.oldOut, highlights.mine, ui.reviewHighlightMode, 'mine')}</p>
          </div>
          <div class="compare-arrow"><svg class="icon"><use href="#icon-arrow"></use></svg></div>
          <div class="compare-panel polished">
            <div class="compare-head"><span class="compare-index">02</span><span class="compare-label">润色后的表达</span></div>
            <p class="compare-text" data-side="polished">${buildDiffHtml(item.polished, diff.newOut, highlights.polished, ui.reviewHighlightMode, 'polished')}</p>
          </div>
        </div>
        ${item.note ? `<p class="review-note"><strong>复盘笔记</strong><span>${escapeHtml(item.note)}</span></p>` : ''}
      </article>`;
  }).join('');
}

function toggleBrush(color) {
  if (!['coral', 'teal', 'gold'].includes(color)) return;
  ui.reviewBrush = ui.reviewBrush === color ? null : color;
  renderReview();
  showToast(ui.reviewBrush ? '刷子已选中，点一下文字即可上色' : '已收起刷子');
}

function caretOffsetIn(textElement, event) {
  const candidates = [];
  if (document.caretRangeFromPoint && event.clientX != null) {
    const caret = document.caretRangeFromPoint(event.clientX, event.clientY);
    if (caret) candidates.push(caret);
  }
  const selection = window.getSelection();
  if (selection && selection.rangeCount) candidates.push(selection.getRangeAt(0));

  const range = candidates.find(item => textElement.contains(item.startContainer));
  if (!range) return null;
  const preRange = document.createRange();
  preRange.selectNodeContents(textElement);
  try {
    preRange.setEnd(range.startContainer, range.startOffset);
  } catch (err) {
    return null;
  }
  return preRange.toString().length;
}

function wordSpanAt(text, offset) {
  const tokens = tokenize(text);
  let cursor = 0;
  let fallback = null;
  for (const token of tokens) {
    const start = cursor;
    const end = cursor + token.length;
    cursor = end;
    const isWord = /[A-Za-z0-9\u4e00-\u9fff]/.test(token);
    if (!isWord) continue;
    if (offset >= start && offset < end) return { start, end };
    if (end <= offset) fallback = { start, end };
  }
  return fallback;
}

function paintWithBrush(textElement, event) {
  const card = textElement.closest('[data-review-id]');
  if (!card || !ui.reviewBrush) return;
  const review = state.reviews.find(item => item.id === card.dataset.reviewId);
  if (!review) return;
  const side = textElement.dataset.side === 'polished' ? 'polished' : 'mine';
  const text = review[side] || '';
  const offset = caretOffsetIn(textElement, event);
  if (offset === null) return;
  const span = wordSpanAt(text, offset);
  if (!span) return;

  if (!review.highlights) review.highlights = { mine: [], polished: [] };
  const list = review.highlights[side] || [];
  const hit = list.findIndex(item => span.start < item.end && span.end > item.start);
  if (hit >= 0) {
    list.splice(hit, 1);
    showToast('已取消高亮');
  } else {
    review.highlights[side] = list.filter(item => !(span.start < item.end && span.end > item.start));
    review.highlights[side].push({
      start: span.start,
      end: span.end,
      text: text.slice(span.start, span.end),
      color: ui.reviewBrush
    });
    showToast('已上色');
  }
  saveState();
  renderReview();
}

function clearCustomHighlights(reviewId) {
  const review = state.reviews.find(item => item.id === reviewId);
  if (!review) return;
  review.highlights = { mine: [], polished: [] };
  saveState();
  renderReview();
  showToast('已清除自定义高亮');
}

function openReviewDialog(id = null) {
  const item = id ? state.reviews.find(entry => entry.id === id) : null;
  $('#reviewDialogTitle').textContent = item ? '编辑复盘' : '新增复盘';
  $('#reviewId').value = item ? item.id : '';
  $('#reviewFormTopic').value = item ? item.topic : ui.reviewTopic === '全部' ? BAP_TOPICS[0] : ui.reviewTopic;
  $('#reviewFormMine').value = item ? item.mine : '';
  $('#reviewFormPolished').value = item ? item.polished : '';
  $('#reviewFormNote').value = item ? item.note : '';
  $('#deleteReviewBtn').hidden = !item;
  $('#reviewDialog').showModal();
}

/* Delete and archive */

function deleteItem(type, id) {
  const labels = { materials: '素材卡', practices: '练习卡', reviews: '复盘记录' };
  if (!window.confirm(`确定删除这张${labels[type]}吗？删除后无法恢复。`)) return;
  state[type] = state[type].filter(item => item.id !== id);
  saveState();
  renderAll();
  showToast('已删除');
}

function exportArchive() {
  const payload = {
    app: 'Expression for fun',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `bootcamp-archive-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('档案已导出');
}

function importArchive(file) {
  const reader = new FileReader();
  reader.onerror = () => window.alert('文件读取失败，请重试。');
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const incoming = parsed && parsed.data ? parsed.data : parsed;
      if (!incoming || typeof incoming !== 'object') throw new Error('格式不正确');
      if (!window.confirm('导入会替换当前全部内容，确定继续吗？')) return;
      state = normalizeState(incoming);
      saveState();
      ui.practiceIndex = 0;
      ui.showAnswer = false;
      ui.showCheck = false;
      refreshPracticeOrder();
      renderAll();
      showToast('档案已导入');
    } catch (error) {
      window.alert('导入失败：' + error.message);
    }
  };
  reader.readAsText(file);
}

/* Document import & offline extraction */

const DOC_CDN = {
  pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
  mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js'
};
const scriptPromises = {};

function loadScriptOnce(url) {
  if (!scriptPromises[url]) {
    scriptPromises[url] = new Promise((resolve, reject) => {
      if (document.querySelector(`script[data-cdn-src="${url}"]`)) return resolve();
      const script = document.createElement('script');
      script.src = url;
      script.dataset.cdnSrc = url;
      script.onload = resolve;
      script.onerror = () => reject(new Error('解析组件加载失败，请检查网络，或改用 TXT / 粘贴文本'));
      document.head.appendChild(script);
    });
  }
  return scriptPromises[url];
}

function cleanTranscript(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s*\d+\s*$/gm, ' ')
    .replace(/^\s*\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}[^\n]*$/gm, ' ')
    .replace(/^\s*WEBVTT[^\n]*$/gmi, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function readDocumentFile(file) {
  const name = (file.name || '').toLowerCase();
  if (/\.(txt|md|markdown)$/.test(name)) return await file.text();
  if (/\.(srt|vtt)$/.test(name)) return cleanTranscript(await file.text());
  if (/\.docx$/.test(name)) {
    await loadScriptOnce(DOC_CDN.mammoth);
    const result = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return result.value || '';
  }
  if (/\.pdf$/.test(name)) {
    await loadScriptOnce(DOC_CDN.pdfjs);
    const pdfjsLib = window.pdfjsLib;
    pdfjsLib.GlobalWorkerOptions.workerSrc = DOC_CDN.pdfWorker;
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => item.str || '').join(' '));
    }
    return pages.join('\n');
  }
  throw new Error('仅支持 PDF / Word(.docx) / TXT / SRT / VTT 文件');
}

function splitSentences(text) {
  const raw = String(text || '').replace(/\r/g, '');
  const parts = [];
  let buffer = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    buffer += ch;
    if (/[.!?。！？]/.test(ch)) {
      const next = raw[i + 1] || '';
      if (/\s/.test(next) || i === raw.length - 1) {
        parts.push(buffer);
        buffer = '';
      }
    } else if (ch === '\n') {
      parts.push(buffer);
      buffer = '';
    }
  }
  if (buffer.trim()) parts.push(buffer);
  return parts.map(s => s.replace(/\s+/g, ' ').trim())
    .filter(s => s.length >= 45 && s.length <= 280 && /[a-zA-Z]{3}/.test(s))
    .filter(s => !/^(https?:\/\/|\d+\s|$)/.test(s));
}

const GOLD_PATTERNS = [
  { re: /\b(not (only )?.{10,80}? but (also )?|rather than|instead of|far from|no longer)\b/i, score: 4 },
  { re: /\b(while|whereas|although|though|by contrast|in contrast)\b/i, score: 3 },
  { re: /\b(it is|it was|what is at stake|the real question|what matters|the key)\b/i, score: 3 },
  { re: /\b(because|therefore|as a result|consequently|leads? to|makes? .{0,30} possible|in turn)\b/i, score: 2 },
  { re: /[;:—–]/, score: 2 },
  { re: /\b(should|must|need to|ought to)\b/i, score: 1 },
  { re: /\b(infrastructure|resilience|cohesion|ambition|attention|proxy|sustainab\w*|inevitab\w*|essential|deliberate|profound|scarce|fragment\w*)\b/i, score: 2 }
];

function scoreSentence(sentence) {
  let score = 0;
  const len = sentence.length;
  if (len >= 70 && len <= 220) score += 3;
  else if (len >= 45 && len <= 280) score += 1;
  GOLD_PATTERNS.forEach(pattern => { if (pattern.re.test(sentence)) score += pattern.score; });
  const words = sentence.split(/\s+/).length;
  if (words >= 12 && words <= 38) score += 2;
  if (/\d{2,}/.test(sentence)) score -= 2;
  return score;
}

function extractSentences(text, limit = 8) {
  const seen = new Set();
  return splitSentences(text)
    .map(sentence => ({ text: sentence, score: scoreSentence(sentence) }))
    .filter(item => item.score >= 4)
    .sort((a, b) => b.score - a.score)
    .filter(item => {
      const key = expressionFingerprint(item.text);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map(item => ({
      en: item.text,
      zh: '',
      note: `自动提取 · 相关度 ${item.score}，请补充中文含义`
    }));
}

const DOC_PHRASE_STOP = new Set([
  'the','a','an','this','that','these','those','and','or','but','of','in','on','for','with','at','by','from','to','as',
  'is','are','was','were','be','been','being','it','its','they','their','them','we','our','us','you','your','he','she',
  'his','her','not','no','so','if','than','then','when','where','which','who','what','have','has','had','do','does',
  'did','will','would','can','could','should','may','might','must','about','into','over','under','between','through',
  'during','before','after','above','below','up','down','out','off','once','here','there','all','any','both','each',
  'few','more','most','other','some','such','only','own','same','too','very'
]);

function extractPhrases(text, limit = 10) {
  const counts = new Map();
  const add = phrase => {
    const p = String(phrase || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const words = p.split(' ');
    if (words.length < 2 || words.length > 4) return;
    if (words.some(word => !/^[a-z][a-z\-']*$/.test(word))) return;
    if (DOC_PHRASE_STOP.has(words[0]) || DOC_PHRASE_STOP.has(words[words.length - 1])) return;
    counts.set(p, (counts.get(p) || 0) + 1);
  };
  const lower = String(text || '').toLowerCase();
  const prepRe = /\b([a-z][a-z\-']{2,})\s+(of|in|on|for|to|with|at|by|from|into|towards?|against|beyond|through)\s+((?:the|a|an)\s+)?([a-z][a-z\-']{2,})\b/g;
  let match;
  while ((match = prepRe.exec(lower)) !== null) {
    add(`${match[1]} ${match[2]} ${match[3] || ''}${match[4]}`.trim());
  }
  const npRe = /\b(?:a|an|the)\s+([a-z][a-z\-']{2,})\s+([a-z][a-z\-']{2,})\b/g;
  while ((match = npRe.exec(lower)) !== null) {
    if (!DOC_PHRASE_STOP.has(match[1]) && !DOC_PHRASE_STOP.has(match[2])) add(`${match[1]} ${match[2]}`);
  }
  const segments = lower.split(/[^a-z\-']+/).filter(Boolean);
  segments.forEach(segment => {
    const tokens = segment.split(/\s+/).filter(Boolean);
    for (let i = 0; i < tokens.length - 1; i++) {
      if (!DOC_PHRASE_STOP.has(tokens[i]) && !DOC_PHRASE_STOP.has(tokens[i + 1])) {
        add(`${tokens[i]} ${tokens[i + 1]}`);
      }
    }
  });
  const seen = new Set();
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .filter(([phrase]) => {
      const key = expressionFingerprint(phrase);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map(([phrase, count]) => ({
      en: phrase,
      zh: '',
      note: `自动提取 · 出现 ${count} 次，请补充中文含义`
    }));
}

async function importDocument() {
  const file = $('#docFile').files[0];
  const pasted = $('#docText').value.trim();
  let text = '';
  try {
    if (file) text = await readDocumentFile(file);
    else if (pasted) text = cleanTranscript(pasted);
    else {
      window.alert('请选择文件或粘贴文稿内容。');
      return;
    }
    if (text.length < 80) {
      window.alert('内容太短，无法拆解。请至少提供一段完整的英文文稿。');
      return;
    }
    const title = $('#docTitle').value.trim() || (file ? file.name.replace(/\.[^.]+$/, '') : '导入文稿');
    const source = $('#docSource').value.trim() || (file ? file.name : '导入文稿');
    const topic = $('#docTopic').value;
    const mediaType = MEDIA_TYPES.includes($('#docMediaType').value) ? $('#docMediaType').value : '外刊';
    const phrases = extractPhrases(text, 10);
    const sentences = extractSentences(text, 8);
    if (!phrases.length && !sentences.length) {
      window.alert('未能提取到可用表达。请确认文稿以英文为主，或改用手动新建素材卡。');
      return;
    }
    $('#importDocDialog').close();
    openMaterialDialog(null, {
      title,
      source,
      topic,
      mediaType,
      summary: `导入自 ${source}，自动提取 ${phrases.length} 个短语、${sentences.length} 个金句。`,
      phrases,
      sentences
    });
    showToast(`已拆解 ${phrases.length} 个短语、${sentences.length} 个金句，请补充中文后保存`);
    $('#docFile').value = '';
    $('#docText').value = '';
    $('#docTitle').value = '';
  } catch (error) {
    window.alert('导入失败：' + error.message);
  }
}

/* Event binding */

function bindEvents() {
  $$('.nav-item').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));

  $('#globalSearch').addEventListener('input', event => {
    ui.search = event.target.value.trim().toLowerCase();
    if (ui.view === 'library') renderLibrary();
    if (ui.view === 'practice') renderPractice();
    if (ui.view === 'review') renderReview();
    if (ui.view === 'deposited') renderDeposited();
  });

  $('#exportBtn').addEventListener('click', exportArchive);
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', event => {
    const file = event.target.files[0];
    if (file) importArchive(file);
    event.target.value = '';
  });

  $$('[data-close]').forEach(button => {
    button.addEventListener('click', () => $('#' + button.dataset.close).close());
  });
  $$('dialog').forEach(dialog => {
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  });

  $('#materialMediaFilters').addEventListener('click', event => {
    const chip = event.target.closest('.filter-chip');
    if (!chip) return;
    ui.materialMedia = chip.dataset.media;
    renderMaterialFilters();
    renderLibrary();
  });
  $('#materialTopicFilters').addEventListener('click', event => {
    const chip = event.target.closest('.filter-chip');
    if (!chip) return;
    ui.materialTopic = chip.dataset.topic;
    renderMaterialFilters();
    renderLibrary();
  });
  $('#materialSort').addEventListener('change', event => {
    ui.materialSort = event.target.value;
    renderLibrary();
  });
  $('#newMaterialBtn').addEventListener('click', () => openMaterialDialog());
  $('#importDocBtn').addEventListener('click', () => {
    $('#importDocForm').reset();
    $('#docTopic').value = BAP_TOPICS[0];
    $('#docMediaType').value = '外刊';
    $('#importDocDialog').showModal();
  });
  $('#importDocForm').addEventListener('submit', event => {
    event.preventDefault();
    importDocument();
  });

  $('#materialGrid').addEventListener('click', event => {
    const card = event.target.closest('[data-material-id]');
    if (!card) return;
    const id = card.dataset.materialId;
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'edit') return openMaterialDialog(id);
    if (action === 'delete') return deleteItem('materials', id);
    openDetail(id);
  });

  $('#detailContent').addEventListener('click', event => {
    const actionButton = event.target.closest('[data-detail-action]');
    if (actionButton) {
      const action = actionButton.dataset.detailAction;
    if (action === 'toggle-complete') return toggleMaterialComplete();
    if (action === 'edit-detail') return startDetailEdit();
    if (action === 'cancel-detail') return cancelDetailEdit();
    if (action === 'save-detail') return saveDetailDraft();
      if (!ui.detailDraft) return;
      if (action === 'add-phrase') {
        ui.detailDraft.phrases.push({ en: '', zh: '', note: '' });
        return renderDetail();
      }
      if (action === 'add-sentence') {
        ui.detailDraft.sentences.push({ en: '', zh: '', note: '' });
        return renderDetail();
      }
      if (action === 'remove-phrase' || action === 'remove-sentence') {
        const collection = action === 'remove-phrase' ? 'phrases' : 'sentences';
        ui.detailDraft[collection].splice(Number(actionButton.dataset.index), 1);
        return renderDetail();
      }
    }

  });

  $('#detailContent').addEventListener('input', event => {
    if (!ui.detailEditMode || !ui.detailDraft) return;
    const field = event.target.dataset.detailField;
    const kind = event.target.dataset.detailKind;
    if (!field || !kind) return;
    const index = Number(event.target.dataset.index);
    const collection = kind === 'phrase' ? 'phrases' : 'sentences';
    if (ui.detailDraft[collection] && ui.detailDraft[collection][index]) {
      ui.detailDraft[collection][index][field] = event.target.value;
    }
  });

  $('#detailDialog').addEventListener('close', () => {
    ui.detailEditMode = false;
    ui.detailDraft = null;
  });

  $('#addPhraseBtn').addEventListener('click', () => addPairRow('phrase'));
  $('#addSentenceBtn').addEventListener('click', () => addPairRow('sentence'));
  $('#phraseRows').addEventListener('click', event => {
    if (event.target.classList.contains('remove-row')) event.target.closest('.pair-row').remove();
  });
  $('#sentenceRows').addEventListener('click', event => {
    if (event.target.classList.contains('remove-row')) event.target.closest('.pair-row').remove();
  });
  $('#matColors').addEventListener('click', event => {
    const swatch = event.target.closest('[data-color]');
    if (!swatch) return;
    $('#matAccent').value = swatch.dataset.color;
    renderColors(swatch.dataset.color);
  });
  $('#matCover').addEventListener('input', updateCoverPreview);
  $('#matCoverFile').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return window.alert('请选择图片文件。');
    try {
      const dataUrl = await compressImage(file);
      $('#matCover').value = dataUrl;
      updateCoverPreview();
      showToast('封面已压缩并填入');
    } catch (error) {
      window.alert('封面处理失败：' + error.message);
    }
  });

  $('#materialForm').addEventListener('submit', event => {
    event.preventDefault();
    const id = $('#matId').value;
    const previous = state.materials.find(item => item.id === id);
    const payload = {
      id: id || newId('m'),
      title: $('#matTitle').value.trim(),
      topic: $('#matTopic').value,
      mediaType: MEDIA_TYPES.includes($('#matMediaType').value) ? $('#matMediaType').value : '外刊',
      completed: $('#matCompleted').checked,
      source: $('#matSource').value.trim(),
      summary: $('#matSummary').value.trim(),
      cover: $('#matCover').value.trim(),
      accent: safeColor($('#matAccent').value),
      phrases: collectPairs('phrase'),
      sentences: collectPairs('sentence'),
      created: previous ? previous.created : new Date().toISOString()
    };
    if (!payload.title) return;
    if (previous) state.materials[state.materials.indexOf(previous)] = payload;
    else state.materials.unshift(payload);
    saveState();
    $('#materialDialog').close();
    renderAll();
    showToast(previous ? '素材卡已更新' : '素材卡已创建');
  });
  $('#deleteMaterialBtn').addEventListener('click', () => {
    const id = $('#matId').value;
    if (!id) return;
    $('#materialDialog').close();
    deleteItem('materials', id);
  });

  $('#newPracticeBtn').addEventListener('click', () => openPracticeDialog());
  $('#practiceTabs').addEventListener('click', event => {
    const chip = event.target.closest('.filter-chip');
    if (!chip) return;
    ui.practiceTopic = chip.dataset.topic;
    ui.practiceIndex = 0;
    ui.showAnswer = false;
    ui.showCheck = false;
    ui.showHint = false;
    renderPracticeFilters();
    renderPractice();
  });
  $('#hintBtn').addEventListener('click', () => {
    ui.showHint = !ui.showHint;
    renderPractice();
  });
  $('#revealBtn').addEventListener('click', () => {
    ui.showCheck = !ui.showCheck;
    renderPractice();
  });
  $('#showAnswerBtn').addEventListener('click', () => {
    ui.showAnswer = !ui.showAnswer;
    renderPractice();
  });
  $('#practiceAnswer').addEventListener('input', event => {
    const item = currentPractice();
    if (!item) return;
    setPracticeField(item, 'draft', event.target.value);
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveState, 300);
    if (ui.showCheck) renderLetterCompare();
  });
  $('#masterBtn').addEventListener('click', () => {
    const item = currentPractice();
    if (!item) return;
    const mastered = !getPracticeField(item, 'mastered');
    setPracticeField(item, 'mastered', mastered);
    saveState();
    renderCounts();
    renderDepositedFilters();
    renderDeposited();
    renderPractice();
    showToast(mastered ? '已标记掌握，已收进沉淀区' : '已取消掌握标记');
  });
  $('#ratingRow').addEventListener('click', event => {
    const button = event.target.closest('button[data-rating]');
    const item = currentPractice();
    if (!button || !item) return;
    setPracticeField(item, 'rating', button.dataset.rating);
    if (button.dataset.rating === '很自然') setPracticeField(item, 'mastered', true);
    saveState();
    renderCounts();
    renderDepositedFilters();
    renderDeposited();
    renderPractice();
    showToast('已记录自我评估');
  });
  $('#prevPractice').addEventListener('click', () => goPractice(-1));
  $('#nextPractice').addEventListener('click', () => goPractice(1));
  $('#shufflePractice').addEventListener('click', () => {
    ui.practiceShuffled = !ui.practiceShuffled;
    refreshPracticeOrder();
    ui.practiceIndex = 0;
    ui.showAnswer = false;
    ui.showCheck = false;
    renderPractice();
  });

  $('#practiceForm').addEventListener('submit', event => {
    event.preventDefault();
    const id = $('#practiceId').value;
    const previous = state.practices.find(item => item.id === id);
    const payload = {
      id: id || newId('p'),
      topic: $('#practiceFormTopic').value,
      zh: $('#practiceFormZh').value.trim(),
      en: $('#practiceFormEn').value.trim(),
      keywords: $('#practiceFormKeywords').value.split(/[,，]/).map(value => value.trim()).filter(Boolean),
      hint: $('#practiceFormHint').value.trim(),
      note: $('#practiceFormNote').value.trim(),
      draft: previous ? previous.draft : '',
      mastered: previous ? previous.mastered : false,
      rating: previous ? previous.rating : '',
      created: previous ? previous.created : new Date().toISOString()
    };
    if (!payload.zh || !payload.en) return;
    if (previous) state.practices[state.practices.indexOf(previous)] = payload;
    else state.practices.unshift(payload);
    saveState();
    $('#practiceDialog').close();
    renderAll();
    showToast(previous ? '练习卡已更新' : '练习卡已创建');
  });
  $('#deletePracticeBtn').addEventListener('click', () => {
    const id = $('#practiceId').value;
    if (!id) return;
    $('#practiceDialog').close();
    deleteItem('practices', id);
  });

  $('#newReviewBtn').addEventListener('click', () => openReviewDialog());
  $('#reviewTopicFilters').addEventListener('click', event => {
    const chip = event.target.closest('.filter-chip');
    if (!chip) return;
    ui.reviewTopic = chip.dataset.topic;
    renderReviewFilters();
    renderReview();
  });

  $('#depositedTopicFilters').addEventListener('click', event => {
    const chip = event.target.closest('.filter-chip');
    if (!chip) return;
    ui.depositedTopic = chip.dataset.topic;
    renderDepositedFilters();
    renderDeposited();
  });
  $('#depositedGrid').addEventListener('click', event => {
    const card = event.target.closest('[data-deposited-id]');
    if (!card) return;
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action !== 'unmaster') return;
    const id = card.dataset.depositedId;
    const item = allPracticeItems().find(entry => entry.id === id);
    if (!item) return;
    setPracticeField(item, 'mastered', false);
    saveState();
    renderCounts();
    renderDepositedFilters();
    renderDeposited();
    renderPractice();
    showToast('已移出沉淀区，可继续练习');
  });
  $('#reviewList').addEventListener('click', event => {
    const card = event.target.closest('[data-review-id]');
    if (!card) return;

    const customMark = event.target.closest('mark[data-custom-index]');
    if (customMark) {
      const review = state.reviews.find(item => item.id === card.dataset.reviewId);
      if (review && review.highlights) {
        const side = customMark.dataset.side === 'polished' ? 'polished' : 'mine';
        review.highlights[side].splice(Number(customMark.dataset.customIndex), 1);
        saveState();
        renderReview();
        showToast('已移除高亮');
      }
      return;
    }

    const modeButton = event.target.closest('[data-highlight-mode]');
    if (modeButton) {
      ui.reviewHighlightMode = modeButton.dataset.highlightMode;
      renderReview();
      return;
    }

    const colorButton = event.target.closest('[data-highlight-color]');
    if (colorButton) return toggleBrush(colorButton.dataset.highlightColor);

    const textElement = event.target.closest('.compare-text');
    if (textElement) return paintWithBrush(textElement, event);

    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'clear-highlights') return clearCustomHighlights(card.dataset.reviewId);
    if (action === 'edit') return openReviewDialog(card.dataset.reviewId);
    if (action === 'delete') return deleteItem('reviews', card.dataset.reviewId);
  });

  $('#reviewForm').addEventListener('submit', event => {
    event.preventDefault();
    const id = $('#reviewId').value;
    const previous = state.reviews.find(item => item.id === id);
    const payload = {
      id: id || newId('r'),
      topic: $('#reviewFormTopic').value,
      mine: $('#reviewFormMine').value.trim(),
      polished: $('#reviewFormPolished').value.trim(),
      note: $('#reviewFormNote').value.trim(),
      created: previous ? previous.created : new Date().toISOString()
    };
    const highlights = previous && previous.highlights ? deepClone(previous.highlights) : { mine: [], polished: [] };
    if (previous && previous.mine !== payload.mine) highlights.mine = [];
    if (previous && previous.polished !== payload.polished) highlights.polished = [];
    payload.highlights = highlights;
    if (!payload.mine || !payload.polished) return;
    if (previous) state.reviews[state.reviews.indexOf(previous)] = payload;
    else state.reviews.unshift(payload);
    saveState();
    $('#reviewDialog').close();
    renderAll();
    showToast(previous ? '复盘已更新' : '复盘已保存');
  });
  $('#deleteReviewBtn').addEventListener('click', () => {
    const id = $('#reviewId').value;
    if (!id) return;
    $('#reviewDialog').close();
    deleteItem('reviews', id);
  });
}

function init() {
  bindEvents();
  renderColors('#405a8c');
  refreshPracticeOrder();
  renderAll();
}

init();
