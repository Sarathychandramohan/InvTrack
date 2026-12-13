const test = require('node:test');
const assert = require('node:assert/strict');
const {
  canonicalizeStockOperationRequest,
  fingerprintStockOperationRequest,
  decideIdempotency,
  assertStockOperationTransition,
  validateCompletedOperationResult,
} = require('../../src/utils/stockOperation');

const businessId = '64b000000000000000000001';
const productId = '64b000000000000000000002';
const warehouseId = '64b000000000000000000003';
const actorUserId = '64b000000000000000000006';
const fingerprint = 'a'.repeat(64);

function inwardRequest() {
  return {
    operationType: 'inward',
    productId,
    destinationWarehouseId: warehouseId,
    quantity: '1.000',
    reference: ' PO-42 ',
    receivedDate: '2026-12-13',
  };
}

test('canonical request fingerprint is stable across property order and formatting', () => {
  const canonical = canonicalizeStockOperationRequest(inwardRequest());
  const reordered = {
    receivedDate: '2026-12-13',
    reference: 'PO-42',
    quantity: '1',
    destinationWarehouseId: warehouseId.toUpperCase(),
    productId: productId.toUpperCase(),
    operationType: 'inward',
  };
  assert.deepEqual(canonicalizeStockOperationRequest(reordered), canonical);
  assert.equal(fingerprintStockOperationRequest(reordered), fingerprintStockOperationRequest(inwardRequest()));
  assert.match(fingerprintStockOperationRequest(inwardRequest()), /^[a-f\d]{64}$/);
});

test('material request changes produce different fingerprints', () => {
  const base = inwardRequest();
  for (const changed of [
    { ...base, quantity: '1.001' },
    { ...base, productId: '64b000000000000000000004' },
    { ...base, destinationWarehouseId: '64b000000000000000000005' },
    { ...base, reference: 'PO-43' },
    { ...base, receivedDate: '2026-12-12' },
  ]) {
    assert.notEqual(fingerprintStockOperationRequest(changed), fingerprintStockOperationRequest(base));
  }
});

test('nested allocation objects are canonicalized, arrays retain order, and nested fields are strict', () => {
  const base = inwardRequest();
  const first = { ...base, allocations: [
    { batchId: '64b000000000000000000010', quantity: '1.00' },
    { batchId: '64b000000000000000000011', quantity: '2' },
  ] };
  const reorderedProperties = { ...base, allocations: [
    { quantity: '1', batchId: '64B000000000000000000010' },
    { batchId: '64b000000000000000000011', quantity: '2.000' },
  ] };
  assert.equal(fingerprintStockOperationRequest(first), fingerprintStockOperationRequest(reorderedProperties));
  assert.notEqual(fingerprintStockOperationRequest(first), fingerprintStockOperationRequest({
    ...base, allocations: [...first.allocations].reverse(),
  }));
  assert.throws(() => canonicalizeStockOperationRequest({
    ...base, allocations: [{ batchId: first.allocations[0].batchId, quantity: '1', note: 'nope' }],
  }), /unsupported fields/);
  assert.throws(() => canonicalizeStockOperationRequest({
    ...base, allocations: [{ batchId: first.allocations[0].batchId, quantity: '1.0000' }],
  }), /decimal/);
});

test('canonicalization rejects invalid operations, conflicting warehouses, and unapproved fields', () => {
  assert.throws(() => canonicalizeStockOperationRequest({ ...inwardRequest(), businessId }), /Unsupported/);
  assert.throws(() => canonicalizeStockOperationRequest({ ...inwardRequest(), quantity: '0' }));
  assert.throws(() => canonicalizeStockOperationRequest({ ...inwardRequest(), receivedDate: '2026-02-30' }));
  assert.throws(() => canonicalizeStockOperationRequest({
    ...inwardRequest(),
    operationType: 'transfer',
    sourceWarehouseId: warehouseId,
  }), /different/);
  assert.throws(() => canonicalizeStockOperationRequest({
    ...inwardRequest(),
    operationType: 'adjustment_increase',
    reason: '  ',
  }), /reason/);
});

test('same business, key, and fingerprint is replayed; a changed fingerprint conflicts', () => {
  const existing = {
    businessId,
    idempotencyKey: 'request-1',
    requestFingerprint: fingerprint,
    status: 'completed',
  };
  assert.deepEqual(decideIdempotency(existing, {
    businessId,
    idempotencyKey: 'request-1',
    requestFingerprint: fingerprint,
  }), { decision: 'replay' });
  assert.deepEqual(decideIdempotency(existing, {
    businessId,
    idempotencyKey: 'request-1',
    requestFingerprint: 'b'.repeat(64),
  }), { decision: 'conflict' });
});

