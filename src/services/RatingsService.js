import { OrdersApi } from '../models/api/OrdersApi.js';
import { ProductsApi } from '../models/api/ProductsApi.js';
import { ProfilesApi } from '../models/api/ProfilesApi.js';
import { RatingsApi } from '../models/api/RatingsApi.js';
import { authStore as defaultAuthStore } from '../store/authStore.js';

/**
 * Coordinates rating reads, author-profile caching, and client-side eligibility hints.
 * The API remains authoritative for all submission permissions.
 */
export class RatingsService {
  constructor({
    ratingsApi = new RatingsApi(),
    profilesApi = new ProfilesApi(),
    ordersApi = new OrdersApi(),
    productsApi = new ProductsApi(),
    authStore = defaultAuthStore,
  } = {}) {
    this.ratingsApi = ratingsApi;
    this.profilesApi = profilesApi;
    this.ordersApi = ordersApi;
    this.productsApi = productsApi;
    this.authStore = authStore;
    this._profileCache = new Map();
    this._productCache = new Map();
  }

  async getRatings(targetType, targetId, { page = 1, limit = 5 } = {}) {
    const result =
      targetType === 'product'
        ? await this.ratingsApi.listProductRatings(targetId, { page, limit })
        : await this.ratingsApi.listSellerRatings(targetId, { page, limit });
    const data = await Promise.all(
      result.data.map(async (rating) => ({
        ...rating,
        author: await this.getBuyerProfile(rating.buyer_id),
      }))
    );
    return { data, meta: result.meta };
  }

  async getRatingSummary(targetType, targetId) {
    const list =
      targetType === 'product'
        ? this.ratingsApi.listProductRatings.bind(this.ratingsApi, targetId)
        : this.ratingsApi.listSellerRatings.bind(this.ratingsApi, targetId);
    let page = 1;
    let totalPages = 1;
    let total = 0;
    let sum = 0;
    while (page <= totalPages) {
      const response = await list({ page, limit: 100 });
      response.data.forEach((rating) => {
        sum += Number(rating.rating) || 0;
        total += 1;
      });
      totalPages = Math.max(page, Number(response?.meta?.total_pages) || 0);
      page += 1;
    }
    return {
      averageRating: total ? Number((sum / total).toFixed(2)) : 0,
      ratingsCount: Number(total) || 0,
    };
  }

  async getBuyerProfile(buyerId) {
    if (!buyerId) return null;
    if (!this._profileCache.has(buyerId)) {
      const request = this.profilesApi
        .getById(buyerId)
        .then((response) => response?.data || null)
        .catch((error) => {
          this._profileCache.delete(buyerId);
          throw error;
        });
      this._profileCache.set(buyerId, request);
    }
    return this._profileCache.get(buyerId);
  }

  async getSubmissionState(targetType, targetId, { order = null } = {}) {
    if (!this._isBuyerOnly()) {
      return { eligible: false, alreadyRated: false, orderId: null };
    }
    const matchingOrder = order
      ? await this._matchesDeliveredOrder(order, targetType, targetId)
      : await this._findDeliveredOrder(targetType, targetId);
    if (!matchingOrder) return { eligible: false, alreadyRated: false, orderId: null };

    const userId = this.authStore.getUser?.()?.id;
    const existing = await this._findOwnRating(targetType, targetId, userId);
    return {
      eligible: !existing,
      alreadyRated: Boolean(existing),
      rating: existing,
      orderId: matchingOrder.id,
    };
  }

  async getOrderRatingData(order) {
    if (order?.status !== 'delivered' || !this._isBuyerOnly()) {
      return { products: {}, sellers: [] };
    }
    const items = Array.isArray(order.items) ? order.items : [];
    const productIds = [
      ...new Set(items.map((item) => item?.product_id || item?.productId).filter(Boolean)),
    ];
    const productResults = await Promise.all(
      productIds.map(async (productId) => [
        productId,
        await this.getSubmissionState('product', productId, { order }),
      ])
    );
    const sellerIds = new Set();
    for (const item of items) {
      const sellerId = item?.seller_id || item?.sellerId;
      if (sellerId) {
        sellerIds.add(sellerId);
        continue;
      }
      const productId = item?.product_id || item?.productId;
      if (!productId) continue;
      const product = await this._getProduct(productId);
      const productSellerId = product?.seller_id || product?.seller?.id;
      if (productSellerId) sellerIds.add(productSellerId);
    }
    const sellers = await Promise.all(
      [...sellerIds].map(async (sellerId) => ({
        sellerId,
        state: await this.getSubmissionState('seller', sellerId, { order }),
      }))
    );
    return { products: Object.fromEntries(productResults), sellers };
  }

  async getProductForOrderItem(productId) {
    return this._getProduct(productId);
  }

  async _findDeliveredOrder(targetType, targetId) {
    let page = 1;
    let totalPages = 1;
    while (page <= totalPages) {
      const response = await this.ordersApi.listOrders({ page, limit: 100, status: 'delivered' });
      const orders = Array.isArray(response?.data) ? response.data : [];
      for (const order of orders) {
        if (await this._matchesDeliveredOrder(order, targetType, targetId)) return order;
      }
      totalPages = Math.max(page, Number(response?.meta?.total_pages) || 0);
      page += 1;
    }
    return null;
  }

  async _matchesDeliveredOrder(order, targetType, targetId) {
    if (order?.status !== 'delivered' || !order?.id) return false;
    const items = Array.isArray(order.items) ? order.items : [];
    if (targetType === 'product') {
      return items.some((item) => (item?.product_id || item?.productId) === targetId);
    }
    for (const item of items) {
      const itemSellerId = item?.seller_id || item?.sellerId;
      if (itemSellerId === targetId) return true;
      const productId = item?.product_id || item?.productId;
      if (!productId) continue;
      const product = await this._getProduct(productId);
      if ((product?.seller_id || product?.seller?.id) === targetId) return true;
    }
    return false;
  }

  async _getProduct(productId) {
    if (!this._productCache.has(productId)) {
      const request = this.productsApi.getProductById(productId).catch((error) => {
        this._productCache.delete(productId);
        throw error;
      });
      this._productCache.set(productId, request);
    }
    return this._productCache.get(productId);
  }

  async _findOwnRating(targetType, targetId, userId) {
    if (!userId) return null;
    const list =
      targetType === 'product'
        ? this.ratingsApi.listProductRatings.bind(this.ratingsApi, targetId)
        : this.ratingsApi.listSellerRatings.bind(this.ratingsApi, targetId);
    let page = 1;
    let totalPages = 1;
    while (page <= totalPages) {
      const response = await list({ page, limit: 100 });
      const rating = response.data.find((entry) => entry.buyer_id === userId);
      if (rating) return rating;
      totalPages = Math.max(page, Number(response?.meta?.total_pages) || 0);
      page += 1;
    }
    return null;
  }

  _isBuyerOnly() {
    return Boolean(
      this.authStore?.isAuthenticated?.() &&
      this.authStore?.hasRole?.('buyer') &&
      !this.authStore?.hasRole?.('seller') &&
      !this.authStore?.hasRole?.('admin')
    );
  }
}

export const ratingsService = new RatingsService();
