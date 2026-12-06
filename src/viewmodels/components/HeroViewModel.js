import { CategoriesApi } from '../../models/api/CategoriesApi.js';
import { ProductsApi } from '../../models/api/ProductsApi.js';
import { formatPrice } from '../../utils/formatCurrency.js';
import { getProductImageUrl } from '../../utils/productImageUrl.js';

const FIFTEEN_DAYS = 15 * 24 * 60 * 60 * 1000;

function getProductTimestamp(product) {
  return ['published_at', 'created_at', 'updated_at']
    .map((field) => Date.parse(product?.[field] || ''))
    .filter(Number.isFinite)
    .reduce((latest, timestamp) => Math.max(latest, timestamp), 0);
}

/**
 * Selects affordable published products for the hero, preferring recent
 * listings and products with usable imagery.
 * @param {Array<Object>} products
 * @param {number} [now=Date.now()]
 * @returns {Array<Object>}
 */
export function selectHeroProducts(products, now = Date.now()) {
  const affordable = (Array.isArray(products) ? products : [])
    .map((product, index) => ({
      product,
      index,
      timestamp: getProductTimestamp(product),
      imageUrl: getProductImageUrl(product),
    }))
    .filter(({ product }) => {
      if (product?.state && product.state !== 'published') return false;
      if (product?.price === null || product?.price === undefined) return false;
      if (typeof product.price === 'string' && product.price.trim() === '') return false;
      const price = Number(product.price);
      return Number.isFinite(price) && price <= 50;
    })
    .filter(({ product }) => typeof product?.slug === 'string' && product.slug.trim() !== '')
    .sort(
      (left, right) =>
        Number(Boolean(right.imageUrl)) - Number(Boolean(left.imageUrl)) ||
        right.timestamp - left.timestamp ||
        left.index - right.index
    );

  const recent = affordable.filter(
    ({ timestamp }) => timestamp >= now - FIFTEEN_DAYS && timestamp <= now
  );
  const selected = [...recent];
  for (const candidate of affordable) {
    if (selected.length >= 3) break;
    if (!selected.includes(candidate)) selected.push(candidate);
  }

  return selected.slice(0, 3).map(({ product, imageUrl }) => ({
    src: imageUrl,
    slug: product.slug,
    label: product.name || product.title || 'Producto local',
    price: formatPrice(product.price, product.currency),
  }));
}

function setHeroCopy(viewModel, options) {
  viewModel.eyebrow = options.eyebrow || 'Inspirado en nuestras ferias';
  viewModel.titleMain = options.titleMain || 'Lo mejor de Latinoamérica,';
  viewModel.titleAccent = options.titleAccent || 'en un solo lugar.';
  viewModel.subtitle =
    options.subtitle ||
    'Descubre productos únicos de productores, artesanos y negocios locales de toda la región. Compra con propósito y apoya a quienes mantienen vivas sus tradiciones.';
  viewModel.searchPlaceholder = options.searchPlaceholder || '¿Qué estás buscando hoy?';
  viewModel.searchButtonLabel = options.searchButtonLabel || 'Buscar';
  viewModel.quickLinksLabel = options.quickLinksLabel || 'Explora:';
  viewModel.quickLinks = options.quickLinks || [
    { id: 'artesanias', label: 'Artesanías', href: '/products?category=artesanias' },
    { id: 'cafe', label: 'Café', href: '/products?category=cafe' },
    { id: 'textiles', label: 'Textiles', href: '/products?category=textiles' },
    { id: 'cacao', label: 'Cacao', href: '/products?category=cacao' },
    { id: 'tecnologia', label: 'Tecnología', href: '/products?category=tecnologia' },
  ];
}

function setHeroVisualOptions(viewModel, options) {
  viewModel.categoriesApi = options.categoriesApi || new CategoriesApi();
  viewModel.isCategoriesLoading = true;
  viewModel.productsApi = options.productsApi || new ProductsApi();
  viewModel.visualImages = Array.isArray(options.visualImages) ? options.visualImages : [];
  viewModel.visualBadgeLabel = options.visualBadgeLabel || '100%';
  viewModel.visualBadgeSublabel = options.visualBadgeSublabel || 'LOCAL';
  viewModel.floatingCardLabel = options.floatingCardLabel || 'Hecho en Latinoamérica';
  viewModel.floatingCardSublabel = options.floatingCardSublabel || 'por productores locales';
  viewModel.floatingCardCtaLabel = options.floatingCardCtaLabel || 'Ver más sobre';
  viewModel.floatingCardHref = options.floatingCardHref || '/about';
  viewModel.searchValue = '';
  viewModel.onSearch = options.onSearch || null;
  viewModel._listeners = new Set();
}

export class HeroViewModel {
  constructor(options = {}) {
    setHeroCopy(this, options);
    setHeroVisualOptions(this, options);
  }

  async loadVisualProducts() {
    try {
      const response = await this.productsApi.getProducts({ page: 1, limit: 100, maxPrice: 50 });
      this.visualImages = selectHeroProducts(response?.data, Date.now());
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('[HeroViewModel] failed to load hero products:', error?.message || error);
      this.visualImages = [];
    }
    this._notify();
  }

  async loadTopCategories() {
    this.isCategoriesLoading = true;
    this._notify();
    try {
      const categories = await this.categoriesApi.getTopCategories(5);
      this.quickLinks = (categories || []).map((category) => ({
        id: category.slug || category.id,
        label: category.name,
        href: `/products?category=${encodeURIComponent(category.slug || category.id)}`,
      }));
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('[HeroViewModel] failed to load top categories:', error?.message || error);
      this.quickLinks = [];
    } finally {
      this.isCategoriesLoading = false;
      this._notify();
    }
  }

  setSearchValue(value) {
    if (this.searchValue !== value) {
      this.searchValue = value;
      this._notify();
    }
  }

  triggerSearch() {
    if (typeof this.onSearch === 'function') {
      this.onSearch(this.searchValue);
    }
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _notify() {
    this._listeners.forEach((listener) => listener(this));
  }
}
