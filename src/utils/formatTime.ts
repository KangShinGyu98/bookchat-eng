import type { Timestamp } from 'firebase/firestore';

type TimestampValue = Timestamp | { toDate?: () => Date; seconds?: number } | Date | null | undefined;

/**
 * Converts a timestamp value to a Date object.
 */
function toDate(value: TimestampValue): Date | null {
  if (!value) return null;

  let date: Date | null = null;

  // Handle Firestore Timestamp (has toDate method)
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    date = value.toDate();
  }
  // Handle object with seconds (e.g., serialized timestamp)
  else if (typeof value === 'object' && 'seconds' in value && typeof value.seconds === 'number') {
    date = new Date(value.seconds * 1000);
  }
  // Handle Date object
  else if (value instanceof Date) {
    date = value;
  }

  if (!date || isNaN(date.getTime())) {
    return null;
  }

  return date;
}

/**
 * Formats a Firestore Timestamp or Date-like value into 12-hour time format.
 * Example output: "2:14 PM"
 *
 * @param value - Firestore Timestamp, Date, or timestamp-like object
 * @returns Formatted time string (e.g., "2:14 PM") or empty string if invalid
 */
export function formatMessageTime(value: TimestampValue): string {
  const date = toDate(value);
  if (!date) return '';

  // Format as 12-hour time with AM/PM
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Gets a minute-level key for grouping messages.
 * Returns a string like "2024-01-15T14:30" for comparison.
 */
export function getMinuteKey(value: TimestampValue): string {
  const date = toDate(value);
  if (!date) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');

  return `${year}-${month}-${day}T${hour}:${minute}`;
}
