function createValidationError(message) {
  const error = new Error(message);
  error.code = 'VALIDATION_ERROR';
  return error;
}

function parseAttributes(rawAttributes) {
  let attributes;
  try {
    attributes = JSON.parse(rawAttributes);
  } catch {
    throw createValidationError('attributes must be valid JSON');
  }
  if (typeof attributes !== 'object' || attributes === null || Array.isArray(attributes)) {
    throw createValidationError('attributes must be a JSON object');
  }
  return attributes;
}

export class EditProductViewModel {
  /**
   * @param {Object} [options]
   * @param {ProductsApi} options.productsApi
   * @param {CategoriesApi|Object} [options.categoriesApi=null]
   * @param {Function} [options.onChange=null]
   */
  constructor({ productsApi, categoriesApi = null, onChange = null } = {}) {
    this.productsApi = productsApi;
    this.categoriesApi = categoriesApi;
    this.onChange = onChange;
    this._listeners = new Set();
    if (this.onChange) this._listeners.add(this.onChange);

    this.isLoading = false;
    this.isSaving = false;
    this.errorMessage = '';
    this.infoMessage = '';
    this.loadedProduct = null;
    this.form = {
      name: '',
      description: '',
      price: '',
      stock: '',
      currency: 'USD',
      categoryId: '',
      attributesText: '',
    };
    this.categories = [];
    this.categoryErrorMessage = '';
    this.images = [];
    this.imageErrorMessage = '';
    this.uploadErrors = [];
    this.uploadingCount = 0;
    this.deletingImageId = null;
    this.imageErrors = {};
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _notify() {
    for (const listener of this._listeners) {
      listener(this);
    }
  }

  /**
   * Fetches the product + categories, populates the form.
   * Resets errorMessage and infoMessage.
   * @param {string} productId
   * @returns {Promise<{ status: 'success' | 'error', error?: Error }>}
   */
  async load(productId) {
    this.isLoading = true;
    this.errorMessage = '';
    this.infoMessage = '';
    this._notify();

    const fetchCategories = async () => {
      if (!this.categoriesApi) return { categories: [], error: '' };
      try {
        if (typeof this.categoriesApi.getAll === 'function') {
          const res = await this.categoriesApi.getAll();
          return {
            categories: Array.isArray(res) ? res : res?.data || [],
            error: '',
          };
        }
        if (typeof this.categoriesApi.getCategories === 'function') {
          const res = await this.categoriesApi.getCategories();
          return {
            categories: Array.isArray(res) ? res : res?.data || [],
            error: '',
          };
        }
        return { categories: [], error: '' };
      } catch (error) {
        return {
          categories: [],
          error: error.message || 'No pudimos cargar las categorías.',
        };
      }
    };

    const fetchImages = async () => {
      if (typeof this.productsApi.listProductImages !== 'function') {
        return { images: [], error: 'No pudimos cargar las imágenes del producto.' };
      }
      try {
        const res = await this.productsApi.listProductImages(productId);
        const images = Array.isArray(res) ? res : res?.data || [];
        return {
          images: [...images].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
          error: '',
        };
      } catch (error) {
        return {
          images: [],
          error: error.message || 'No pudimos cargar las imágenes del producto.',
        };
      }
    };

    try {
      const [product, categoryResult, imageResult] = await Promise.all([
        this.productsApi.getProductById(productId),
        fetchCategories(),
        fetchImages(),
      ]);

      this.loadedProduct = product;
      this._populateFormFromProduct(product);

      this.categories = (categoryResult.categories || []).map((c) => ({
        id: c.id,
        name: c.name,
      }));
      this.categoryErrorMessage = categoryResult.error;
      this.images = imageResult.images;
      this.imageErrorMessage = imageResult.error;

      return { status: 'success' };
    } catch (error) {
      this.errorMessage = error.message || 'No pudimos cargar el producto.';
      return { status: 'error', error };
    } finally {
      this.isLoading = false;
      this._notify();
    }
  }

  /**
   * @param {Object} product
   * @private
   */
  _populateFormFromProduct(product) {
    if (!product) return;
    this.form = {
      name: product.name || '',
      description: product.description || '',
      price: product.price !== undefined && product.price !== null ? String(product.price) : '',
      stock: product.stock !== undefined && product.stock !== null ? String(product.stock) : '',
      currency: product.currency || 'USD',
      categoryId: product.category_id || '',
      attributesText:
        product.attributes &&
        typeof product.attributes === 'object' &&
        Object.keys(product.attributes).length > 0
          ? JSON.stringify(product.attributes, null, 2)
          : '',
    };
  }

  /**
   * Sets a form field. Any subsequent dirty-check will reflect it.
   * @param {string} field
   * @param {any} value
   */
  setField(field, value) {
    if (Object.prototype.hasOwnProperty.call(this.form, field)) {
      this.form[field] = value;
      this.infoMessage = '';
      this.errorMessage = '';
    }
  }

  /**
   * Builds the PATCH payload from current form + loadedProduct. Returns
   * only changed fields. Returns null when nothing changed.
   * @returns {Object|null}
   */
  buildUpdatePayload() {
    if (!this.loadedProduct) return null;

    const payload = {};
    const loaded = this.loadedProduct;
    this._addNameUpdate(payload, loaded);
    this._addDescriptionUpdate(payload, loaded);
    this._addPriceUpdate(payload, loaded);
    this._addStockUpdate(payload, loaded);
    this._addCurrencyUpdate(payload, loaded);
    this._addCategoryUpdate(payload, loaded);
    this._addAttributesUpdate(payload, loaded);

    return Object.keys(payload).length > 0 ? payload : null;
  }

  _addNameUpdate(payload, loaded) {
    const name = (this.form.name || '').trim();
    if (name.length < 3 || name.length > 200) {
      throw createValidationError('El nombre debe tener entre 3 y 200 caracteres.');
    }
    if (name !== (loaded.name || '').trim()) payload.name = name;
  }

  _addDescriptionUpdate(payload, loaded) {
    const description = (this.form.description ?? '').trim();
    if (description.length > 5000) {
      throw createValidationError('La descripción no puede exceder 5,000 caracteres.');
    }
    if (description !== (loaded.description ?? '').trim()) payload.description = description;
  }

  _addPriceUpdate(payload, loaded) {
    const price = Number(this.form.price);
    if (this.form.price === '' || Number.isNaN(price) || price < 0.01) {
      throw createValidationError('El precio debe ser mayor a 0.');
    }
    if (price !== Number(loaded.price)) payload.price = price;
  }

  _addStockUpdate(payload, loaded) {
    const stock = Number(this.form.stock);
    if (this.form.stock === '' || Number.isNaN(stock) || stock < 0 || !Number.isInteger(stock)) {
      throw createValidationError('El stock debe ser un número entero igual o mayor a 0.');
    }
    if (stock !== Number(loaded.stock)) payload.stock = stock;
  }

  _addCurrencyUpdate(payload, loaded) {
    if (
      loaded.state !== 'published' &&
      this.form.currency &&
      this.form.currency !== loaded.currency
    ) {
      payload.currency = this.form.currency;
    }
  }

  _addCategoryUpdate(payload, loaded) {
    const categoryId = this.form.categoryId || '';
    if (!categoryId) throw createValidationError('Selecciona una categoría.');
    const isKnownCategory =
      this.categories.length === 0 ||
      this.categories.some((category) => String(category.id) === String(categoryId));
    if (!isKnownCategory) throw createValidationError('Selecciona una categoría válida.');
    if (categoryId !== (loaded.category_id || '')) payload.category_id = categoryId;
  }

  _addAttributesUpdate(payload, loaded) {
    const rawAttributes = (this.form.attributesText || '').trim();
    if (!rawAttributes) return;
    const attributes = parseAttributes(rawAttributes);
    if (JSON.stringify(attributes) !== JSON.stringify(loaded.attributes || {})) {
      payload.attributes = attributes;
    }
  }

  /**
   * @returns {boolean}
   */
  get isDirty() {
    try {
      const payload = this.buildUpdatePayload();
      return payload !== null && Object.keys(payload).length > 0;
    } catch {
      return true;
    }
  }

  /**
   * Saves via ProductsApi.updateProduct. On success, updates
   * loadedProduct with the new DTO. Idempotent while in-flight.
   * @returns {Promise<{ status: 'success' | 'error' | 'no-changes', error?: Error, product?: Object }>}
   */
  async save() {
    if (this.isSaving) {
      return { status: 'no-changes' };
    }

    let payload;
    try {
      payload = this.buildUpdatePayload();
    } catch (err) {
      this.errorMessage = err.message;
      this._notify();
      return { status: 'error', error: err };
    }

    if (payload === null) {
      this.infoMessage = 'No hay cambios para guardar.';
      this._notify();
      return { status: 'no-changes' };
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.infoMessage = '';
    this._notify();

    try {
      const res = await this.productsApi.updateProduct(this.loadedProduct.id, payload);
      this.loadedProduct = res.data;
      this._populateFormFromProduct(res.data);
      return { status: 'success', product: res.data };
    } catch (err) {
      this.errorMessage = err.message || 'No pudimos guardar.';
      return { status: 'error', error: err };
    } finally {
      this.isSaving = false;
      this._notify();
    }
  }

  async addImages(files, altText = '') {
    const validMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const maxSizeBytes = 5 * 1024 * 1024;
    this.uploadErrors = [];

    for (const file of Array.from(files || [])) {
      if (this.images.length + this.uploadingCount >= 5) {
        this.uploadErrors.push({
          filename: file.name,
          message: 'A cada producto se le permiten hasta 5 imágenes.',
        });
        this._notify();
        continue;
      }

      if (file.size > maxSizeBytes) {
        this.uploadErrors.push({
          filename: file.name,
          message: 'La imagen excede el límite de 5 MB.',
        });
        this._notify();
        continue;
      }

      if (!validMimes.includes(file.type)) {
        this.uploadErrors.push({
          filename: file.name,
          message: 'Solo se aceptan imágenes JPEG, PNG o WebP.',
        });
        this._notify();
        continue;
      }

      this.uploadingCount += 1;
      this._notify();
      try {
        const res = await this.productsApi.uploadProductImage(this.loadedProduct.id, file, {
          alt_text: altText.trim() || file.name,
          position: this.images.reduce((max, image) => Math.max(max, image.position ?? -1), -1) + 1,
        });
        if (res?.data) {
          this.images.push(res.data);
          this.images.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
          this.imageErrorMessage = '';
        }
      } catch (error) {
        this.uploadErrors.push({
          filename: file.name,
          message: error.message || 'No pudimos subir la imagen.',
        });
      } finally {
        this.uploadingCount -= 1;
        this._notify();
      }
    }
  }

  async deleteImage(imageId) {
    if (this.deletingImageId) return { status: 'busy' };
    this.deletingImageId = imageId;
    delete this.imageErrors[imageId];
    this._notify();

    try {
      await this.productsApi.deleteProductImage(this.loadedProduct.id, imageId);
      this.images = this.images.filter((image) => image.id !== imageId);
      this.images.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      return { status: 'success' };
    } catch (error) {
      this.imageErrors[imageId] = error.message || 'No pudimos eliminar la imagen.';
      return { status: 'error', error };
    } finally {
      this.deletingImageId = null;
      this._notify();
    }
  }
}
