import { state, getVisibleProjects, getStats } from './state.js';

const template = document.querySelector('#project-template');
const list = document.querySelector('#projects');
const query = document.querySelector('#query');
const filter = document.querySelector('#filter');
const sort = document.querySelector('#sort');
const add = document.querySelector('#add');
const refresh = document.querySelector('#refresh');
const retry = document.querySelector('#retry');
const reset = document.querySelector('#reset');
const feedback = document.querySelector('.feedback');
const message = document.querySelector('#message');
const loadError = document.querySelector('#load-error');
const actionMessage = document.querySelector('#action-message');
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
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
}

function renderCard(project, disabled) {
  const fragment = template.content.cloneNode(true);
  const status = fragment.querySelector('select');
  fragment.querySelector('.project').dataset.id = project.id;
  fragment.querySelector('h2').textContent = project.title;
  fragment.querySelector('.description').textContent = project.description;
  status.value = project.status;
  status.disabled = disabled;
  fragment.querySelector('[data-action="delete"]').disabled = disabled;
  fragment.querySelector('progress').value = project.progress;
  fragment.querySelector('.percent').textContent = `${project.progress}%`;
  return fragment;
}

function updateMessage(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

export function render() {
  const { phase } = state;
  const loading = phase === 'loading' || phase === 'refreshing';
  const failed = phase === 'error' || phase === 'refresh-error';
  const ready = phase === 'success' || phase === 'refresh-error';
  const showProjects = ready || phase === 'refreshing';
  const projects = showProjects ? getVisibleProjects() : [];
  const hasFilters = Boolean(state.query.trim()) || state.filter !== 'all';
  const stats = getStats();

  renderTheme();
  if (query.value !== state.query) query.value = state.query;
  filter.value = state.filter;
  sort.value = state.sort;
  for (const control of [query, filter, sort, add, themeButton]) control.disabled = !ready;

  for (const [name, element] of Object.entries(counts)) {
    element.textContent = showProjects ? stats[name] : '—';
  }

  let statusMessage = 'Проекты загружены.';
  let errorMessage = '';
  let tone = 'success';
  if (loading) {
    statusMessage = phase === 'loading' ? 'Загрузка проектов…' : 'Обновление проектов…';
    tone = 'loading';
  } else if (failed) {
    statusMessage = '';
    errorMessage = phase === 'error'
      ? 'Не удалось загрузить проекты.'
      : 'Не удалось обновить проекты. Показаны текущие данные.';
    tone = 'error';
  } else if (!projects.length) {
    statusMessage = hasFilters
      ? 'По заданным условиям ничего не найдено.'
      : 'Проектов пока нет. Создайте первый проект.';
    tone = 'empty';
  }
  feedback.dataset.tone = tone;
  updateMessage(message, statusMessage);
  updateMessage(loadError, errorMessage);
  updateMessage(actionMessage, state.actionMessage);
  updateMessage(storageWarning, state.storageWarning);

  refresh.hidden = phase !== 'success' && phase !== 'refreshing';
  refresh.disabled = loading;
  retry.hidden = !failed;
  reset.hidden = !(ready && !projects.length && hasFilters);
  list.setAttribute('aria-busy', String(loading));
  list.replaceChildren(...projects.map((project) => renderCard(project, !ready)));
}