test('different businesses may reuse a key and processing duplicates are reported in progress', () => {
  const existing = {
    businessId,
    idempotencyKey: 'request-1',
    requestFingerprint: fingerprint,
    status: 'processing',
  };
  assert.deepEqual(decideIdempotency(existing, {
    businessId: '64b000000000000000000099',
    idempotencyKey: 'request-1',
    requestFingerprint: fingerprint,
  }), { decision: 'new' });
  assert.deepEqual(decideIdempotency(existing, {
    businessId,
    idempotencyKey: 'request-1',
    requestFingerprint: fingerprint,
  }), { decision: 'in_progress' });
  assert.deepEqual(decideIdempotency(existing, {
    businessId,
    idempotencyKey: 'request-2',
    requestFingerprint: fingerprint,
  }), { decision: 'new' });
});

test('idempotency helper validates key and fingerprint inputs', () => {
  assert.deepEqual(decideIdempotency(null, {
    businessId, idempotencyKey: ' key ', requestFingerprint: fingerprint,
  }), { decision: 'new' });
  assert.throws(() => decideIdempotency(null, {
    businessId, idempotencyKey: ' ', requestFingerprint: fingerprint,
  }), /Idempotency key/);
  assert.throws(() => decideIdempotency(null, {
    businessId, idempotencyKey: 'key', requestFingerprint: 'bad',
  }), /SHA-256/);
});

test('operation lifecycle permits only new-to-processing and processing-to-completed', () => {
  assert.equal(assertStockOperationTransition(undefined, 'processing'), true);
  assert.equal(assertStockOperationTransition('processing', 'completed'), true);
  for (const [from, to] of [
    ['processing', 'failed'],
    ['completed', 'processing'],
    ['completed', 'completed'],
    [undefined, 'completed'],
  ]) {
    assert.throws(() => assertStockOperationTransition(from, to), /Invalid stock operation transition/);
  }
});

function completedResult(operationType, movementType, warehouseFields) {
  const movementId = '64b000000000000000000010';
  const batchId = '64b000000000000000000021';
  return {
    operationId: '64b000000000000000000020',
    operationType,
    movementIds: [movementId],
    movements: [{
      businessId,
      operationId: '64b000000000000000000020',
      productId,
      unitOfMeasure: 'case',
      actorUserId,
      movementId,
      movementType,
      batchId,
      quantity: '1.25',
      ...(movementType.startsWith('adjustment_') ? { reason: 'Count correction' } : {}),
      ...warehouseFields,
    }],
    totalQuantity: '1.250',
    affectedBatches: [{ batchId, quantity: '1.25' }],
    warehouseRefs: {
      ...(warehouseFields.sourceWarehouseId ? { sourceWarehouseId: warehouseFields.sourceWarehouseId } : {}),
      ...(warehouseFields.destinationWarehouseId ? { destinationWarehouseId: warehouseFields.destinationWarehouseId } : {}),
    },
    completedAt: '2026-12-13T10:00:00.000Z',
  };
}

function validateResult(result, parentOverrides = {}) {
  return validateCompletedOperationResult(result, {
    _id: result.operationId,
    businessId,
    operationType: result.operationType,
    ...parentOverrides,
  });
}

test('completed results validate valid examples for every supported operation type', () => {
  const source = warehouseId;
  const destination = '64b000000000000000000004';
  const examples = [
    completedResult('batch_opening', 'inward', { destinationWarehouseId: destination }),
    completedResult('inward', 'inward', { destinationWarehouseId: destination }),
    completedResult('outward', 'outward', { sourceWarehouseId: source }),
    completedResult('adjustment_increase', 'adjustment_increase', { destinationWarehouseId: destination }),
    completedResult('adjustment_decrease', 'adjustment_decrease', { sourceWarehouseId: source }),
    completedResult('transfer', 'transfer', { sourceWarehouseId: source, destinationWarehouseId: destination }),
  ];
  for (const example of examples) {
    assert.equal(validateResult(example).totalQuantity, '1.25');
  }
});

