const mongoose = require('mongoose');
const { decimal128ToString } = require('./inventoryQuantity');
const { formatDateOnly, isUtcDateOnly } = require('./inventoryDate');

function idString(value, field) {
  const id = typeof value === 'string'
    ? value
    : value && typeof value.toHexString === 'function'
      ? value.toHexString()
      : null;
  if (!id || !/^[a-f\d]{24}$/i.test(id)) throw new TypeError(`${field} must be a valid identifier`);
  return id.toLowerCase();
}

function dateOnly(value, field) {
  if (!(value instanceof Date) || !isUtcDateOnly(value)) {
    throw new TypeError(`${field} must be a UTC-midnight date`);
  }
  return formatDateOnly(value);
}

function adaptFefoCandidate(batch, inventoryBalance) {
  if (!batch || !inventoryBalance) throw new TypeError('Batch and InventoryBalance are required');
  if (!(inventoryBalance.onHand instanceof mongoose.Types.Decimal128)) {
    throw new TypeError('InventoryBalance.onHand must be Decimal128');
  }

  const batchId = idString(batch._id, 'Batch._id');
  const balanceBatchId = idString(inventoryBalance.batchId, 'InventoryBalance.batchId');
  const batchProductId = idString(batch.productId, 'Batch.productId');
  const balanceProductId = idString(inventoryBalance.productId, 'InventoryBalance.productId');
  if (batchId !== balanceBatchId || batchProductId !== balanceProductId) {
    throw new TypeError('Batch and InventoryBalance references do not match');
  }
  if (typeof batch.normalizedBatchNumber !== 'string'
      || batch.normalizedBatchNumber !== batch.normalizedBatchNumber.trim().toUpperCase()) {
    throw new TypeError('Batch.normalizedBatchNumber must be canonical');
  }

  return {
    batchId,
    productId: batchProductId,
    warehouseId: idString(inventoryBalance.warehouseId, 'InventoryBalance.warehouseId'),
    expiryDate: dateOnly(batch.expiryDate, 'Batch.expiryDate'),
    receivedDate: dateOnly(batch.receivedDate, 'Batch.receivedDate'),
    normalizedBatchNumber: batch.normalizedBatchNumber,
    status: batch.status,
    availableQuantity: decimal128ToString(inventoryBalance.onHand, { allowZero: true }),
  };
}

module.exports = { adaptFefoCandidate };
