import { authStore as defaultAuthStore } from '../../store/authStore.js';
import { apiFetch } from './client.js';

/**
 * API client for public rating lists and authenticated rating submissions.
 */
export class RatingsApi {
  constructor({ apiFetchFn = apiFetch, authStore = defaultAuthStore } = {}) {
    this._fetch = apiFetchFn;
    this._authStore = authStore;
  }

  async listProductRatings(productId, { page = 1, limit = 5 } = {}) {
    return this._list(`/products/${encodeURIComponent(productId)}/ratings`, { page, limit });
  }

  async listSellerRatings(sellerId, { page = 1, limit = 5 } = {}) {
    return this._list(`/sellers/${encodeURIComponent(sellerId)}/ratings`, { page, limit });
  }

  async createRating(payload) {
    const hasProduct = Boolean(payload?.product_id);
    const hasSeller = Boolean(payload?.seller_id);
    if (!payload?.order_id || hasProduct === hasSeller) {
      const error = new Error('Provide an order and exactly one product or seller.');
      error.code = 'VALIDATION_ERROR';
      error.statusCode = 400;
      throw error;
    }
    if (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5) {
      const error = new Error('Rating must be a whole number from 1 to 5.');
      error.code = 'VALIDATION_ERROR';
      error.statusCode = 400;
      throw error;
    }
    if (typeof payload.comment === 'string' && payload.comment.length > 2000) {
      const error = new Error('Comment must be 2000 characters or fewer.');
      error.code = 'VALIDATION_ERROR';
      error.statusCode = 400;
      throw error;
    }

    return this._request('/ratings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async _list(path, { page, limit }) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    const body = await this._request(`${path}?${params.toString()}`);
    return {
      data: Array.isArray(body?.data) ? body.data : [],
      meta: body?.meta || {},
    };
  }

  async _request(path, options = {}) {
    const locale =
      this._authStore?.getLocale?.() ||
      (typeof navigator !== 'undefined' ? navigator.language : 'en') ||
      'en';
    const timeZone =
      this._authStore?.getTimeZone?.() || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const response = await this._fetch(path, {
      ...options,
      headers: {
        'X-Locale': locale,
        'X-Timezone': timeZone,
        ...(options.headers || {}),
      },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(
        body?.error?.message || `Ratings request failed (${response.status})`
      );
      error.code = body?.error?.code || 'RATINGS_REQUEST_FAILED';
      error.statusCode = response.status;
      error.details = body?.error?.details;
      throw error;
    }
    return body;
  }
}
