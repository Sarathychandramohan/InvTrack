const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
  },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  normalizedName: { type: String, required: true, select: false },
  description: { type: String, trim: true, maxlength: 500 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
}, { timestamps: true });

categorySchema.pre('validate', function normalizeCategoryName() {
  if (this.name) this.normalizedName = this.name.trim().toLowerCase();
});

categorySchema.index({ businessId: 1, normalizedName: 1 }, { unique: true });
categorySchema.index({ businessId: 1, status: 1, name: 1 });
categorySchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.normalizedName;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.models.Category || mongoose.model('Category', categorySchema);
