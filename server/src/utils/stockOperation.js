const { createHash } = require('node:crypto');
const {
  normalizeQuantity,
  addQuantities,
  compareQuantities,
} = require('./inventoryQuantity');
const { formatDateOnly, parseDateOnly } = require('./inventoryDate');

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;
const OPERATION_TYPES = new Set([
  'batch_opening',
  'inward',
  'outward',
  'adjustment_increase',
  'adjustment_decrease',
  'transfer',
]);
const REQUEST_FIELDS = [
  'operationType',
  'productId',
  'sourceWarehouseId',
  'destinationWarehouseId',
  'batchId',
  'quantity',
  'reason',
  'reference',
  'batchNumber',
  'unitOfMeasure',
  'manufacturingDate',
  'receivedDate',
  'expiryDate',
  'allocations',
];
const ID_FIELDS = ['productId', 'sourceWarehouseId', 'destinationWarehouseId', 'batchId'];
const DATE_FIELDS = ['manufacturingDate', 'receivedDate', 'expiryDate'];
const OPERATION_STATUSES = new Set(['processing', 'completed']);
const COMPLETED_RESULT_FIELDS = new Set([
  'operationId',
  'operationType',
  'movementIds',
  'movements',
  'totalQuantity',
  'affectedBatches',
  'warehouseRefs',
  'completedAt',
]);
const MOVEMENT_TYPES = new Set([
  'inward', 'outward', 'adjustment_increase', 'adjustment_decrease', 'transfer',
]);
const OPERATION_MOVEMENT_TYPES = {
  batch_opening: 'inward',
  inward: 'inward',
  outward: 'outward',
  adjustment_increase: 'adjustment_increase',
  adjustment_decrease: 'adjustment_decrease',
  transfer: 'transfer',
};

function normalizeId(value, field) {
  if (typeof value !== 'string' || !OBJECT_ID_PATTERN.test(value)) {
    throw new TypeError(`${field} must be a valid identifier`);
  }
  return value.toLowerCase();
}

function normalizeOptionalText(value, field, { uppercase = false } = {}) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`${field} must be a non-empty string when provided`);
  }
  const normalized = value.trim();
  return uppercase ? normalized.toUpperCase() : normalized;
}

function normalizeAllocations(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TypeError('allocations must be a non-empty array');
  }
  const seen = new Set();
  return value.map((allocation, index) => {
    if (!allocation || typeof allocation !== 'object' || Array.isArray(allocation)) {
      throw new TypeError(`allocations[${index}] must be an object`);
    }
    const keys = Object.keys(allocation);
    if (keys.some((key) => !['batchId', 'quantity'].includes(key))
        || keys.length !== 2) {
      throw new TypeError(`allocations[${index}] contains unsupported fields`);
    }
    const batchId = normalizeId(allocation.batchId, `allocations[${index}].batchId`);
    if (seen.has(batchId)) throw new TypeError('Duplicate allocation batch ID');
    seen.add(batchId);
    return { batchId, quantity: normalizeQuantity(allocation.quantity) };
  });
}

function canonicalizeStockOperationRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    throw new TypeError('Operation request must be an object');
  }
  for (const field of Object.keys(request)) {
    if (!REQUEST_FIELDS.includes(field)) throw new TypeError(`Unsupported operation request field: ${field}`);
  }
  if (!OPERATION_TYPES.has(request.operationType)) throw new TypeError('Invalid operation type');
  const canonical = {
    operationType: request.operationType,
    productId: normalizeId(request.productId, 'productId'),
  };

  for (const field of ID_FIELDS.slice(1)) {
    if (request[field] !== undefined) canonical[field] = normalizeId(request[field], field);
  }
  if (canonical.sourceWarehouseId && canonical.destinationWarehouseId
      && canonical.sourceWarehouseId === canonical.destinationWarehouseId) {
    throw new TypeError('Source and destination warehouses must be different');
  }

  canonical.quantity = normalizeQuantity(request.quantity);
  for (const field of ['reason', 'reference', 'batchNumber', 'unitOfMeasure']) {
    const value = normalizeOptionalText(request[field], field, { uppercase: field === 'batchNumber' });
    if (value !== undefined) canonical[field] = value;
  }
  for (const field of DATE_FIELDS) {
    if (request[field] !== undefined) {
      canonical[field] = formatDateOnly(parseDateOnly(request[field]));
    }
  }
  if (request.allocations !== undefined) canonical.allocations = normalizeAllocations(request.allocations);

  if (request.operationType === 'transfer'
      && (!canonical.sourceWarehouseId || !canonical.destinationWarehouseId)) {
    throw new TypeError('Transfers require source and destination warehouses');
  }
  if (['inward', 'batch_opening', 'adjustment_increase'].includes(request.operationType)
      && !canonical.destinationWarehouseId) {
    throw new TypeError(`${request.operationType} requires a destination warehouse`);
  }
  if (['outward', 'adjustment_decrease'].includes(request.operationType)
      && !canonical.sourceWarehouseId) {
    throw new TypeError(`${request.operationType} requires a source warehouse`);
  }
  if (request.operationType.startsWith('adjustment_') && !canonical.reason) {
    throw new TypeError('Stock adjustments require a reason');
  }

  return canonical;
}

