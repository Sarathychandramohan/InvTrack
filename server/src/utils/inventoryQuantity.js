const mongoose = require('mongoose');

const MAX_DECIMAL_SCALE = 3;
const QUANTITY_PATTERN = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,3})?$/;

function normalizeQuantity(value, { allowZero = false } = {}) {
  if (typeof value !== 'string' || !QUANTITY_PATTERN.test(value)) {
    throw new TypeError('Quantity must be a decimal string with at most 3 fractional digits');
  }
  const [whole, fraction = ''] = value.split('.');
  const scaled = BigInt(whole) * (10n ** BigInt(MAX_DECIMAL_SCALE))
    + BigInt(fraction.padEnd(MAX_DECIMAL_SCALE, '0') || '0');
  if (scaled < 0n || (!allowZero && scaled === 0n)) {
    throw new RangeError(allowZero ? 'Quantity cannot be negative' : 'Quantity must be greater than zero');
  }
  const normalizedFraction = fraction.replace(/0+$/, '');
  return normalizedFraction ? whole + '.' + normalizedFraction : whole;
}

function toScaledInteger(value, { allowZero = true } = {}) {
  const normalized = normalizeQuantity(value, { allowZero });
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole) * (10n ** BigInt(MAX_DECIMAL_SCALE))
    + BigInt(fraction.padEnd(MAX_DECIMAL_SCALE, '0') || '0');
}

function fromScaledInteger(value, { allowZero = true } = {}) {
  if (typeof value !== 'bigint' || value < 0n) {
    throw new RangeError('Quantity result cannot be negative');
  }
  const scale = 10n ** BigInt(MAX_DECIMAL_SCALE);
  const whole = (value / scale).toString();
  const fraction = (value % scale).toString().padStart(MAX_DECIMAL_SCALE, '0').replace(/0+$/, '');
  return normalizeQuantity(fraction ? whole + '.' + fraction : whole, { allowZero });
}

function compareQuantities(left, right) {
  const leftScaled = toScaledInteger(left);
  const rightScaled = toScaledInteger(right);
  return leftScaled < rightScaled ? -1 : leftScaled > rightScaled ? 1 : 0;
}

function addQuantities(left, right) {
  return fromScaledInteger(toScaledInteger(left) + toScaledInteger(right));
}

function subtractQuantities(left, right) {
  const difference = toScaledInteger(left) - toScaledInteger(right);
  if (difference < 0n) throw new RangeError('Quantity subtraction cannot be negative');
  return fromScaledInteger(difference);
}

function isValidPositiveQuantity(value) {
  try {
    normalizeQuantity(value);
    return true;
  } catch {
    return false;
  }
}

function isValidNonNegativeQuantity(value) {
  try {
    normalizeQuantity(value, { allowZero: true });
    return true;
  } catch {
    return false;
  }
}

function toDecimal128(value, { allowZero = false } = {}) {
  const normalized = normalizeQuantity(value, { allowZero });
  return mongoose.Types.Decimal128.fromString(normalized);
}

function decimal128ToString(value, { allowZero = true } = {}) {
  if (!value || typeof value.toString !== 'function') {
    throw new TypeError('A Decimal128 quantity is required');
  }
  return normalizeQuantity(value.toString(), { allowZero });
}

function isDecimal128NonNegative(value) {
  if (!value || typeof value.toString !== 'function') return false;
  return isValidNonNegativeQuantity(value.toString());
}

function isDecimal128Positive(value) {
  if (!value || typeof value.toString !== 'function') return false;
  return isValidPositiveQuantity(value.toString());
}

module.exports = {
  MAX_DECIMAL_SCALE,
  normalizeQuantity,
  compareQuantities,
  addQuantities,
  subtractQuantities,
  isValidPositiveQuantity,
  isValidNonNegativeQuantity,
  toDecimal128,
  decimal128ToString,
  isDecimal128NonNegative,
  isDecimal128Positive,
};
