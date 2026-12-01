import { RatingsService } from './RatingsService.js';

describe('RatingsService', () => {
  const buyerAuth = {
    isAuthenticated: () => true,
    hasRole: (role) => role === 'buyer',
    getUser: () => ({ id: 'buyer-1' }),
  };

  it('caches author profiles when multiple ratings share a buyer', async () => {
    const ratingsApi = {
      listProductRatings: jasmine.createSpy().and.resolveTo({
        data: [
          { id: 'r1', buyer_id: 'buyer-2', rating: 5 },
          { id: 'r2', buyer_id: 'buyer-2', rating: 4 },
        ],
        meta: { total: 2 },
      }),
    };
    const profilesApi = {
      getById: jasmine
        .createSpy()
        .and.resolveTo({ data: { id: 'buyer-2', full_name: 'Buyer Two' } }),
    };
    const service = new RatingsService({ ratingsApi, profilesApi });

    const result = await service.getRatings('product', 'product-1', { limit: 5 });
    expect(result.data.map((rating) => rating.author.full_name)).toEqual([
      'Buyer Two',
      'Buyer Two',
    ]);
    expect(profilesApi.getById).toHaveBeenCalledOnceWith('buyer-2');
    expect(ratingsApi.listProductRatings).toHaveBeenCalledOnceWith('product-1', {
      page: 1,
      limit: 5,
    });
  });

  it('requires buyer-only role and a matching delivered order before checking duplicates', async () => {
    const ratingsApi = {
      listProductRatings: jasmine.createSpy().and.resolveTo({
        data: [{ buyer_id: 'buyer-1', rating: 3 }],
        meta: { total_pages: 1 },
      }),
    };
    const ordersApi = {
      listOrders: jasmine.createSpy().and.resolveTo({
        data: [
          { id: 'pending', status: 'pending', items: [{ product_id: 'product-1' }] },
          { id: 'delivered', status: 'delivered', items: [{ product_id: 'product-1' }] },
        ],
        meta: { total_pages: 1 },
      }),
    };
    const service = new RatingsService({ ratingsApi, ordersApi, authStore: buyerAuth });

    await expectAsync(service.getSubmissionState('product', 'product-1')).toBeResolvedTo(
      jasmine.objectContaining({
        eligible: false,
        alreadyRated: true,
        orderId: 'delivered',
      })
    );
    expect(ordersApi.listOrders).toHaveBeenCalledOnceWith({
      page: 1,
      limit: 100,
      status: 'delivered',
    });
    expect(ratingsApi.listProductRatings).toHaveBeenCalledOnceWith('product-1', {
      page: 1,
      limit: 100,
    });

    const sellerAuth = { ...buyerAuth, hasRole: (role) => role === 'seller' };
    const restricted = new RatingsService({
      ratingsApi,
      ordersApi,
      authStore: sellerAuth,
    });
    await expectAsync(restricted.getSubmissionState('product', 'product-1')).toBeResolvedTo({
      eligible: false,
      alreadyRated: false,
      orderId: null,
    });
    expect(ordersApi.listOrders).toHaveBeenCalledTimes(1);
  });

  it('matches seller eligibility using products in the delivered order', async () => {
    const ordersApi = {
      listOrders: jasmine.createSpy().and.resolveTo({
        data: [{ id: 'delivered', status: 'delivered', items: [{ product_id: 'product-1' }] }],
        meta: { total_pages: 1 },
      }),
    };
    const productsApi = {
      getProductById: jasmine.createSpy().and.resolveTo({ id: 'product-1', seller_id: 'seller-1' }),
    };
    const ratingsApi = {
      listSellerRatings: jasmine.createSpy().and.resolveTo({ data: [], meta: { total_pages: 0 } }),
    };
    const service = new RatingsService({
      ratingsApi,
      ordersApi,
      productsApi,
      authStore: buyerAuth,
    });

    const state = await service.getSubmissionState('seller', 'seller-1');
    expect(state).toEqual({
      eligible: true,
      alreadyRated: false,
      rating: null,
      orderId: 'delivered',
    });
    expect(productsApi.getProductById).toHaveBeenCalledOnceWith('product-1');
  });

  it('calculates seller summary across rating pages', async () => {
    const ratingsApi = {
      listSellerRatings: jasmine.createSpy().and.returnValues(
        Promise.resolve({
          data: [{ rating: 5 }, { rating: 4 }],
          meta: { total_pages: 2 },
        }),
        Promise.resolve({ data: [{ rating: 3 }], meta: { total_pages: 2 } })
      ),
    };
    const service = new RatingsService({ ratingsApi });

    await expectAsync(service.getRatingSummary('seller', 'seller-1')).toBeResolvedTo({
      averageRating: 4,
      ratingsCount: 3,
    });
    expect(ratingsApi.listSellerRatings).toHaveBeenCalledTimes(2);
    expect(ratingsApi.listSellerRatings).toHaveBeenCalledWith('seller-1', {
      page: 1,
      limit: 100,
    });
    expect(ratingsApi.listSellerRatings).toHaveBeenCalledWith('seller-1', {
      page: 2,
      limit: 100,
    });
  });
});
