const mongoose = require('mongoose');

const batchStatusEventSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  previousStatus: {
    type: String,
    enum: ['active', 'blocked', 'damaged', 'quarantined', 'recalled'],
    required: true,
  },
  newStatus: {
    type: String,
    enum: ['active', 'blocked', 'damaged', 'quarantined', 'recalled'],
    required: true,
  },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

batchStatusEventSchema.pre('validate', function rejectNoopStatusChange() {
  if (this.previousStatus === this.newStatus) {
    this.invalidate('newStatus', 'Batch status event must change the status');
  }
});

batchStatusEventSchema.index({ businessId: 1, batchId: 1, createdAt: -1 });
batchStatusEventSchema.index({ businessId: 1, actorUserId: 1, createdAt: -1 });

for (const method of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'findOneAndDelete',
  'deleteOne',
  'deleteMany',
  'replaceOne',
]) {
  batchStatusEventSchema.pre(method, function rejectStatusEventMutation() {
    throw new Error('BatchStatusEvent records are append-only');
  });
}

module.exports = mongoose.models.BatchStatusEvent
  || mongoose.model('BatchStatusEvent', batchStatusEventSchema);
