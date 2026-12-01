import { getOrderStatusLabel, ORDER_STATUSES } from '../../models/entities/orderStatus.js';
import { ratingsService as defaultRatingsService } from '../../services/RatingsService.js';
import { authRedirectStore } from '../../store/authRedirectStore.js';
import { authStore } from '../../store/authStore.js';
import { OrdersViewModel } from '../../viewmodels/pages/OrdersViewModel.js';
import { OrderDetailComponent } from '../components/OrderDetailComponent.js';
import { OrderListComponent } from '../components/OrderListComponent.js';
import { RatingModal } from '../components/RatingModal.js';

/**
 * Orders page view mounted inside <main class="q-main">.
 * Manages rendering of orders, order details, empty states, pagination controls, and 403 Forbidden errors.
 */
export class OrdersPageView {
  /**
   * @param {Object} [options]
   * @param {OrdersViewModel} [options.viewModel]
   * @param {Function} [options.onNavigate]
   * @param {string|null} [options.orderNumber]
   */
  constructor({
    viewModel = new OrdersViewModel(),
    onNavigate = null,
    orderNumber = null,
    ratingsService = defaultRatingsService,
  } = {}) {
    this.viewModel = viewModel;
    this.onNavigate = onNavigate;
    this.orderNumber = orderNumber;
    this.ratingsService = ratingsService;
    this._ratingOrderId = null;
    this._ratingData = null;
    this._ratingError = '';
    this.element = null;
    this._orderList = new OrderListComponent({
      onOrderClick: (order) => {
        if (this.onNavigate) {
          this.onNavigate(`/orders/${encodeURIComponent(order.order_number || order.id)}`);
        } else {
          this.viewModel.loadOrderById(order.id);
        }
      },
    });
    this._orderDetail = new OrderDetailComponent({
      onRate: (target) => this._openRatingModal(target),
      onBack: () => {
        if (this.orderNumber && this.onNavigate) {
          this.onNavigate('/orders');
        } else {
          this.viewModel.clearSelectedOrder();
        }
      },
    });
    this._unsubscribe = null;
  }

  /**
   * Mounts the view into the given container.
   * @param {HTMLElement} container
   */
  mount(container) {
    this.element = this.render();
    container.appendChild(this.element);

    this._unsubscribe = this.viewModel.subscribe(() => {
      this._update();
    });

    // Check authentication
    if (!authStore.isAuthenticated()) {
      this._renderUnauthenticated();
      return;
    }

    if (authStore.isAdmin()) {
      this._renderAdminForbidden();
      return this.element;
    }

    if (this.orderNumber) {
      this.viewModel.loadOrderByNumber(this.orderNumber);
    } else {
      this.viewModel.loadOrders(1);
    }
  }

  /**
   * Destroys view and removes listeners.
   */
  destroy() {
    if (typeof this._unsubscribe === 'function') {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    if (this.element && this.element.parentElement) {
      this.element.remove();
    }
    this.element = null;
    this._ratingOrderId = null;
  }

  /**
   * Renders the base page structure.
   * @returns {HTMLElement}
   */
  render() {
    const section = document.createElement('section');
    section.className = this.orderNumber ? 'q-orders-page q-orders-page--detail' : 'q-orders-page';
    section.setAttribute('aria-label', 'Historial de compras');

    const container = document.createElement('div');
    container.className = 'q-section-container';

    // Header
    const header = document.createElement('div');
    header.className = 'q-orders-page__header';

    const heading = document.createElement('div');
    heading.className = 'q-orders-page__heading';

    const title = document.createElement('h1');
    title.className = 'q-orders-page__title';
    title.textContent = 'Mis Órdenes';

    const subtitle = document.createElement('p');
    subtitle.className = 'q-orders-page__subtitle';
    subtitle.textContent = 'Revisa el historial y estado de todas tus compras';

    heading.appendChild(title);
    heading.appendChild(subtitle);
    header.appendChild(heading);

    // Status filter dropdown (aligned with API contract: pending, confirmed, shipped, delivered, cancelled)
    const filterContainer = document.createElement('div');
    filterContainer.className = 'q-orders-filter';

    const filterLabel = document.createElement('label');
    filterLabel.htmlFor = 'order-status-filter';
    filterLabel.className = 'q-orders-filter__label';
    filterLabel.textContent = 'Estado:';

    const filterSelect = document.createElement('select');
    filterSelect.id = 'order-status-filter';
    filterSelect.className = 'q-orders-filter__select';
    filterSelect.setAttribute('data-testid', 'order-status-filter');

    const statuses = [
      { value: '', label: 'Todos' },
      ...ORDER_STATUSES.map((status) => ({
        value: status,
        label: getOrderStatusLabel(status),
      })),
    ];

    statuses.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.value;
      opt.textContent = s.label;
      if (this.viewModel.statusFilter === s.value) opt.selected = true;
      filterSelect.appendChild(opt);
    });

