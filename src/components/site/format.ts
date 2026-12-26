export function formatDate(value: string | null, locale: string) {
  const date = new Date(value ?? '');
  if (Number.isNaN(date.getTime())) return '';
  // A fixed time zone, so the server and the browser write the same day.
  return date.toLocaleDateString(locale === 'id' ? 'id-ID' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

export function readingMinutes(text: string) {
  return Math.max(1, Math.round(text.split(/\s+/).length / 200));
}
