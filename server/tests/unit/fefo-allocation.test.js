const test = require('node:test');
const assert = require('node:assert/strict');
const {
  compareQuantities,
  addQuantities,
  subtractQuantities,
} = require('../../src/utils/inventoryQuantity');
const { allocateFefo, InsufficientStockError } = require('../../src/utils/fefoAllocation');
const { allocationRequestSchema } = require('../../src/validators/inventory');

const productId = '64b000000000000000000001';
const warehouseId = '64b000000000000000000002';
const businessDate = '2026-12-13';

function candidate(id, overrides = {}) {
  return {
    batchId: id,
    productId,
    warehouseId,
    expiryDate: '2027-01-01',
    receivedDate: '2026-12-01',
    normalizedBatchNumber: 'LOT-A',
    status: 'active',
    availableQuantity: '1',
    ...overrides,
  };
}

function allocate(requiredQuantity, candidates) {
  return allocateFefo({ productId, warehouseId, requiredQuantity, businessDate, candidates });
}

test('decimal helpers compare, add, and subtract exactly at the supported scale', () => {
  assert.equal(compareQuantities('9007199254.001', '9007199254.002'), -1);
  assert.equal(compareQuantities('1.200', '1.2'), 0);
  assert.equal(addQuantities('0.001', '0.009'), '0.01');
  assert.equal(subtractQuantities('1', '0.001'), '0.999');
  assert.throws(() => subtractQuantities('0.001', '0.002'), /cannot be negative/);
});

test('allocates a request from one eligible batch', () => {
  const id = '64b000000000000000000010';
  assert.deepEqual(allocate('0.75', [candidate(id, { availableQuantity: '1.000' })]), [
    { batchId: id, quantity: '0.75' },
  ]);
});

test('allocates across batches in deterministic FEFO order', () => {
  const early = candidate('64b000000000000000000011', {
    expiryDate: '2027-01-01', availableQuantity: '0.4',
  });
  const later = candidate('64b000000000000000000012', {
    expiryDate: '2027-02-01', availableQuantity: '0.7',
  });
  assert.deepEqual(allocate('1', [later, early]), [
    { batchId: early.batchId, quantity: '0.4' },
    { batchId: later.batchId, quantity: '0.6' },
  ]);
});

test('accepts exact stock availability and fractional allocation without rounding', () => {
  assert.deepEqual(allocate('0.3', [candidate('64b000000000000000000013', {
    availableQuantity: '0.1',
  }), candidate('64b000000000000000000014', {
    expiryDate: '2027-01-02', availableQuantity: '0.2',
  })]), [
    { batchId: '64b000000000000000000013', quantity: '0.1' },
    { batchId: '64b000000000000000000014', quantity: '0.2' },
  ]);
});

test('insufficient and empty stock reject instead of returning partial allocations', () => {
  assert.throws(() => allocate('2', [candidate('64b000000000000000000015', {
    availableQuantity: '1.25',
  })]), (error) => (
    error instanceof InsufficientStockError
    && error.code === 'INSUFFICIENT_STOCK'
    && error.requiredQuantity === '2'
    && error.availableQuantity === '1.25'
  ));
  assert.throws(() => allocate('1', []), InsufficientStockError);
});

test('excludes expired batches including batches expiring on the business date', () => {
  const validId = '64b000000000000000000016';
  assert.deepEqual(allocate('1', [
    candidate('64b000000000000000000017', { expiryDate: '2026-12-12' }),
    candidate('64b000000000000000000018', { expiryDate: businessDate }),
    candidate(validId, { expiryDate: '2026-12-14' }),
  ]), [{ batchId: validId, quantity: '1' }]);
});

test('excludes blocked, damaged, quarantined, and recalled batches', () => {
  const candidates = ['blocked', 'damaged', 'quarantined', 'recalled'].map((status, i) => (
    candidate((100 + i).toString(16).padStart(24, '0'), { status })
  ));
  assert.throws(() => allocate('1', candidates), InsufficientStockError);
});

