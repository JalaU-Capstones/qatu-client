import { SellerStoreView } from './SellerStoreView.js';

describe('SellerStoreView', () => {
  let container;
  let view;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    view?.destroy();
    container.remove();
  });

  it('loads the seller profile, shows ratings, and sorts products by average rating', async () => {
    const ratingsService = {
      getRatingSummary: jasmine.createSpy().and.resolveTo({ averageRating: 4.5, ratingsCount: 2 }),
      getRatings: jasmine.createSpy().and.resolveTo({ data: [], meta: { total: 2 } }),
      getSubmissionState: jasmine.createSpy().and.resolveTo({
        eligible: false,
        alreadyRated: false,
      }),
      ratingsApi: { createRating: jasmine.createSpy() },
    };
    view = new SellerStoreView({
      handle: '@maker',
      sellersApi: {
        listSellers: jasmine.createSpy().and.resolveTo([{ id: 'seller-1', username: 'maker' }]),
      },
      profilesApi: {
        getById: jasmine.createSpy().and.resolveTo({
          data: {
            id: 'seller-1',
            username: 'maker',
            full_name: 'Local Maker',
            bio: 'Handmade goods',
            avatar_path: '/seller.png',
          },
        }),
      },
      productsApi: {
        getProducts: jasmine.createSpy().and.resolveTo({
          data: [
            { id: 'low', name: 'Lower', average_rating: 3.2, ratings_count: 4, price: 10 },
            { id: 'high', name: 'Higher', average_rating: 4.9, ratings_count: 2, price: 15 },
          ],
        }),
      },
      ratingsService,
    });
    view.mount(container);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(container.querySelector('.q-seller-store__title').textContent).toBe('Local Maker');
    expect(container.querySelector('.q-seller-store__rating').textContent).toContain(
      '4.5 (2 calificaciones)'
    );
    expect(
      [...container.querySelectorAll('.q-product-card')].map((card) => card.dataset.productId)
    ).toEqual(['high', 'low']);
    expect(container.querySelector('.q-seller-store__product-list').classList).toContain(
      'q-catalog__grid'
    );
    expect(container.textContent).toContain('Calificaciones de la tienda');
    expect(ratingsService.getRatingSummary).toHaveBeenCalledOnceWith('seller', 'seller-1');
  });
});
