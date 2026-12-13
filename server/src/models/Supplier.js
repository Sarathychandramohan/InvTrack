const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
  line1: { type: String, trim: true, maxlength: 160 },
  city: { type: String, trim: true, maxlength: 100 },
  region: { type: String, trim: true, maxlength: 100 },
  postalCode: { type: String, trim: true, maxlength: 24 },
  country: { type: String, trim: true, maxlength: 80 },
}, { _id: false });

const supplierSchema = new mongoose.Schema({
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
  },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  contactName: { type: String, trim: true, maxlength: 120 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 40 },
  address: { type: addressSchema, default: undefined },
  status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
}, { timestamps: true });

supplierSchema.index({ businessId: 1, status: 1, name: 1 });

module.exports = mongoose.models.Supplier || mongoose.model('Supplier', supplierSchema);
