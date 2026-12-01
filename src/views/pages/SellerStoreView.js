import { ProductsApi } from '../../models/api/ProductsApi.js';
import { ProfilesApi } from '../../models/api/ProfilesApi.js';
import { SellersApi } from '../../models/api/SellersApi.js';
import { ratingsService as defaultRatingsService } from '../../services/RatingsService.js';
import { authStore as defaultAuthStore } from '../../store/authStore.js';
import { formatPrice } from '../../utils/formatCurrency.js';
import { getProductImageUrl } from '../../utils/productImageUrl.js';
import { ProductCardView } from '../components/ProductCardView.js';
import { RatingsSection } from '../components/RatingsSection.js';

/**
 * Public seller storefront with top-rated products and seller reviews.
 */
export class SellerStoreView {
  constructor({
    handle,
    sellersApi = new SellersApi(),
    profilesApi = new ProfilesApi(),
    productsApi = new ProductsApi(),
    ratingsService = defaultRatingsService,
    authStore = defaultAuthStore,
    onNavigate = null,
    onAddToCart = null,
  } = {}) {
    this.handle = String(handle || '').replace(/^@/, '');
    this.sellersApi = sellersApi;
    this.profilesApi = profilesApi;
    this.productsApi = productsApi;
    this.ratingsService = ratingsService;
    this.authStore = authStore;
    this.onNavigate = onNavigate;
    this.onAddToCart = onAddToCart;
    this.element = null;
    this.profile = null;
    this.products = [];
    this.errorMessage = '';
    this.isLoading = false;
    this.ratingsSection = null;
  }

  render() {
    if (this.element) return this.element;
    const section = document.createElement('section');
    section.className = 'q-seller-store';
    section.setAttribute('aria-label', 'Tienda del vendedor');
    this.element = section;
    this._render();
    return section;
  }

  mount(container) {
    container.appendChild(this.render());
    void this.load();
    return this.element;
  }

  async load() {
    this.isLoading = true;
    this.errorMessage = '';
    this._render();
    try {
      const sellers = await this.sellersApi.listSellers();
      const seller = sellers.find(
        (entry) => entry.username.toLocaleLowerCase() === this.handle.toLocaleLowerCase()
      );
      if (seller) {
        const response = await this.profilesApi.getById(seller.id);
        this.profile = response?.data || null;
      } else {
        const response = await this.profilesApi.getById(this.handle);
        this.profile = response?.data || null;
      }
      if (!this.profile?.id) {
        this.errorMessage = 'No encontramos esta tienda.';
        return;
      }

      const products = await this.productsApi.getProducts({
        page: 1,
        limit: 100,
        sellerId: this.profile.id,
      });
      this.products = [...products.data].sort((left, right) => {
        const ratingDifference =
          (Number(right.average_rating) || 0) - (Number(left.average_rating) || 0);
        if (ratingDifference) return ratingDifference;
        const countDifference =
          (Number(right.ratings_count) || 0) - (Number(left.ratings_count) || 0);
        return countDifference || String(left.name || '').localeCompare(String(right.name || ''));
      });
      const ratingSummary = await this.ratingsService.getRatingSummary('seller', this.profile.id);
      this.profileRatingSummary = ratingSummary;
      this.ratingsSection = new RatingsSection({
        targetType: 'seller',
        targetId: this.profile.id,
        targetName: this.profile.full_name || this.profile.username,
        averageRating: ratingSummary.averageRating,
        ratingsCount: ratingSummary.ratingsCount,
        ratingsService: this.ratingsService,
        authStore: this.authStore,
        heading: 'Calificaciones de la tienda',
      });
      await this.ratingsSection.load();
    } catch (error) {
      this.errorMessage =
        error?.statusCode === 404 || error?.status === 404
          ? 'No encontramos esta tienda.'
          : error?.message || 'No pudimos cargar esta tienda. Inténtalo más tarde.';
    } finally {
      this.isLoading = false;
      this._render();
    }
  }

  _render() {
    if (!this.element) return;
    const section = this.element;
    section.replaceChildren();
    const container = document.createElement('div');
    container.className = 'q-section-container';

    const back = document.createElement('a');
    back.className = 'q-seller-store__back';
    back.href = '/stores';
    back.dataset.route = '';
    back.textContent = '← Todas las tiendas';
    container.appendChild(back);

    if (this.isLoading && !this.profile) {
      const loading = document.createElement('p');
      loading.className = 'q-seller-store__message';
      loading.setAttribute('role', 'status');
      loading.textContent = 'Cargando tienda…';
      container.appendChild(loading);
    } else if (this.errorMessage && !this.profile) {
      const error = document.createElement('p');
      error.className = 'q-seller-store__message q-seller-store__message--error';
      error.setAttribute('role', 'alert');
      error.textContent = this.errorMessage;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'q-btn q-btn--neutral';
      retry.textContent = 'Reintentar';
      retry.addEventListener('click', () => void this.load());
      container.append(error, retry);
    } else if (this.profile) {
      container.appendChild(this._renderProfile());
      container.appendChild(this._renderProducts());
      if (this.ratingsSection) {
        container.appendChild(this.ratingsSection.render());
      }
    }
    section.appendChild(container);
  }

