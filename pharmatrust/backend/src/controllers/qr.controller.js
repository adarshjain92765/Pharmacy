'use strict';

const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const { submitTx } = require('../services/fabric.service');

exports.generateQR = async (req, res) => {
  try {
    const { batchNumber } = req.body;

    // Generate unique one-time token
    const qrToken = uuidv4();

    // Register on blockchain
    await submitTx(req.user.fabricIdentity || 'admin', 'registerQR', batchNumber, qrToken);

    // Generate QR image (contains the token)
    const qrImageBase64 = await QRCode.toDataURL(JSON.stringify({
      token: qrToken,
      batchNumber,
      system: 'PharmaTrust',
      generated: new Date().toISOString()
    }));

    res.json({ qrToken, batchNumber, qrImage: qrImageBase64 });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.scanQR = async (req, res) => {
  try {
    const { qrToken, scannedLocation } = req.body;

    const result = await submitTx(
      req.user.fabricIdentity || 'admin',
      'scanQR', qrToken, scannedLocation || req.user.organization
    );

    res.json({
      valid: true,
      message: 'QR scanned successfully. This QR is now expired.',
      data: result
    });
  } catch (err) {
    // If already used — return specific message
    if (err.message.includes('already used')) {
      return res.status(400).json({
        valid: false,
        message: '⚠️ This QR code has already been scanned. Possible counterfeit medicine!',
        error: err.message
      });
    }
    res.status(400).json({ valid: false, error: err.message });
  }
};
