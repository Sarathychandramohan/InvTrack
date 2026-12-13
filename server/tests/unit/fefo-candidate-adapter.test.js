const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { toDecimal128 } = require('../../src/utils/inventoryQuantity');
const { adaptFefoCandidate } = require('../../src/utils/fefoCandidateAdapter');

const batchId = new mongoose.Types.ObjectId('64b000000000000000000001');
const productId = new mongoose.Types.ObjectId('64b000000000000000000002');
const warehouseId = new mongoose.Types.ObjectId('64b000000000000000000003');

function models(overrides = {}) {
  return {
    batch: {
      _id: batchId,
      productId,
      expiryDate: new Date('2027-01-31T00:00:00.000Z'),
      receivedDate: new Date('2026-12-01T00:00:00.000Z'),
      normalizedBatchNumber: 'LOT-A',
      status: 'active',
      ...overrides.batch,
    },
    inventoryBalance: {
      batchId,
      productId,
      warehouseId,
      onHand: toDecimal128('123456789.125', { allowZero: true }),
      ...overrides.inventoryBalance,
    },
  };
}

test('adapts Batch and InventoryBalance model fields without floating-point conversion', () => {
  const { batch, inventoryBalance } = models();
  assert.deepEqual(adaptFefoCandidate(batch, inventoryBalance), {
    batchId: batchId.toHexString(),
    productId: productId.toHexString(),
    warehouseId: warehouseId.toHexString(),
    expiryDate: '2027-01-31',
    receivedDate: '2026-12-01',
    normalizedBatchNumber: 'LOT-A',
    status: 'active',
    availableQuantity: '123456789.125',
  });
});

test('rejects invalid and non-UTC-midnight model dates', () => {
  const invalidDate = models({ batch: { expiryDate: new Date(Number.NaN) } });
  assert.throws(() => adaptFefoCandidate(invalidDate.batch, invalidDate.inventoryBalance), /UTC-midnight/);

  const shiftedDate = models({ batch: { receivedDate: new Date('2026-12-01T01:00:00.000Z') } });
  assert.throws(() => adaptFefoCandidate(shiftedDate.batch, shiftedDate.inventoryBalance), /UTC-midnight/);
});

test('rejects non-Decimal128 quantities and mismatched model references', () => {
  const invalidQuantity = models({ inventoryBalance: { onHand: '1.25' } });
  assert.throws(() => adaptFefoCandidate(invalidQuantity.batch, invalidQuantity.inventoryBalance), /must be Decimal128/);

  const mismatchedBatch = models({ inventoryBalance: {
    batchId: new mongoose.Types.ObjectId('64b000000000000000000004'),
  } });
  assert.throws(() => adaptFefoCandidate(mismatchedBatch.batch, mismatchedBatch.inventoryBalance), /references do not match/);
});
