'use strict';

const emailService = require('./email.service');
const User = require('../models/user.model');
const { submitTx, evaluateTx } = require('./fabric.service');

/**
 * Checks all batches — sends alert 30 days before expiry
 * Works in both Fabric and demo mode
 */
const runExpiryCheck = async (io) => {
  console.log('[ExpiryChecker] Running expiry check...', new Date().toISOString());

  try {
    const expiringBatches = await evaluateTx('admin', 'getBatchesExpiringWithin', '30');
    const list = Array.isArray(expiringBatches) ? expiringBatches : [];

    if (list.length === 0) {
      console.log('[ExpiryChecker] No batches expiring soon.');
      return;
    }

    console.log(`[ExpiryChecker] Found ${list.length} expiring batch(es)`);

    for (const batch of list) {
      await submitTx('admin', 'markExpiryWarning', batch.batchNumber);

      const daysLeft = Math.ceil(
        (new Date(batch.expiryDate) - new Date()) / (1000 * 60 * 60 * 24)
      );

      const alertPayload = {
        type: 'EXPIRY_WARNING',
        batchNumber: batch.batchNumber,
        medicineName: batch.medicineName,
        expiryDate: batch.expiryDate,
        daysLeft,
        currentOwner: batch.currentOwner,
        currentLocation: batch.currentLocation,
        message: `URGENT: "${batch.medicineName}" (${batch.batchNumber}) expires in ${daysLeft} days. STOP SALE IMMEDIATELY.`
      };

      if (io) io.emit('expiry-warning', alertPayload);

      const allUsers = await User.find({}, 'email');
      const emails = allUsers.map(u => u.email).filter(Boolean);
      if (emails.length > 0) {
        await emailService.sendExpiryAlert(emails, alertPayload);
      }

      console.log(`[ExpiryChecker] Alert sent for batch: ${batch.batchNumber}`);
    }
  } catch (err) {
    console.error('[ExpiryChecker] Error:', err.message);
  }
};

module.exports = { runExpiryCheck };
