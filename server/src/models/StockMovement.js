const mongoose = require('mongoose');
const { isDecimal128Positive } = require('../utils/inventoryQuantity');

const stockMovementSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  operationId: { type: mongoose.Schema.Types.ObjectId, ref: 'StockOperation', required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  movementType: {
    type: String,
    enum: ['inward', 'outward', 'adjustment_increase', 'adjustment_decrease', 'transfer'],
    required: true,
  },
  quantity: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    validate: {
      validator: isDecimal128Positive,
      message: 'Movement quantity must be a positive Decimal128 value',
    },
  },
  unitOfMeasure: { type: String, required: true, trim: true, maxlength: 32 },
  sourceWarehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  destinationWarehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  reason: { type: String, trim: true, maxlength: 500 },
  reference: { type: String, trim: true, maxlength: 120 },
  actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

stockMovementSchema.pre('validate', function validateWarehouses() {
  const hasSource = Boolean(this.sourceWarehouseId);
  const hasDestination = Boolean(this.destinationWarehouseId);
  if (this.movementType === 'inward' || this.movementType === 'adjustment_increase') {
    if (!hasDestination || hasSource) {
      this.invalidate('destinationWarehouseId', 'This movement requires only a destination warehouse');
    }
  } else if (this.movementType === 'outward' || this.movementType === 'adjustment_decrease') {
    if (!hasSource || hasDestination) {
      this.invalidate('sourceWarehouseId', 'This movement requires only a source warehouse');
    }
  } else if (
    this.movementType === 'transfer'
    && (!hasSource || !hasDestination || String(this.sourceWarehouseId) === String(this.destinationWarehouseId))
  ) {
    this.invalidate('destinationWarehouseId', 'Transfer requires distinct source and destination warehouses');
  }
  if (
    (this.movementType === 'adjustment_increase' || this.movementType === 'adjustment_decrease')
    && (typeof this.reason !== 'string' || this.reason.trim().length === 0)
  ) {
    this.invalidate('reason', 'A non-empty reason is required for stock adjustments');
  }
});

stockMovementSchema.index({ businessId: 1, createdAt: -1 });
stockMovementSchema.index({ businessId: 1, sourceWarehouseId: 1, createdAt: -1 });
stockMovementSchema.index({ businessId: 1, productId: 1, batchId: 1, createdAt: -1 });

for (const method of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'findOneAndDelete',
  'deleteOne',
  'deleteMany',
  'replaceOne',
]) {
  stockMovementSchema.pre(method, function rejectLedgerMutation() {
    throw new Error('StockMovement records are append-only');
  });
}

module.exports = mongoose.models.StockMovement
  || mongoose.model('StockMovement', stockMovementSchema);
