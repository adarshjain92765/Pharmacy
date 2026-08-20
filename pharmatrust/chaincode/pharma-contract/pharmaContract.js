'use strict';

const { Contract } = require('fabric-contract-api');

class PharmaContract extends Contract {

  // Helper to get deterministic timestamp from Fabric tx
  _getTxTimestamp(ctx) {
    const ts = ctx.stub.getTxTimestamp();
    return new Date(ts.seconds.low * 1000).toISOString();
  }

  // ===================== MEDICINE BATCH =====================

  /**
   * Register a new medicine batch on the blockchain
   * Called by: Manufacturer
   */
  async registerMedicineBatch(ctx, batchNumber, medicineName, composition, manufacturer,
    manufacturingDate, expiryDate, quantity) {

    const mspId = ctx.clientIdentity.getMSPID();
    if (mspId !== 'ManufacturerMSP') {
      throw new Error('Only Manufacturer can register medicine batches');
    }

    const exists = await this._assetExists(ctx, batchNumber);
    if (exists) {
      throw new Error(`Batch ${batchNumber} already exists`);
    }

    const batch = {
      docType: 'medicineBatch',
      batchNumber,
      medicineName,
      composition,
      manufacturer,
      manufacturingDate,
      expiryDate,
      quantity: parseInt(quantity),
      currentOwner: mspId,
      currentLocation: 'MANUFACTURER',
      status: 'MANUFACTURED',
      qrUsed: false,
      transferHistory: [
        {
          from: 'ORIGIN',
          to: 'MANUFACTURER',
          timestamp: this._getTxTimestamp(ctx),
          actor: mspId
        }
      ],
      alerts: [],
      createdAt: this._getTxTimestamp(ctx)
    };

    await ctx.stub.putState(batchNumber, Buffer.from(JSON.stringify(batch)));

    // Emit event for new batch
    ctx.stub.setEvent('BatchRegistered', Buffer.from(JSON.stringify({ batchNumber, medicineName })));

    return JSON.stringify(batch);
  }

  /**
   * Transfer batch to next party in supply chain
   * Manufacturer -> CFAgent -> Distributor -> MedicalStore
   */
  async transferBatch(ctx, batchNumber, toOrg, transferNote) {
    const mspId = ctx.clientIdentity.getMSPID();
    const batch = await this._getAsset(ctx, batchNumber);

    // Validate transfer chain
    const validTransfers = {
      ManufacturerMSP: 'CFAgentMSP',
      CFAgentMSP: 'DistributorMSP',
      DistributorMSP: 'MedicalStoreMSP'
    };

    if (validTransfers[mspId] !== toOrg) {
      throw new Error(`Invalid transfer: ${mspId} cannot transfer to ${toOrg}`);
    }

    if (batch.currentOwner !== mspId) {
      throw new Error(`Batch is not owned by ${mspId}`);
    }

    if (batch.status === 'EXPIRY_WARNING' || batch.status === 'EXPIRED') {
      throw new Error(`Transfer blocked: Batch ${batchNumber} is ${batch.status}. Sale/transfer not allowed.`);
    }

    if (batch.status === 'RECALLED') {
      throw new Error(`Transfer blocked: Batch ${batchNumber} has been RECALLED.`);
    }

    const locationMap = {
      CFAgentMSP: 'CF_AGENT',
      DistributorMSP: 'DISTRIBUTOR',
      MedicalStoreMSP: 'MEDICAL_STORE'
    };

    batch.transferHistory.push({
      from: mspId,
      to: toOrg,
      timestamp: this._getTxTimestamp(ctx),
      note: transferNote || '',
      actor: mspId
    });

    batch.currentOwner = toOrg;
    batch.currentLocation = locationMap[toOrg];
    batch.status = 'IN_TRANSIT';

    await ctx.stub.putState(batchNumber, Buffer.from(JSON.stringify(batch)));

    ctx.stub.setEvent('BatchTransferred', Buffer.from(JSON.stringify({
      batchNumber,
      from: mspId,
      to: toOrg,
      timestamp: this._getTxTimestamp(ctx)
    })));

    return JSON.stringify(batch);
  }

  /**
   * Confirm receipt of batch
   */
  async confirmReceipt(ctx, batchNumber) {
    const mspId = ctx.clientIdentity.getMSPID();
    const batch = await this._getAsset(ctx, batchNumber);

    if (batch.currentOwner !== mspId) {
      throw new Error(`Batch is not addressed to ${mspId}`);
    }

    batch.status = 'RECEIVED';
    batch.transferHistory[batch.transferHistory.length - 1].confirmedAt = this._getTxTimestamp(ctx);

    await ctx.stub.putState(batchNumber, Buffer.from(JSON.stringify(batch)));
    return JSON.stringify(batch);
  }

