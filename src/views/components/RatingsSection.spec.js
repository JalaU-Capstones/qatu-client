import { RatingsSection } from './RatingsSection.js';

describe('RatingsSection', () => {
  const rating = {
    id: 'rating-1',
    buyer_id: 'buyer-2',
    rating: 4,
    comment: 'Very good',
    created_at: '2026-10-14T12:00:00.000Z',
    author: { full_name: 'Buyer Two', avatar_path: '/avatar.png' },
  };

  const makeService = (overrides = {}) => ({
    getRatings: jasmine.createSpy().and.resolveTo({
      data: [rating],
      meta: { total: 10, total_pages: 2 },
    }),
    getSubmissionState: jasmine.createSpy().and.resolveTo({
      eligible: true,
      alreadyRated: false,
      orderId: 'order-1',
    }),
    ratingsApi: {
      createRating: jasmine.createSpy().and.resolveTo({ data: { id: 'rating-new' } }),
    },
    ...overrides,
  });

  it('renders buyer profile details and starts with five recent ratings', async () => {
    const service = makeService();
    const section = new RatingsSection({
      targetType: 'product',
      targetId: 'product-1',
      targetName: 'Product',
      averageRating: 4.5,
      ratingsCount: 10,
      ratingsService: service,
      authStore: { getLocale: () => 'en-US', getTimeZone: () => 'UTC' },
    });
    document.body.appendChild(section.render());
    await section.load();

    expect(service.getRatings).toHaveBeenCalledOnceWith('product', 'product-1', {
      page: 1,
      limit: 5,
    });
    expect(section.element.querySelector('.q-ratings-section__author').textContent).toContain(
      'Buyer Two'
    );
    expect(section.element.querySelector('.q-ratings-section__avatar').getAttribute('src')).toBe(
      '/avatar.png'
    );
    expect(section.element.querySelector('.q-ratings-section__write').textContent).toBe(
      'Escribir una reseña'
    );
    expect(section.element.querySelector('.q-ratings-section__more')).not.toBeNull();
    section.element.remove();
  });

  it('expands to 100 ratings and hides the expand action after success', async () => {
    const service = makeService({
      getRatings: jasmine
        .createSpy()
        .and.returnValues(
          Promise.resolve({ data: [rating], meta: { total: 10 } }),
          Promise.resolve({ data: [rating], meta: { total: 10 } })
        ),
    });
    const section = new RatingsSection({
      targetType: 'seller',
      targetId: 'seller-1',
      ratingsCount: 10,
      ratingsService: service,
    });
    document.body.appendChild(section.render());
    await section.load();
    section.element.querySelector('.q-ratings-section__more').click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(service.getRatings).toHaveBeenCalledWith('seller', 'seller-1', {
      page: 1,
      limit: 100,
    });
    expect(section.element.querySelector('.q-ratings-section__more')).toBeNull();
    section.element.remove();
  });

  it('hides submission for ineligible users and explains an existing rating', async () => {
    const service = makeService({
      getSubmissionState: jasmine.createSpy().and.resolveTo({
        eligible: false,
        alreadyRated: true,
        rating: { rating: 3 },
        orderId: null,
      }),
    });
    const section = new RatingsSection({
      targetType: 'product',
      targetId: 'product-1',
      ratingsService: service,
    });
    document.body.appendChild(section.render());
    await section.load();

    expect(section.element.querySelector('.q-ratings-section__write')).toBeNull();
    expect(section.element.querySelector('.q-ratings-section__already').textContent).toContain(
      'Ya calificaste'
    );
    section.element.remove();
  });

  it('submits the selected rating and refreshes the list', async () => {
    const service = makeService();
    const section = new RatingsSection({
      targetType: 'product',
      targetId: 'product-1',
      targetName: 'Product',
      ratingsService: service,
    });
    document.body.appendChild(section.render());
    await section.load();
    section.element.querySelector('.q-ratings-section__write').click();
    const modal = document.querySelector('.q-rating-modal');
    modal.querySelector('[aria-label="5 estrellas"]').click();
    modal.querySelector('textarea').value = 'Excellent';
    modal
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(service.ratingsApi.createRating).toHaveBeenCalledWith({
      order_id: 'order-1',
      product_id: 'product-1',
      rating: 5,
      comment: 'Excellent',
    });
    expect(service.getRatings).toHaveBeenCalledTimes(2);
    expect(document.querySelector('.q-rating-modal')).toBeNull();
    expect(section.element.querySelector('.q-ratings-section__success').textContent).toContain(
      'Gracias'
    );
    section.element.remove();
  });
});
