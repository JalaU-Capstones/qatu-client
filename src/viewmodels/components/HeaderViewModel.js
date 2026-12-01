import { NavbarViewModel } from './NavbarViewModel.js';

/**
 * ViewModel for Header component.
 * Coordinates logo, navigation, search/cart actions, and user session actions.
 */
export class HeaderViewModel {
  /**
   * @param {Object} [options]
   * @param {string} [options.logoText]
   * @param {string} [options.logoHref]
   * @param {NavbarViewModel} [options.navbarViewModel]
   * @param {number} [options.cartCount]
   * @param {string} [options.loginText]
   * @param {string} [options.loginHref]
   * @param {Object|null} [options.user]
   * @param {boolean} [options.isSeller] Show the seller dashboard link (seller or admin role).
   * @param {Function} [options.onLoginClick]
   * @param {Function} [options.onCartClick]
   * @param {Function} [options.onLogoClick]
   * @param {Function} [options.onProfileClick]
   * @param {Function} [options.onLogoutClick]
   */
  constructor(options = {}) {
    this.logoText = options.logoText || "Q'atu";
    this.logoHref = options.logoHref || '/';
    this.navbarViewModel = options.navbarViewModel || new NavbarViewModel();
    this.cartCount = options.cartCount ?? 0;
    this.loginText = options.loginText || 'Iniciar sesión';
    this.loginHref = options.loginHref || '/login';
    this.user = options.user || null;
    this.isSeller = Boolean(options.isSeller);
    this.isAdmin = Boolean(options.isAdmin);
    this.theme = options.theme || 'system';
    this.onLoginClick = options.onLoginClick || null;
    this.onCartClick = options.onCartClick || null;
    this.onLogoClick = options.onLogoClick || null;
    this.onProfileClick = options.onProfileClick || null;
    this.onOrdersClick = options.onOrdersClick || null;
    this.onConversations = options.onConversations || null;
    this.onSellerOrdersClick = options.onSellerOrdersClick || null;
    this.onSellerProductsClick = options.onSellerProductsClick || null;
    this.onSellerApplyClick = options.onSellerApplyClick || null;
    this.onAdminSellerApplicationsClick = options.onAdminSellerApplicationsClick || null;
    this.onAdminReportsClick = options.onAdminReportsClick || null;
    this.onAdminAuditLogsClick = options.onAdminAuditLogsClick || null;
    this.onLogoutClick = options.onLogoutClick || null;
    this.onThemeToggleClick = options.onThemeToggleClick || null;
    this.categories = options.categories || [];
    this.searchValue = '';
    this.onSearch = options.onSearch || null;
    this.onCategoryClick = options.onCategoryClick || null;
    this.onAdminCategoriesClick = options.onAdminCategoriesClick || null;
    this.isDropdownOpen = false;
    this._listeners = new Set();
  }

  get canPurchase() {
    return !this.isAdmin;
  }

  /**
   * Sets current logged in user or null to log out.
   * When user becomes null, forces the dropdown closed.
   * @param {Object|null} user
   */
  setUser(user) {
    this.user = user || null;
    if (!this.user) this.isDropdownOpen = false;
    this._notify();
  }

  /**
   * Whether the signed-in user may open the seller dashboard (seller or admin role).
   * UX only: the API enforces the real permission on every request.
   * @param {boolean} value
   */
  setIsSeller(value) {
    const next = Boolean(value);
    if (this.isSeller !== next) {
      this.isSeller = next;
      this._notify();
    }
  }

  /**
   * Whether the signed-in user has the admin role.
   * @param {boolean} value
   */
  setIsAdmin(value) {
    const next = Boolean(value);
    if (this.isAdmin !== next) {
      this.isAdmin = next;
      this._notify();
    }
  }

  /**
   * Updates the cart item count.
   * @param {number} count
   */
  setCartCount(count) {
    if (this.cartCount !== count) {
      this.cartCount = count;
      this._notify();
    }
  }

  /**
   * Sets the active theme ('light' | 'dark' | 'system').
   * @param {string} theme
   */
  setTheme(theme) {
    if (this.theme !== theme) {
      this.theme = theme;
      this._notify();
    }
  }

  /**
   * Triggers the theme toggle action.
   */
  triggerThemeToggle() {
    if (typeof this.onThemeToggleClick === 'function') {
      this.onThemeToggleClick();
    }
  }