function fingerprintStockOperationRequest(request) {
  const canonical = canonicalizeStockOperationRequest(request);
  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

function normalizeOperationKey(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 128) {
    throw new TypeError('Idempotency key must contain 1 to 128 characters');
  }
  return value.trim();
}

function decideIdempotency(existingOperation, incoming) {
  if (!incoming || typeof incoming !== 'object') throw new TypeError('Incoming idempotency data is required');
  const businessId = normalizeId(incoming.businessId, 'businessId');
  const idempotencyKey = normalizeOperationKey(incoming.idempotencyKey);
  if (!/^[a-f\d]{64}$/i.test(incoming.requestFingerprint || '')) {
    throw new TypeError('Request fingerprint must be a SHA-256 hex digest');
  }
  if (!existingOperation) return { decision: 'new' };

  const existingBusinessId = normalizeId(String(existingOperation.businessId), 'existing businessId');
  const existingKey = normalizeOperationKey(existingOperation.idempotencyKey);
  if (existingBusinessId !== businessId || existingKey !== idempotencyKey) {
    return { decision: 'new' };
  }
  const existingFingerprint = String(existingOperation.requestFingerprint || '').toLowerCase();
  const incomingFingerprint = incoming.requestFingerprint.toLowerCase();
  if (existingFingerprint !== incomingFingerprint) {
    return { decision: 'conflict' };
  }
  if (!OPERATION_STATUSES.has(existingOperation.status)) {
    throw new TypeError('Existing operation has an invalid status');
  }
  return { decision: existingOperation.status === 'completed' ? 'replay' : 'in_progress' };
}

function assertStockOperationTransition(fromStatus, toStatus) {
  const allowed = (fromStatus === undefined && toStatus === 'processing')
    || (fromStatus === 'processing' && toStatus === 'completed');
  if (!allowed) throw new TypeError(`Invalid stock operation transition: ${fromStatus || 'new'} -> ${toStatus}`);
  return true;
}

