'use strict';

const nodemailer = require('nodemailer');

// Lazy-initialize transporter so missing SMTP config doesn't crash on startup
let transporter;
const getTransporter = () => {
  if (!transporter) {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
      console.warn('[Email Service] SMTP not configured - email alerts disabled');
      return null;
    }
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
  return transporter;
};

/**
 * Send expiry warning email to all network participants
 */
const sendExpiryAlert = async (emails, alertData) => {
  const trans = getTransporter();
  if (!trans) {
    console.log('[Email] SMTP not configured, skipping email for expiry alert');
    return;
  }

  const { batchNumber, medicineName, expiryDate, daysLeft, currentLocation } = alertData;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;border:2px solid #e74c3c;border-radius:8px;overflow:hidden;">
      <div style="background:#e74c3c;padding:20px;text-align:center;">
        <h1 style="color:#fff;margin:0;">⚠️ EXPIRY WARNING</h1>
        <p style="color:#fff;margin:5px 0;">PharmaTrust Blockchain Alert</p>
      </div>
      <div style="padding:30px;">
        <h2 style="color:#e74c3c;">STOP SALE — Medicine Expiring Soon</h2>
        <table style="width:100%;border-collapse:collapse;">
          <tr style="background:#fdf2f2;">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Medicine Name</td>
            <td style="padding:10px;border:1px solid #ddd;">${medicineName}</td>
          </tr>
          <tr>
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Batch Number</td>
            <td style="padding:10px;border:1px solid #ddd;">${batchNumber}</td>
          </tr>
          <tr style="background:#fdf2f2;">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Expiry Date</td>
            <td style="padding:10px;border:1px solid #ddd;color:#e74c3c;font-weight:bold;">${expiryDate}</td>
          </tr>
          <tr>
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Days Remaining</td>
            <td style="padding:10px;border:1px solid #ddd;color:#e74c3c;font-weight:bold;">${daysLeft} days</td>
          </tr>
          <tr style="background:#fdf2f2;">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Current Location</td>
            <td style="padding:10px;border:1px solid #ddd;">${currentLocation}</td>
          </tr>
        </table>
        <div style="margin-top:20px;padding:15px;background:#fdf2f2;border-left:4px solid #e74c3c;border-radius:4px;">
          <strong>Action Required:</strong> Immediately stop sale and transfer of this batch. 
          This record has been updated on the PharmaTrust blockchain.
        </div>
        <p style="color:#999;font-size:12px;margin-top:20px;">
          This is an automated alert from PharmaTrust Blockchain Network. Do not reply to this email.
        </p>
      </div>
    </div>
  `;

  await trans.sendMail({
    from: `"PharmaTrust Alerts" <${process.env.ALERT_FROM_EMAIL}>`,
    to: emails.join(','),
    subject: `⚠️ EXPIRY WARNING: ${medicineName} (${batchNumber}) — ${daysLeft} days left`,
    html
  });
};

/**
 * Send problem/alert email
 */
const sendProblemAlert = async (emails, alertData) => {
  const trans = getTransporter();
  if (!trans) {
    console.log('[Email] SMTP not configured, skipping email for problem alert');
    return;
  }

  const { batchNumber, medicineName, alertType, severity, description, raisedBy } = alertData;

  const severityColor = {
    LOW: '#f39c12',
    MEDIUM: '#e67e22',
    HIGH: '#e74c3c',
    CRITICAL: '#8e0000'
  }[severity] || '#e74c3c';

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;border:2px solid ${severityColor};border-radius:8px;overflow:hidden;">
      <div style="background:${severityColor};padding:20px;text-align:center;">
        <h1 style="color:#fff;margin:0;">🚨 PROBLEM ALERT — ${severity}</h1>
        <p style="color:#fff;margin:5px 0;">PharmaTrust Blockchain Network</p>
      </div>
      <div style="padding:30px;">
        <table style="width:100%;border-collapse:collapse;">
          <tr style="background:#fdf2f2;">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Medicine</td>
            <td style="padding:10px;border:1px solid #ddd;">${medicineName}</td>
          </tr>
          <tr>
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Batch Number</td>
            <td style="padding:10px;border:1px solid #ddd;">${batchNumber}</td>
          </tr>
          <tr style="background:#fdf2f2;">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Alert Type</td>
            <td style="padding:10px;border:1px solid #ddd;">${alertType}</td>
          </tr>
          <tr>
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Description</td>
            <td style="padding:10px;border:1px solid #ddd;">${description}</td>
          </tr>
          <tr style="background:#fdf2f2;">
            <td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Raised By</td>
            <td style="padding:10px;border:1px solid #ddd;">${raisedBy}</td>
          </tr>
        </table>
        <p style="color:#999;font-size:12px;margin-top:20px;">
          This alert is recorded on the PharmaTrust blockchain and cannot be altered.
        </p>
      </div>
    </div>
  `;

  await trans.sendMail({
    from: `"PharmaTrust Alerts" <${process.env.ALERT_FROM_EMAIL}>`,
    to: emails.join(','),
    subject: `🚨 [${severity}] Problem Alert: ${medicineName} (${batchNumber}) — ${alertType}`,
    html
  });
};

module.exports = { sendExpiryAlert, sendProblemAlert };
