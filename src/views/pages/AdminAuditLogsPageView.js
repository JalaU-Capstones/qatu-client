import { authRedirectStore } from '../../store/authRedirectStore.js';
import { authStore } from '../../store/authStore.js';
import { formatFullDateTime } from '../../utils/formatRelativeTime.js';
import { AdminAuditLogsViewModel } from '../../viewmodels/pages/AdminAuditLogsViewModel.js';

const EVENT_TYPES = Object.freeze([
  'security.authentication',
  'security.authorization',
  'security.account',
  'business.state',
  'admin.mutation',
  'admin.export',
]);

const ACTIONS = Object.freeze([
  'authentication.succeeded',
  'authentication.failed',
  'role.assigned',
  'role.revoked',
  'authorization.denied',
  'account.status.changed',
  'account.security.changed',
  'account.registered',
  'account.profile.updated',
  'account.avatar.uploaded',
  'seller_application.submitted',
  'business.resource.changed',
  'order.created',
  'order.status.changed',
  'payment.status.changed',
  'rating.created',
  'admin.resource.changed',
  'admin.data.exported',
]);

const OUTCOMES = Object.freeze(['success', 'failure', 'denied']);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function selectOptions(select, values, placeholder) {
  const initial = document.createElement('option');
  initial.value = '';
  initial.textContent = placeholder;
  select.appendChild(initial);
  for (const value of values) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  }
}

