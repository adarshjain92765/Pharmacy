'use strict';

const { submitTx, evaluateTx } = require('../services/fabric.service');

exports.registerBatch = async (req, res) => {
  try {
    const { batchNumber, medicineName, composition, manufacturingDate, expiryDate, quantity } = req.body;
    const result = await submitTx(
      req.user.fabricIdentity || 'admin',
      'registerMedicineBatch',
      batchNumber, medicineName, composition,
      req.user.name, manufacturingDate, expiryDate, String(quantity)
    );
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.transferBatch = async (req, res) => {
  try {
    const { batchNumber, toOrg, transferNote } = req.body;
    const result = await submitTx(
      req.user.fabricIdentity || 'admin',
      'transferBatch', batchNumber, toOrg, transferNote || ''
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.confirmReceipt = async (req, res) => {
  try {
    const result = await submitTx(
      req.user.fabricIdentity || 'admin',
      'confirmReceipt', req.params.batchNumber
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.getBatch = async (req, res) => {
  try {
    const result = await evaluateTx('admin', 'getBatch', req.params.batchNumber);
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
};

exports.getBatchHistory = async (req, res) => {
  try {
    const result = await evaluateTx('admin', 'getBatchHistory', req.params.batchNumber);
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
};

exports.getMyBatches = async (req, res) => {
  try {
    const result = await evaluateTx('admin', 'getBatchesByOwner', req.user.organization);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
