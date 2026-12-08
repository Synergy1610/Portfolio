const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = { log: [], projects: [], now: [], resume: {}, site: {} };
let editingLog = null;
let editingProject = null;
let currentTab = 'log';

/* ------------------------------------------------------------------ */
/* utilities                                                           */
/* ------------------------------------------------------------------ */

async function api(path, options = {}) {
  const opts = { ...options, headers: { ...(options.headers || {}) } };
  if (opts.body && typeof opts.body !== 'string') {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }

  const response = await fetch(path, opts);
  let data = null;
  try {
    data = await response.json();
  } catch {
    /* ignore empty bodies */
  }

  if (!response.ok) throw new Error(data?.error || response.statusText);
  return data;
}

function toast(message, ok = true) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('err', !ok);
  el.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('on'), 2600);
}

function fmtDate(iso) {
  const [year, month, day] = String(iso ?? '').split('-');
  return year && month && day ? `${day}-${month}-${year}` : String(iso ?? '');
}

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function parseDate(value) {
  const match = String(value).trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) throw new Error('date must be DD-MM-YYYY');
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new Error('that date does not exist');
  }
  return iso;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function move(list, index, delta, rerender) {
  const target = index + delta;
  if (target < 0 || target >= list.length) return;
  [list[index], list[target]] = [list[target], list[index]];
  rerender();
}

async function loadState() {
  Object.assign(state, await api('/api/state'));
}

async function reloadContent() {
  const fresh = await api('/api/state');
  state.log = fresh.log;
  state.projects = fresh.projects;
}

/* ------------------------------------------------------------------ */
/* log                                                                 */
/* ------------------------------------------------------------------ */

function renderLog() {
  const list = $('#log-list');
  list.textContent = '';
  const entries = [...state.log].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  $('#log-count').textContent = `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`;

  if (!entries.length) {
    list.append(el('div', 'empty', 'no entries yet'));
    return;
  }

  for (const entry of entries) {
    const row = el('button', 'row' + (editingLog === entry.id ? ' sel' : ''));
    row.type = 'button';
    row.append(el('span', 'date', fmtDate(entry.date)));
    row.append(el('span', 'title', entry.title));
    row.append(el('span', 'badge', entry.draft ? 'draft' : ''));
    row.addEventListener('click', () => fillLog(entry));
    list.append(row);
  }
}

function fillLog(entry, focus = false) {
  const form = $('#log-form');
  editingLog = entry ? entry.id : null;
  $('#log-mode').textContent = entry ? `editing ${fmtDate(entry.date)}` : 'new entry';
  form.elements.date.value = fmtDate(entry ? entry.date : today());
  form.elements.title.value = entry ? entry.title : '';
  form.elements.summary.value = entry ? entry.summary : '';
  form.elements.draft.checked = entry ? Boolean(entry.draft) : false;
  $('#log-delete').hidden = !entry;
  renderLog();
  if (!entry && focus) form.elements.title.focus();
}

$('#log-new').addEventListener('click', () => fillLog(null, true));
$('#log-cancel').addEventListener('click', () => fillLog(null));

$('#log-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;

  try {
    const payload = {
      date: parseDate(form.elements.date.value),
      title: form.elements.title.value,
      summary: form.elements.summary.value,
      draft: form.elements.draft.checked,
    };

    const saved = editingLog
      ? await api(`/api/log/${editingLog}`, { method: 'PUT', body: payload })
      : await api('/api/log', { method: 'POST', body: payload });

    await reloadContent();
    const entry = state.log.find((item) => item.id === saved.id);
    if (entry) fillLog(entry);
    toast(`saved “${saved.title}”`);
  } catch (error) {
    toast(error.message, false);
  }
});

