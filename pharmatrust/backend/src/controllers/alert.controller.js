'use strict';

const { submitTx, evaluateTx } = require('../services/fabric.service');
const Alert = require('../models/alert.model');
const User = require('../models/user.model');
const emailService = require('../services/email.service');

exports.raiseAlert = async (req, res) => {
  try {
    const { batchNumber, alertType, description, severity } = req.body;
    const io = req.app.get('io');

    const result = await submitTx(
      req.user.fabricIdentity || 'admin',
      'raiseAlert', batchNumber, alertType, description, severity
    );

    // Save to MongoDB
    await Alert.create({
      alertId: result.alertId,
      batchNumber,
      alertType,
      severity,
      description,
      raisedBy: req.user.organization
    });

    // Get batch info for notification
    const batch = await evaluateTx('admin', 'getBatch', batchNumber);

    const alertPayload = {
      ...result,
      medicineName: batch.medicineName
    };

    // Real-time broadcast
    io.emit('problem-alert', alertPayload);

    // Email all users
    const allUsers = await User.find({}, 'email');
    const emails = allUsers.map(u => u.email);
    if (emails.length > 0) {
      await emailService.sendProblemAlert(emails, {
        batchNumber,
        medicineName: batch.medicineName,
        alertType,
        severity,
        description,
        raisedBy: req.user.organization
      });
    }

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.resolveAlert = async (req, res) => {
  try {
    const { batchNumber, alertId, resolution } = req.body;
    const result = await submitTx(
      req.user.fabricIdentity || 'admin',
      'resolveAlert', batchNumber, alertId, resolution
    );
    await Alert.findOneAndUpdate({ alertId }, { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: req.user.organization });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.getAllAlerts = async (req, res) => {
  try {
    const alerts = await Alert.find().sort({ createdAt: -1 });
    res.json(alerts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