test('excludes zero-stock candidates and rejects negative or malformed quantities', () => {
  assert.throws(() => allocate('1', [candidate('64b000000000000000000019', {
    availableQuantity: '0',
  })]), InsufficientStockError);
  for (const availableQuantity of ['-1', '1.0001', 'Infinity', 1]) {
    assert.throws(() => allocate('1', [candidate('64b000000000000000000020', {
      availableQuantity,
    })]));
  }
});

test('applies received date, normalized batch number, and batch ID tie-breakers independently', () => {
  const receivedLater = candidate('64b000000000000000000023', {
    receivedDate: '2026-12-02', normalizedBatchNumber: 'A', availableQuantity: '1',
  });
  const receivedEarlier = candidate('64b000000000000000000022', {
    receivedDate: '2026-12-01', normalizedBatchNumber: 'B', availableQuantity: '1',
  });
  assert.deepEqual(allocate('2', [receivedLater, receivedEarlier]).map(({ batchId }) => batchId), [
    receivedEarlier.batchId,
    receivedLater.batchId,
  ]);

  const batchB = candidate('64b000000000000000000021', {
    normalizedBatchNumber: 'B', availableQuantity: '1',
  });
  const batchA = candidate('64b000000000000000000024', {
    normalizedBatchNumber: 'A', availableQuantity: '1',
  });
  assert.deepEqual(allocate('2', [batchB, batchA]).map(({ batchId }) => batchId), [
    batchA.batchId,
    batchB.batchId,
  ]);

  const tiedIdsDescending = ['64b000000000000000000026', '64b000000000000000000025'];
  assert.deepEqual(allocate('2', tiedIdsDescending.map((batchId) => candidate(batchId, {
    availableQuantity: '1',
  }))).map(({ batchId }) => batchId), tiedIdsDescending.slice().reverse());
});

test('rejects noncanonical normalized batch numbers', () => {
  for (const normalizedBatchNumber of ['lot-a', ' LOT-A', 'LOT-A ']) {
    assert.throws(() => allocate('1', [candidate('64b000000000000000000031', {
      normalizedBatchNumber,
    })]), /must be canonical/);
  }
});

test('rejects invalid identifiers, dates, duplicate candidates and cross-warehouse/product candidates', () => {
  assert.throws(() => allocateFefo({ productId: 'bad', warehouseId, requiredQuantity: '1', businessDate, candidates: [] }));
  assert.throws(() => allocate('1', [candidate('64b000000000000000000026', { expiryDate: '2026-02-30' })]));
  assert.throws(() => allocate('1', [candidate('64b000000000000000000027', {
    warehouseId: '64b000000000000000000003',
  })]), /must match/);
  assert.throws(() => allocate('1', [candidate('64b000000000000000000028', {
    productId: '64b000000000000000000004',
  })]), /must match/);
  const repeated = candidate('64b000000000000000000029');
  assert.throws(() => allocate('1', [repeated, repeated]), /Duplicate/);
  assert.throws(() => allocate('1', [candidate('64b000000000000000000030', {
    status: 'expired',
  })]), /invalid batch status/);
});

test('rejects invalid request quantities and dates and validates only public allocation fields', () => {
  for (const requiredQuantity of ['0', '-1', '1.0001', '1e3']) {
    assert.throws(() => allocate(requiredQuantity, []));
  }
  assert.throws(() => allocateFefo({ productId, warehouseId, requiredQuantity: '1', businessDate: '2026-02-30', candidates: [] }));
  assert.equal(allocationRequestSchema.safeParse({ productId, warehouseId, requiredQuantity: '0.25' }).success, true);
  assert.equal(allocationRequestSchema.safeParse({ productId, warehouseId, requiredQuantity: '0' }).success, false);
  assert.equal(allocationRequestSchema.safeParse({ productId, warehouseId, requiredQuantity: '1', businessId: productId }).success, false);
});
