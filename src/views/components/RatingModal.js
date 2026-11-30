/**
 * Accessible modal for submitting a product or seller rating.
 */
export class RatingModal {
  constructor({ targetName, onSubmit, onClose } = {}) {
    this.targetName = targetName || 'este artículo';
    this.onSubmit = onSubmit;
    this.onClose = onClose;
    this.element = null;
    this.rating = 0;
    this.isSubmitting = false;
  }

  render() {
    const root = document.createElement('div');
    root.className = 'q-modal';
    root.setAttribute('role', 'presentation');

    const backdrop = document.createElement('div');
    backdrop.className = 'q-modal__backdrop';

    const panel = document.createElement('section');
    panel.className = 'q-modal__panel q-modal__panel--md q-rating-modal';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'q-rating-modal-title');

    const header = document.createElement('header');
    header.className = 'q-modal__header';
    const title = document.createElement('h2');
    title.className = 'q-modal__title';
    title.id = 'q-rating-modal-title';
    title.textContent = `Escribe una reseña: ${this.targetName}`;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'q-modal__close';
    close.setAttribute('aria-label', 'Cerrar');
    close.textContent = '×';
    close.addEventListener('click', () => this.close());
    header.append(title, close);

    const form = document.createElement('form');
    form.className = 'q-rating-modal__form';
    const ratingLabel = document.createElement('span');
    ratingLabel.className = 'q-rating-modal__label';
    ratingLabel.textContent = 'Tu calificación';

    const stars = document.createElement('div');
    stars.className = 'q-rating-modal__stars';
    stars.setAttribute('role', 'group');
    stars.setAttribute('aria-label', 'Calificación de 1 a 5 estrellas');
    for (let value = 1; value <= 5; value += 1) {
      const star = document.createElement('button');
      star.type = 'button';
      star.className = 'q-rating-modal__star';
      star.textContent = '★';
      star.setAttribute('aria-label', `${value} ${value === 1 ? 'estrella' : 'estrellas'}`);
      star.setAttribute('aria-pressed', 'false');
      star.addEventListener('click', () => {
        this.rating = value;
        stars.querySelectorAll('button').forEach((button, index) => {
          button.classList.toggle('is-selected', index < value);
          button.setAttribute('aria-pressed', String(index + 1 === value));
        });
        message.textContent = '';
      });
      stars.appendChild(star);
    }

    const commentLabel = document.createElement('label');
    commentLabel.className = 'q-rating-modal__label';
    commentLabel.htmlFor = 'q-rating-comment';
    commentLabel.textContent = 'Comentario (opcional)';
    const comment = document.createElement('textarea');
    comment.id = 'q-rating-comment';
    comment.name = 'comment';
    comment.maxLength = 2000;
    comment.rows = 5;
    comment.className = 'q-rating-modal__comment';
    comment.placeholder = 'Comparte tu experiencia';

    const message = document.createElement('p');
    message.className = 'q-rating-modal__error';
    message.setAttribute('role', 'alert');

    const footer = document.createElement('footer');
    footer.className = 'q-modal__footer';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'q-btn q-btn--neutral';
    cancel.textContent = 'Cancelar';
    cancel.addEventListener('click', () => this.close());
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'q-btn q-btn--primary';
    submit.textContent = 'Enviar reseña';

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (this.isSubmitting) return;
      if (this.rating < 1 || this.rating > 5) {
        message.textContent = 'Selecciona una calificación de 1 a 5 estrellas.';
        return;
      }

      this.isSubmitting = true;
      submit.disabled = true;
      submit.textContent = 'Enviando…';
      message.textContent = '';
      try {
        await this.onSubmit?.({ rating: this.rating, comment: comment.value.trim() });
        this.close();
      } catch (error) {
        message.textContent = this._friendlyError(error);
      } finally {
        this.isSubmitting = false;
        if (submit.isConnected) {
          submit.disabled = false;
          submit.textContent = 'Enviar reseña';
        }
      }
    });

    footer.append(cancel, submit);
    form.append(ratingLabel, stars, commentLabel, comment, message, footer);
    panel.append(header, form);
    root.append(backdrop, panel);
    backdrop.addEventListener('click', () => this.close());
    this.element = root;
    return root;
  }

  open() {
    if (!this.element) this.render();
    document.body.appendChild(this.element);
    this.element.querySelector('.q-rating-modal__star')?.focus();
    return this.element;
  }

  close() {
    this.element?.remove();
    this.element = null;
    this.onClose?.();
  }

  _friendlyError(error) {
    if (error?.statusCode === 403) return 'No tienes permiso para calificar este artículo.';
    if (error?.statusCode === 409) return 'Ya calificaste este artículo.';
    if (error?.statusCode === 400) return 'Revisa la calificación y vuelve a intentarlo.';
    if (error?.statusCode === 401) return 'Inicia sesión para enviar una calificación.';
    if (error?.statusCode === 404) return 'No encontramos el artículo que quieres calificar.';
    if (error?.statusCode >= 500) return 'No pudimos enviar tu reseña. Inténtalo más tarde.';
    return error?.message || 'No pudimos enviar tu reseña. Inténtalo de nuevo.';
  }
}
