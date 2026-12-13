const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_BUSINESS_TIME_ZONE = 'Asia/Kolkata';

function parseDateOnly(value) {
  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) {
    throw new TypeError('Date must use YYYY-MM-DD format');
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new RangeError('Date is not a valid calendar date');
  }
  return date;
}

function formatDateOnly(value) {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new TypeError('A valid Date is required');
  }
  return value.toISOString().slice(0, 10);
}

function isUtcDateOnly(value) {
  return value instanceof Date
    && !Number.isNaN(value.getTime())
    && value.getUTCHours() === 0
    && value.getUTCMinutes() === 0
    && value.getUTCSeconds() === 0
    && value.getUTCMilliseconds() === 0;
}

function currentBusinessDate(timeZone = DEFAULT_BUSINESS_TIME_ZONE, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return values.year + '-' + values.month + '-' + values.day;
}

function validateBatchDates(
  { manufacturingDate, receivedDate, expiryDate },
  { timeZone = DEFAULT_BUSINESS_TIME_ZONE, now = new Date() } = {},
) {
  const businessToday = currentBusinessDate(timeZone, now);
  let manufacturing;
  try {
    if (manufacturingDate !== undefined) manufacturing = parseDateOnly(manufacturingDate);
  } catch (cause) {
    const error = new TypeError(cause.message);
    error.field = 'manufacturingDate';
    throw error;
  }

  if (expiryDate === undefined) {
    const error = new TypeError('Expiry date is required');
    error.field = 'expiryDate';
    throw error;
  }
  let expiry;
  try {
    expiry = parseDateOnly(expiryDate);
  } catch (cause) {
    const error = new TypeError(cause.message);
    error.field = 'expiryDate';
    throw error;
  }

  const received = receivedDate === undefined ? businessToday : receivedDate;
  let receivedValue;
  try {
    receivedValue = parseDateOnly(received);
  } catch (cause) {
    const error = new TypeError(cause.message);
    error.field = 'receivedDate';
    throw error;
  }
  if (received > businessToday) {
    const error = new RangeError('Received date cannot be in the future');
    error.field = 'receivedDate';
    throw error;
  }
  if (manufacturingDate !== undefined && manufacturingDate > received) {
    const error = new RangeError('Manufacturing date cannot be after received date');
    error.field = 'manufacturingDate';
    throw error;
  }
  if (expiryDate <= received) {
    const error = new RangeError('Expiry date must be after received date');
    error.field = 'expiryDate';
    throw error;
  }

  return {
    manufacturingDate: manufacturing,
    receivedDate: receivedValue,
    expiryDate: expiry,
  };
}

function isDateOnly(value) {
  try {
    parseDateOnly(value);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  DATE_ONLY_PATTERN,
  DEFAULT_BUSINESS_TIME_ZONE,
  parseDateOnly,
  formatDateOnly,
  isUtcDateOnly,
  currentBusinessDate,
  validateBatchDates,
  isDateOnly,
};
