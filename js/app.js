import { state, isProjectList, getVisibleProjects, addProject, changeStatus, removeProject } from './state.js';
import { readStorage, writeStorage, hadLoadFailure, rememberLoadFailure } from './storage.js';
import { colorScheme, render, renderTheme } from './render.js';

const query = document.querySelector('#query');
const searchForm = document.querySelector('#search-form');
const searchDialog = document.querySelector('#search-dialog');
const searchStatus = document.querySelector('#search-status');
const searchResults = document.querySelector('#search-results');
const closeSearchButton = document.querySelector('#close-search');
const filter = document.querySelector('#filter');
const sort = document.querySelector('#sort');
const add = document.querySelector('#add');
const retry = document.querySelector('#retry');
const loadDialog = document.querySelector('#load-dialog');
const loadStatus = document.querySelector('#load-status');
const loadDialogError = document.querySelector('#load-dialog-error');
const retryInDialog = document.querySelector('#retry-in-dialog');
const closeLoadButton = document.querySelector('#close-load');
const list = document.querySelector('#projects');
const dialog = document.querySelector('#dialog');
const form = document.querySelector('#form');
const fields = [form.elements.title, form.elements.description];
const creationFields = document.querySelector('#creation-fields');
const creationStatus = document.querySelector('#creation-status');
const creationError = document.querySelector('#creation-error');
const createButton = document.querySelector('#create');
const closeButton = document.querySelector('#cancel');
const deleteDialog = document.querySelector('#delete-dialog');
const deleteQuestion = document.querySelector('#delete-question');
const deleteStatus = document.querySelector('#delete-status');
const deleteError = document.querySelector('#delete-error');
const confirmDeleteButton = document.querySelector('#confirm-delete');
const closeDeleteButton = document.querySelector('#close-delete');
let deletion = null;
let searchAttempt = 0;
const feedbackDuration = 450;
const creationMessages = {
  saving: 'Сохранение проекта…',
  success: 'Проект создан. Данные сохранены, список обновлён.',
};

function waitForFeedback() {
  return new Promise((resolve) => setTimeout(resolve, feedbackDuration));
}

