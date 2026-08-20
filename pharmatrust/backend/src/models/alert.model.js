'use strict';

const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  alertId: { type: String, required: true, unique: true },
  batchNumber: { type: String, required: true },
  medicineName: { type: String },
  alertType: {
    type: String,
    enum: ['QUALITY', 'EXPIRY', 'EXPIRY_WARNING', 'TAMPERING', 'RECALL', 'OTHER'],
    required: true
  },
  severity: {
    type: String,
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    default: 'MEDIUM'
  },
  description: { type: String, required: true },
  raisedBy: { type: String },
  status: { type: String, enum: ['OPEN', 'RESOLVED'], default: 'OPEN' },
  resolvedAt: { type: Date },
  resolvedBy: { type: String },
  txId: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('Alert', alertSchema);