function validateCompletedOperationResult(result, parentOperation) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new TypeError('Completed operation result must be an object');
  }
  if (!parentOperation || typeof parentOperation !== 'object' || Array.isArray(parentOperation)) {
    throw new TypeError('Parent stock operation is required to validate the completed result');
  }
  const parentOperationId = normalizeId(String(parentOperation._id || parentOperation.operationId || ''), 'parent operation ID');
  const parentBusinessId = normalizeId(String(parentOperation.businessId || ''), 'parent businessId');
  if (!OPERATION_TYPES.has(parentOperation.operationType)) throw new TypeError('Invalid parent operation type');
  for (const field of Object.keys(result)) {
    if (!COMPLETED_RESULT_FIELDS.has(field)) {
      throw new TypeError(`Unsupported completed operation result field: ${field}`);
    }
  }
  if (!OPERATION_TYPES.has(result.operationType) || result.operationType !== parentOperation.operationType) {
    throw new TypeError('Completed result operation type must match its parent operation');
  }
  if (result.operationId === undefined
      || normalizeId(result.operationId, 'operationId') !== parentOperationId) {
    throw new TypeError('Completed result operation ID must match its parent operation');
  }
  if (!Array.isArray(result.movementIds) || result.movementIds.length === 0) {
    throw new TypeError('Completed operation result requires at least one movement ID');
  }
  if (!Array.isArray(result.movements) || result.movements.length === 0) {
    throw new TypeError('Completed operation result requires movement summaries');
  }
  const movementIds = result.movementIds.map((id, index) => normalizeId(id, `movementIds[${index}]`));
  if (new Set(movementIds).size !== movementIds.length) {
    throw new TypeError('Completed operation result cannot contain duplicate movement IDs');
  }
  const expectedMovementType = OPERATION_MOVEMENT_TYPES[result.operationType];
  const summaryIds = new Set();
  const batchTotals = new Map();
  let totalQuantity = '0';
  let sharedSource;
  let sharedDestination;
  let sharedProduct;
  let sharedActor;
  let sharedUnit;
  const movements = result.movements.map((movement, index) => {
    const allowedFields = new Set([
      'businessId', 'operationId', 'productId', 'unitOfMeasure', 'actorUserId',
      'movementId', 'movementType', 'batchId', 'quantity', 'sourceWarehouseId', 'destinationWarehouseId',
      'reason', 'reference',
    ]);
    if (!movement || typeof movement !== 'object' || Array.isArray(movement)
        || Object.keys(movement).some((key) => !allowedFields.has(key))) {
      throw new TypeError(`movements[${index}] has an invalid shape`);
    }
    const movementId = normalizeId(movement.movementId, `movements[${index}].movementId`);
    if (summaryIds.has(movementId)) throw new TypeError('Duplicate movement summary ID');
    summaryIds.add(movementId);
    const movementType = movement.movementType;
    if (!MOVEMENT_TYPES.has(movementType) || movementType !== expectedMovementType) {
      throw new TypeError('Movement type is incompatible with the operation type');
    }
    const batchId = normalizeId(movement.batchId, `movements[${index}].batchId`);
    const movementBusinessId = normalizeId(movement.businessId, `movements[${index}].businessId`);
    const operationId = normalizeId(movement.operationId, `movements[${index}].operationId`);
    const productId = normalizeId(movement.productId, `movements[${index}].productId`);
    const actorUserId = normalizeId(movement.actorUserId, `movements[${index}].actorUserId`);
    if (movementBusinessId !== parentBusinessId || operationId !== parentOperationId) {
      throw new TypeError('Movement businessId and operationId must match the parent operation');
    }
    if (typeof movement.unitOfMeasure !== 'string'
        || !movement.unitOfMeasure.trim()
        || movement.unitOfMeasure.trim().length > 32) {
      throw new TypeError(`movements[${index}].unitOfMeasure must be 1 to 32 trimmed characters`);
    }
    const unitOfMeasure = movement.unitOfMeasure.trim();
    if (movement.reason !== undefined && typeof movement.reason !== 'string') {
      throw new TypeError(`movements[${index}].reason must be a string`);
    }
    const reason = movement.reason === undefined ? undefined : movement.reason.trim();
    if (reason !== undefined && reason.length > 500) {
      throw new TypeError(`movements[${index}].reason must be at most 500 characters`);
    }
    if (movementType.startsWith('adjustment_') && !reason) {
      throw new TypeError(`movements[${index}].reason is required for adjustments`);
    }
    if (movement.reference !== undefined && typeof movement.reference !== 'string') {
      throw new TypeError(`movements[${index}].reference must be a string`);
    }
    const reference = movement.reference === undefined ? undefined : movement.reference.trim();
    if (reference !== undefined && reference.length > 120) {
      throw new TypeError(`movements[${index}].reference must be at most 120 characters`);
    }
    const quantity = normalizeQuantity(movement.quantity);
    totalQuantity = addQuantities(totalQuantity, quantity);
    batchTotals.set(batchId, addQuantities(batchTotals.get(batchId) || '0', quantity));

    const sourceWarehouseId = movement.sourceWarehouseId === undefined
      ? undefined : normalizeId(movement.sourceWarehouseId, `movements[${index}].sourceWarehouseId`);
    const destinationWarehouseId = movement.destinationWarehouseId === undefined
      ? undefined : normalizeId(movement.destinationWarehouseId, `movements[${index}].destinationWarehouseId`);
    const hasSource = Boolean(sourceWarehouseId);
    const hasDestination = Boolean(destinationWarehouseId);
    if (['inward', 'adjustment_increase'].includes(movementType)) {
      if (!hasDestination || hasSource) {
        throw new TypeError(`${movementType} requires only a destination warehouse`);
      }
    } else if (['outward', 'adjustment_decrease'].includes(movementType)) {
      if (!hasSource || hasDestination) {
        throw new TypeError(`${movementType} requires only a source warehouse`);
      }
    } else if (!hasSource || !hasDestination || sourceWarehouseId === destinationWarehouseId) {
      throw new TypeError('Transfer requires distinct source and destination warehouses');
    }
    if (index === 0) {
      sharedSource = sourceWarehouseId;
      sharedDestination = destinationWarehouseId;
      sharedProduct = productId;
      sharedActor = actorUserId;
      sharedUnit = unitOfMeasure;
    } else if (sourceWarehouseId !== sharedSource || destinationWarehouseId !== sharedDestination) {
      throw new TypeError('All movements in one operation must use the same warehouse references');
    } else if (productId !== sharedProduct || actorUserId !== sharedActor || unitOfMeasure !== sharedUnit) {
      throw new TypeError('All movements in one operation must use the same product, actor, and unit');
    }
    return {
      businessId: movementBusinessId,
      operationId,
      productId,
      unitOfMeasure,
      actorUserId,
      movementId,
      movementType,
      batchId,
      quantity,
      ...(sourceWarehouseId ? { sourceWarehouseId } : {}),
      ...(destinationWarehouseId ? { destinationWarehouseId } : {}),
      ...(reason ? { reason } : movement.reason !== undefined ? { reason: '' } : {}),
      ...(reference !== undefined ? { reference } : {}),
    };
  });

  if (summaryIds.size !== movementIds.length || movementIds.some((id) => !summaryIds.has(id))) {
    throw new TypeError('Movement summaries must correspond one-to-one with movement IDs');
  }
  if (result.totalQuantity === undefined
      || compareQuantities(totalQuantity, normalizeQuantity(result.totalQuantity)) !== 0) {
    throw new TypeError('Total quantity must equal the sum of movement quantities');
  }
  if (!Array.isArray(result.affectedBatches) || result.affectedBatches.length !== batchTotals.size) {
    throw new TypeError('Affected batches must match batches referenced by movements');
  }
  const affectedBatches = result.affectedBatches.map((batch, index) => {
    if (!batch || typeof batch !== 'object' || Array.isArray(batch)
        || Object.keys(batch).length !== 2
        || Object.keys(batch).some((key) => !['batchId', 'quantity'].includes(key))) {
      throw new TypeError(`affectedBatches[${index}] has an invalid shape`);
    }
    const batchId = normalizeId(batch.batchId, `affectedBatches[${index}].batchId`);
    const expectedQuantity = batchTotals.get(batchId);
    const quantity = normalizeQuantity(batch.quantity);
    if (!expectedQuantity) {
      throw new TypeError('Affected batches must match batches referenced by movements');
    }
    if (compareQuantities(quantity, expectedQuantity) !== 0) {
      throw new TypeError('Affected batches must match movement batch quantities');
    }
    batchTotals.delete(batchId);
    return { batchId, quantity };
  });
  if (batchTotals.size !== 0) throw new TypeError('Affected batches must match batches referenced by movements');

  const refs = result.warehouseRefs;
  if (!refs || typeof refs !== 'object' || Array.isArray(refs)
      || Object.keys(refs).some((key) => !['sourceWarehouseId', 'destinationWarehouseId'].includes(key))) {
    throw new TypeError('warehouseRefs has an invalid shape');
  }
  const source = refs.sourceWarehouseId === undefined
    ? undefined : normalizeId(refs.sourceWarehouseId, 'sourceWarehouseId');
  const destination = refs.destinationWarehouseId === undefined
    ? undefined : normalizeId(refs.destinationWarehouseId, 'destinationWarehouseId');
  if (source !== sharedSource || destination !== sharedDestination) {
    throw new TypeError('warehouseRefs must match movement warehouse references');
  }

  const validated = {
    operationType: result.operationType,
    movementIds,
    movements,
    totalQuantity,
    affectedBatches,
    warehouseRefs: {
      ...(sharedSource ? { sourceWarehouseId: sharedSource } : {}),
      ...(sharedDestination ? { destinationWarehouseId: sharedDestination } : {}),
    },
  };
  validated.operationId = parentOperationId;

  if (typeof result.completedAt !== 'string' || Number.isNaN(Date.parse(result.completedAt))) {
    throw new TypeError('completedAt must be a valid timestamp');
  }
  validated.completedAt = new Date(result.completedAt).toISOString();
  return validated;
}

module.exports = {
  canonicalizeStockOperationRequest,
  fingerprintStockOperationRequest,
  decideIdempotency,
  assertStockOperationTransition,
  validateCompletedOperationResult,
};
