const mongoose = require('mongoose');
const { isDecimal128Positive } = require('../utils/inventoryQuantity');
const { formatDateOnly, isUtcDateOnly } = require('../utils/inventoryDate');

const batchSchema = new mongoose.Schema({
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
  },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  batchNumber: { type: String, required: true, trim: true, maxlength: 80 },
  normalizedBatchNumber: { type: String, required: true, select: false },
  manufacturingDate: {
    type: Date,
    validate: {
      validator(value) {
        return value === undefined || value === null
          || isUtcDateOnly(value);
      },
      message: 'Manufacturing date must be a valid date-only value',
    },
  },
  expiryDate: { type: Date, required: true, validate: isUtcDateOnly },
  receivedDate: { type: Date, required: true, validate: isUtcDateOnly },
  initialReceivedQuantity: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
    validate: {
      validator: isDecimal128Positive,
      message: 'Initial received quantity must be a positive Decimal128 value',
    },
  },
  unitOfMeasure: { type: String, required: true, trim: true, maxlength: 32 },
  status: {
    type: String,
    enum: ['active', 'blocked', 'damaged', 'quarantined', 'recalled'],
    default: 'active',
    required: true,
  },
}, { timestamps: true });

batchSchema.pre('validate', function normalizeBatchNumber() {
  if (this.batchNumber) this.normalizedBatchNumber = this.batchNumber.trim().toUpperCase();
  const manufacturingDate = this.manufacturingDate && formatDateOnly(this.manufacturingDate);
  const receivedDate = this.receivedDate && formatDateOnly(this.receivedDate);
  const expiryDate = this.expiryDate && formatDateOnly(this.expiryDate);
  if (manufacturingDate && receivedDate && manufacturingDate > receivedDate) {
    this.invalidate('manufacturingDate', 'Manufacturing date cannot be after received date');
  }
  if (expiryDate && receivedDate && expiryDate <= receivedDate) {
    this.invalidate('expiryDate', 'Expiry date must be after received date');
  }
});

batchSchema.index(
  { businessId: 1, productId: 1, normalizedBatchNumber: 1 },
  { unique: true },
);
batchSchema.index({ businessId: 1, productId: 1, status: 1, expiryDate: 1, receivedDate: 1 });
batchSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.normalizedBatchNumber;
    delete ret.__v;
    if (ret.initialReceivedQuantity) ret.initialReceivedQuantity = ret.initialReceivedQuantity.toString();
    if (ret.manufacturingDate) ret.manufacturingDate = formatDateOnly(ret.manufacturingDate);
    if (ret.receivedDate) ret.receivedDate = formatDateOnly(ret.receivedDate);
    if (ret.expiryDate) ret.expiryDate = formatDateOnly(ret.expiryDate);
    return ret;
  },
});

module.exports = mongoose.models.Batch || mongoose.model('Batch', batchSchema);
