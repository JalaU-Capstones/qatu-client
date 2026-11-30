export const DEFAULT_LOCALE = 'en';
export const DEFAULT_TIME_ZONE = 'UTC';

export function isValidLocale(locale) {
  if (typeof locale !== 'string' || !locale.trim()) return false;
  try {
    new Intl.DateTimeFormat(locale);
    return true;
  } catch {
    return false;
  }
}

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function detectBrowserTimeZone() {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

export function resolveLocale(...locales) {
  return locales.find(isValidLocale) || DEFAULT_LOCALE;
}

export function resolveTimeZone(...timeZones) {
  const preferred = timeZones.find(isValidTimeZone);
  return preferred || detectBrowserTimeZone();
}

export function resolveUserLocale(user, profile) {
  return resolveLocale(profile?.locale, user?.locale);
}

export function resolveUserTimeZone(user, profile) {
  return resolveTimeZone(
    profile?.timezone,
    profile?.time_zone,
    profile?.timeZone,
    user?.timezone,
    user?.time_zone,
    user?.timeZone
  );
}
