import { AuditLogsApi } from '../../models/api/AuditLogsApi.js';

const DEFAULT_PER_PAGE = 20;
const ALLOWED_PAGE_SIZES = new Set([20, 50, 100]);

function toIsoDateTime(value, label) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label} debe ser una fecha y hora válida.`);
  }
  return date.toISOString();
}

function normalizeFilters(filters = {}) {
  const normalized = {
    actor_id: typeof filters.actor_id === 'string' ? filters.actor_id.trim() : '',
    event_type: typeof filters.event_type === 'string' ? filters.event_type.trim() : '',
    action: typeof filters.action === 'string' ? filters.action.trim() : '',
    entity_type: typeof filters.entity_type === 'string' ? filters.entity_type.trim() : '',
    entity_id: typeof filters.entity_id === 'string' ? filters.entity_id.trim() : '',
    from: toIsoDateTime(filters.from, 'Desde'),
    to: toIsoDateTime(filters.to, 'Hasta'),
  };
  if (
    normalized.from &&
    normalized.to &&
    Date.parse(normalized.from) >= Date.parse(normalized.to)
  ) {
    throw new Error('La fecha «Desde» debe ser anterior a «Hasta».');
  }
  return normalized;
}

export class AdminAuditLogsViewModel {
  /**
   * @param {Object} [options]
   * @param {AuditLogsApi} [options.auditLogsApi]
   */
  constructor({ auditLogsApi = new AuditLogsApi() } = {}) {
    this.api = auditLogsApi;
    this.logs = [];
    this.filters = normalizeFilters();
    this.meta = { page: 1, per_page: DEFAULT_PER_PAGE, total: 0, total_pages: 0 };
    this.isLoading = false;
    this.isForbidden = false;
    this.errorMessage = '';
    this._requestId = 0;
    this._listeners = new Set();
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _notify() {
    for (const listener of [...this._listeners]) {
      listener(this);
    }
  }

  async load(page = this.meta.page, perPage = this.meta.per_page) {
    const requestId = ++this._requestId;
    this.isLoading = true;
    this.errorMessage = '';
    this._notify();

    try {
      const response = await this.api.listAuditLogs({
        ...this.filters,
        page,
        per_page: perPage,
      });
      if (requestId !== this._requestId) return;
      this._applyResponse(response, page, perPage);
    } catch (error) {
      if (requestId !== this._requestId) return;
      this._applyLoadError(error, page, perPage);
    } finally {
      if (requestId === this._requestId) {
        this.isLoading = false;
        this._notify();
      }
    }
  }

  _applyResponse(response, page, perPage) {
    const meta = response.meta || {};
    const total = Number(meta.total);
    const resolvedTotal = Number.isFinite(total) && total >= 0 ? total : 0;
    const resolvedPerPage = Number(meta.per_page) || perPage;
    const totalPages = Number(meta.total_pages);
    this.logs = Array.isArray(response.data) ? response.data : [];
    this.meta = {
      page: Number(meta.page) || page,
      per_page: resolvedPerPage,
      total: resolvedTotal,
      total_pages: resolveTotalPages(totalPages, resolvedTotal, resolvedPerPage),
    };
    this.isForbidden = false;
  }

  _applyLoadError(error, page, perPage) {
    this.logs = [];
    this.meta = { page, per_page: perPage, total: 0, total_pages: 0 };
    this.isForbidden = error?.statusCode === 403 || error?.code === 'FORBIDDEN';
    this.errorMessage = this.isForbidden
      ? '403 Forbidden: No tienes permisos de administrador para ver los logs.'
      : error?.message || 'No se pudieron cargar los registros de auditoría. Inténtalo de nuevo.';
  }

  async applyFilters(filters) {
    try {
      this.filters = normalizeFilters(filters);
    } catch (error) {
      this._requestId += 1;
      this.logs = [];
      this.meta = { ...this.meta, page: 1, total: 0, total_pages: 0 };
      this.isForbidden = false;
      this.errorMessage = error.message;
      this.isLoading = false;
      this._notify();
      return;
    }
    await this.load(1);
  }

  async resetFilters() {
    this.filters = normalizeFilters();
    await this.load(1, DEFAULT_PER_PAGE);
  }

  async setPage(page) {
    if (!Number.isInteger(page) || page < 1 || page > this.meta.total_pages || this.isLoading)
      return;
    await this.load(page);
  }

  async setPerPage(perPage) {
    if (!ALLOWED_PAGE_SIZES.has(perPage) || this.isLoading) return;
    await this.load(1, perPage);
  }
}

function resolveTotalPages(totalPages, total, perPage) {
  if (Number.isFinite(totalPages) && totalPages >= 0) return totalPages;
  return total ? Math.ceil(total / perPage) : 0;
}
