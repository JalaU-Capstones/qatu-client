import { AdminAuditLogsViewModel } from './AdminAuditLogsViewModel.js';

describe('AdminAuditLogsViewModel', () => {
  it('loads records and maps snake-case pagination metadata', async () => {
    const api = {
      listAuditLogs: jasmine.createSpy('listAuditLogs').and.resolveTo({
        data: [{ id: 1 }],
        meta: { page: 2, per_page: 20, total: 25, total_pages: 2 },
      }),
    };
    const vm = new AdminAuditLogsViewModel({ auditLogsApi: api });

    await vm.load(2);

    expect(vm.logs).toEqual([{ id: 1 }]);
    expect(vm.meta).toEqual({ page: 2, per_page: 20, total: 25, total_pages: 2 });
    expect(api.listAuditLogs).toHaveBeenCalledWith({
      actor_id: '',
      event_type: '',
      action: '',
      entity_type: '',
      entity_id: '',
      from: '',
      to: '',
      page: 2,
      per_page: 20,
    });
  });

  it('applies filters, converts local date inputs to ISO bounds, and resets pagination', async () => {
    const api = {
      listAuditLogs: jasmine.createSpy('listAuditLogs').and.resolveTo({
        data: [],
        meta: { page: 1, per_page: 20, total: 0, total_pages: 0 },
      }),
    };
    const vm = new AdminAuditLogsViewModel({ auditLogsApi: api });

    await vm.applyFilters({
      event_type: 'business.state',
      action: 'order.status.changed',
      from: '2026-11-01T10:00',
      to: '2026-11-02T10:00',
    });

    const filters = api.listAuditLogs.calls.first().args[0];
    expect(filters.event_type).toBe('business.state');
    expect(filters.action).toBe('order.status.changed');
    expect(filters.from).toBe(new Date('2026-11-01T10:00').toISOString());
    expect(filters.to).toBe(new Date('2026-11-02T10:00').toISOString());
    expect(filters.page).toBe(1);
  });

  it('shows a friendly date-range error without making an API request', async () => {
    const api = { listAuditLogs: jasmine.createSpy('listAuditLogs') };
    const vm = new AdminAuditLogsViewModel({ auditLogsApi: api });

    await vm.applyFilters({ from: '2026-11-02T10:00', to: '2026-11-01T10:00' });

    expect(vm.errorMessage).toContain('debe ser anterior');
    expect(api.listAuditLogs).not.toHaveBeenCalled();
  });

  it('does not let an older request overwrite an invalid filter submission', async () => {
    let resolveRequest;
    const api = {
      listAuditLogs: jasmine
        .createSpy('listAuditLogs')
        .and.returnValue(new Promise((resolve) => (resolveRequest = resolve))),
    };
    const vm = new AdminAuditLogsViewModel({ auditLogsApi: api });
    const loading = vm.load();

    await vm.applyFilters({ from: 'not-a-date' });
    resolveRequest({
      data: [{ id: 'stale' }],
      meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    });
    await loading;

    expect(vm.logs).toEqual([]);
    expect(vm.meta.total).toBe(0);
    expect(vm.errorMessage).toContain('fecha y hora válida');
  });

  it('uses server pagination when moving pages and resets filters and page size', async () => {
    const api = {
      listAuditLogs: jasmine.createSpy('listAuditLogs').and.resolveTo({
        data: [],
        meta: { page: 1, per_page: 50, total: 0, total_pages: 0 },
      }),
    };
    const vm = new AdminAuditLogsViewModel({ auditLogsApi: api });
    vm.meta = { page: 2, per_page: 50, total: 60, total_pages: 2 };

    await vm.setPage(3);
    expect(api.listAuditLogs).not.toHaveBeenCalled();
    await vm.setPage(1);
    expect(api.listAuditLogs.calls.first().args[0]).toEqual(
      jasmine.objectContaining({ page: 1, per_page: 50 })
    );
    await vm.resetFilters();
    expect(api.listAuditLogs.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ page: 1, per_page: 20, action: '', event_type: '' })
    );
  });

  it('exposes forbidden and API failures for the page to render', async () => {
    const forbidden = Object.assign(new Error('Forbidden'), {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    const api = { listAuditLogs: jasmine.createSpy('listAuditLogs').and.rejectWith(forbidden) };
    const vm = new AdminAuditLogsViewModel({ auditLogsApi: api });

    await vm.load();
    expect(vm.isForbidden).toBe(true);
    expect(vm.errorMessage).toContain('403 Forbidden');

    api.listAuditLogs.and.rejectWith(new Error('Service unavailable'));
    await vm.load();
    expect(vm.isForbidden).toBe(false);
    expect(vm.errorMessage).toBe('Service unavailable');
    expect(vm.meta.total).toBe(0);
  });
});
