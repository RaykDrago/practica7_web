import { state, getVisibleProjects, getStats } from './state.js';

const template = document.querySelector('#project-template');
const list = document.querySelector('#projects');
const query = document.querySelector('#query');
const searchSubmit = document.querySelector('#search-submit');
const filter = document.querySelector('#filter');
const sort = document.querySelector('#sort');
const add = document.querySelector('#add');
const retry = document.querySelector('#retry');
const reset = document.querySelector('#reset');
const message = document.querySelector('#message');
const loadError = document.querySelector('#load-error');
const storageWarning = document.querySelector('#storage-warning');
const themeButton = document.querySelector('#theme');
const counts = {
  total: document.querySelector('#total'),
  working: document.querySelector('#working'),
  done: document.querySelector('#done'),
};

export const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');

export function renderTheme() {
  const theme = state.theme ?? (colorScheme.matches ? 'dark' : 'light');
  const isDark = theme === 'dark';
  document.documentElement.dataset.theme = theme;
  themeButton.textContent = isDark ? 'Светлая тема' : 'Тёмная тема';
  themeButton.setAttribute('aria-pressed', String(isDark));
}

function renderCard(project) {
  const fragment = template.content.cloneNode(true);
  fragment.querySelector('.project').dataset.id = project.id;
  fragment.querySelector('h2').textContent = project.title;
  fragment.querySelector('.description').textContent = project.description;
  fragment.querySelector('select').value = project.status;
  fragment.querySelector('progress').value = project.progress;
  fragment.querySelector('.percent').textContent = `${project.progress}%`;
  return fragment;
}

export function render() {
  const ready = state.phase === 'success';
  const projects = ready ? getVisibleProjects() : [];
  const hasFilters = Boolean(state.query.trim()) || state.filter !== 'all';
  const stats = getStats();

  renderTheme();
  filter.value = state.filter;
  sort.value = state.sort;
  for (const control of [query, searchSubmit, filter, sort, add, themeButton]) control.disabled = !ready;

  for (const [name, element] of Object.entries(counts)) {
    element.textContent = ready ? stats[name] : '—';
  }

  let statusMessage = '';
  if (state.phase === 'loading') {
    statusMessage = 'Загрузка проектов…';
  } else if (ready && !projects.length) {
    statusMessage = hasFilters
      ? 'По заданным условиям ничего не найдено.'
      : 'Проектов пока нет. Создайте первый проект.';
  }
  message.textContent = statusMessage;
  loadError.textContent = state.phase === 'error' ? 'Не удалось загрузить проекты.' : '';
  storageWarning.textContent = state.storageWarning;

  retry.hidden = state.phase !== 'error';
  reset.hidden = !(ready && !projects.length && hasFilters);
  list.setAttribute('aria-busy', String(state.phase === 'loading'));
  list.replaceChildren(...projects.map(renderCard));
}
