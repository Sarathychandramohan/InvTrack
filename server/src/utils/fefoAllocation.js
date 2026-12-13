const { parseDateOnly } = require('./inventoryDate');
const {
  normalizeQuantity,
  compareQuantities,
  addQuantities,
  subtractQuantities,
} = require('./inventoryQuantity');

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;
const BATCH_STATUSES = new Set(['active', 'blocked', 'damaged', 'quarantined', 'recalled']);

class InsufficientStockError extends RangeError {
  constructor(requiredQuantity, availableQuantity) {
    super('Insufficient eligible stock for the requested quantity');
    this.name = 'InsufficientStockError';
    this.code = 'INSUFFICIENT_STOCK';
    this.requiredQuantity = requiredQuantity;
    this.availableQuantity = availableQuantity;
  }
}

function requireId(value, field) {
  if (typeof value !== 'string' || !OBJECT_ID_PATTERN.test(value)) {
    throw new TypeError(`${field} must be a valid identifier`);
  }
  return value.toLowerCase();
}

function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function allocateFefo({ productId, warehouseId, requiredQuantity, businessDate, candidates }) {
  const requestedProductId = requireId(productId, 'productId');
  const requestedWarehouseId = requireId(warehouseId, 'warehouseId');
  const requested = normalizeQuantity(requiredQuantity);
  parseDateOnly(businessDate);
  if (!Array.isArray(candidates)) throw new TypeError('Candidates must be an array');

  const seenBatchIds = new Set();
  const eligible = candidates.map((candidate, index) => {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      throw new TypeError(`Candidate ${index} must be an object`);
    }
    const candidateProductId = requireId(candidate.productId, `candidates[${index}].productId`);
    const candidateWarehouseId = requireId(candidate.warehouseId, `candidates[${index}].warehouseId`);
    const batchId = requireId(candidate.batchId, `candidates[${index}].batchId`);
    if (candidateProductId !== requestedProductId || candidateWarehouseId !== requestedWarehouseId) {
      throw new TypeError('Candidate product and warehouse must match the allocation request');
    }
    if (seenBatchIds.has(batchId)) throw new TypeError('Duplicate batch allocation candidate');
    seenBatchIds.add(batchId);
    if (!BATCH_STATUSES.has(candidate.status)) throw new TypeError(`Candidate ${index} has an invalid batch status`);
    if (typeof candidate.normalizedBatchNumber !== 'string' || !candidate.normalizedBatchNumber.trim()) {
      throw new TypeError(`Candidate ${index} must include a normalized batch number`);
    }
    if (candidate.normalizedBatchNumber !== candidate.normalizedBatchNumber.trim().toUpperCase()) {
      throw new TypeError(`Candidate ${index} batch number must be canonical`);
    }
    parseDateOnly(candidate.expiryDate);
    parseDateOnly(candidate.receivedDate);
    const availableQuantity = normalizeQuantity(candidate.availableQuantity, { allowZero: true });
    if (candidate.status !== 'active' || candidate.expiryDate <= businessDate || availableQuantity === '0') {
      return null;
    }
    return {
      batchId,
      expiryDate: candidate.expiryDate,
      receivedDate: candidate.receivedDate,
      normalizedBatchNumber: candidate.normalizedBatchNumber,
      availableQuantity,
    };
  }).filter(Boolean);

  eligible.sort((left, right) => (
    compareText(left.expiryDate, right.expiryDate)
    || compareText(left.receivedDate, right.receivedDate)
    || compareText(left.normalizedBatchNumber, right.normalizedBatchNumber)
    || compareText(left.batchId, right.batchId)
  ));

  let remaining = requested;
  const allocations = [];
  for (const candidate of eligible) {
    if (remaining === '0') break;
    const quantity = compareQuantities(candidate.availableQuantity, remaining) < 0
      ? candidate.availableQuantity
      : remaining;
    allocations.push({ batchId: candidate.batchId, quantity });
    remaining = subtractQuantities(remaining, quantity);
  }
  if (remaining !== '0') {
    const availableQuantity = eligible.reduce(
      (total, candidate) => addQuantities(total, candidate.availableQuantity),
      '0',
    );
    throw new InsufficientStockError(requested, availableQuantity);
  }
  return allocations;
}

// Callers must load Batch and InventoryBalance with authenticated businessId, productId,
// and warehouseId filters; this pure allocator cannot verify tenant ownership.
module.exports = { allocateFefo, InsufficientStockError };