  /**
   * Triggers the login action.
   */
  triggerLogin() {
    if (typeof this.onLoginClick === 'function') {
      this.onLoginClick();
    }
  }

  /**
   * Triggers the cart action.
   */
  triggerCart() {
    if (typeof this.onCartClick === 'function') {
      this.onCartClick();
    }
  }

  /**
   * Triggers the logo click action.
   */
  triggerLogo() {
    if (typeof this.onLogoClick === 'function') {
      this.onLogoClick();
    }
  }

  /**
   * Triggers user profile navigation and closes the dropdown.
   */
  triggerProfile() {
    this.isDropdownOpen = false;
    if (typeof this.onProfileClick === 'function') {
      this.onProfileClick(this.user);
    }
    this._notify();
  }

  /**
   * Triggers orders history click.
   */
  triggerOrders() {
    this.isDropdownOpen = false;
    if (typeof this.onOrdersClick === 'function') {
      this.onOrdersClick();
    }
    this._notify();
  }

  triggerConversations() {
    this.isDropdownOpen = false;
    if (typeof this.onConversations === 'function') {
      this.onConversations();
    }
    this._notify();
  }

  /** Navigate to seller orders dashboard. */
  triggerSellerOrders() {
    this.isDropdownOpen = false;
    if (typeof this.onSellerOrdersClick === 'function') {
      this.onSellerOrdersClick();
    }
    this._notify();
  }

  /** Navigate to seller products dashboard. */
  triggerSellerProducts() {
    this.isDropdownOpen = false;
    if (typeof this.onSellerProductsClick === 'function') {
      this.onSellerProductsClick();
    }
    this._notify();
  }

  /** Navigate to seller application page. */
  triggerSellerApply() {
    this.isDropdownOpen = false;
    if (typeof this.onSellerApplyClick === 'function') {
      this.onSellerApplyClick();
    }
    this._notify();
  }

  /** Navigate to the admin reports dashboard. */
  triggerAdminReports() {
    this.isDropdownOpen = false;
    if (typeof this.onAdminReportsClick === 'function') {
      this.onAdminReportsClick();
    }
    this._notify();
  }

  /** Navigate to the admin audit logs dashboard. */
  triggerAdminAuditLogs() {
    this.isDropdownOpen = false;
    if (typeof this.onAdminAuditLogsClick === 'function') {
      this.onAdminAuditLogsClick();
    }
    this._notify();
  }

  /** Navigate to admin seller applications page. */
  triggerAdminSellerApplications() {
    this.isDropdownOpen = false;
    if (typeof this.onAdminSellerApplicationsClick === 'function') {
      this.onAdminSellerApplicationsClick();
    }
    this._notify();
  }

  setCategories(categories = []) {
    this.categories = categories;
    this._notify();
  }

  setSearchValue(value) {
    this.searchValue = typeof value === 'string' ? value : '';
  }

  triggerSearch() {
    const term = this.searchValue.trim();
    if (!term) return;
    if (typeof this.onSearch === 'function') this.onSearch(term);
  }

  triggerCategory(categoryId) {
    if (typeof this.onCategoryClick === 'function') this.onCategoryClick(categoryId);
  }

  triggerAdminCategories() {
    this.isDropdownOpen = false;
    if (typeof this.onAdminCategoriesClick === 'function') {
      this.onAdminCategoriesClick();
    }
    this._notify();
  }

  /**
   * Toggles the user dropdown open/closed. No-op when the user is anonymous.
   */
  toggleDropdown() {
    if (!this.user) return;
    this.isDropdownOpen = !this.isDropdownOpen;
    this._notify();
  }

  /**
   * Closes the user dropdown if open.
   */
  closeDropdown() {
    if (this.isDropdownOpen) {
      this.isDropdownOpen = false;
      this._notify();
    }
  }

  /**
   * Triggers the logout action and closes the dropdown.
   */
  triggerLogout() {
    this.isDropdownOpen = false;
    if (typeof this.onLogoutClick === 'function') {
      this.onLogoutClick();
    }
    this._notify();
  }

  /**
   * Subscribes to changes in ViewModel state.
   * @param {Function} listener
   * @returns {Function} Unsubscribe function
   */
  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  /**
   * Notifies all listeners of state changes.
   * @private
   */
  _notify() {
    this._listeners.forEach((listener) => listener(this));
  }
}
