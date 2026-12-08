const statuses = ['new', 'in_progress', 'done'];
const byTitle = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

export const state = {
  projects: [],
  query: '',
  filter: 'all',
  sort: 'default',
  theme: null,
  phase: 'loading',
  actionMessage: '',
  storageWarning: '',
};

export function isProjectList(projects) {
  if (!Array.isArray(projects)) return false;

  const ids = new Set();
  for (const project of projects) {
    if (!project || typeof project !== 'object') return false;

    const { id, title, description, status, progress } = project;
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) return false;
    if (typeof title !== 'string' || typeof description !== 'string') return false;
    if (!statuses.includes(status) || !Number.isInteger(progress)) return false;
    if (status === 'new' && progress !== 0) return false;
    if (status === 'done' && progress !== 100) return false;
    if (status === 'in_progress' && (progress < 1 || progress > 99)) return false;

    ids.add(id);
  }
  return true;
}

export function getVisibleProjects() {
  const query = state.query.trim().toLocaleLowerCase('ru');

  const visible = state.projects.filter(({ title, description, status }) => {
    const matchesStatus = state.filter === 'all' || status === state.filter;
    return matchesStatus && (
      title.toLocaleLowerCase('ru').includes(query)
      || description.toLocaleLowerCase('ru').includes(query)
    );
  });

  if (state.sort === 'title') {
    visible.sort((first, second) => byTitle.compare(first.title, second.title));
  } else if (state.sort === 'progress') {
    visible.sort((first, second) => second.progress - first.progress);
  }

  return visible;
}

export function getStats() {
  return {
    total: state.projects.length,
    working: state.projects.filter(({ status }) => status === 'in_progress').length,
    done: state.projects.filter(({ status }) => status === 'done').length,
  };
}

export function addProject(title, description) {
  let id;
  do {
    id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');
  } while (state.projects.some((project) => project.id === id));

  state.projects.push({ id, title, description, status: 'new', progress: 0 });
}

export function changeStatus(id, status) {
  const project = state.projects.find((item) => item.id === id);
  if (!project || project.status === status || !statuses.includes(status)) return;

  project.status = status;
  if (status === 'new') project.progress = 0;
  if (status === 'done') project.progress = 100;
  if (status === 'in_progress' && (project.progress < 1 || project.progress > 99)) {
    project.progress = 50;
  }
  return project;
}

export function removeProject(id) {
  state.projects = state.projects.filter((project) => project.id !== id);
}
