import { state, isProjectList, addProject, changeStatus, removeProject } from './state.js';
import { readStorage, writeStorage } from './storage.js';
import { colorScheme, render, renderTheme } from './render.js';

const query = document.querySelector('#query');
const filter = document.querySelector('#filter');
const sort = document.querySelector('#sort');
const add = document.querySelector('#add');
const refresh = document.querySelector('#refresh');
const retry = document.querySelector('#retry');
const list = document.querySelector('#projects');
const dialog = document.querySelector('#dialog');
const form = document.querySelector('#form');
const fields = [form.elements.title, form.elements.description];
const minimumLoadingDuration = 450;
let hasUnsavedChanges = false;

async function loadProjects() {
  const updating = state.phase === 'success' || state.phase === 'refresh-error';
  const minimumWait = new Promise((resolve) => setTimeout(resolve, minimumLoadingDuration));
  state.phase = updating ? 'refreshing' : 'loading';
  state.actionMessage = '';
  render();

  let nextPhase = updating ? 'refresh-error' : 'error';
  try {
    if (hasUnsavedChanges) {
      saveProjects();
      if (hasUnsavedChanges) return;
    }

    const saved = readStorage();
    state.storageWarning = saved.warning ?? '';
    if (saved.data) {
      state.projects = saved.data.projects;
    } else {
      const response = await fetch('./data/projects.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const projects = await response.json();
      if (!isProjectList(projects)) throw new Error('Неверная структура проектов');
      state.projects = projects;
    }
    state.theme = saved.data?.theme ?? null;
    nextPhase = 'success';
    if (updating) state.actionMessage = 'Данные обновлены.';
  } catch {
    state.actionMessage = '';
  } finally {
    await minimumWait;
    state.phase = nextPhase;
    render();
  }
}

function saveProjects() {
  state.storageWarning = writeStorage(state.projects, state.theme);
  hasUnsavedChanges = Boolean(state.storageWarning);
}

function saveAndRender(message) {
  saveProjects();
  state.actionMessage = hasUnsavedChanges ? message : `${message} Данные сохранены.`;
  render();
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

function submitProject(event) {
  event.preventDefault();
  const values = fields.map((field) => field.value.trim());
  const errors = fields.map((field, index) => validateField(field, values[index]));
  fields.forEach((field, index) => setFieldError(field, errors[index]));

  const firstError = errors.findIndex(Boolean);
  if (firstError !== -1) {
    fields[firstError].focus();
    return;
  }

  addProject(...values);
  form.reset();
  clearFilters();
  dialog.close();
  saveAndRender(`Проект «${values[0]}» создан.`);
}

function updateProjectStatus(event) {
  const select = event.target.closest('[data-action="status"]');
  if (!select || !list.contains(select)) return;

  const card = select.closest('.project');
  const index = [...list.children].indexOf(card);
  const project = changeStatus(card.dataset.id, select.value);
  if (!project) return;

  const statusLabel = select.selectedOptions[0].textContent;
  saveAndRender(`Статус проекта «${project.title}» изменён на «${statusLabel}». Прогресс — ${project.progress}%.`);

  const updatedCard = [...list.children].find((item) => item.dataset.id === card.dataset.id);
  const neighbor = updatedCard ?? list.children[index] ?? list.lastElementChild;
  (neighbor?.querySelector('[data-action="status"]') ?? add).focus();
}

function deleteProject(event) {
  const button = event.target.closest('[data-action="delete"]');
  if (!button || !list.contains(button)) return;

  const card = button.closest('.project');
  const project = state.projects.find(({ id }) => id === card.dataset.id);
  if (!project || !window.confirm(`Удалить проект «${project.title}»?`)) return;

  const index = [...list.children].indexOf(card);
  removeProject(project.id);
  saveAndRender(`Проект «${project.title}» удалён.`);
  (list.children[index] ?? list.lastElementChild ?? add).focus();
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

  for (const button of [refresh, retry]) {
    button.addEventListener('click', async () => {
      const firstLoad = state.phase === 'error';
      await loadProjects();
      if (state.phase !== 'success') retry.focus();
      else (firstLoad ? query : refresh).focus();
    });
  }

  add.addEventListener('click', () => {
    form.reset();
    for (const field of fields) setFieldError(field, '');
    dialog.showModal();
  });
  document.querySelector('#cancel').addEventListener('click', () => dialog.close());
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
  list.addEventListener('click', deleteProject);
  document.querySelector('#theme').addEventListener('click', () => {
    state.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    saveAndRender('Тема изменена.');
  });
  colorScheme.addEventListener('change', renderTheme);
}

bindEvents();
loadProjects();
