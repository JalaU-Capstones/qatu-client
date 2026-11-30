import { apiFetch } from './client.js';

const RFC3339_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/;

const CODE_BY_STATUS = Object.freeze({
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  422: 'UNPROCESSABLE_ENTITY',
});

function invalidRequest(message) {
  const error = new Error(message);
  error.code = 'INVALID_REQUEST';
  error.statusCode = 400;
  return error;
}

function assertDateTime(value, label) {
  if (
    typeof value !== 'string' ||
    !RFC3339_DATE_TIME.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    throw invalidRequest(`${label} must be a valid ISO 8601 date-time.`);
  }
}

export class AuditLogsApi {
  /**
   * @param {Object} [options]
   * @param {Function} [options.apiFetchFn]
   */
  constructor({ apiFetchFn = apiFetch } = {}) {
    if (!apiFetchFn) throw new Error('apiFetchFn is required');
    this._fetch = apiFetchFn;
  }

  /**
   * @param {{
   *   actor_id?: string,
   *   event_type?: string,
   *   action?: string,
   *   entity_type?: string,
   *   entity_id?: string,
   *   from?: string,
   *   to?: string,
   *   page?: number,
   *   per_page?: number
   * }} [filters]
   * @returns {Promise<{ data: Array<Object>, meta: Object }>}
   */
  async listAuditLogs(filters = {}) {
    const page = filters.page ?? 1;
    const perPage = filters.per_page ?? 20;
    if (!Number.isInteger(page) || page < 1) {
      throw invalidRequest('page must be a positive integer.');
    }
    if (!Number.isInteger(perPage) || perPage < 1 || perPage > 100) {
      throw invalidRequest('per_page must be an integer between 1 and 100.');
    }

    if (filters.from) assertDateTime(filters.from, 'from');
    if (filters.to) assertDateTime(filters.to, 'to');
    if (filters.from && filters.to && Date.parse(filters.from) >= Date.parse(filters.to)) {
      throw invalidRequest('from must be earlier than to.');
    }

    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
    for (const key of [
      'actor_id',
      'event_type',
      'action',
      'entity_type',
      'entity_id',
      'from',
      'to',
    ]) {
      const value = filters[key];
      if (typeof value === 'string' && value.trim()) params.set(key, value.trim());
    }

    const response = await this._fetch(`/admin/audit-logs?${params}`, {
      method: 'GET',
      withAuth: true,
    });
    const body = await this._handleJson(response);
    return {
      data: Array.isArray(body?.data) ? body.data : [],
      meta: body?.meta || {},
    };
  }

  /**
   * @param {Response} response
   * @returns {Promise<Object>}
   * @private
   */
  async _handleJson(response) {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(
        body?.error?.message || `Failed to load audit logs (${response.status})`
      );
      error.code = body?.error?.code || CODE_BY_STATUS[response.status] || 'UNKNOWN_ERROR';
      error.statusCode = response.status;
      error.details = body?.error?.details;
      throw error;
    }
    return body;
  }
}