$('#log-delete').addEventListener('click', async () => {
  if (!editingLog) return;
  const entry = state.log.find((item) => item.id === editingLog);
  if (!confirm(`delete “${entry?.title ?? editingLog}”?`)) return;

  try {
    await api(`/api/log/${editingLog}`, { method: 'DELETE' });
    await reloadContent();
    fillLog(null);
    toast('entry deleted');
  } catch (error) {
    toast(error.message, false);
  }
});

/* ------------------------------------------------------------------ */
/* projects                                                            */
/* ------------------------------------------------------------------ */

function renderProjects() {
  const list = $('#project-list');
  list.textContent = '';
  const projects = [...state.projects].sort((a, b) => Number(a.order) - Number(b.order));
  $('#project-count').textContent = `${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`;

  if (!projects.length) {
    list.append(el('div', 'empty', 'no projects yet'));
    return;
  }

  for (const project of projects) {
    const row = el('button', 'row' + (editingProject === project.id ? ' sel' : ''));
    row.type = 'button';
    row.append(el('span', 'date', project.status));
    row.append(el('span', 'title', project.name + '/'));
    row.append(el('span', 'badge', project.draft ? 'draft' : ''));
    row.addEventListener('click', () => fillProject(project));
    list.append(row);
  }
}

function fillProject(project, focus = false) {
  const form = $('#project-form');
  editingProject = project ? project.id : null;
  $('#project-mode').textContent = project ? `editing ${project.name}/` : 'new project';
  form.elements.name.value = project ? project.name : '';
  form.elements.description.value = project ? project.description : '';
  form.elements.stack.value = project ? project.stack ?? '' : '';
  form.elements.url.value = project ? project.url ?? '' : '';
  form.elements.status.value = project ? project.status : 'shipped';
  form.elements.order.value = project ? project.order ?? 99 : (Math.max(0, ...state.projects.map((p) => Number(p.order) || 0)) + 1);
  form.elements.draft.checked = project ? Boolean(project.draft) : false;
  $('#project-delete').hidden = !project;
  renderProjects();
  if (!project && focus) form.elements.name.focus();
}

$('#project-new').addEventListener('click', () => fillProject(null, true));
$('#project-cancel').addEventListener('click', () => fillProject(null));

$('#project-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = {
    name: form.elements.name.value,
    description: form.elements.description.value,
    stack: form.elements.stack.value,
    url: form.elements.url.value,
    status: form.elements.status.value,
    order: Number(form.elements.order.value) || 0,
    draft: form.elements.draft.checked,
  };

  try {
    const saved = editingProject
      ? await api(`/api/projects/${editingProject}`, { method: 'PUT', body: payload })
      : await api('/api/projects', { method: 'POST', body: payload });

    await reloadContent();
    const project = state.projects.find((item) => item.id === saved.id);
    if (project) fillProject(project);
    toast(`saved “${saved.name}”`);
  } catch (error) {
    toast(error.message, false);
  }
});

$('#project-delete').addEventListener('click', async () => {
  if (!editingProject) return;
  const project = state.projects.find((item) => item.id === editingProject);
  if (!confirm(`delete “${project?.name ?? editingProject}”?`)) return;

  try {
    await api(`/api/projects/${editingProject}`, { method: 'DELETE' });
    await reloadContent();
    fillProject(null);
    toast('project deleted');
  } catch (error) {
    toast(error.message, false);
  }
});

/* ------------------------------------------------------------------ */
/* now                                                                 */
/* ------------------------------------------------------------------ */

function renderNow() {
  const wrap = $('#now-rows');
  wrap.textContent = '';

  if (!state.now.length) {
    wrap.append(el('div', 'empty', 'nothing in progress. add a row.'));
    return;
  }

  state.now.forEach((row, index) => {
    const line = el('div', 'now-row');
    const label = el('input', 'now-label');
    label.type = 'text';
    label.value = row.label ?? '';
    label.placeholder = 'label';
    label.setAttribute('aria-label', `row ${index + 1} label`);

    const value = el('input', 'now-value');
    value.type = 'text';
    value.value = row.value ?? '';
    value.placeholder = 'value';
    value.setAttribute('aria-label', `row ${index + 1} value`);

    const remove = el('button', 'remove', '×');
    remove.type = 'button';
    remove.title = 'remove row';
    remove.addEventListener('click', () => {
      state.now.splice(index, 1);
      renderNow();
    });

    line.append(label, value, remove);
    wrap.append(line);
  });
}

