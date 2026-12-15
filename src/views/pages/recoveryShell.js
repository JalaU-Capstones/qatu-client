import { createBrandLogo } from '../components/BrandLogo.js';

/**
 * Shared split-screen shell for the password-recovery pages. Reuses the
 * authentication design-system classes so both pages match `/login` without
 * introducing new global styles.
 *
 * @param {Object} options
 * @param {string} options.title  Page heading (h1) shown in the form card.
 * @param {string} options.subtitle Supporting copy under the heading.
 * @param {string} [options.headline] Marketing headline (left column).
 * @param {string} [options.body] Marketing body copy (left column).
 * @returns {{ section: HTMLElement, card: HTMLElement }}
 */
export function createRecoveryShell({ title, subtitle, headline, body }) {
  const section = document.createElement('section');
  section.className = 'q-auth__layout q-recovery-page';

  const aside = document.createElement('aside');
  aside.className = 'q-auth__left';
  aside.setAttribute('aria-hidden', 'true');

  const content = document.createElement('div');
  content.className = 'q-auth__left-content';

  const eyebrow = document.createElement('p');
  eyebrow.className = 'q-auth__eyebrow';
  const dot = document.createElement('span');
  dot.className = 'q-auth__eyebrow-dot';
  eyebrow.append(dot, document.createTextNode('RECUPERA TU CUENTA'));

  const titleEl = document.createElement('p');
  titleEl.className = 'q-auth__headline';
  titleEl.textContent = headline || 'Vuelve a comprar local.';

  const bodyEl = document.createElement('p');
  bodyEl.className = 'q-auth__body';
  bodyEl.textContent =
    body ||
    'Te enviaremos un enlace seguro para crear una contraseña nueva. Tu sesión y tus datos permanecen protegidos.';

  content.append(eyebrow, titleEl, bodyEl);
  aside.appendChild(content);

  const right = document.createElement('div');
  right.className = 'q-auth__right';

  const card = document.createElement('div');
  // /login and /register remove q-glass-panel after the legacy auth view is
  // normalized. Build recovery with the same final auth-card contract.
  card.className = 'q-auth__card';

  const brand = document.createElement('div');
  brand.className = 'q-auth__logo';
  brand.appendChild(createBrandLogo({ size: 'md' }));

  const heading = document.createElement('h1');
  heading.id = 'q-recovery-heading';
  heading.className = 'q-auth__title';
  heading.textContent = title;

  const helper = document.createElement('p');
  helper.className = 'q-auth__helper';
  helper.textContent = subtitle;

  card.append(brand, heading, helper);
  right.appendChild(card);
  section.append(aside, right);
  section.setAttribute('aria-labelledby', heading.id);

  return { section, card };
}

/**
 * Builds a validation/error alert element.
 *
 * @param {string} className Extra class name for the alert.
 * @returns {HTMLElement}
 */
export function createAlert(className) {
  const alert = document.createElement('p');
  alert.className = `q-auth__error ${className || ''}`.trim();
  alert.setAttribute('role', 'alert');
  alert.hidden = true;
  return alert;
}

/**
 * Builds a labelled password/text field.
 *
 * @param {Object} options
 * @param {string} options.id
 * @param {string} options.label
 * @param {'email'|'password'} options.type
 * @param {string} options.autocomplete
 * @param {string} [options.placeholder]
 * @param {string} [options.hint]
 * @returns {{ field: HTMLElement, input: HTMLInputElement }}
 */
export function createField({ id, label, type, autocomplete, placeholder, hint }) {
  const field = document.createElement('div');
  field.className = 'q-auth__field';

  const labelEl = document.createElement('label');
  labelEl.className = 'q-auth__label';
  labelEl.htmlFor = id;
  labelEl.textContent = label;

  const wrapper = document.createElement('div');
  wrapper.className = 'q-auth-input-wrapper';

  const input = document.createElement('input');
  input.id = id;
  input.className = 'q-auth__input';
  input.type = type;
  input.autocomplete = autocomplete;
  input.required = true;
  if (placeholder) input.placeholder = placeholder;
  wrapper.appendChild(input);

  field.append(labelEl, wrapper);
  if (hint) {
    const hintEl = document.createElement('p');
    hintEl.className = 'q-auth__password-hint';
    hintEl.id = `${id}-hint`;
    hintEl.textContent = hint;
    input.setAttribute('aria-describedby', hintEl.id);
    field.appendChild(hintEl);
  }

  return { field, input };
}
