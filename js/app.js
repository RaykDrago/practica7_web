import { state, isProjectList, addProject, changeStatus, removeProject } from './state.js';
import { readStorage, writeStorage } from './storage.js';
import { colorScheme, render, renderTheme } from './render.js';

const query = document.querySelector('#query');
const filter = document.querySelector('#filter');
const sort = document.querySelector('#sort');
const add = document.querySelector('#add');
const list = document.querySelector('#projects');
const dialog = document.querySelector('#dialog');
const form = document.querySelector('#form');
const fields = [form.elements.title, form.elements.description];
const formError = document.querySelector('#form-error');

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
      const response = await fetch('./data/projects.json');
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

function saveAndRender() {
  state.storageWarning = writeStorage(state.projects, state.theme);
  render();
}

function clearFilters() {
  state.query = '';
  state.filter = 'all';
}

function clearFormError() {
  formError.textContent = '';
  for (const field of fields) field.removeAttribute('aria-invalid');
}

function submitProject(event) {
  event.preventDefault();
  clearFormError();
  const values = fields.map((field) => field.value.trim());
  const invalid = fields.find((field, index) => {
    const length = values[index].length;
    return length < field.minLength || length > field.maxLength;
  });

  if (invalid) {
    invalid.setAttribute('aria-invalid', 'true');
    formError.textContent = invalid === fields[0]
      ? 'Введите название от 3 до 80 символов.'
      : 'Введите описание от 5 до 240 символов.';
    invalid.focus();
    return;
  }

  addProject(...values);
  form.reset();
  clearFilters();
  dialog.close();
  saveAndRender();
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

function deleteProject(event) {
  const button = event.target.closest('[data-action="delete"]');
  if (!button || !list.contains(button)) return;

  const card = button.closest('.project');
  const project = state.projects.find(({ id }) => id === card.dataset.id);
  if (!project || !window.confirm(`Удалить проект «${project.title}»?`)) return;

  const index = [...list.children].indexOf(card);
  removeProject(project.id);
  saveAndRender();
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

  const retry = document.querySelector('#retry');
  retry.addEventListener('click', async () => {
    await loadProjects();
    (state.phase === 'success' ? query : retry).focus();
  });

  add.addEventListener('click', () => {
    form.reset();
    clearFormError();
    dialog.showModal();
  });
  document.querySelector('#cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (!dialog.open) add.focus();
  });
  form.addEventListener('input', clearFormError);
  form.addEventListener('submit', submitProject);

  list.addEventListener('change', updateProjectStatus);
  list.addEventListener('click', deleteProject);
  document.querySelector('#theme').addEventListener('click', () => {
    state.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    saveAndRender();
  });
  colorScheme.addEventListener('change', renderTheme);
}

bindEvents();
loadProjects();
