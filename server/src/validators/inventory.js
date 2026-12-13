const { z } = require('zod');
const { isValidPositiveQuantity } = require('../utils/inventoryQuantity');
const {
  DEFAULT_BUSINESS_TIME_ZONE,
  formatDateOnly,
  validateBatchDates,
} = require('../utils/inventoryDate');
const { objectIdSchema } = require('./catalog');

const quantitySchema = z.string().refine(isValidPositiveQuantity, {
  message: 'Quantity must be a positive decimal string with at most 3 fractional digits',
});

function createBatchCreateSchema({
  timeZone = DEFAULT_BUSINESS_TIME_ZONE,
  now = () => new Date(),
} = {}) {
  return z.object({
    productId: objectIdSchema,
    batchNumber: z.string().trim().min(1).max(80),
    manufacturingDate: z.string().optional(),
    receivedDate: z.string().optional(),
    expiryDate: z.string(),
    initialReceivedQuantity: quantitySchema,
    unitOfMeasure: z.string().trim().min(1).max(32),
  }).strict().transform((value, context) => {
    try {
      const dates = validateBatchDates(value, {
        timeZone,
        now: typeof now === 'function' ? now() : now,
      });
      return {
        ...value,
        manufacturingDate: dates.manufacturingDate
          ? formatDateOnly(dates.manufacturingDate)
          : undefined,
        receivedDate: formatDateOnly(dates.receivedDate),
        expiryDate: formatDateOnly(dates.expiryDate),
      };
    } catch (error) {
      context.addIssue({
        code: 'custom',
        path: [error.field || 'expiryDate'],
        message: error.message,
      });
      return z.NEVER;
    }
  });
}

const batchCreateSchema = createBatchCreateSchema();

const allocationRequestSchema = z.object({
  productId: objectIdSchema,
  warehouseId: objectIdSchema,
  requiredQuantity: quantitySchema,
}).strict();

const batchStatusSchema = z.object({
  status: z.enum(['active', 'blocked', 'damaged', 'quarantined', 'recalled']),
  reason: z.string().trim().min(1).max(500),
}).strict();

module.exports = {
  quantitySchema,
  createBatchCreateSchema,
  batchCreateSchema,
  allocationRequestSchema,
  batchStatusSchema,
};
