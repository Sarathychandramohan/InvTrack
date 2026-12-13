const mongoose = require('mongoose');

const businessSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  contactEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
  contactPhone: { type: String, trim: true, maxlength: 40 },
  status: { type: String, enum: ['active', 'suspended'], default: 'active', required: true },
}, { timestamps: true });

module.exports = mongoose.models.Business || mongoose.model('Business', businessSchema);
