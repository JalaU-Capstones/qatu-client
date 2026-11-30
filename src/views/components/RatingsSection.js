import { ratingsService as defaultRatingsService } from '../../services/RatingsService.js';
import { authStore as defaultAuthStore } from '../../store/authStore.js';
import { RatingModal } from './RatingModal.js';

const INITIAL_LIMIT = 5;
const EXPANDED_LIMIT = 100;
const LONG_COMMENT_LENGTH = 280;

/**
 * Displays recent ratings and, when permitted, opens the shared rating form.
 */
export class RatingsSection {
  constructor({
    targetType,
    targetId,
    targetName,
    averageRating = 0,
    ratingsCount = 0,
    ratingsService = defaultRatingsService,
    authStore = defaultAuthStore,
    order = null,
    heading = 'Calificaciones',
  } = {}) {
    this.targetType = targetType;
    this.targetId = targetId;
    this.targetName = targetName;
    this.averageRating = Number(averageRating) || 0;
    this.ratingsCount = Number(ratingsCount) || 0;
    this.ratingsService = ratingsService;
    this.authStore = authStore;
    this.order = order;
    this.heading = heading;
    this.ratings = [];
    this.permission = { eligible: false, alreadyRated: false, orderId: null };
    this.isLoading = false;
    this.isExpanded = false;
    this.errorMessage = '';
    this.permissionError = '';
    this.successMessage = '';
    this.element = null;
  }

  render() {
    if (this.element) return this.element;
    const section = document.createElement('section');
    section.className = 'q-ratings-section';
    section.setAttribute('aria-label', this.heading);
    this.element = section;
    this._render();
    return section;
  }

  async load() {
    if (!this.targetId) return;
    this.isLoading = true;
    this.errorMessage = '';
    this.permissionError = '';
    this._render();
    try {
      const [ratings, permission] = await Promise.all([
        this.ratingsService.getRatings(this.targetType, this.targetId, {
          page: 1,
          limit: this.isExpanded ? EXPANDED_LIMIT : INITIAL_LIMIT,
        }),
        this.ratingsService.getSubmissionState(this.targetType, this.targetId, {
          order: this.order,
        }),
      ]);
      this.ratings = ratings.data;
      this.permission = permission;
    } catch (error) {
      this.errorMessage = error?.message || 'No se pudieron cargar las calificaciones.';
      this.permissionError = error?.message || 'No se pudo verificar si puedes calificar.';
    } finally {
      this.isLoading = false;
      this._render();
    }
  }

  async expand() {
    if (this.isExpanded || this.isLoading) return;
    this.isLoading = true;
    this.errorMessage = '';
    this._render();
    try {
      const result = await this.ratingsService.getRatings(this.targetType, this.targetId, {
        page: 1,
        limit: EXPANDED_LIMIT,
      });
      this.ratings = result.data;
      this.isExpanded = true;
    } catch (error) {
      this.errorMessage = error?.message || 'No se pudieron cargar más calificaciones.';
    } finally {
      this.isLoading = false;
      this._render();
    }
  }

