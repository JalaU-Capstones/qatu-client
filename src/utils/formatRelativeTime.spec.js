import { formatFullDateTime, formatRelativeTime } from './formatRelativeTime.js';

describe('formatRelativeTime', () => {
  const now = new Date(2026, 10, 26, 15, 0, 0);
  const minutesAgo = (minutes) => new Date(now.getTime() - minutes * 60 * 1000);
  const spanish = { locale: 'es-PE', timeZone: 'America/Lima' };

  it('returns an empty string for invalid values', () => {
    expect(formatRelativeTime('not a date', now)).toBe('');
    expect(formatRelativeTime(null, now)).toBe('');
  });

  it('describes recent moments in minutes and hours', () => {
    expect(formatRelativeTime(minutesAgo(0.5), now, spanish)).toBe('Justo ahora');
    expect(formatRelativeTime(minutesAgo(5), now, spanish)).toContain('5');
    expect(formatRelativeTime(minutesAgo(3 * 60), now, spanish)).toContain('3');
  });

  it('says "Ayer" for the previous calendar day and days after that', () => {
    expect(formatRelativeTime(new Date(2026, 10, 25, 9, 0), now, spanish)).toContain('ayer');
    expect(formatRelativeTime(new Date(2026, 10, 22, 9, 0), now, spanish)).toContain('4');
  });

  it('falls back to a short date for older notifications', () => {
    const sameYear = formatRelativeTime(new Date(2026, 9, 1, 9, 0), now, spanish);
    const otherYear = formatRelativeTime(new Date(2025, 9, 1, 9, 0), now, spanish);

    expect(sameYear).toContain('1');
    expect(sameYear).not.toContain('2026');
    expect(otherYear).toContain('2025');
  });

  it('accepts ISO strings from the API', () => {
    expect(formatRelativeTime(minutesAgo(10).toISOString(), now, spanish)).toContain('10');
  });

  it('uses the requested locale and timezone for dates', () => {
    const value = new Date('2026-11-26T01:00:00.000Z');
    const reference = new Date(value);

    expect(formatRelativeTime(value, reference, { locale: 'en', timeZone: 'UTC' })).toBe(
      'Just now'
    );
    expect(formatRelativeTime(value, reference, { locale: 'fr-FR', timeZone: 'UTC' })).toBe(
      'maintenant'
    );
    expect(formatFullDateTime(value, { locale: 'en', timeZone: 'UTC' })).toContain('November');
  });

  it('uses timezone-local calendar days for the yesterday boundary', () => {
    const value = new Date('2026-01-01T23:30:00.000Z');
    const reference = new Date('2026-01-03T00:30:00.000Z');

    expect(
      formatRelativeTime(value, reference, { locale: 'en', timeZone: 'Pacific/Kiritimati' })
    ).toBe('yesterday');
    expect(formatRelativeTime(value, reference, { locale: 'en', timeZone: 'UTC' })).toBe('2d ago');
  });
});

describe('formatFullDateTime', () => {
  it('formats a full local date with time', () => {
    const label = formatFullDateTime(new Date(2026, 10, 26, 15, 30), {
      locale: 'es-PE',
      timeZone: 'America/Lima',
    });

    expect(label).toContain('2026');
    expect(label).toContain('26');
  });

  it('returns an empty string for invalid values', () => {
    expect(formatFullDateTime('nope')).toBe('');
  });
});
