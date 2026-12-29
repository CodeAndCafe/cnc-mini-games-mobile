import { resolveMediaUrl } from '../api/client';
import type { LanguageCode } from '../types/models';

export { resolveMediaUrl };

export type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function parseDateSafe(input: string): Date | null {
  const date = new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatPostDate(
  dateStr?: string,
  _locale: LanguageCode = 'vi',
  compact = false,
): string {
  if (!dateStr) {
    return '';
  }
  const parsed = parseDateSafe(dateStr);
  if (!parsed) {
    return dateStr;
  }

  const year = parsed.getFullYear();
  const month = parsed.getMonth();
  const day = parsed.getDate();

  return compact
    ? `${pad2(day)}/${pad2(month + 1)}/${year}`
    : `${day} tháng ${month + 1}, ${year}`;
}

export function formatRelativeTime(
  dateStr: string | undefined,
  t: TranslateFn,
  locale?: LanguageCode,
): string {
  if (!dateStr) {
    return '';
  }
  const parsed = parseDateSafe(dateStr);
  if (!parsed) {
    return dateStr;
  }

  const diffSeconds = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 1000));
  if (diffSeconds < 60) {
    return t('comments.justNow');
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return t('comments.minutesAgo', { count: diffMinutes });
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return t('comments.hoursAgo', { count: diffHours });
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return t('comments.daysAgo', { count: diffDays });
  }
  return formatPostDate(dateStr, locale ?? 'vi', true);
}

export function formatLastSeenLabel(
  lastSeenAt: string | null | undefined,
  t: TranslateFn,
  locale?: LanguageCode,
): string {
  if (!lastSeenAt) {
    return '';
  }
  const parsed = parseDateSafe(lastSeenAt);
  if (!parsed) {
    return '';
  }
  const diffSeconds = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 1000));
  if (diffSeconds < 60) {
    return t('chat.activeJustNow');
  }
  const relative = formatRelativeTime(lastSeenAt, t, locale);
  if (!relative) {
    return '';
  }
  return t('chat.activeAgo', { time: relative });
}

export function getAuthorInitials(fullName?: string, username?: string): string {
  const source = (fullName || username || 'U').trim();
  if (!source) {
    return 'U';
  }
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function isValidAvatarUrl(url?: string | null): boolean {
  return resolveMediaUrl(url).length > 0;
}
