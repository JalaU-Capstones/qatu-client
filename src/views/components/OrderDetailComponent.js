import { getOrderStatusLabel } from '../../models/entities/orderStatus.js';
import { formatShippingAddress } from '../utils/formatShippingAddress.js';

const ITEM_PLACEHOLDER_SVG = `
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
    <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
    <line x1="12" y1="22.08" x2="12" y2="12"></line>
  </svg>
`;

/**
 * Component to display full details of a specific order.
 * Follows Qatu design tokens, accessible markup, and strict MVVM architecture.
 */
export class OrderDetailComponent {
  /**
   * @param {Object} [options]
   * @param {Object|null} [options.order=null]
   * @param {Function} [options.onBack] Callback when the user clicks 'Back to orders'.
   */
  constructor({
    order = null,
    onBack = null,
    onRate = null,
    ratingData = null,
    ratingError = '',
  } = {}) {
    this.order = order;
    this.onBack = onBack;
    this.onRate = onRate;
    this.ratingData = ratingData;
    this.ratingError = ratingError;
    this.element = null;
  }

  setRatingData(ratingData, ratingError = '') {
    this.ratingData = ratingData;
    this.ratingError = ratingError;
    if (this.element) this._replaceElement();
  }

  /**
   * Updates the order data and re-renders if mounted.
   * @param {Object|null} order
   */
  setOrder(order) {
    this.order = order;
    if (this.element) this._replaceElement();
  }

  _replaceElement() {
    const parent = this.element?.parentElement;
    const nextSibling = this.element?.nextSibling;
    this.element?.remove();
    this.element = null;
    const newEl = this.render();
    if (parent) parent.insertBefore(newEl, nextSibling);
  }