  // ===================== ALERTS =====================

  /**
   * Raise a problem alert — any participant can raise
   */
  async raiseAlert(ctx, batchNumber, alertType, description, severity) {
    const mspId = ctx.clientIdentity.getMSPID();
    const batch = await this._getAsset(ctx, batchNumber);

    const alert = {
      alertId: `ALERT-${batchNumber}-${ctx.stub.getTxTimestamp().seconds.low}`,
      alertType,        // QUALITY, EXPIRY, TAMPERING, RECALL, OTHER
      description,
      severity,         // LOW, MEDIUM, HIGH, CRITICAL
      raisedBy: mspId,
      raisedAt: this._getTxTimestamp(ctx),
      status: 'OPEN',
      resolvedAt: null,
      resolvedBy: null
    };

    batch.alerts.push(alert);

    // If critical — mark batch status
    if (severity === 'CRITICAL' || alertType === 'RECALL') {
      batch.status = 'RECALLED';
    }

    await ctx.stub.putState(batchNumber, Buffer.from(JSON.stringify(batch)));

    // Emit alert event — all network participants will receive this
    ctx.stub.setEvent('AlertRaised', Buffer.from(JSON.stringify({
      alertId: alert.alertId,
      batchNumber,
      medicineName: batch.medicineName,
      alertType,
      severity,
      description,
      raisedBy: mspId,
      timestamp: alert.raisedAt
    })));

    return JSON.stringify(alert);
  }

  /**
   * Resolve an alert
   */
  async resolveAlert(ctx, batchNumber, alertId, resolution) {
    const mspId = ctx.clientIdentity.getMSPID();
    const batch = await this._getAsset(ctx, batchNumber);

    const alert = batch.alerts.find(a => a.alertId === alertId);
    if (!alert) throw new Error(`Alert ${alertId} not found`);

    alert.status = 'RESOLVED';
    alert.resolution = resolution;
    alert.resolvedBy = mspId;
    alert.resolvedAt = this._getTxTimestamp(ctx);

    await ctx.stub.putState(batchNumber, Buffer.from(JSON.stringify(batch)));
    return JSON.stringify(alert);
  }

  // ===================== QR CODE =====================

  /**
   * Register a QR code for a batch (one-time use)
   */
  async registerQR(ctx, batchNumber, qrToken) {
    const mspId = ctx.clientIdentity.getMSPID();
    if (mspId !== 'ManufacturerMSP') {
      throw new Error('Only Manufacturer can register QR codes');
    }

    const qrKey = `QR-${qrToken}`;
    const existingQR = await ctx.stub.getState(qrKey);
    if (existingQR && existingQR.length > 0) {
      throw new Error('QR token already registered');
    }

    const qrData = {
      docType: 'qrCode',
      qrToken,
      batchNumber,
      isUsed: false,
      createdAt: this._getTxTimestamp(ctx),
      scannedAt: null,
      scannedBy: null,
      scannedLocation: null
    };

    await ctx.stub.putState(qrKey, Buffer.from(JSON.stringify(qrData)));
    return JSON.stringify(qrData);
  }

  /**
   * Scan QR code — marks as used immediately (one-time only)
   */
  async scanQR(ctx, qrToken, scannedLocation) {
    const mspId = ctx.clientIdentity.getMSPID();
    const qrKey = `QR-${qrToken}`;

    const qrBytes = await ctx.stub.getState(qrKey);
    if (!qrBytes || qrBytes.length === 0) {
      throw new Error('Invalid QR code');
    }

    const qrData = JSON.parse(qrBytes.toString());

    if (qrData.isUsed) {
      throw new Error('QR code already used — possible counterfeit detected');
    }

    // Mark as used immediately
    qrData.isUsed = true;
    qrData.scannedAt = this._getTxTimestamp(ctx);
    qrData.scannedBy = mspId;
    qrData.scannedLocation = scannedLocation;

    await ctx.stub.putState(qrKey, Buffer.from(JSON.stringify(qrData)));

    // Get batch info
    const batch = await this._getAsset(ctx, qrData.batchNumber);

    ctx.stub.setEvent('QRScanned', Buffer.from(JSON.stringify({
      qrToken,
      batchNumber: qrData.batchNumber,
      scannedBy: mspId,
      scannedAt: qrData.scannedAt
    })));

    return JSON.stringify({
      valid: true,
      qrData,
      batch
    });
  }

