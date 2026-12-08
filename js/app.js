import { state, isProjectList, addProject, changeStatus, removeProject } from './state.js';
import { readStorage, writeStorage } from './storage.js';
import { colorScheme, render, renderTheme } from './render.js';

const query = document.querySelector('#query');
const filter = document.querySelector('#filter');
const sort = document.querySelector('#sort');
const add = document.querySelector('#add');
const retry = document.querySelector('#retry');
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
const savingDuration = 450;
const creationMessages = {
  saving: 'Сохранение проекта…',
  success: 'Проект создан. Данные сохранены, список обновлён.',
};

async function loadProjects() {
  state.phase = 'loading';
  const saved = readStorage();
  state.storageWarning = saved.warning ?? '';
  render();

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
    state.phase = 'success';
  } catch {
    state.phase = 'error';
  }

  render();
}

function saveAndRender({ inDialog = false } = {}) {
  const warning = writeStorage(state.projects, state.theme);
  state.storageWarning = inDialog ? '' : warning;
  render();
  return warning;
}

function clearFilters() {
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
  await new Promise((resolve) => setTimeout(resolve, savingDuration));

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
  query.addEventListener('input', () => {
    state.query = query.value;
    render();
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

  retry.addEventListener('click', async () => {
    await loadProjects();
    (state.phase === 'success' ? query : retry).focus();
  });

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
loadProjects();
