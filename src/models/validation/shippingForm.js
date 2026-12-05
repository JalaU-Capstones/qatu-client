// Limits mirror the POST /v1/orders contract; the API re-validates everything.
export const SHIPPING_LIMITS = Object.freeze({
  fullName: { min: 2, max: 100 },
  phone: { min: 6, max: 20 },
  street: { min: 3, max: 200 },
  city: { min: 2, max: 100 },
  state: { max: 100 },
  postalCode: { max: 20 },
  postal_code: { max: 20 },
});

const PHONE_PATTERN = /^[0-9+()\-\s]{6,20}$/;
const POSTAL_CODE_PATTERN = /^[A-Za-z0-9\s-]*$/;

export const COUNTRIES = Object.freeze([
  { code: 'BO', name: 'Bolivia' },
  { code: 'AR', name: 'Argentina' },
  { code: 'BR', name: 'Brasil' },
  { code: 'CL', name: 'Chile' },
  { code: 'CO', name: 'Colombia' },
  { code: 'EC', name: 'Ecuador' },
  { code: 'MX', name: 'México' },
  { code: 'PY', name: 'Paraguay' },
  { code: 'PE', name: 'Perú' },
  { code: 'UY', name: 'Uruguay' },
  { code: 'ES', name: 'España' },
  { code: 'US', name: 'Estados Unidos' },
]);

export const PAYMENT_METHODS = Object.freeze([
  { value: 'simulated', label: 'Tarjeta', hint: 'Pago simulado' },
  { value: 'cash_on_delivery', label: 'Contra entrega', hint: '' },
]);

export const DEFAULT_PAYMENT_METHOD = PAYMENT_METHODS[0].value;

// Same order as on screen, so the first invalid field is the one focused.
export const SHIPPING_FIELDS = Object.freeze([
  'fullName',
  'phone',
  'street',
  'city',
  'country',
  'state',
  'postalCode',
]);

export function createEmptyShippingForm({ fullName = '' } = {}) {
  return {
    fullName,
    phone: '',
    street: '',
    city: '',
    country: '',
    state: '',
    postalCode: '',
    paymentMethod: DEFAULT_PAYMENT_METHOD,
  };
}

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

export function validateShippingForm(form = {}) {
  const errors = {};

  const fullName = clean(form.fullName);
  validateTextLength(
    fullName,
    'fullName',
    SHIPPING_LIMITS.fullName,
    errors,
    'Ingresa tu nombre completo.',
    `El nombre no puede superar ${SHIPPING_LIMITS.fullName.max} caracteres.`
  );
  if (!PHONE_PATTERN.test(clean(form.phone))) {
    errors.phone = 'Ingresa un teléfono válido (solo números, +, - y paréntesis).';
  }

  const street = clean(form.street);
  validateTextLength(
    street,
    'street',
    SHIPPING_LIMITS.street,
    errors,
    `Ingresa tu dirección (mínimo ${SHIPPING_LIMITS.street.min} caracteres).`,
    `La dirección no puede superar ${SHIPPING_LIMITS.street.max} caracteres.`
  );
  const city = clean(form.city);
  validateTextLength(
    city,
    'city',
    SHIPPING_LIMITS.city,
    errors,
    'Ingresa tu ciudad.',
    `La ciudad no puede superar ${SHIPPING_LIMITS.city.max} caracteres.`
  );
  if (!COUNTRIES.some((country) => country.code === clean(form.country).toUpperCase())) {
    errors.country = 'Selecciona un país.';
  }

  validateOptionalTextLength(
    clean(form.state),
    'state',
    SHIPPING_LIMITS.state.max,
    errors,
    `No puede superar ${SHIPPING_LIMITS.state.max} caracteres.`
  );
  const postalCode = clean(form.postalCode ?? form.postal_code);
  validatePostalCode(postalCode, form, errors);
  return { isValid: Object.keys(errors).length === 0, errors };
}

function validateTextLength(value, field, limits, errors, tooShortMessage, tooLongMessage) {
  if (value.length < limits.min) errors[field] = tooShortMessage;
  else if (value.length > limits.max) errors[field] = tooLongMessage;
}

function validateOptionalTextLength(value, field, maximum, errors, tooLongMessage) {
  if (value.length > maximum) errors[field] = tooLongMessage;
}

function validatePostalCode(postalCode, form, errors) {
  if (!postalCode) return;
  const errorMessage =
    postalCode.length > SHIPPING_LIMITS.postalCode.max
      ? `El código postal no puede superar ${SHIPPING_LIMITS.postalCode.max} caracteres.`
      : !POSTAL_CODE_PATTERN.test(postalCode)
        ? 'Ingresa un código postal válido.'
        : '';
  if (!errorMessage) return;
  errors.postalCode = errorMessage;
  if ('postal_code' in form) errors.postal_code = errorMessage;
}

// Optional fields left blank are omitted instead of sent as empty strings.
export function toCreateOrderInput(form = {}) {
  const shippingAddress = {
    full_name: clean(form.fullName),
    phone: clean(form.phone),
    street: clean(form.street),
    city: clean(form.city),
    country: clean(form.country).toUpperCase(),
  };
  if (clean(form.state)) shippingAddress.state = clean(form.state);
  const postal = clean(form.postalCode ?? form.postal_code);
  if (postal) shippingAddress.postal_code = postal;

  return { shippingAddress, paymentMethod: form.paymentMethod || DEFAULT_PAYMENT_METHOD };
}

// Maps an API field like `shipping_address.full_name` to the form field name.
export function apiFieldToFormField(field) {
  const name = String(field || '').replace(/^shipping_address\./, '');
  const map = {
    full_name: 'fullName',
    phone: 'phone',
    street: 'street',
    city: 'city',
    state: 'state',
    country: 'country',
    postal_code: 'postalCode',
    payment_method: 'paymentMethod',
  };
  return Object.hasOwn(map, name) ? map[name] : null;
}
