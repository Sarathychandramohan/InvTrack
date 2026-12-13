const test = require('node:test');
const assert = require('node:assert/strict');
const Batch = require('../../src/models/Batch');
const InventoryBalance = require('../../src/models/InventoryBalance');
const StockOperation = require('../../src/models/StockOperation');
const StockMovement = require('../../src/models/StockMovement');
const BatchStatusEvent = require('../../src/models/BatchStatusEvent');
const {
  normalizeQuantity,
  isValidPositiveQuantity,
  isValidNonNegativeQuantity,
  toDecimal128,
  decimal128ToString,
  isDecimal128Positive,
} = require('../../src/utils/inventoryQuantity');
const {
  parseDateOnly,
  formatDateOnly,
  currentBusinessDate,
  validateBatchDates,
  isUtcDateOnly,
} = require('../../src/utils/inventoryDate');
const {
  batchCreateSchema,
  batchStatusSchema,
  createBatchCreateSchema,
} = require('../../src/validators/inventory');

const ids = {
  businessId: '64b000000000000000000001',
  productId: '64b000000000000000000002',
  warehouseId: '64b000000000000000000003',
  batchId: '64b000000000000000000004',
  operationId: '64b000000000000000000005',
  actorUserId: '64b000000000000000000006',
};

test('inventory schemas declare tenant-scoped unique indexes and stock movement types', () => {
  assert.ok(Batch.schema.indexes().some(([keys, options]) => (
    keys.businessId === 1 && keys.productId === 1 && keys.normalizedBatchNumber === 1
    && options.unique === true
  )));
  assert.ok(InventoryBalance.schema.indexes().some(([keys, options]) => (
    keys.businessId === 1 && keys.warehouseId === 1 && keys.productId === 1
    && keys.batchId === 1 && options.unique === true
  )));
  assert.ok(StockOperation.schema.indexes().some(([keys, options]) => (
    keys.businessId === 1 && keys.idempotencyKey === 1 && options.unique === true
  )));
  assert.ok(StockMovement.schema.path('movementType').enumValues.includes('transfer'));
  assert.ok(BatchStatusEvent.schema.path('actorUserId'));
});

test('quantity parsing accepts exact decimal strings and rejects invalid precision or values', () => {
  assert.equal(normalizeQuantity('12.500'), '12.5');
  assert.equal(isValidPositiveQuantity('0.001'), true);
  assert.equal(isValidPositiveQuantity('0'), false);
  assert.equal(isValidPositiveQuantity('-1'), false);
  assert.equal(isValidPositiveQuantity('1.0001'), false);
  assert.equal(isValidPositiveQuantity('1e3'), false);
  assert.equal(isValidPositiveQuantity('Infinity'), false);
  assert.equal(isValidPositiveQuantity(1.25), false);
  assert.equal(isValidNonNegativeQuantity('0.000'), true);
  assert.equal(isValidNonNegativeQuantity('-0.001'), false);
  assert.equal(decimal128ToString(toDecimal128('12.500')), '12.5');
  assert.equal(isDecimal128Positive(toDecimal128('0.001')), true);
  assert.equal(isDecimal128Positive(toDecimal128('0', { allowZero: true })), false);
});

test('date-only parsing is calendar strict and independent of local timezone', () => {
  assert.equal(formatDateOnly(parseDateOnly('2026-12-13')), '2026-12-13');
  assert.equal(isUtcDateOnly(parseDateOnly('2026-12-13')), true);
  assert.equal(isUtcDateOnly(new Date('2026-12-13T01:00:00.000Z')), false);
  assert.throws(() => parseDateOnly('2026-02-29'), /calendar date/);
  assert.throws(() => parseDateOnly('13-12-2026'), /YYYY-MM-DD/);
  assert.equal(currentBusinessDate('Asia/Kolkata', new Date('2026-12-12T20:00:00.000Z')), '2026-12-13');
});

test('batch date rules enforce manufacturing, receipt and expiry order in the business timezone', () => {
  const now = new Date('2026-12-13T08:00:00.000Z');
  const dates = validateBatchDates({
    manufacturingDate: '2026-12-01',
    receivedDate: '2026-12-12',
    expiryDate: '2027-01-01',
  }, { timeZone: 'Asia/Kolkata', now });
  assert.equal(formatDateOnly(dates.receivedDate), '2026-12-12');
  assert.throws(() => validateBatchDates({
    manufacturingDate: '2026-12-13',
    receivedDate: '2026-12-12',
    expiryDate: '2027-01-01',
  }, { timeZone: 'Asia/Kolkata', now }), /Manufacturing date/);
  assert.throws(() => validateBatchDates({
    receivedDate: '2026-12-14',
    expiryDate: '2027-01-01',
  }, { timeZone: 'Asia/Kolkata', now }), /future/);
  assert.throws(() => validateBatchDates({
    receivedDate: '2026-12-12',
    expiryDate: '2026-12-12',
  }, { timeZone: 'Asia/Kolkata', now }), /after received date/);
  assert.throws(() => validateBatchDates({
    receivedDate: '2026-12-12',
  }, { timeZone: 'Asia/Kolkata', now }), /Expiry date is required/);
});

