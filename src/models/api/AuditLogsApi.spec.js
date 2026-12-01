import { AuditLogsApi } from './AuditLogsApi.js';

describe('AuditLogsApi', () => {
  function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), { status });
  }

  it('requests a page of logs with supported filters and authentication', async () => {
    const fetchSpy = jasmine
      .createSpy('apiFetch')
      .and.resolveTo(jsonResponse({ data: [{ id: 1 }], meta: { total: 1 } }));
    const api = new AuditLogsApi({ apiFetchFn: fetchSpy });

    const result = await api.listAuditLogs({
      actor_id: 'actor-id',
      event_type: 'business.state',
      action: 'order.status.changed',
      entity_type: 'order',
      entity_id: 'entity-id',
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-12-01T00:00:00.000Z',
      page: 2,
      per_page: 50,
    });

    expect(result.data).toEqual([{ id: 1 }]);
    const [path, options] = fetchSpy.calls.first().args;
    const query = new URLSearchParams(path.split('?')[1]);
    expect(path.split('?')[0]).toBe('/admin/audit-logs');
    expect(Object.fromEntries(query.entries())).toEqual({
      page: '2',
      per_page: '50',
      actor_id: 'actor-id',
      event_type: 'business.state',
      action: 'order.status.changed',
      entity_type: 'order',
      entity_id: 'entity-id',
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-12-01T00:00:00.000Z',
    });
    expect(options).toEqual(jasmine.objectContaining({ method: 'GET', withAuth: true }));
  });

  it('uses the default page and page size and rejects invalid date ranges', async () => {
    const fetchSpy = jasmine.createSpy('apiFetch').and.resolveTo(jsonResponse({}));
    const api = new AuditLogsApi({ apiFetchFn: fetchSpy });

    await api.listAuditLogs();
    expect(fetchSpy.calls.first().args[0]).toBe('/admin/audit-logs?page=1&per_page=20');
    await expectAsync(
      api.listAuditLogs({ from: '2026-12-01T00:00:00.000Z', to: '2026-11-01T00:00:00.000Z' })
    ).toBeRejectedWithError('from must be earlier than to.');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('preserves API permission errors', async () => {
    const api = new AuditLogsApi({
      apiFetchFn: jasmine
        .createSpy('apiFetch')
        .and.resolveTo(
          jsonResponse({ error: { code: 'FORBIDDEN', message: 'Admin role required' } }, 403)
        ),
    });

    try {
      await api.listAuditLogs();
      fail('expected a 403');
    } catch (error) {
      expect(error.code).toBe('FORBIDDEN');
      expect(error.statusCode).toBe(403);
      expect(error.message).toBe('Admin role required');
    }
  });
});