  _renderProfile() {
    const profile = this.profile;
    const header = document.createElement('header');
    header.className = 'q-seller-store__profile';
    if (profile.avatar_path) {
      const avatar = document.createElement('img');
      avatar.className = 'q-seller-store__avatar';
      avatar.src = profile.avatar_path;
      avatar.alt = '';
      avatar.width = 88;
      avatar.height = 88;
      header.appendChild(avatar);
    } else {
      const initials = document.createElement('span');
      initials.className = 'q-seller-store__avatar q-seller-store__avatar--placeholder';
      initials.setAttribute('aria-hidden', 'true');
      initials.textContent = String(profile.full_name || profile.username || 'Q')
        .slice(0, 1)
        .toUpperCase();
      header.appendChild(initials);
    }
    const details = document.createElement('div');
    details.className = 'q-seller-store__profile-info';
    const title = document.createElement('h1');
    title.className = 'q-seller-store__title';
    title.textContent = profile.full_name || profile.username || 'Tienda';
    const username = document.createElement('p');
    username.className = 'q-seller-store__username';
    username.textContent = profile.username ? `@${profile.username}` : '';
    const bio = document.createElement('p');
    bio.className = 'q-seller-store__bio';
    bio.textContent = profile.bio || 'Conoce los productos de esta tienda.';
    details.append(title, username, bio);

    const stats = document.createElement('p');
    stats.className = 'q-seller-store__rating';
    const stars = document.createElement('span');
    stars.className = 'q-ratings-section__stars';
    stars.setAttribute('aria-hidden', 'true');
    const average =
      this.profileRatingSummary?.averageRating ?? (Number(profile.average_rating) || 0);
    stars.textContent = Array.from({ length: 5 }, (_, index) =>
      average >= index + 0.5 ? '★' : '☆'
    ).join('');
    const count = document.createElement('span');
    const ratingsCount =
      this.profileRatingSummary?.ratingsCount ?? (Number(profile.ratings_count) || 0);
    count.textContent = `${average.toFixed(1)} (${ratingsCount} calificaciones)`;
    stats.append(stars, count);
    header.append(details, stats);
    return header;
  }

  _renderProducts() {
    const section = document.createElement('section');
    section.className = 'q-seller-store__products';
    const heading = document.createElement('h2');
    heading.className = 'q-seller-store__section-title';
    heading.textContent = 'Productos mejor calificados';
    section.appendChild(heading);
    if (this.products.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'q-seller-store__message';
      empty.textContent = 'Esta tienda todavía no tiene productos publicados.';
      section.appendChild(empty);
      return section;
    }
    const list = document.createElement('ul');
    list.className = 'q-seller-store__product-list q-catalog__grid';
    list.setAttribute('role', 'list');
    list.setAttribute('aria-label', 'Productos ordenados por calificación promedio');
    this.products.forEach((product) => {
      const rating = Number(product.average_rating) || 0;
      const count = Number(product.ratings_count) || 0;
      const ratingLabel = `${rating.toFixed(1)} (${count})`;
      const card = new ProductCardView(
        {
          id: product.id,
          name: product.name,
          sellerLine: this.profile.full_name || this.profile.username || '',
          priceLabel: formatPrice(product.price, product.currency || 'BOB'),
          ratingLabel,
          ratingAccessible: `Calificación ${rating.toFixed(1)} de 5, ${count} reseñas`,
          starsFilled: Array.from({ length: 5 }, (_, index) => rating >= index + 0.5),
          imageUrl: getProductImageUrl(product),
          stock: typeof product.stock === 'number' ? product.stock : null,
          state: product.state || 'published',
        },
        {
          detailHref: `/products/${encodeURIComponent(product.slug || product.id)}`,
          onAddToCart: () => this.onAddToCart?.(product, 1),
          hideCartButton:
            this.authStore.isAdmin?.() || this.authStore.getUser()?.id === product.seller_id,
        }
      );
      list.appendChild(card.render());
    });
    section.appendChild(list);
    return section;
  }

  destroy() {
    this.ratingsSection?.element?.remove();
    this.element?.remove();
    this.element = null;
  }
}
