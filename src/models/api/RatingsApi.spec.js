import { RatingsApi } from './RatingsApi.js';

describe('RatingsApi', () => {
  const response = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  it('requests the initial paginated product ratings with locale and timezone headers', async () => {
    const fetchFn = jasmine
      .createSpy('apiFetchFn')
      .and.resolveTo(response({ data: [{ id: 'r1' }], meta: { total: 1, total_pages: 1 } }));
    const api = new RatingsApi({
      apiFetchFn: fetchFn,
      authStore: { getLocale: () => 'es-CO', getTimeZone: () => 'America/Bogota' },
    });

    await expectAsync(api.listProductRatings('product/1')).toBeResolvedTo({
      data: [{ id: 'r1' }],
      meta: { total: 1, total_pages: 1 },
    });
    expect(fetchFn).toHaveBeenCalledWith(
      '/products/product%2F1/ratings?page=1&limit=5',
      jasmine.objectContaining({
        headers: { 'X-Locale': 'es-CO', 'X-Timezone': 'America/Bogota' },
      })
    );
  });

  it('sends one target with a POST payload and rejects requests without exactly one target', async () => {
    const fetchFn = jasmine.createSpy('apiFetchFn').and.resolveTo(response({ data: { id: 'r1' } }));
    const api = new RatingsApi({ apiFetchFn: fetchFn });
    const payload = {
      order_id: 'order-1',
      product_id: 'product-1',
      rating: 5,
      comment: 'Great',
    };

    await api.createRating(payload);
    expect(fetchFn).toHaveBeenCalledWith(
      '/ratings',
      jasmine.objectContaining({ method: 'POST', body: JSON.stringify(payload) })
    );
    await expectAsync(
      api.createRating({ ...payload, seller_id: 'seller-1' })
    ).toBeRejectedWithError('Provide an order and exactly one product or seller.');
    await expectAsync(
      api.createRating({ order_id: 'order-1', rating: 6, seller_id: 'seller-1' })
    ).toBeRejectedWithError('Rating must be a whole number from 1 to 5.');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('preserves documented HTTP status codes on errors', async () => {
    const fetchFn = jasmine
      .createSpy('apiFetchFn')
      .and.resolveTo(
        response({ error: { code: 'DUPLICATE_RATING', message: 'Already rated' } }, 409)
      );
    const api = new RatingsApi({ apiFetchFn: fetchFn });
    let caught;
    try {
      await api.createRating({ order_id: 'o1', seller_id: 's1', rating: 4 });
    } catch (error) {
      caught = error;
    }
    expect(caught.message).toBe('Already rated');
    expect(caught.code).toBe('DUPLICATE_RATING');
    expect(caught.statusCode).toBe(409);
  });
});