async function loadProjects({ retrying = false } = {}) {
  const minimumWait = retrying ? waitForFeedback() : null;
  state.phase = 'loading';
  const saved = readStorage();
  state.storageWarning = saved.warning ?? '';
  render();

  let phase = 'error';
  try {
    if (saved.data) {
      state.projects = saved.data.projects;
      state.theme = saved.data.theme;
    } else {
      const response = await fetch('./data/projects.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const projects = await response.json();
      if (!isProjectList(projects)) throw new Error('Неверная структура проектов');
      state.projects = projects;
    }
    phase = 'success';
  } catch {
    // Состояние ошибки отображается после завершения попытки.
  }

  if (minimumWait) await minimumWait;
  state.phase = phase;
  rememberLoadFailure(phase === 'error');
  render();
}

function showLoadPhase(phase) {
  const loading = phase === 'loading';
  const success = phase === 'success';
  loadStatus.classList.toggle('dialog-pending', loading);
  loadStatus.classList.toggle('dialog-success', success);
  loadStatus.textContent = loading ? 'Повторная загрузка проектов…' : success ? 'Все проекты успешно загружены.' : '';
  loadDialogError.textContent = phase === 'error' ? 'Не удалось загрузить проекты.' : '';
  retryInDialog.hidden = phase !== 'error';
  closeLoadButton.textContent = success ? 'Готово' : 'Закрыть';
}

function focusAfterLoadDialog() {
  if (loadDialog.open) return;
  if (state.phase === 'success') query.focus();
  if (state.phase === 'error') retry.focus();
}

async function retryLoad() {
  if (state.phase !== 'error') return;

  showLoadPhase('loading');
  if (!loadDialog.open) loadDialog.showModal();
  closeLoadButton.focus();
  await loadProjects({ retrying: true });

  if (loadDialog.open) {
    showLoadPhase(state.phase);
    (state.phase === 'success' ? closeLoadButton : retryInDialog).focus();
  } else if (document.activeElement === document.body) {
    focusAfterLoadDialog();
  }
}

async function startProjectList() {
  const recovering = hadLoadFailure();
  await loadProjects();
  if (recovering && state.phase === 'success') {
    showLoadPhase('success');
    loadDialog.showModal();
  }
}

async function submitSearch(event) {
  event.preventDefault();
  if (state.phase !== 'success' || searchDialog.open) return;

  const keyword = query.value.trim();
  if (!keyword) {
    state.query = '';
    render();
    return;
  }

  const attempt = ++searchAttempt;
  searchStatus.textContent = 'Поиск проектов…';
  searchStatus.classList.remove('dialog-success');
  searchStatus.classList.add('dialog-pending');
  searchResults.replaceChildren();
  searchResults.hidden = true;
  closeSearchButton.textContent = 'Закрыть';
  searchDialog.showModal();
  await waitForFeedback();
  if (!searchDialog.open || attempt !== searchAttempt) return;

  state.query = keyword;
  const projects = getVisibleProjects();
  render();
  searchStatus.classList.remove('dialog-pending');
  searchStatus.classList.toggle('dialog-success', projects.length > 0);
  if (projects.length) {
    searchStatus.textContent = `Найдено проектов — ${projects.length}.`;
    const titles = projects.map(({ title }) => {
      const item = document.createElement('li');
      item.textContent = title;
      return item;
    });
    searchResults.replaceChildren(...titles);
    searchResults.hidden = false;
    closeSearchButton.textContent = 'Показать проекты';
  } else {
    searchStatus.textContent = 'Проекты не найдены.';
    closeSearchButton.textContent = 'Изменить запрос';
  }
}

function saveAndRender({ inDialog = false } = {}) {
  const warning = writeStorage(state.projects, state.theme);
  state.storageWarning = inDialog ? '' : warning;
  render();
  return warning;
}

function clearFilters() {
  query.value = '';
  state.query = '';
  state.filter = 'all';
}

function setFieldError(field, message) {
  document.getElementById(`${field.name}-error`).textContent = message;
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

function validateField(field, value) {
  if (value.length > field.maxLength) {
    return `Максимум ${field.maxLength} символов.`;
  }

  const letters = value.match(/\p{L}/gu)?.length ?? 0;
  if (letters < field.minLength) {
    return `Введите минимум ${field.minLength} букв. Сейчас ${letters}.`;
  }
  return '';
}

function showCreationPhase(phase, error = '') {
  const editing = phase === 'editing';
  const saving = phase === 'saving';
  const done = phase === 'success';
  form.dataset.phase = phase;
  for (const field of fields) field.readOnly = !editing;
  creationFields.hidden = done;
  createButton.hidden = done;
  createButton.disabled = saving;
  createButton.textContent = phase === 'error' ? 'Повторить сохранение' : 'Создать';
  closeButton.disabled = saving;
  closeButton.textContent = editing ? 'Отмена' : done ? 'Готово' : 'Закрыть';
  creationStatus.textContent = creationMessages[phase] ?? '';
  creationStatus.classList.toggle('dialog-pending', saving);
  creationError.textContent = error;
}

async function submitProject(event) {
  event.preventDefault();
  const { phase } = form.dataset;
  if (phase !== 'editing' && phase !== 'error') return;

  const values = fields.map((field) => field.value.trim());
  if (phase === 'editing') {
    const errors = fields.map((field, index) => validateField(field, values[index]));
    fields.forEach((field, index) => setFieldError(field, errors[index]));

    const firstError = errors.findIndex(Boolean);
    if (firstError !== -1) {
      fields[firstError].focus();
      return;
    }
  }

  showCreationPhase('saving');
  creationStatus.focus();
  await waitForFeedback();

  if (phase === 'editing') {
    addProject(...values);
    clearFilters();
  }
  const warning = saveAndRender({ inDialog: true });
  if (warning) {
    showCreationPhase('error', `Проект добавлен в список. ${warning}`);
    createButton.focus();
  } else {
    form.reset();
    showCreationPhase('success');
    closeButton.focus();
  }
}

function updateProjectStatus(event) {
  const select = event.target.closest('[data-action="status"]');
  if (!select || !list.contains(select)) return;

  const card = select.closest('.project');
  const index = [...list.children].indexOf(card);
  changeStatus(card.dataset.id, select.value);
  saveAndRender();

  const updatedCard = [...list.children].find((item) => item.dataset.id === card.dataset.id);
  const neighbor = updatedCard ?? list.children[index] ?? list.lastElementChild;
  (neighbor?.querySelector('[data-action="status"]') ?? add).focus();
}

function openDeleteDialog(event) {
  const button = event.target.closest('[data-action="delete"]');
  if (!button || !list.contains(button) || deleteDialog.open) return;

  const card = button.closest('.project');
  const project = state.projects.find(({ id }) => id === card.dataset.id);
  if (!project) return;

  deletion = {
    id: project.id,
    index: [...list.children].indexOf(card),
    button,
    removed: false,
  };
  deleteQuestion.textContent = `Удалить проект «${project.title}»?`;
  deleteStatus.textContent = '';
  deleteError.textContent = '';
  confirmDeleteButton.textContent = 'Удалить';
  confirmDeleteButton.hidden = false;
  closeDeleteButton.textContent = 'Отмена';
  deleteDialog.showModal();
}

function confirmDeletion() {
  if (!deletion || !deleteDialog.open || confirmDeleteButton.hidden) return;

  if (!deletion.removed) {
    removeProject(deletion.id);
    deletion.removed = true;
  }
  const warning = saveAndRender({ inDialog: true });
  deleteQuestion.textContent = '';
  deleteStatus.textContent = warning ? '' : 'Проект успешно удалён.';
  deleteError.textContent = warning
    ? 'Проект удалён из списка. Не удалось сохранить удаление. После перезагрузки проект может появиться снова.'
    : '';
  confirmDeleteButton.hidden = !warning;
  confirmDeleteButton.textContent = 'Повторить сохранение';
  closeDeleteButton.textContent = warning ? 'Закрыть' : 'Готово';
  (warning ? confirmDeleteButton : closeDeleteButton).focus();
}

function restoreDeletionFocus() {
  if (deleteDialog.open || !deletion) return;

  const { removed, index, button } = deletion;
  deletion = null;
  const target = removed
    ? list.children[index] ?? list.lastElementChild ?? add
    : button;
  target.focus();
}

function bindEvents() {
  searchForm.addEventListener('submit', submitSearch);
  query.addEventListener('input', () => {
    if (query.value.trim() || !state.query) return;
    state.query = '';
    render();
  });
  closeSearchButton.addEventListener('click', () => searchDialog.close());
  searchDialog.addEventListener('close', () => {
    if (!searchDialog.open) query.focus();
  });
  filter.addEventListener('change', () => {
    state.filter = filter.value;
    render();
  });
  sort.addEventListener('change', () => {
    state.sort = sort.value;
    render();
  });
  document.querySelector('#reset').addEventListener('click', () => {
    clearFilters();
    render();
    query.focus();
  });

  retry.addEventListener('click', retryLoad);
  retryInDialog.addEventListener('click', retryLoad);
  closeLoadButton.addEventListener('click', () => loadDialog.close());
  loadDialog.addEventListener('close', focusAfterLoadDialog);

  add.addEventListener('click', () => {
    form.reset();
    for (const field of fields) setFieldError(field, '');
    showCreationPhase('editing');
    dialog.showModal();
  });
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (form.dataset.phase === 'saving') event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) add.focus();
  });
  form.addEventListener('input', ({ target }) => {
    if (target.hasAttribute('aria-invalid')) {
      setFieldError(target, validateField(target, target.value.trim()));
    }
  });
  form.addEventListener('submit', submitProject);

  list.addEventListener('change', updateProjectStatus);
  list.addEventListener('click', openDeleteDialog);
  confirmDeleteButton.addEventListener('click', confirmDeletion);
  closeDeleteButton.addEventListener('click', () => deleteDialog.close());
  deleteDialog.addEventListener('close', restoreDeletionFocus);
  document.querySelector('#theme').addEventListener('click', () => {
    state.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    saveAndRender();
  });
  colorScheme.addEventListener('change', renderTheme);
}

bindEvents();
startProjectList();