$('#now-add').addEventListener('click', () => {
  state.now.push({ label: '', value: '' });
  renderNow();
  const inputs = $$('.now-label');
  inputs[inputs.length - 1]?.focus();
});

$('#now-save').addEventListener('click', async () => {
  const rows = $$('.now-row')
    .map((line) => ({
      label: $('.now-label', line)?.value.trim() ?? '',
      value: $('.now-value', line)?.value.trim() ?? '',
    }))
    .filter((row) => row.label || row.value);

  try {
    state.now = await api('/api/now', { method: 'PUT', body: rows });
    renderNow();
    toast('now saved');
  } catch (error) {
    toast(error.message, false);
  }
});

/* ------------------------------------------------------------------ */
/* resume                                                              */
/* ------------------------------------------------------------------ */

function bind(object, key, input) {
  input.value = object[key] ?? '';
  input.addEventListener('input', () => {
    object[key] = input.value;
  });
}

function bindResumeHeader() {
  const resume = state.resume;
  resume.contact = resume.contact ?? {};
  bind(resume, 'name', $('#res-name'));
  bind(resume, 'headline', $('#res-headline'));
  bind(resume, 'summary', $('#res-summary'));
  bind(resume.contact, 'location', $('#res-location'));
  bind(resume.contact, 'email', $('#res-email'));
  bind(resume.contact, 'github', $('#res-github'));
  bind(resume.contact, 'linkedin', $('#res-linkedin'));
}

function entryField(label, value, onInput, multiline = false) {
  const wrap = el('div');
  wrap.append(el('span', 'label', label));
  const input = multiline ? el('textarea') : el('input');
  if (multiline) input.rows = 3;
  else input.type = 'text';
  input.value = value ?? '';
  input.placeholder = label;
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => onInput(input.value));
  wrap.append(input);
  return wrap;
}

function iconButton(symbol, title, onClick, danger = false) {
  const button = el('button', 'icon' + (danger ? ' del' : ''), symbol);
  button.type = 'button';
  button.title = title;
  button.setAttribute('aria-label', title);
  button.addEventListener('click', onClick);
  return button;
}

function makeEntry(section, entry, index) {
  const card = el('div', 'entry-card');
  const head = el('div', 'entry-head');
  head.append(el('span', 'label', `entry ${index + 1}`));
  head.append(iconButton('↑', 'move up', () => move(section.entries, index, -1, renderResume)));
  head.append(iconButton('↓', 'move down', () => move(section.entries, index, 1, renderResume)));
  head.append(iconButton('×', 'remove entry', () => {
    section.entries.splice(index, 1);
    renderResume();
  }, true));
  card.append(head);

  card.append(entryField('head', entry.head, (value) => (entry.head = value)));
  card.append(entryField('meta', entry.meta, (value) => (entry.meta = value)));
  card.append(entryField('body', entry.body, (value) => (entry.body = value), true));
  return card;
}

