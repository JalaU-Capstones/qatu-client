import { RatingModal } from './RatingModal.js';

describe('RatingModal', () => {
  afterEach(() => {
    document.querySelector('.q-rating-modal')?.closest('.q-modal')?.remove();
  });

  it('requires a selected score and sends the selected score with an optional comment', async () => {
    const onSubmit = jasmine.createSpy('onSubmit').and.resolveTo();
    const modal = new RatingModal({ targetName: 'Product', onSubmit });
    modal.open();
    const form = modal.element.querySelector('form');

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(modal.element.querySelector('[role="alert"]').textContent).toContain(
      'Selecciona una calificación'
    );
    expect(onSubmit).not.toHaveBeenCalled();

    modal.element.querySelector('[aria-label="4 estrellas"]').click();
    modal.element.querySelector('textarea').value = '  Great quality  ';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onSubmit).toHaveBeenCalledOnceWith({ rating: 4, comment: 'Great quality' });
    expect(document.querySelector('.q-rating-modal')).toBeNull();
  });

  [
    [400, 'Revisa la calificación y vuelve a intentarlo.'],
    [403, 'No tienes permiso para calificar este artículo.'],
    [404, 'No encontramos el artículo que quieres calificar.'],
    [409, 'Ya calificaste este artículo.'],
    [500, 'No pudimos enviar tu reseña. Inténtalo más tarde.'],
  ].forEach(([statusCode, expectedMessage]) => {
    it(`shows a user-friendly inline error for HTTP ${statusCode}`, async () => {
      const onSubmit = jasmine
        .createSpy('onSubmit')
        .and.rejectWith(Object.assign(new Error('request failed'), { statusCode }));
      const modal = new RatingModal({ onSubmit });
      modal.open();
      modal.element.querySelector('[aria-label="5 estrellas"]').click();
      modal.element
        .querySelector('form')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(modal.element.querySelector('[role="alert"]').textContent).toBe(expectedMessage);
    });
  });
});