function maskId(value) {
  if (!value) return '—';
  const id = String(value);
  return id.length > 16 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

function formatTimestamp(value) {
  return formatFullDateTime(value) || '—';
}

export class AdminAuditLogsPageView {
  /**
   * @param {Object} [options]
   * @param {AdminAuditLogsViewModel} [options.viewModel]
   * @param {Function|null} [options.onNavigate]
   */
  constructor({ viewModel = new AdminAuditLogsViewModel(), onNavigate = null } = {}) {
    this.viewModel = viewModel;
    this.onNavigate = onNavigate;
    this.element = null;
    this._unsubscribe = null;
  }

  mount(container) {
    this.element = this.render();
    container.appendChild(this.element);
    this._unsubscribe = this.viewModel.subscribe(() => this._update());

    if (!authStore.isAuthenticated()) {
      this._renderLoginGate();
      return this.element;
    }
    if (!authStore.isAdmin()) {
      this._renderForbidden();
      return this.element;
    }

    this._update();
    void this.viewModel.load(1);
    return this.element;
  }

  destroy() {
    if (typeof this._unsubscribe === 'function') {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    this.element?.remove();
    this.element = null;
  }

  render() {
    if (this.element) return this.element;

    const page = el('section', 'q-admin-audit-logs-page');
    page.setAttribute('aria-label', 'Administración de logs de auditoría');

    const container = el('div', 'q-section-container');
    const header = el('header', 'q-admin-audit-logs-header');
    const heading = el('div', 'q-admin-audit-logs-heading');
    heading.append(
      el('h1', 'q-admin-audit-logs-title', 'Logs de auditoría'),
      el(
        'p',
        'q-admin-audit-logs-subtitle',
        'Consulta las acciones y cambios registrados en la plataforma.'
      )
    );
    header.appendChild(heading);

    const filters = this._buildFilters();
    const error = el('div', 'q-admin-audit-logs-error');
    error.dataset.role = 'error';
    error.setAttribute('role', 'alert');

    const content = el('div', 'q-admin-audit-logs-content');
    content.dataset.role = 'content';

    container.append(header, filters, error, content);
    page.appendChild(container);
    this.element = page;
    return page;
  }

  _buildFilters() {
    const panel = el('section', 'q-admin-audit-logs-filters-panel');
    const heading = el('h2', 'q-admin-audit-logs-section-title', 'Filtros');
    const form = el('form', 'q-admin-audit-logs-filters');
    form.setAttribute('aria-label', 'Filtros de logs');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      void this.viewModel.applyFilters(values);
    });

    const fields = el('div', 'q-admin-audit-logs-filter-fields');
    fields.append(
      this._filterSelect('event_type', 'Tipo de evento', EVENT_TYPES, 'Todos los eventos'),
      this._filterSelect('action', 'Acción', ACTIONS, 'Todas las acciones'),
      this._filterInput('actor_id', 'Actor ID', 'UUID del usuario'),
      this._filterInput('entity_type', 'Tipo de entidad', 'p. ej. order'),
      this._filterInput('entity_id', 'Entidad ID', 'UUID del recurso'),
      this._filterInput('from', 'Desde (incl.)', '', 'datetime-local'),
      this._filterInput('to', 'Hasta (excl.)', '', 'datetime-local')
    );

    const actions = el('div', 'q-admin-audit-logs-filter-actions');
    const apply = el('button', 'q-btn q-btn--primary', 'Aplicar');
    apply.type = 'submit';
    const reset = el('button', 'q-btn q-btn--secondary', 'Reset');
    reset.type = 'button';
    reset.addEventListener('click', () => {
      form.reset();
      void this.viewModel.resetFilters();
    });
    actions.append(apply, reset);
    form.append(fields, actions);
    panel.append(heading, form);
    return panel;
  }

  _filterInput(name, label, placeholder, type = 'text') {
    const field = el('label', 'q-admin-audit-logs-field');
    field.appendChild(el('span', 'q-admin-audit-logs-field__label', label));
    const input = document.createElement('input');
    input.className = 'q-admin-audit-logs-input';
    input.name = name;
    input.type = type;
    input.autocomplete = 'off';
    if (placeholder) input.placeholder = placeholder;
    if (type !== 'datetime-local') input.spellcheck = false;
    field.appendChild(input);
    return field;
  }

  _filterSelect(name, label, values, placeholder) {
    const field = el('label', 'q-admin-audit-logs-field');
    field.appendChild(el('span', 'q-admin-audit-logs-field__label', label));
    const select = document.createElement('select');
    select.className = 'q-admin-audit-logs-input';
    select.name = name;
    selectOptions(select, values, placeholder);
    field.appendChild(select);
    return field;
  }

  _update() {
    if (!this.element) return;
    const error = this.element.querySelector('[data-role="error"]');
    const content = this.element.querySelector('[data-role="content"]');
    if (!error || !content) return;

    error.replaceChildren();
    if (this.viewModel.errorMessage) {
      const message = el(
        'div',
        `q-orders-alert ${this.viewModel.isForbidden ? 'q-orders-alert--forbidden' : 'q-orders-alert--error'}`,
        this.viewModel.errorMessage
      );
      error.appendChild(message);
      if (!this.viewModel.isForbidden) {
        const retry = el('button', 'q-btn q-btn--secondary', 'Reintentar');
        retry.type = 'button';
        retry.addEventListener('click', () => void this.viewModel.load());
        error.appendChild(retry);
      }
    }

    if (this.viewModel.isForbidden) {
      this._renderForbidden();
      return;
    }

    content.replaceChildren();
    if (this.viewModel.isLoading && !this.viewModel.logs.length) {
      content.appendChild(el('p', 'q-admin-audit-logs-empty', 'Cargando logs…'));
      return;
    }
    content.append(this._buildSummary(), this._buildTable());
    if (this.viewModel.meta.total_pages > 1) content.appendChild(this._buildPagination());
    content.appendChild(this._buildStatusBar());
  }

  _buildSummary() {
    const logs = this.viewModel.logs;
    const counts = Object.fromEntries(OUTCOMES.map((outcome) => [outcome, 0]));
    for (const log of logs) {
      if (Object.hasOwn(counts, log.outcome)) counts[log.outcome] += 1;
    }

    const summary = el('section', 'q-admin-audit-logs-summary');
    summary.setAttribute('aria-label', 'Resumen de resultados');
    summary.append(
      this._summaryCard('Total de registros', String(this.viewModel.meta.total), 'Coincidencias'),
      this._summaryCard('Correctos', String(counts.success), 'En esta página', 'success'),
      this._summaryCard('Fallidos', String(counts.failure), 'En esta página', 'failure'),
      this._summaryCard('Denegados', String(counts.denied), 'En esta página', 'denied')
    );

    const chart = el('section', 'q-admin-audit-logs-chart');
    chart.setAttribute('aria-label', 'Resultados de auditoría en esta página');
    chart.appendChild(el('h2', 'q-admin-audit-logs-section-title', 'Resultados en esta página'));
    const bar = el('div', 'q-admin-audit-logs-chart__bar');
    bar.setAttribute('role', 'img');
    bar.setAttribute(
      'aria-label',
      `${counts.success} correctos, ${counts.failure} fallidos, ${counts.denied} denegados`
    );
    for (const outcome of OUTCOMES) {
      const segment = el('span', `q-admin-audit-logs-chart__segment is-${outcome}`);
      segment.style.width = logs.length ? `${(counts[outcome] / logs.length) * 100}%` : '0%';
      segment.setAttribute('aria-hidden', 'true');
      bar.appendChild(segment);
    }
    const legend = el('ul', 'q-admin-audit-logs-chart__legend');
    for (const outcome of OUTCOMES) {
      const item = el('li', `is-${outcome}`, `${outcome}: ${counts[outcome]}`);
      legend.appendChild(item);
    }
    if (!logs.length) {
      chart.appendChild(el('p', 'q-admin-audit-logs-muted', 'Sin resultados para resumir.'));
    }
    chart.append(bar, legend);
    summary.appendChild(chart);
    return summary;
  }

  _summaryCard(label, value, hint, outcome = '') {
    const card = el('article', `q-admin-audit-logs-card${outcome ? ` is-${outcome}` : ''}`);
    card.append(
      el('p', 'q-admin-audit-logs-card__label', label),
      el('p', 'q-admin-audit-logs-card__value', value),
      el('p', 'q-admin-audit-logs-card__hint', hint)
    );
    return card;
  }

  _buildTable() {
    const vm = this.viewModel;
    const section = el('section', 'q-admin-audit-logs-table-section');
    section.appendChild(el('h2', 'q-admin-audit-logs-section-title', 'Registros'));
    if (!vm.logs.length) {
      section.appendChild(
        el(
          'p',
          'q-admin-audit-logs-empty',
          vm.isLoading ? 'Cargando logs…' : 'No hay logs que coincidan con estos filtros.'
        )
      );
      return section;
    }

    const wrap = el('div', 'q-admin-audit-logs-table-wrap');
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Tabla de logs de auditoría');
    wrap.tabIndex = 0;
    if (vm.isLoading) {
      wrap.classList.add('is-loading');
      wrap.setAttribute('aria-busy', 'true');
    }

    const table = el('table', 'q-admin-audit-logs-table');
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    for (const label of [
      'Fecha y hora',
      'Actor',
      'Evento',
      'Acción',
      'Entidad',
      'ID de entidad',
      'Resultado',
      'ID de log',
    ]) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);

    const tbody = document.createElement('tbody');
    vm.logs.forEach((log, index) => tbody.appendChild(this._buildRow(log, index)));
    table.append(thead, tbody);
    wrap.appendChild(table);
    section.appendChild(wrap);
    return section;
  }

  _buildRow(log, index) {
    const row = document.createElement('tr');
    row.className = 'q-admin-audit-logs-row';
    row.dataset.logId = String(log.id ?? '');
    const detailsId = `audit-log-details-${index}`;

    const timestamp = document.createElement('td');
    timestamp.dataset.column = 'timestamp';
    timestamp.dataset.label = 'Fecha y hora';
    const toggle = el('button', 'q-admin-audit-logs-expand', formatTimestamp(log.created_at));
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', detailsId);
    toggle.setAttribute('aria-label', `Mostrar detalles del log ${log.id ?? ''}`);
    timestamp.appendChild(toggle);

    const actor = document.createElement('td');
    actor.dataset.column = 'actor';
    actor.dataset.label = 'Actor';
    actor.title = log.actor_id || 'Sin actor';
    actor.textContent = log.actor_id ? maskId(log.actor_id) : 'Sistema';

    const eventType = document.createElement('td');
    eventType.dataset.column = 'event';
    eventType.dataset.label = 'Evento';
    eventType.textContent = log.event_type || '—';

    const action = document.createElement('td');
    action.dataset.column = 'action';
    action.dataset.label = 'Acción';
    action.textContent = log.action || '—';

    const entityType = document.createElement('td');
    entityType.dataset.column = 'entity-type';
    entityType.dataset.label = 'Entidad';
    entityType.textContent = log.entity_type || '—';

    const entityId = document.createElement('td');
    entityId.dataset.column = 'entity-id';
    entityId.dataset.label = 'ID de entidad';
    entityId.title = log.entity_id || '';
    entityId.textContent = maskId(log.entity_id);

    const outcomeCell = document.createElement('td');
    outcomeCell.dataset.column = 'outcome';
    outcomeCell.dataset.label = 'Resultado';
    const outcomeValue = String(log.outcome || 'unknown');
    const badge = el(
      'span',
      `q-admin-audit-logs-badge is-${OUTCOMES.includes(outcomeValue) ? outcomeValue : 'unknown'}`,
      outcomeValue === 'unknown' ? 'Desconocido' : outcomeValue
    );
    outcomeCell.appendChild(badge);

    const id = document.createElement('td');
    id.dataset.column = 'id';
    id.dataset.label = 'ID de log';
    id.textContent = String(log.id ?? '—');

    row.append(timestamp, actor, eventType, action, entityType, entityId, outcomeCell, id);

    const detailsRow = el('tr', 'q-admin-audit-logs-details-row');
    detailsRow.hidden = true;
    const detailsCell = document.createElement('td');
    detailsCell.colSpan = 8;
    const details = el('div', 'q-admin-audit-logs-details');
    details.id = detailsId;
    details.appendChild(this._detailList(log));
    detailsCell.appendChild(details);
    detailsRow.appendChild(detailsCell);

    const toggleDetails = () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      toggle.textContent = expanded ? formatTimestamp(log.created_at) : 'Ocultar detalles';
      toggle.setAttribute(
        'aria-label',
        `${expanded ? 'Mostrar' : 'Ocultar'} detalles del log ${log.id ?? ''}`
      );
      detailsRow.hidden = expanded;
      row.classList.toggle('is-expanded', !expanded);
    };
    toggle.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleDetails();
    });
    row.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('button')) return;
      toggleDetails();
    });

    const rows = document.createDocumentFragment();
    rows.append(row, detailsRow);
    return rows;
  }

  _detailList(log) {
    const details = el('dl', 'q-admin-audit-logs-detail-grid');
    for (const [label, value] of [
      ['ID del log', log.id ?? '—'],
      ['Actor ID', log.actor_id || 'Sistema'],
      ['Tipo de evento', log.event_type || '—'],
      ['Entidad', log.entity_type || '—'],
      ['ID de entidad', log.entity_id || '—'],
      ['Fecha y hora', formatTimestamp(log.created_at)],
    ]) {
      const item = el('div', 'q-admin-audit-logs-detail');
      item.append(el('dt', '', label), el('dd', '', String(value)));
      details.appendChild(item);
    }

    const changes = log.changes && Object.keys(log.changes).length ? log.changes : null;
    const changesPanel = el('section', 'q-admin-audit-logs-changes');
    changesPanel.appendChild(el('h3', 'q-admin-audit-logs-detail-title', 'Cambios'));
    changesPanel.appendChild(
      changes
        ? el('pre', 'q-admin-audit-logs-changes__json', JSON.stringify(changes, null, 2))
        : el('p', 'q-admin-audit-logs-muted', 'No hay cambios registrados.')
    );
    details.appendChild(changesPanel);
    return details;
  }

  _buildPagination() {
    const vm = this.viewModel;
    const navigation = el('nav', 'q-admin-audit-logs-pagination');
    navigation.setAttribute('aria-label', 'Paginación de logs');

    const previous = el('button', 'q-btn q-btn--neutral q-btn--sm', 'Anterior');
    previous.type = 'button';
    previous.disabled = vm.meta.page <= 1 || vm.isLoading;
    previous.addEventListener('click', () => void vm.setPage(vm.meta.page - 1));

    const label = el(
      'span',
      'q-admin-audit-logs-page-info',
      `Página ${vm.meta.page} de ${vm.meta.total_pages}`
    );

    const next = el('button', 'q-btn q-btn--neutral q-btn--sm', 'Siguiente');
    next.type = 'button';
    next.disabled = vm.meta.page >= vm.meta.total_pages || vm.isLoading;
    next.addEventListener('click', () => void vm.setPage(vm.meta.page + 1));

    const sizeLabel = el('label', 'q-admin-audit-logs-page-size');
    sizeLabel.appendChild(el('span', '', 'Por página'));
    const size = document.createElement('select');
    size.className = 'q-admin-audit-logs-input';
    size.setAttribute('aria-label', 'Registros por página');
    for (const value of [20, 50, 100]) {
      const option = document.createElement('option');
      option.value = String(value);
      option.textContent = String(value);
      option.selected = value === vm.meta.per_page;
      size.appendChild(option);
    }
    size.addEventListener('change', () => void vm.setPerPage(Number(size.value)));
    sizeLabel.appendChild(size);

    navigation.append(previous, label, next, sizeLabel);
    return navigation;
  }

  _buildStatusBar() {
    const vm = this.viewModel;
    const start = vm.meta.total ? (vm.meta.page - 1) * vm.meta.per_page + 1 : 0;
    const end = Math.min(vm.meta.page * vm.meta.per_page, vm.meta.total);
    const status = el('footer', 'q-admin-audit-logs-statusbar');
    status.setAttribute('aria-live', 'polite');
    status.append(
      el('span', '', `Mostrando ${start}–${end} de ${vm.meta.total} registros`),
      el('span', '', `${vm.logs.length} en esta página`)
    );
    return status;
  }

  _renderForbidden() {
    const content = this.element?.querySelector('[data-role="content"]');
    if (!content) return;
    content.replaceChildren();
    const box = el('div', 'q-admin-audit-logs-forbidden');
    box.setAttribute('role', 'alert');
    box.append(
      el('p', 'q-admin-audit-logs-forbidden__code', '403 Forbidden'),
      el('h2', '', 'Acceso denegado'),
      el('p', '', 'No tienes permisos de administrador para consultar los logs.')
    );
    const home = el('button', 'q-btn q-btn--primary', 'Volver al inicio');
    home.type = 'button';
    home.addEventListener('click', () => {
      if (typeof this.onNavigate === 'function') this.onNavigate('/');
    });
    box.appendChild(home);
    content.appendChild(box);
  }

  _renderLoginGate() {
    const content = this.element?.querySelector('[data-role="content"]');
    if (!content) return;
    content.replaceChildren();
    const box = el('div', 'q-admin-audit-logs-forbidden');
    box.setAttribute('role', 'alert');
    box.append(
      el('h2', '', 'Inicia sesión'),
      el('p', '', 'Debes iniciar sesión como administrador para consultar los logs.')
    );
    const login = el('button', 'q-btn q-btn--primary', 'Iniciar sesión');
    login.type = 'button';
    login.addEventListener('click', () => {
      authRedirectStore.setReturnTo('/admin/logs');
      if (typeof this.onNavigate === 'function') this.onNavigate('/login');
    });
    box.appendChild(login);
    content.appendChild(box);
  }
}