function renderResume() {
  const sections = state.resume.sections ?? [];
  const wrap = $('#resume-sections');
  wrap.textContent = '';

  sections.forEach((section, index) => {
    const card = el('div', 'sec-card');
    const head = el('div', 'sec-head');

    const title = el('input');
    title.type = 'text';
    title.value = section.title ?? '';
    title.placeholder = 'section title';
    title.setAttribute('aria-label', `section ${index + 1} title`);
    title.addEventListener('input', () => (section.title = title.value));

    head.append(title);
    head.append(iconButton('↑', 'move section up', () => move(sections, index, -1, renderResume)));
    head.append(iconButton('↓', 'move section down', () => move(sections, index, 1, renderResume)));
    head.append(iconButton('×', 'remove section', () => {
      sections.splice(index, 1);
      renderResume();
    }, true));
    card.append(head);

    (section.entries ?? []).forEach((entry, entryIndex) => {
      card.append(makeEntry(section, entry, entryIndex));
    });

    const addEntry = el('button', 'ghost', '+ entry');
    addEntry.type = 'button';
    addEntry.addEventListener('click', () => {
      section.entries = section.entries ?? [];
      section.entries.push({ head: '', meta: '', body: '' });
      renderResume();
    });
    card.append(addEntry);

    wrap.append(card);
  });
}

$('#resume-add-section').addEventListener('click', () => {
  state.resume.sections = state.resume.sections ?? [];
  state.resume.sections.push({ title: 'new section', entries: [] });
  renderResume();
});

$('#resume-save').addEventListener('click', async () => {
  try {
    state.resume = await api('/api/resume', { method: 'PUT', body: state.resume });
    toast('resume saved');
  } catch (error) {
    toast(error.message, false);
  }
});

/* ------------------------------------------------------------------ */
/* site                                                                */
/* ------------------------------------------------------------------ */

function bindSite() {
  bind(state.site, 'handle', $('#site-handle'));
  bind(state.site, 'host', $('#site-host'));
  bind(state.site, 'name', $('#site-name'));
  bind(state.site, 'bio', $('#site-bio'));
  bind(state.site, 'email', $('#site-email'));
  bind(state.site, 'resumeUpdated', $('#site-resume-updated'));
  bind(state.site, 'github', $('#site-github'));
  bind(state.site, 'linkedin', $('#site-linkedin'));
}

$('#site-save').addEventListener('click', async () => {
  try {
    state.site = await api('/api/site', { method: 'PUT', body: state.site });
    toast('site saved');
  } catch (error) {
    toast(error.message, false);
  }
});

/* ------------------------------------------------------------------ */
/* tabs / publish                                                      */
/* ------------------------------------------------------------------ */

function showTab(tab) {
  currentTab = tab;
  $$('.tabs button').forEach((button) => button.classList.toggle('on', button.dataset.tab === tab));
  $$('.panel').forEach((panel) => panel.classList.toggle('on', panel.dataset.panel === tab));
  document.title = `${tab} — admin`;
}

$$('.tabs button').forEach((button) => {
  button.addEventListener('click', () => {
    showTab(button.dataset.tab);
    history.replaceState(null, '', `#${button.dataset.tab}`);
    if (button.dataset.tab === 'resume') renderResume();
    if (button.dataset.tab === 'now') renderNow();
  });
});

$('#publish').addEventListener('click', async () => {
  const dialog = $('#publish-dialog');
  const output = $('#publish-output');
  output.textContent = 'running git add / commit / push…';
  dialog.showModal();

  try {
    const result = await api('/api/publish', { method: 'POST' });
    output.textContent = result.steps
      .map((step) => `$ ${step.label}\n${step.output || '(no output)'}`)
      .join('\n\n') + `\n\n${result.hint}`;
  } catch (error) {
    output.textContent = `error: ${error.message}`;
  }
});

$('#publish-close').addEventListener('click', () => $('#publish-dialog').close());

document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    $(`.panel.on [data-save]`)?.click();
  }
});

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */

(async function init() {
  try {
    await loadState();
    bindResumeHeader();
    bindSite();
    renderLog();
    renderProjects();
    renderNow();
    renderResume();
    fillLog(null);
    fillProject(null);
    const fromHash = location.hash.slice(1);
    if (['log', 'projects', 'now', 'resume', 'site'].includes(fromHash)) showTab(fromHash);
  } catch (error) {
    toast(`could not reach the admin server: ${error.message}`, false);
  }
})();