test('batch request validates decimal quantities, date fields, and strict tenant input', () => {
  const valid = batchCreateSchema.safeParse({
    productId: ids.productId,
    batchNumber: ' lot-01 ',
    manufacturingDate: '2026-12-01',
    receivedDate: '2026-12-12',
    expiryDate: '2027-01-01',
    initialReceivedQuantity: '10.250',
    unitOfMeasure: 'case',
  });
  assert.equal(valid.success, true);
  assert.equal(batchCreateSchema.safeParse({
    productId: ids.productId,
    batchNumber: 'lot-02',
    receivedDate: '2026-12-12',
    expiryDate: '2027-01-01',
    initialReceivedQuantity: '0',
    unitOfMeasure: 'case',
  }).success, false);
  assert.equal(batchCreateSchema.safeParse({
    productId: ids.productId,
    businessId: ids.businessId,
    batchNumber: 'lot-03',
    expiryDate: '2027-01-01',
    initialReceivedQuantity: '1',
    unitOfMeasure: 'case',
  }).success, false);
  assert.equal(batchStatusSchema.safeParse({ status: 'expired', reason: 'Test' }).success, false);
});

test('batch and movement schemas constrain status and movement quantity types', () => {
  assert.deepEqual(
    Batch.schema.path('status').enumValues,
    ['active', 'blocked', 'damaged', 'quarantined', 'recalled'],
  );
  assert.equal(InventoryBalance.schema.path('onHand').instance, 'Decimal128');
  assert.equal(StockMovement.schema.path('quantity').instance, 'Decimal128');
  assert.equal(StockOperation.schema.path('idempotencyKey').isRequired, true);
});

test('adjustment movements require a non-empty trimmed reason but inward movement does not', async () => {
  const base = {
    businessId: ids.businessId,
    operationId: ids.operationId,
    productId: ids.productId,
    batchId: ids.batchId,
    quantity: toDecimal128('1'),
    unitOfMeasure: 'case',
    actorUserId: ids.actorUserId,
  };

  for (const movementType of ['adjustment_increase', 'adjustment_decrease']) {
    const warehouseField = movementType === 'adjustment_increase'
      ? { destinationWarehouseId: ids.warehouseId }
      : { sourceWarehouseId: ids.warehouseId };
    for (const reason of [undefined, '', '   ']) {
      const movement = new StockMovement({
        ...base,
        ...warehouseField,
        movementType,
        ...(reason === undefined ? {} : { reason }),
      });
      await assert.rejects(movement.validate(), (error) => Boolean(error.errors.reason));
    }
    const validAdjustment = new StockMovement({
      ...base,
      ...warehouseField,
      movementType,
      reason: 'Count correction',
    });
    await assert.doesNotReject(validAdjustment.validate());
  }

  const inward = new StockMovement({
    ...base,
    movementType: 'inward',
    destinationWarehouseId: ids.warehouseId,
  });
  await assert.doesNotReject(inward.validate());
});

test('omitted receipt date is materialized once using the business timezone', () => {
  const schema = createBatchCreateSchema({
    timeZone: 'Asia/Kolkata',
    now: () => new Date('2026-12-12T20:00:00.000Z'),
  });
  const parsed = schema.parse({
    productId: ids.productId,
    batchNumber: 'lot-default-date',
    expiryDate: '2027-01-01',
    initialReceivedQuantity: '1',
    unitOfMeasure: 'case',
  });

  assert.equal(parsed.receivedDate, '2026-12-13');
  assert.equal(formatDateOnly(parseDateOnly(parsed.receivedDate)), '2026-12-13');
  assert.equal(isUtcDateOnly(parseDateOnly(parsed.receivedDate)), true);
});

test('batch date validator reports errors on the relevant field', () => {
  const schema = createBatchCreateSchema({
    timeZone: 'Asia/Kolkata',
    now: () => new Date('2026-12-13T08:00:00.000Z'),
  });
  const base = {
    productId: ids.productId,
    batchNumber: 'lot-path',
    initialReceivedQuantity: '1',
    unitOfMeasure: 'case',
  };

  const invalidReceived = schema.safeParse({
    ...base, receivedDate: '2026-02-30', expiryDate: '2027-01-01',
  });
  assert.equal(invalidReceived.error.issues[0].path[0], 'receivedDate');

  const futureReceived = schema.safeParse({
    ...base, receivedDate: '2026-12-14', expiryDate: '2027-01-01',
  });
  assert.equal(futureReceived.error.issues[0].path[0], 'receivedDate');

  const manufacturingAfterReceipt = schema.safeParse({
    ...base,
    manufacturingDate: '2026-12-13',
    receivedDate: '2026-12-12',
    expiryDate: '2027-01-01',
  });
  assert.equal(manufacturingAfterReceipt.error.issues[0].path[0], 'manufacturingDate');

  const expiryBeforeReceipt = schema.safeParse({
    ...base, receivedDate: '2026-12-12', expiryDate: '2026-12-11',
  });
  assert.equal(expiryBeforeReceipt.error.issues[0].path[0], 'expiryDate');
});

test('batch status events accept real transitions and reject no-op transitions', async () => {
  const base = {
    businessId: ids.businessId,
    batchId: ids.batchId,
    reason: 'Quality inspection',
    actorUserId: ids.actorUserId,
  };
  const valid = new BatchStatusEvent({
    ...base, previousStatus: 'active', newStatus: 'quarantined',
  });
  await assert.doesNotReject(valid.validate());

  const noOp = new BatchStatusEvent({
    ...base, previousStatus: 'active', newStatus: 'active',
  });
  await assert.rejects(noOp.validate(), (error) => Boolean(error.errors.newStatus));

  for (const status of ['active', 'blocked', 'damaged', 'quarantined', 'recalled']) {
    const event = new BatchStatusEvent({
      ...base, previousStatus: 'active', newStatus: status,
    });
    if (status === 'active') {
      await assert.rejects(event.validate(), (error) => Boolean(error.errors.newStatus));
    } else {
      await assert.doesNotReject(event.validate());
    }
  }
});
