import { authStore } from '../store/authStore.js';
import {
  DEFAULT_LOCALE,
  detectBrowserTimeZone,
  resolveLocale,
  resolveTimeZone,
} from './localeTimeZone.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const toDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

function getCalendarParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
}

function getCalendarDay(date, timeZone) {
  const { year, month, day } = getCalendarParts(date, timeZone);
  return Date.UTC(year, month - 1, day);
}

function getContext(options = {}) {
  return {
    locale: resolveLocale(options.locale, authStore.getLocale?.(), DEFAULT_LOCALE),
    timeZone: resolveTimeZone(options.timeZone, authStore.getTimeZone?.(), detectBrowserTimeZone()),
  };
}

/** Formats relative time using the active locale and timezone context. */
export function formatRelativeTime(value, now = new Date(), options = {}) {
  const date = toDate(value);
  if (!date) return '';

  const { locale, timeZone } = getContext(options);
  const diff = now.getTime() - date.getTime();
  const relativeTime = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });
  if (diff < MINUTE) {
    const language = locale.toLowerCase().split('-')[0];
    if (language === 'es') return 'Justo ahora';
    if (language === 'en') return 'Just now';
    return relativeTime.format(0, 'second');
  }
  if (diff < HOUR) return relativeTime.format(-Math.floor(diff / MINUTE), 'minute');
  if (diff < DAY) return relativeTime.format(-Math.floor(diff / HOUR), 'hour');

  const calendarDays = Math.floor(
    (getCalendarDay(now, timeZone) - getCalendarDay(date, timeZone)) / DAY
  );
  if (calendarDays === 1) return relativeTime.format(-1, 'day');
  if (calendarDays > 1 && calendarDays < 7) return relativeTime.format(-calendarDays, 'day');

  const dateYear = getCalendarParts(date, timeZone).year;
  const currentYear = getCalendarParts(now, timeZone).year;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: dateYear === currentYear ? undefined : 'numeric',
    timeZone,
  }).format(date);
}

/** Full date and time for the tooltip */
export function formatFullDateTime(value, options = {}) {
  const date = toDate(value);
  if (!date) return '';
  const { locale, timeZone } = getContext(options);
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}
