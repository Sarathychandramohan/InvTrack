const mongoose = require('mongoose');
const { isDecimal128NonNegative } = require('../utils/inventoryQuantity');

const inventoryBalanceSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  onHand: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    default: () => mongoose.Types.Decimal128.fromString('0'),
    validate: {
      validator: isDecimal128NonNegative,
      message: 'On-hand quantity must be a non-negative Decimal128 value',
    },
  },
  unitOfMeasure: { type: String, required: true, trim: true, maxlength: 32 },
}, { timestamps: true });

inventoryBalanceSchema.index(
  { businessId: 1, warehouseId: 1, productId: 1, batchId: 1 },
  { unique: true },
);
inventoryBalanceSchema.index({ businessId: 1, warehouseId: 1, productId: 1 });
inventoryBalanceSchema.index({ businessId: 1, warehouseId: 1, batchId: 1 });
inventoryBalanceSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    if (ret.onHand) ret.onHand = ret.onHand.toString();
    return ret;
  },
});

module.exports = mongoose.models.InventoryBalance
  || mongoose.model('InventoryBalance', inventoryBalanceSchema);