  // ===================== EXPIRY =====================

  /**
   * Mark batch as expiry warning — called by backend cron job
   * Blocks further sale/transfer
   */
  async markExpiryWarning(ctx, batchNumber) {
    const batch = await this._getAsset(ctx, batchNumber);

    if (batch.status === 'RECALLED' || batch.status === 'EXPIRED') {
      return JSON.stringify(batch);
    }

    batch.status = 'EXPIRY_WARNING';
    batch.expiryWarningAt = this._getTxTimestamp(ctx);

    await ctx.stub.putState(batchNumber, Buffer.from(JSON.stringify(batch)));

    // Emit event — all participants will receive
    ctx.stub.setEvent('ExpiryWarning', Buffer.from(JSON.stringify({
      batchNumber,
      medicineName: batch.medicineName,
      expiryDate: batch.expiryDate,
      currentOwner: batch.currentOwner,
      currentLocation: batch.currentLocation,
      timestamp: batch.expiryWarningAt
    })));

    return JSON.stringify(batch);
  }

  /**
   * Mark batch as fully expired
   */
  async markExpired(ctx, batchNumber) {
    const batch = await this._getAsset(ctx, batchNumber);
    batch.status = 'EXPIRED';
    batch.expiredAt = this._getTxTimestamp(ctx);
    await ctx.stub.putState(batchNumber, Buffer.from(JSON.stringify(batch)));

    ctx.stub.setEvent('BatchExpired', Buffer.from(JSON.stringify({
      batchNumber,
      medicineName: batch.medicineName,
      expiryDate: batch.expiryDate,
      currentOwner: batch.currentOwner
    })));

    return JSON.stringify(batch);
  }

  /**
   * Get all batches expiring within given days
   */
  async getBatchesExpiringWithin(ctx, days) {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + parseInt(days));

    const query = {
      selector: {
        docType: 'medicineBatch',
        status: { $nin: ['EXPIRED', 'RECALLED'] }
      }
    };

    const allBatches = JSON.parse(await this._queryWithSelector(ctx, query));
    const expiring = allBatches.filter(b => new Date(b.expiryDate) <= targetDate);
    return JSON.stringify(expiring);
  }

  // ===================== QUERIES =====================

  /**
   * Get batch by batch number
   */
  async getBatch(ctx, batchNumber) {
    return JSON.stringify(await this._getAsset(ctx, batchNumber));
  }

  /**
   * Get full transfer history of a batch
   */
  async getBatchHistory(ctx, batchNumber) {
    const iterator = await ctx.stub.getHistoryForKey(batchNumber);
    const history = [];

    let result = await iterator.next();
    while (!result.done) {
      const ts = result.value.timestamp;
      const tsIso = ts ? new Date((ts.seconds.low || ts.seconds) * 1000).toISOString() : null;
      const record = {
        txId: result.value.txId,
        timestamp: tsIso,
        isDelete: result.value.isDelete,
        value: result.value.value.toString('utf8')
      };
      history.push(record);
      result = await iterator.next();
    }
    await iterator.close();
    return JSON.stringify(history);
  }

  /**
   * Get all active alerts across all batches
   */
  async getAllAlerts(ctx) {
    const query = {
      selector: {
        docType: 'medicineBatch',
        alerts: { $elemMatch: { status: 'OPEN' } }
      }
    };
    return await this._queryWithSelector(ctx, query);
  }

  /**
   * Get all batches by current owner
   */
  async getBatchesByOwner(ctx, ownerMSP) {
    const query = {
      selector: {
        docType: 'medicineBatch',
        currentOwner: ownerMSP
      }
    };
    return await this._queryWithSelector(ctx, query);
  }

  // ===================== HELPERS =====================

  async _getAsset(ctx, key) {
    const bytes = await ctx.stub.getState(key);
    if (!bytes || bytes.length === 0) {
      throw new Error(`Asset ${key} does not exist`);
    }
    return JSON.parse(bytes.toString());
  }

  async _assetExists(ctx, key) {
    const bytes = await ctx.stub.getState(key);
    return bytes && bytes.length > 0;
  }

  async _queryWithSelector(ctx, query) {
    const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
    const results = [];
    let result = await iterator.next();
    while (!result.done) {
      results.push(JSON.parse(result.value.value.toString('utf8')));
      result = await iterator.next();
    }
    await iterator.close();
    return JSON.stringify(results);
  }
}

module.exports = { PharmaContract };
