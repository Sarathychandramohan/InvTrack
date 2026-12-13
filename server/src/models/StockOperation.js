const mongoose = require('mongoose');

const stockOperationSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  idempotencyKey: { type: String, required: true, trim: true, maxlength: 128 },
  operationType: {
    type: String,
    enum: ['batch_opening', 'inward', 'outward', 'adjustment_increase', 'adjustment_decrease', 'transfer'],
    required: true,
  },
  requestFingerprint: {
    type: String,
    required: true,
    lowercase: true,
    match: /^[a-f\d]{64}$/,
  },
  status: { type: String, enum: ['processing', 'completed'], required: true },
  movementIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'StockMovement' }],
}, { timestamps: true });

stockOperationSchema.index({ businessId: 1, idempotencyKey: 1 }, { unique: true });
stockOperationSchema.index({ businessId: 1, status: 1, createdAt: 1 });

module.exports = mongoose.models.StockOperation
  || mongoose.model('StockOperation', stockOperationSchema);