  _render() {
    if (!this.element) return;
    const section = this.element;
    section.replaceChildren();

    const header = document.createElement('header');
    header.className = 'q-ratings-section__header';
    const heading = document.createElement('h2');
    heading.className = 'q-ratings-section__title';
    heading.textContent = this.heading;
    const summary = document.createElement('p');
    summary.className = 'q-ratings-section__summary';
    summary.append(this._stars(this.averageRating));
    const score = document.createElement('span');
    score.textContent = `${this.averageRating.toFixed(1)} (${this.ratingsCount})`;
    summary.appendChild(score);
    header.append(heading, summary);

    if (this.permission.eligible) {
      const review = document.createElement('button');
      review.type = 'button';
      review.className = 'q-btn q-btn--primary q-ratings-section__write';
      review.textContent = 'Escribir una reseña';
      review.addEventListener('click', () => this._openModal());
      header.appendChild(review);
    } else if (this.permission.alreadyRated) {
      const already = document.createElement('p');
      already.className = 'q-ratings-section__already';
      already.setAttribute('role', 'status');
      already.textContent = 'Ya calificaste este artículo.';
      header.appendChild(already);
    }
    section.appendChild(header);

    if (this.isLoading && this.ratings.length === 0) {
      const loading = document.createElement('p');
      loading.className = 'q-ratings-section__message';
      loading.setAttribute('role', 'status');
      loading.textContent = 'Cargando calificaciones…';
      section.appendChild(loading);
    } else if (this.errorMessage) {
      const error = document.createElement('p');
      error.className = 'q-ratings-section__message q-ratings-section__message--error';
      error.setAttribute('role', 'alert');
      error.textContent = this.errorMessage;
      section.appendChild(error);
    } else if (this.ratings.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'q-ratings-section__message';
      empty.textContent = 'Todavía no hay calificaciones para este artículo.';
      section.appendChild(empty);
    } else {
      const list = document.createElement('ul');
      list.className = 'q-ratings-section__list';
      this.ratings.forEach((rating) => list.appendChild(this._renderRating(rating)));
      section.appendChild(list);
    }

    if (this.permissionError && !this.permission.eligible && !this.permission.alreadyRated) {
      const permissionError = document.createElement('p');
      permissionError.className = 'q-ratings-section__permission-error';
      permissionError.setAttribute('role', 'alert');
      permissionError.textContent = `No se pudo verificar tu elegibilidad: ${this.permissionError}`;
      section.appendChild(permissionError);
    }

    if (this.successMessage) {
      const success = document.createElement('p');
      success.className = 'q-ratings-section__success';
      success.setAttribute('role', 'status');
      success.textContent = this.successMessage;
      section.appendChild(success);
    }

    if (!this.isExpanded && !this.isLoading && this.ratingsCount > INITIAL_LIMIT) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'q-btn q-btn--outline q-ratings-section__more';
      more.textContent = 'Ver más calificaciones';
      more.addEventListener('click', () => void this.expand());
      section.appendChild(more);
    }
  }

  _renderRating(rating) {
    const item = document.createElement('li');
    item.className = 'q-ratings-section__item';
    const profile = rating.author;
    const author = document.createElement('div');
    author.className = 'q-ratings-section__author';
    if (profile?.avatar_path) {
      const avatar = document.createElement('img');
      avatar.className = 'q-ratings-section__avatar';
      avatar.src = profile.avatar_path;
      avatar.alt = '';
      avatar.loading = 'lazy';
      author.appendChild(avatar);
    } else {
      const avatar = document.createElement('span');
      avatar.className = 'q-ratings-section__avatar q-ratings-section__avatar--placeholder';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = (profile?.full_name || profile?.username || 'Q')
        .slice(0, 1)
        .toUpperCase();
      author.appendChild(avatar);
    }
    const name = document.createElement('strong');
    name.textContent = profile?.full_name || profile?.username || 'Comprador';
    author.appendChild(name);
    const date = document.createElement('time');
    date.className = 'q-ratings-section__date';
    date.dateTime = rating.created_at || '';
    date.textContent = this._formatDate(rating.created_at);
    author.appendChild(date);

    const ratingStars = this._stars(Number(rating.rating) || 0);
    ratingStars.setAttribute('aria-label', `${rating.rating} de 5 estrellas`);
    const comment = document.createElement('p');
    comment.className = 'q-ratings-section__comment';
    const text = String(rating.comment || '');
    comment.textContent =
      text.length > LONG_COMMENT_LENGTH ? `${text.slice(0, LONG_COMMENT_LENGTH)}…` : text;
    item.append(author, ratingStars, comment);
    if (text.length > LONG_COMMENT_LENGTH) {
      const expand = document.createElement('button');
      expand.type = 'button';
      expand.className = 'q-ratings-section__expand-comment';
      expand.textContent = 'Leer más';
      expand.setAttribute('aria-expanded', 'false');
      expand.addEventListener('click', () => {
        const expanded = expand.getAttribute('aria-expanded') === 'true';
        expand.setAttribute('aria-expanded', String(!expanded));
        expand.textContent = expanded ? 'Leer más' : 'Leer menos';
        comment.textContent = expanded ? `${text.slice(0, LONG_COMMENT_LENGTH)}…` : text;
      });
      item.appendChild(expand);
    }
    return item;
  }

  _stars(rating) {
    const stars = document.createElement('span');
    stars.className = 'q-ratings-section__stars';
    stars.setAttribute('aria-hidden', 'true');
    stars.textContent = Array.from({ length: 5 }, (_, index) =>
      rating >= index + 0.5 ? '★' : '☆'
    ).join('');
    return stars;
  }

  _formatDate(value) {
    if (!value) return 'Fecha no disponible';
    try {
      return new Intl.DateTimeFormat(this.authStore.getLocale?.(), {
        dateStyle: 'medium',
        timeZone: this.authStore.getTimeZone?.(),
      }).format(new Date(value));
    } catch {
      return new Date(value).toLocaleDateString();
    }
  }

  _openModal() {
    const modal = new RatingModal({
      targetName: this.targetName,
      onSubmit: async ({ rating, comment }) => {
        await this.ratingsService.ratingsApi.createRating({
          order_id: this.permission.orderId,
          ...(this.targetType === 'product'
            ? { product_id: this.targetId }
            : { seller_id: this.targetId }),
          rating,
          comment,
        });
        this.successMessage = 'Gracias, tu reseña se envió correctamente.';
        this.permission = { eligible: false, alreadyRated: true, orderId: null };
        await this.load();
      },
    });
    modal.open();
  }
}
