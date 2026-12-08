import { isProjectList } from './state.js';

const KEY = 'project-hub:v1';

export function readStorage() {
  let value;
  try {
    value = localStorage.getItem(KEY);
  } catch {
    return { warning: 'Локальное хранилище недоступно. Загружаем исходные проекты.' };
  }

  if (value === null) return {};

  try {
    const saved = JSON.parse(value);
    if (saved && isProjectList(saved.projects) && [null, 'light', 'dark'].includes(saved.theme)) {
      return { data: saved };
    }
  } catch {
    // Ошибка разбора обрабатывается так же, как неверная структура.
  }

  return { warning: 'Сохранённые данные повреждены. Загружаем исходные проекты.' };
}

export function writeStorage(projects, theme) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ projects, theme }));
    return '';
  } catch {
    return 'Не удалось сохранить изменения. Они доступны до перезагрузки страницы.';
  }
}
