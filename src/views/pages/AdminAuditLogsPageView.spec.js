import { authStore } from '../../store/authStore.js';
import { AdminAuditLogsViewModel } from '../../viewmodels/pages/AdminAuditLogsViewModel.js';
import { AdminAuditLogsPageView } from './AdminAuditLogsPageView.js';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function log(overrides = {}) {
  return {
    id: 'log-1',
    actor_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    event_type: 'business.state',
    action: 'order.status.changed',
    entity_type: 'order',
    entity_id: '9449d950-d514-44da-a50f-132da5160001',
    outcome: 'success',
    changes: { before: { status: 'pending' }, after: { status: 'confirmed' } },
    created_at: '2026-11-29T12:00:00.000Z',
    ...overrides,
  };
}

describe('AdminAuditLogsPageView', () => {
  let container;
  let api;
  let view;
  let viewModel;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    api = {
      listAuditLogs: jasmine.createSpy('listAuditLogs').and.resolveTo({
        data: [log()],
        meta: { page: 1, per_page: 20, total: 26, total_pages: 2 },
      }),
    };
    viewModel = new AdminAuditLogsViewModel({ auditLogsApi: api });
    view = new AdminAuditLogsPageView({ viewModel });
    spyOn(authStore, 'isAuthenticated').and.returnValue(true);
    spyOn(authStore, 'isAdmin').and.returnValue(true);
  });

  afterEach(() => {
    view?.destroy();
    container.remove();
  });

  it('renders the audit log summary, filters, table and pagination data', async () => {
    view.mount(container);
    await tick();

    expect(container.querySelector('.q-admin-audit-logs-title').textContent).toBe(
      'Logs de auditoría'
    );
    expect(container.querySelectorAll('.q-admin-audit-logs-field').length).toBe(7);
    expect(container.querySelectorAll('.q-admin-audit-logs-card').length).toBe(4);
    expect(container.querySelector('.q-admin-audit-logs-chart__bar')).not.toBeNull();
    expect(container.querySelectorAll('.q-admin-audit-logs-table tbody tr').length).toBe(2);
    expect(container.querySelector('.q-admin-audit-logs-badge').textContent).toBe('success');
    expect(container.querySelector('[data-column="actor"]').textContent).toBe('a0eebc99…0a11');
    expect(container.querySelector('[data-column="entity-id"]').textContent).toBe('9449d950…0001');
    expect(container.querySelector('[data-column="actor"]').title).toBe(log().actor_id);
    expect(container.querySelector('.q-admin-audit-logs-statusbar').textContent).toContain(
      'Mostrando 1–20 de 26 registros'
    );
    expect(container.querySelector('.q-admin-audit-logs-pagination').textContent).toContain(
      'Página 1 de 2'
    );
  });

  it('applies filter form values and expands full changes and identifiers', async () => {
    view.mount(container);
    await tick();
    const form = container.querySelector('.q-admin-audit-logs-filters');
    form.querySelector('[name="event_type"]').value = 'business.state';
    form.querySelector('[name="action"]').value = 'order.status.changed';
    form.querySelector('[name="entity_type"]').value = 'order';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    expect(api.listAuditLogs.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({
        event_type: 'business.state',
        action: 'order.status.changed',
        entity_type: 'order',
        page: 1,
      })
    );

    const toggle = container.querySelector('.q-admin-audit-logs-expand');
    container.querySelector('.q-admin-audit-logs-row [data-column="action"]').click();
    const detailsRow = container.querySelector('.q-admin-audit-logs-details-row');
    expect(detailsRow.hidden).toBe(false);
    expect(detailsRow.textContent).toContain('pending');
    expect(detailsRow.textContent).toContain('confirmed');
    expect(detailsRow.textContent).toContain(log().actor_id);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    expect(detailsRow.hidden).toBe(true);
  });

  it('updates the requested page through the table pagination controls', async () => {
    view.mount(container);
    await tick();
    const next = [...container.querySelectorAll('.q-admin-audit-logs-pagination button')].find(
      (button) => button.textContent === 'Siguiente'
    );
    next.click();
    await tick();

    expect(api.listAuditLogs.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ page: 2, per_page: 20 })
    );
  });

  it('updates the requested page size through pagination controls', async () => {
    view.mount(container);
    await tick();
    const pageSize = container.querySelector('.q-admin-audit-logs-page-size select');
    pageSize.value = '50';
    pageSize.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();

    expect(api.listAuditLogs.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ page: 1, per_page: 50 })
    );
  });

  it('clears filters, resets page size and shows a proper empty state', async () => {
    api.listAuditLogs.and.resolveTo({
      data: [],
      meta: { page: 1, per_page: 20, total: 0, total_pages: 0 },
    });
    view.mount(container);
    await tick();

    expect(container.querySelector('.q-admin-audit-logs-empty').textContent).toContain(
      'No hay logs'
    );
    container.querySelector('.q-admin-audit-logs-filters [name="entity_type"]').value = 'order';
    container.querySelector('.q-admin-audit-logs-filters button[type="button"]').click();
    await tick();
    expect(api.listAuditLogs.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ page: 1, per_page: 20, entity_type: '' })
    );
  });

  it('renders forbidden access without calling the API for non-admin users', () => {
    authStore.isAdmin.and.returnValue(false);
    view.mount(container);

    expect(container.querySelector('.q-admin-audit-logs-forbidden').textContent).toContain(
      '403 Forbidden'
    );
    expect(api.listAuditLogs).not.toHaveBeenCalled();
  });

  it('offers retry for API failures and displays the error', async () => {
    api.listAuditLogs.and.rejectWith(new Error('Servicio no disponible'));
    view.mount(container);
    await tick();

    expect(container.querySelector('[data-role="error"]').textContent).toContain(
      'Servicio no disponible'
    );
    expect(container.querySelector('[data-role="error"] button').textContent).toBe('Reintentar');
  });
});
