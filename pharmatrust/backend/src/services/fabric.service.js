'use strict';

const isFabricEnabled = process.env.FABRIC_ENABLED === 'true';

// ─── DEMO MODE (no Fabric network needed) ────────────────────────────────────
// In demo mode, data is stored in-memory so the app works without blockchain
const demoStore = {};

const demoSubmit = async (fnName, args) => {
  switch (fnName) {
    case 'registerMedicineBatch': {
      const [batchNumber, medicineName, composition, manufacturer,
        manufacturingDate, expiryDate, quantity] = args;
      const batch = {
        batchNumber, medicineName, composition, manufacturer,
        manufacturingDate, expiryDate,
        quantity: parseInt(quantity),
        currentOwner: 'ManufacturerMSP',
        currentLocation: 'MANUFACTURER',
        status: 'MANUFACTURED',
        transferHistory: [{ from: 'ORIGIN', to: 'MANUFACTURER', timestamp: new Date().toISOString() }],
        alerts: [],
        createdAt: new Date().toISOString()
      };
      demoStore[batchNumber] = batch;
      return batch;
    }
    case 'transferBatch': {
      const [batchNumber, toOrg, note] = args;
      const batch = demoStore[batchNumber];
      if (!batch) throw new Error(`Batch ${batchNumber} not found`);
      if (['EXPIRY_WARNING', 'EXPIRED', 'RECALLED'].includes(batch.status)) {
        throw new Error(`Transfer blocked: Batch is ${batch.status}`);
      }
      const locationMap = { CFAgentMSP: 'CF_AGENT', DistributorMSP: 'DISTRIBUTOR', MedicalStoreMSP: 'MEDICAL_STORE' };
      batch.transferHistory.push({ from: batch.currentOwner, to: toOrg, timestamp: new Date().toISOString(), note: note || '' });
      batch.currentOwner = toOrg;
      batch.currentLocation = locationMap[toOrg] || toOrg;
      batch.status = 'IN_TRANSIT';
      return batch;
    }
    case 'confirmReceipt': {
      const [batchNumber] = args;
      const batch = demoStore[batchNumber];
      if (!batch) throw new Error(`Batch ${batchNumber} not found`);
      batch.status = 'RECEIVED';
      return batch;
    }
    case 'raiseAlert': {
      const [batchNumber, alertType, description, severity] = args;
      const batch = demoStore[batchNumber];
      if (!batch) throw new Error(`Batch ${batchNumber} not found`);
      const alert = {
        alertId: `ALERT-${batchNumber}-${Date.now()}`,
        alertType, description, severity,
        raisedAt: new Date().toISOString(),
        status: 'OPEN', resolvedAt: null, resolvedBy: null
      };
      batch.alerts.push(alert);
      if (severity === 'CRITICAL' || alertType === 'RECALL') batch.status = 'RECALLED';
      return alert;
    }
    case 'resolveAlert': {
      const [batchNumber, alertId, resolution] = args;
      const batch = demoStore[batchNumber];
      const alert = batch?.alerts.find(a => a.alertId === alertId);
      if (!alert) throw new Error(`Alert ${alertId} not found`);
      alert.status = 'RESOLVED';
      alert.resolution = resolution;
      alert.resolvedAt = new Date().toISOString();
      return alert;
    }
    case 'registerQR': {
      const [batchNumber, qrToken] = args;
      demoStore[`QR-${qrToken}`] = { qrToken, batchNumber, isUsed: false, createdAt: new Date().toISOString() };
      return demoStore[`QR-${qrToken}`];
    }
    case 'scanQR': {
      const [qrToken, scannedLocation] = args;
      const qrData = demoStore[`QR-${qrToken}`];
      if (!qrData) throw new Error('Invalid QR code');
      if (qrData.isUsed) throw new Error('QR code already used — possible counterfeit detected');
      qrData.isUsed = true;
      qrData.scannedAt = new Date().toISOString();
      qrData.scannedLocation = scannedLocation;
      const batch = demoStore[qrData.batchNumber] || {};
      return { valid: true, qrData, batch };
    }
    case 'markExpiryWarning': {
      const [batchNumber] = args;
      const batch = demoStore[batchNumber];
      if (batch) batch.status = 'EXPIRY_WARNING';
      return batch || {};
    }
    default:
      throw new Error(`Unknown demo function: ${fnName}`);
  }
};

const demoEvaluate = async (fnName, args) => {
  switch (fnName) {
    case 'getBatch': {
      const [batchNumber] = args;
      const batch = demoStore[batchNumber];
      if (!batch) throw new Error(`Batch ${batchNumber} does not exist`);
      return batch;
    }
    case 'getBatchHistory': {
      const [batchNumber] = args;
      const batch = demoStore[batchNumber];
      if (!batch) throw new Error(`Batch ${batchNumber} does not exist`);
      return batch.transferHistory || [];
    }
    case 'getBatchesByOwner': {
      const [ownerMSP] = args;
      return Object.values(demoStore)
        .filter(b => b && b.currentOwner && b.currentOwner === ownerMSP);
    }
    case 'getBatchesExpiringWithin': {
      const [days] = args;
      const target = new Date();
      target.setDate(target.getDate() + parseInt(days));
      return Object.values(demoStore).filter(b => b && b.expiryDate && new Date(b.expiryDate) <= target && !['EXPIRED', 'RECALLED'].includes(b.status));
    }
    default:
      throw new Error(`Unknown demo function: ${fnName}`);
  }
};

// ─── REAL FABRIC MODE ─────────────────────────────────────────────────────────
let fabricGateway, fabricContract;

const getContract = async (identity) => {
  if (!isFabricEnabled) throw new Error('Fabric not enabled');
  const { Gateway, Wallets } = require('fabric-network');
  const fs = require('fs');
  const path = require('path');

  const connectionProfile = JSON.parse(
    fs.readFileSync(path.resolve(process.env.FABRIC_CONNECTION_PROFILE), 'utf8')
  );
  const wallet = await Wallets.newFileSystemWallet(process.env.FABRIC_WALLET_PATH);

  const gateway = new Gateway();
  await gateway.connect(connectionProfile, {
    wallet,
    identity: identity || 'admin',
    discovery: { enabled: true, asLocalhost: true }
  });

  const network = await gateway.getNetwork(process.env.FABRIC_CHANNEL);
  const contract = network.getContract(process.env.FABRIC_CHAINCODE);

  return { gateway, contract };
};

// ─── PUBLIC API ───────────────────────────────────────────────────────────────

const submitTx = async (identity, fnName, ...args) => {
  if (!isFabricEnabled) {
    return demoSubmit(fnName, args);
  }
  const { gateway, contract } = await getContract(identity);
  try {
    const result = await contract.submitTransaction(fnName, ...args);
    return JSON.parse(result.toString());
  } finally {
    gateway.disconnect();
  }
};

const evaluateTx = async (identity, fnName, ...args) => {
  if (!isFabricEnabled) {
    return demoEvaluate(fnName, args);
  }
  const { gateway, contract } = await getContract(identity);
  try {
    const result = await contract.evaluateTransaction(fnName, ...args);
    return JSON.parse(result.toString());
  } finally {
    gateway.disconnect();
  }
};

module.exports = { submitTx, evaluateTx };