  /**
   * Formats ISO date string to readable format.
   * @param {string|Date} dateStr
   * @returns {string}
   */
  _formatDate(dateStr) {
    if (!dateStr) return 'N/A';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return String(dateStr);
    }
  }

  /**
   * Formats currency amounts.
   * Uses currency from order object; does not hardcode USD.
   * @param {number|string} amount
   * @param {string} [currency='']
   * @returns {string}
   */
  _formatCurrency(amount, currency = '') {
    if (amount === undefined || amount === null) return '0.00';
    const num = Number(amount) || 0;
    const formattedNum = num.toFixed(2);
    return currency ? `${currency} ${formattedNum}` : formattedNum;
  }

  /**
   * Renders the status progress tracker.
   * Only uses valid API contract statuses: pending, confirmed, shipped, delivered, cancelled.
   * @param {string} currentStatus
   * @returns {HTMLElement}
   */
  _renderStatusTracker(currentStatus) {
    const tracker = document.createElement('div');
    tracker.className = 'q-order-tracker';
    tracker.setAttribute('data-testid', 'order-tracker');
    tracker.setAttribute('role', 'group');
    tracker.setAttribute('aria-label', 'Estado del pedido');
    tracker.dataset.status = currentStatus;

    const steps = [
      { key: 'pending', label: getOrderStatusLabel('pending') },
      { key: 'confirmed', label: getOrderStatusLabel('confirmed') },
      { key: 'shipped', label: getOrderStatusLabel('shipped') },
      { key: 'delivered', label: getOrderStatusLabel('delivered') },
    ];

    if (currentStatus === 'cancelled') {
      const cancelledAlert = document.createElement('div');
      cancelledAlert.className = 'q-order-tracker__cancelled';
      cancelledAlert.setAttribute('data-testid', 'order-cancelled-notice');
      cancelledAlert.innerHTML = `
        <span class="q-order-tracker__cancelled-badge">${getOrderStatusLabel('cancelled')}</span>
      `;
      tracker.appendChild(cancelledAlert);
      return tracker;
    }

    const currentIdx = steps.findIndex((s) => s.key === currentStatus);
    const activeIndex = currentIdx >= 0 ? currentIdx : 0;

    const list = document.createElement('ol');
    list.className = 'q-order-tracker__steps';

    steps.forEach((step, idx) => {
      const item = document.createElement('li');
      let statusClass = 'q-order-tracker__step--pending';
      if (idx < activeIndex) {
        statusClass = 'q-order-tracker__step--completed';
      } else if (idx === activeIndex) {
        statusClass = 'q-order-tracker__step--current';
      }

      item.className = `q-order-tracker__step ${statusClass}`;
      if (idx === activeIndex) {
        item.setAttribute('aria-current', 'step');
      }
      item.innerHTML = `
        <span class="q-order-tracker__icon" aria-hidden="true">${idx + 1}</span>
        <span class="q-order-tracker__label">${step.label}</span>
      `;
      list.appendChild(item);
    });

    tracker.appendChild(list);
    return tracker;
  }

  /**
   * Renders the Order Detail Component.
   * @returns {HTMLElement}
   */
  render() {
    const container = document.createElement('article');
    container.className = 'q-order-detail';
    container.setAttribute('data-testid', 'order-detail');

    if (!this.order) {
      container.innerHTML =
        '<p class="q-order-detail__empty">No se encontró información de la orden.</p>';
      this.element = container;
      return container;
    }

    const order = this.order;

    // 1. Back button header
    const topBar = document.createElement('div');
    topBar.className = 'q-order-detail__top-bar';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'q-btn q-btn--neutral q-btn--sm q-order-detail__back-btn';
    backBtn.setAttribute('data-testid', 'order-detail-back-btn');
    backBtn.innerHTML = `
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <line x1="19" y1="12" x2="5" y2="12"></line>
        <polyline points="12 19 5 12 12 5"></polyline>
      </svg>
      <span>Volver a mis órdenes</span>
    `;

    if (this.onBack) {
      backBtn.addEventListener('click', () => this.onBack());
    }
    topBar.appendChild(backBtn);
    container.appendChild(topBar);

    // 2. Order Header (ID, Date, Status)
    const header = document.createElement('div');
    header.className = 'q-order-detail__header';

    const headerLeft = document.createElement('div');
    headerLeft.className = 'q-order-detail__header-left';

    const title = document.createElement('h2');
    title.className = 'q-order-detail__title';
    title.setAttribute('data-testid', 'order-detail-title');
    title.textContent = `Orden #${order.order_number || order.id}`;

    const dateSpan = document.createElement('p');
    dateSpan.className = 'q-order-detail__date';
    dateSpan.setAttribute('data-testid', 'order-detail-date');
    dateSpan.textContent = `Realizada el ${this._formatDate(order.created_at)}`;

    headerLeft.appendChild(title);
    headerLeft.appendChild(dateSpan);

    const headerRight = document.createElement('div');
    headerRight.className = 'q-order-detail__header-right';

    const statusBadge = document.createElement('span');
    statusBadge.className = `q-order-status q-order-status--${order.status || 'pending'}`;
    statusBadge.setAttribute('data-testid', 'order-detail-status');
    statusBadge.textContent = getOrderStatusLabel(order.status || 'pending');

    headerRight.appendChild(statusBadge);

    header.appendChild(headerLeft);
    header.appendChild(headerRight);
    container.appendChild(header);

    // 3. Status Tracker
    const tracker = this._renderStatusTracker(order.status || 'pending');
    container.appendChild(tracker);

    // 4. Main grid layout (Items section + Summary sidebar)
    const layoutGrid = document.createElement('div');
    layoutGrid.className = 'q-order-detail__grid';

    // 4A. Items Section
    const itemsSection = document.createElement('section');
    itemsSection.className = 'q-order-detail__items-section';
    itemsSection.setAttribute('aria-label', 'Productos en la orden');

    const itemsHeading = document.createElement('h3');
    itemsHeading.className = 'q-order-detail__section-title';
    itemsHeading.textContent = 'Productos';
    itemsSection.appendChild(itemsHeading);

    const itemsList = document.createElement('ul');
    itemsList.className = 'q-order-detail__items-list';
    itemsList.setAttribute('data-testid', 'order-detail-items-list');

    const items = Array.isArray(order.items) ? order.items : [];
    if (items.length === 0) {
      const emptyItem = document.createElement('li');
      emptyItem.className = 'q-order-detail__item-empty';
      emptyItem.textContent = 'No hay desglose de productos disponible para esta orden.';
      itemsList.appendChild(emptyItem);
    } else {
      items.forEach((item) => {
        const itemEl = document.createElement('li');
        itemEl.className = 'q-order-detail__item';
        itemEl.setAttribute('data-testid', 'order-detail-item');

        const imgDiv = document.createElement('div');
        imgDiv.className = 'q-order-detail__item-image';
        if (item.product_image_path || item.product_image) {
          const img = document.createElement('img');
          img.src = item.product_image_path || item.product_image;
          img.alt = item.product_name || item.name || 'Producto';
          img.loading = 'lazy';
          img.addEventListener(
            'error',
            () => {
              imgDiv.innerHTML = ITEM_PLACEHOLDER_SVG;
            },
            { once: true }
          );
          imgDiv.appendChild(img);
        } else {
          imgDiv.innerHTML = ITEM_PLACEHOLDER_SVG;
        }

        const infoDiv = document.createElement('div');
        infoDiv.className = 'q-order-detail__item-info';

        const productName = item.product_name || item.name || 'Producto sin nombre';
        const productIdentifier = item.product_slug || item.slug || item.product_id;
        const nameElement = document.createElement(
          typeof productIdentifier === 'string' && productIdentifier.trim() ? 'a' : 'span'
        );
        nameElement.className = 'q-order-detail__item-name';
        nameElement.setAttribute('data-testid', 'order-item-name');
        nameElement.textContent = productName;
        if (nameElement instanceof HTMLAnchorElement) {
          nameElement.href = `/products/${encodeURIComponent(productIdentifier)}`;
          nameElement.setAttribute('data-route', '');
          nameElement.setAttribute('aria-label', `Ver producto: ${productName}`);
        }

        const qtySpan = document.createElement('span');
        qtySpan.className = 'q-order-detail__item-qty';
        qtySpan.setAttribute('data-testid', 'order-item-qty');
        const unitPriceStr = this._formatCurrency(item.unit_price, order.currency);
        qtySpan.textContent = `x${item.quantity} · ${unitPriceStr}`;

        infoDiv.appendChild(nameElement);
        infoDiv.appendChild(qtySpan);
        const productId = item.product_id || item.productId;
        const productRating = this.ratingData?.products?.[productId];
        if (order.status === 'delivered' && productRating) {
          infoDiv.appendChild(
            this._renderRatingAction(productRating, 'product', productId, productName)
          );
        }

        const subtotalSpan = document.createElement('span');
        subtotalSpan.className = 'q-order-detail__item-subtotal';
        subtotalSpan.setAttribute('data-testid', 'order-item-subtotal');
        subtotalSpan.textContent = this._formatCurrency(item.subtotal, order.currency);

        itemEl.appendChild(imgDiv);
        itemEl.appendChild(infoDiv);
        itemEl.appendChild(subtotalSpan);
        itemsList.appendChild(itemEl);
      });
    }

    itemsSection.appendChild(itemsList);
    layoutGrid.appendChild(itemsSection);

    const sellerRatingData = (this.ratingData?.sellers || []).filter(
      ({ state }) => state?.eligible || state?.alreadyRated
    );
    if (order.status === 'delivered' && sellerRatingData.length > 0) {
      const sellerRatings = document.createElement('section');
      sellerRatings.className = 'q-order-detail__seller-ratings';
      const sellerTitle = document.createElement('h3');
      sellerTitle.className = 'q-order-detail__section-title';
      sellerTitle.textContent = 'Califica a tus vendedores';
      sellerRatings.appendChild(sellerTitle);
      sellerRatingData.forEach(({ sellerId, state }) => {
        sellerRatings.appendChild(
          this._renderRatingAction(state, 'seller', sellerId, 'el vendedor')
        );
      });
      layoutGrid.appendChild(sellerRatings);
    } else if (this.ratingError) {
      const ratingError = document.createElement('p');
      ratingError.className = 'q-order-detail__rating-error';
      ratingError.setAttribute('role', 'alert');
      ratingError.textContent = `No pudimos verificar las calificaciones: ${this.ratingError}`;
      layoutGrid.appendChild(ratingError);
    }

    // 4B. Sidebar (Summary, Shipping Address, Notes)
    const sidebar = document.createElement('aside');
    sidebar.className = 'q-order-detail__sidebar';

    // Summary Card
    const summaryCard = document.createElement('div');
    summaryCard.className = 'q-order-detail__summary-card';
    summaryCard.setAttribute('data-testid', 'order-summary-card');

    const summaryTitle = document.createElement('h3');
    summaryTitle.className = 'q-order-detail__section-title';
    summaryTitle.textContent = 'Resumen del pedido';
    summaryCard.appendChild(summaryTitle);

    const summaryRows = document.createElement('div');
    summaryRows.className = 'q-order-detail__summary-rows';

    // Use values directly from API response without recalculating or fallbacks
    const subtotalText = this._formatCurrency(order.subtotal, order.currency);
    const shippingText = this._formatCurrency(order.shipping_cost, order.currency);
    const taxText = this._formatCurrency(order.tax, order.currency);
    const totalText = this._formatCurrency(order.total, order.currency);

    summaryRows.innerHTML = `
      <div class="q-order-detail__summary-row">
        <span>Subtotal</span>
        <span>${subtotalText}</span>
      </div>
      <div class="q-order-detail__summary-row">
        <span>Envío</span>
        <span>${shippingText}</span>
      </div>
      <div class="q-order-detail__summary-row">
        <span>Impuestos</span>
        <span>${taxText}</span>
      </div>
      <div class="q-order-detail__summary-row q-order-detail__summary-row--total">
        <span>Total</span>
        <span data-testid="order-detail-total">${totalText}</span>
      </div>
    `;
    summaryCard.appendChild(summaryRows);
    sidebar.appendChild(summaryCard);

    // Shipping Address
    const shippingCard = document.createElement('div');
    shippingCard.className = 'q-order-detail__info-card';
    shippingCard.setAttribute('data-testid', 'order-shipping-card');

    const shippingTitle = document.createElement('h4');
    shippingTitle.className = 'q-order-detail__info-title';
    shippingTitle.textContent = 'Dirección de entrega';
    shippingCard.appendChild(shippingTitle);

    const addressEl = document.createElement('address');
    addressEl.className = 'q-order-shipping-address';
    const lines = formatShippingAddress(order.shipping_address);
    if (lines.length === 0) {
      addressEl.textContent = 'Dirección no disponible';
    } else {
      lines.forEach(({ line, className }) => {
        const span = document.createElement('span');
        span.className = `q-order-shipping-address__line q-order-shipping-address__${className}`;
        span.textContent = line;
        addressEl.appendChild(span);
      });
    }
    shippingCard.appendChild(addressEl);
    sidebar.appendChild(shippingCard);

    // Buyer Notes (if available)
    if (order.notes) {
      const notesCard = document.createElement('div');
      notesCard.className = 'q-order-detail__info-card';

      const notesTitle = document.createElement('h4');
      notesTitle.className = 'q-order-detail__info-title';
      notesTitle.textContent = 'Notas';

      const notesDesc = document.createElement('p');
      notesDesc.className = 'q-order-detail__info-text';
      notesDesc.textContent = String(order.notes);

      notesCard.appendChild(notesTitle);
      notesCard.appendChild(notesDesc);
      sidebar.appendChild(notesCard);
    }

    layoutGrid.appendChild(sidebar);
    container.appendChild(layoutGrid);

    this.element = container;
    return container;
  }

  _renderRatingAction(state, targetType, targetId, targetName) {
    const action = document.createElement('div');
    action.className = 'q-order-detail__rating-action';
    if (state.alreadyRated) {
      const rated = document.createElement('p');
      rated.className = 'q-order-detail__rating-status';
      rated.textContent =
        targetType === 'product'
          ? `Ya calificaste este producto • ${state.rating?.rating || '—'} estrellas`
          : 'Ya calificaste esta tienda.';
      action.appendChild(rated);
    } else if (state.eligible) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'q-btn q-btn--outline q-btn--sm q-order-detail__rating-button';
      button.textContent =
        targetType === 'product' ? 'Calificar este producto' : 'Calificar vendedor';
      button.addEventListener('click', () => {
        this.onRate?.({ targetType, targetId, targetName, orderId: state.orderId });
      });
      action.appendChild(button);
    }
    return action;
  }
}
