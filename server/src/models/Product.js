const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
  },
  sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 64 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 500 },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: undefined },
  unitOfMeasure: { type: String, required: true, trim: true, maxlength: 32 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
}, { timestamps: true });

productSchema.index({ businessId: 1, sku: 1 }, { unique: true });
productSchema.index({ businessId: 1, categoryId: 1, status: 1 });
productSchema.index({ businessId: 1, status: 1, name: 1 });

module.exports = mongoose.models.Product || mongoose.model('Product', productSchema);