    filterSelect.addEventListener('change', (e) => {
      this.viewModel.setStatusFilter(e.target.value);
    });

    filterContainer.appendChild(filterLabel);
    filterContainer.appendChild(filterSelect);
    header.appendChild(filterContainer);

    container.appendChild(header);

    // Alerts area (for 403 Forbidden and general errors)
    const alertArea = document.createElement('div');
    alertArea.className = 'q-orders-page__alerts';
    container.appendChild(alertArea);

    // Content container
    const content = document.createElement('div');
    content.className = 'q-orders-page__content';
    container.appendChild(content);

    // Pagination container
    const pagination = document.createElement('nav');
    pagination.className = 'q-orders-page__pagination';
    pagination.setAttribute('aria-label', 'Paginación de órdenes');
    container.appendChild(pagination);

    section.appendChild(container);
    return section;
  }

  /**
   * Renders when user is not authenticated.
   * @private
   */
  _renderUnauthenticated() {
    if (!this.element) return;
    const content = this.element.querySelector('.q-orders-page__content');
    if (!content) return;

    content.innerHTML = `
      <div class="q-orders-empty q-orders-auth-required" data-testid="orders-unauthenticated">
        <h3 class="q-orders-empty-title">Inicia sesión</h3>
        <p class="q-orders-empty-subtitle">Debes iniciar sesión como comprador para ver tu historial de órdenes.</p>
        <a href="/login" class="q-btn q-btn--primary q-btn--block" data-route>Iniciar sesión</a>
      </div>
    `;

    const loginLink = content.querySelector('a[data-route]');
    if (loginLink && this.onNavigate) {
      loginLink.addEventListener('click', (e) => {
        e.preventDefault();
        authRedirectStore.setReturnTo(
          this.orderNumber ? `/orders/${encodeURIComponent(this.orderNumber)}` : '/orders'
        );
        this.onNavigate('/login');
      });
    }
  }

  _renderAdminForbidden() {
    const content = this.element?.querySelector('.q-orders-page__content');
    if (!content) return;
    content.replaceChildren();

    const box = document.createElement('div');
    box.className = 'q-admin-applications-forbidden';
    box.setAttribute('role', 'alert');

    const code = document.createElement('p');
    code.className = 'q-admin-applications-forbidden__code';
    code.textContent = 'No disponible';

    const title = document.createElement('h2');
    title.className = 'q-admin-applications-forbidden__title';
    title.textContent = 'Esta sección no está disponible para administradores';

    const description = document.createElement('p');
    description.textContent =
      'La gestión de compras es exclusiva de compradores y vendedores. Como administrador, tu trabajo está en el panel de administración.';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'q-btn q-btn--primary';
    button.textContent = 'Ir a reportes';
    button.addEventListener('click', () => {
      if (typeof this.onNavigate === 'function') {
        this.onNavigate('/admin/reports');
      } else {
        window.location.assign('/admin/reports');
      }
    });

    box.append(code, title, description, button);
    content.appendChild(box);
  }

  /**
   * Updates page contents based on viewModel state.
   * @private
   */
  _update() {
    if (!this.element) return;

    const alertArea = this.element.querySelector('.q-orders-page__alerts');
    const content = this.element.querySelector('.q-orders-page__content');
    const pagination = this.element.querySelector('.q-orders-page__pagination');

    if (!alertArea || !content || !pagination) return;

    // 1. Alerts & Error handling
    alertArea.innerHTML = '';
    if (this.viewModel.forbiddenError) {
      const forbiddenBox = document.createElement('div');
      forbiddenBox.className = 'q-orders-alert q-orders-alert--forbidden';
      forbiddenBox.setAttribute('data-testid', 'forbidden-alert');
      forbiddenBox.setAttribute('role', 'alert');
      forbiddenBox.innerHTML = `
        <strong>403 Forbidden:</strong> ${this.viewModel.errorMessage || 'No tienes permiso para acceder a esta orden.'}
      `;
      alertArea.appendChild(forbiddenBox);
    } else if (this.viewModel.errorMessage) {
      const errorBox = document.createElement('div');
      errorBox.className = 'q-orders-alert q-orders-alert--error';
      errorBox.setAttribute('role', 'alert');
      errorBox.textContent = this.viewModel.errorMessage;
      alertArea.appendChild(errorBox);
    }

    // 2. Loading state
    if (this.viewModel.isLoading) {
      content.innerHTML = `
        <div class="q-orders-loading" data-testid="orders-loading">
          <div class="q-spinner"></div>
          <p>Cargando órdenes...</p>
        </div>
      `;
      pagination.innerHTML = '';
      return;
    }

    // 3. Render Order Detail View (if an order is selected)
    if (this.viewModel.selectedOrder) {
      content.innerHTML = '';
      const order = this.viewModel.selectedOrder;
      if (this._ratingOrderId !== order.id) {
        this._ratingOrderId = order.id;
        this._ratingData = null;
        this._ratingError = '';
        if (order.status === 'delivered') {
          void this.ratingsService
            .getOrderRatingData(order)
            .then((data) => {
              if (this._ratingOrderId !== order.id) return;
              this._ratingData = data;
              this._update();
            })
            .catch((error) => {
              if (this._ratingOrderId !== order.id) return;
              this._ratingError = error?.message || 'No se pudo verificar la elegibilidad.';
              this._update();
            });
        }
      }
      this._orderDetail.setOrder(order);
      this._orderDetail.setRatingData(this._ratingData, this._ratingError);
      content.appendChild(this._orderDetail.render());
      pagination.innerHTML = '';
      return;
    }

    // 4. Render Order List Component
    content.innerHTML = '';
    this._orderList.setOrders(this.viewModel.orders);
    content.appendChild(this._orderList.render());

    // 5. Render Pagination Controls
    pagination.innerHTML = '';
    const { page, total_pages: totalPages } = this.viewModel.meta;
    if (totalPages > 1) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'q-btn q-btn--neutral q-btn--sm q-pagination-btn q-pagination-prev';
      prevBtn.textContent = 'Anterior';
      prevBtn.disabled = page <= 1;
      prevBtn.addEventListener('click', () => this.viewModel.prevPage());

      const infoSpan = document.createElement('span');
      infoSpan.className = 'q-pagination-info';
      infoSpan.textContent = `Página ${page} de ${totalPages}`;

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'q-btn q-btn--neutral q-btn--sm q-pagination-btn q-pagination-next';
      nextBtn.textContent = 'Siguiente';
      nextBtn.disabled = page >= totalPages;
      nextBtn.addEventListener('click', () => this.viewModel.nextPage());

      pagination.appendChild(prevBtn);
      pagination.appendChild(infoSpan);
      pagination.appendChild(nextBtn);
    }
  }

  _openRatingModal({ targetType, targetId, targetName, orderId }) {
    const modal = new RatingModal({
      targetName,
      onSubmit: async ({ rating, comment }) => {
        await this.ratingsService.ratingsApi.createRating({
          order_id: orderId,
          ...(targetType === 'product' ? { product_id: targetId } : { seller_id: targetId }),
          rating,
          comment,
        });
        this._ratingData = await this.ratingsService.getOrderRatingData(
          this.viewModel.selectedOrder
        );
        this._update();
      },
    });
    modal.open();
  }
}