test('completed result derives and validates movement, batch, warehouse, and exact quantity consistency', () => {
  const firstId = '64b000000000000000000010';
  const secondId = '64b000000000000000000011';
  const batchId = '64b000000000000000000021';
  const baseMovement = completedResult('outward', 'outward', { sourceWarehouseId: warehouseId }).movements[0];
  const valid = {
    ...completedResult('outward', 'outward', { sourceWarehouseId: warehouseId }),
    movementIds: [firstId, secondId],
    movements: [
      { ...baseMovement, movementId: firstId, batchId, quantity: '1' },
      { ...baseMovement, movementId: secondId, batchId, quantity: '2.000' },
    ],
    totalQuantity: '3',
    affectedBatches: [{ batchId, quantity: '3.000' }],
  };
  assert.equal(validateResult(valid).totalQuantity, '3');

  const wrongTotal = { ...valid, totalQuantity: '3.001' };
  assert.throws(() => validateResult(wrongTotal), /sum of movement quantities/);
  assert.throws(() => validateResult({
    ...valid,
    affectedBatches: [{ batchId: '64b000000000000000000022', quantity: '3' }],
  }), /match batches referenced/);
  assert.throws(() => validateResult({
    ...valid,
    movements: [valid.movements[0]],
  }), /one-to-one/);
  assert.throws(() => validateResult({
    ...valid,
    movements: [valid.movements[0], { ...valid.movements[1], movementId: firstId }],
  }), /Duplicate movement summary/);
  assert.throws(() => validateResult({
    ...valid,
    movements: [{ ...valid.movements[0], quantity: 'not-a-quantity' }, valid.movements[1]],
  }));
  assert.throws(() => validateResult({ ...valid, unexpected: true }), /Unsupported/);
});

test('completed movement summaries require model fields and match their parent operation', () => {
  const valid = completedResult('outward', 'outward', { sourceWarehouseId: warehouseId });
  for (const field of ['businessId', 'operationId', 'productId', 'unitOfMeasure', 'actorUserId']) {
    const missingField = structuredClone(valid);
    delete missingField.movements[0][field];
    assert.throws(() => validateResult(missingField), new RegExp(field));
  }

  assert.throws(() => validateResult(valid, { businessId: '64b000000000000000000099' }), /match the parent/);
  assert.throws(() => validateResult(valid, { _id: '64b000000000000000000099' }), /match its parent/);

  for (const reason of [undefined, '', '   ']) {
    const adjustment = completedResult('adjustment_decrease', 'adjustment_decrease', {
      sourceWarehouseId: warehouseId,
    });
    if (reason === undefined) delete adjustment.movements[0].reason;
    else adjustment.movements[0].reason = reason;
    assert.throws(() => validateResult(adjustment), /reason is required/);
  }

  const adjustmentWithReason = completedResult('adjustment_increase', 'adjustment_increase', {
    destinationWarehouseId: warehouseId,
  });
  assert.equal(validateResult(adjustmentWithReason).movements[0].reason, 'Count correction');
  assert.equal(validateResult(valid).movements[0].reason, undefined);

  const missingCompletedAt = { ...valid };
  delete missingCompletedAt.completedAt;
  assert.throws(() => validateResult(missingCompletedAt), /completedAt/);
  assert.throws(() => validateResult({ ...valid, completedAt: 'not-a-timestamp' }), /completedAt/);
  assert.equal(validateResult(valid).completedAt, '2026-12-13T10:00:00.000Z');
});

test('completed result enforces StockMovement warehouse rules and operation compatibility', () => {
  assert.throws(() => validateResult(completedResult(
    'outward', 'outward', { destinationWarehouseId: warehouseId },
  )), /only a source warehouse/);
  assert.throws(() => validateResult(completedResult(
    'inward', 'inward', { sourceWarehouseId: warehouseId },
  )), /only a destination warehouse/);
  assert.throws(() => validateResult(completedResult(
    'transfer', 'transfer', { sourceWarehouseId: warehouseId },
  )), /Transfer requires distinct/);
  assert.throws(() => validateResult(completedResult(
    'transfer', 'transfer', { destinationWarehouseId: warehouseId },
  )), /Transfer requires distinct/);
  assert.throws(() => validateResult(completedResult(
    'outward', 'inward', { destinationWarehouseId: warehouseId },
  )), /incompatible/);
  assert.throws(() => validateResult({
    ...completedResult('outward', 'outward', { sourceWarehouseId: warehouseId }),
    movements: [{
      ...completedResult('outward', 'outward', { sourceWarehouseId: warehouseId }).movements[0],
      destinationWarehouseId: '64b000000000000000000004',
    }],
  }), /only a source warehouse/);
  assert.throws(() => validateResult({
    ...completedResult('transfer', 'transfer', {
      sourceWarehouseId: warehouseId,
      destinationWarehouseId: '64b000000000000000000004',
    }),
    warehouseRefs: { sourceWarehouseId: warehouseId },
  }), /warehouseRefs must match/);
});

test('fingerprint casing cannot create a false idempotency conflict', () => {
  const mixedCase = 'Ab'.repeat(32);
  assert.deepEqual(decideIdempotency({
    businessId, idempotencyKey: 'request-1', requestFingerprint: mixedCase, status: 'completed',
  }, {
    businessId, idempotencyKey: 'request-1', requestFingerprint: mixedCase.toLowerCase(),
  }), { decision: 'replay' });
});
