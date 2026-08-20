# PharmaTrust — User Guide

Complete guide to using PharmaTrust Blockchain Medicine Supply Chain.

---

## Quick Start (1 Minute)

1. **Open `pharmatrust/index.html`** in any modern browser (Chrome, Firefox, Edge)
2. **Register** → Create 4 users (one for each organization)
3. **Login** → Start using

**No installation required. No Node.js/Python needed. Pure HTML+JavaScript.**

---

## Features Overview

### ✅ Complete Supply Chain Tracking
- **4 Stages:** Manufacturer → C&F Agent → Distributor → Medical Store
- **Each transfer** recorded on blockchain with:
  - Transaction ID
  - Block Hash
  - Block Number
  - Timestamp
  - Actor details
  - Gas used
  - Location
  - Status

### ✅ Medicine Batch Management
- Register batches (Manufacturer only)
- View batch details
- Track current location
- Monitor expiry dates
- Check composition

### ✅ AI Composition Analysis
- Instant local analysis (no API key needed)
- Detects dangerous ingredients
- Safety rating: SAFE / WARNING / UNSAFE
- Ingredient identification

### ✅ Problem Reporting (NEW)
**Any participant at any stage can raise problems:**
- Quality issues
- Tampering detection
- Expiry concerns
- Packaging problems
- Recall alerts
- Other issues

**Severity Levels:** LOW | MEDIUM | HIGH | CRITICAL

**Critical/Recall alerts automatically block batch across all stages**

### ✅ Blockchain Information
Every action creates a blockchain record with:
- **Transaction ID** — Unique TX hash
- **Block Hash** — Block identifier
- **Block Number** — Sequential block count
- **Timestamp** — ISO 8601 format
- **Actor** — User who performed action
- **Gas Used** — Simulated gas cost
- **Status** — SUCCESS / ALERT_RAISED / etc.
- **Location** — Physical location

### ✅ One-Time QR Codes
- Generate QR (Manufacturer)
- Scan to verify authenticity
- **Expires after first scan** — counterfeit detection
- Shows: Medicine name, batch, expiry, status

### ✅ Expiry Warning System
- Auto-check on dashboard load
- 30-day advance warning
- **Automatically blocks sale/transfer**
- Dashboard banner shows expiring batches

### ✅ Transfer Flow
1. Manufacturer registers batch → Transfer to C&F
2. C&F confirms receipt → Transfer to Distributor  
3. Distributor confirms receipt → Transfer to Medical Store
4. Medical Store confirms receipt → End of chain

**Each stage can raise problems independently.**

---

## User Roles & Permissions

### 1. Manufacturer (Medicine Company)
**Can:**
- ✅ Register new medicine batches
- ✅ Generate QR codes
- ✅ Transfer to C&F Agent
- ✅ Raise problems on any batch
- ✅ View blockchain history

**Cannot:**
- ❌ Transfer directly to Distributor/Store

### 2. C&F Agent (Carrying & Forwarding)
**Can:**
- ✅ Confirm receipt from Manufacturer
- ✅ Transfer to Distributor
- ✅ Raise problems on received batches
- ✅ Scan QR codes
- ✅ View blockchain history

**Cannot:**
- ❌ Register new batches
- ❌ Generate QR codes

### 3. Distributor / Wholesaler
**Can:**
- ✅ Confirm receipt from C&F
- ✅ Transfer to Medical Store
- ✅ Raise problems on received batches
- ✅ Scan QR codes
- ✅ View blockchain history

**Cannot:**
- ❌ Register batches
- ❌ Skip C&F stage

### 4. Medical Store (Retailer)
**Can:**
- ✅ Confirm receipt from Distributor
- ✅ Raise problems on received batches
- ✅ Scan QR codes for customers
- ✅ View full supply chain history
- ✅ Track medicine authenticity

**Cannot:**
- ❌ Transfer further (end of chain)
- ❌ Register batches

---

## How to Raise Problems

### Option 1: From Medicine Batch Card
1. Go to **Medicines** tab
2. Find the batch
3. Click **🚨 Raise Problem** button
4. Select:
   - **Problem Type:** Quality, Tampering, Expiry, Packaging, Recall, Other
   - **Severity:** LOW, MEDIUM, HIGH, CRITICAL
5. Describe the problem
6. Click **Submit & Alert All**

✅ **Alert recorded on blockchain**  
✅ **All participants notified**  
✅ **CRITICAL/RECALL automatically blocks batch sale**

### Option 2: From Alerts Tab
1. Go to **🚨 Alerts** tab
2. Click **+ Raise Alert**
3. Enter batch number
4. Fill details
5. Submit

---

## Blockchain Information Details

### Every action stores:

```
Transaction Details:
  - TX ID: TX-1234567890-ABC12345
  - Block Hash: BLOCK-1A2B3C4D5E6F7G8H
  - Block Number: 5
  - Gas Used: 21500
  - Status: SUCCESS
  - Timestamp: 2024-01-15T10:30:00.000Z

Actor Details:
  - Name: John Doe
  - Organization: Manufacturer
  - Role: ManufacturerMSP

Location:
  - Physical: Manufacturer Facility
  - Stage: MANUFACTURER
  - Current Owner: ManufacturerMSP

Action:
  - Type: TRANSFER / PROBLEM_REPORTED / CONFIRM
  - From: ManufacturerMSP
  - To: CFAgentMSP
  - Notes: Optional transfer notes
```

### View blockchain history:
- **📍 Track Batch** tab → Enter batch number → Full history visible

---

## Problem Alert Flow

### When problem is raised:

1. **Blockchain Record Created**
   - Transaction ID generated
   - Block hash assigned
   - Entry added to batch history

2. **Alert Saved**
   - Alert ID: ALERT-BATCH001-1234567890
   - Type, Severity, Description stored
   - Raised by (name + organization) recorded

3. **Batch Updated**
   - Problem added to `batch.alerts[]`
   - If CRITICAL/RECALL → Status = RECALLED
   - If RECALLED → Transfer blocked

4. **Notification (simulated)**
   - Toast message shown
   - Dashboard alert count updated
   - Alert visible in Alerts tab

5. **History Entry**
   - Action: PROBLEM_REPORTED
   - Status: ALERT_RAISED
   - Full details in blockchain

---

## Example Workflow

### Register Medicine (Manufacturer)
```
1. Login as Manufacturer
2. Medicines → + Register Batch
3. Fill:
   - Batch: BATCH001
   - Name: Paracetamol 500mg
   - Composition: Paracetamol 500mg, Starch 50mg
   - Mfg: 2024-01-01
   - Expiry: 2026-01-01
   - Qty: 1000
4. Click 🤖 AI Check (optional)
5. Register on Blockchain

Result:
✓ TX ID: TX-1705401234-XYZ789
✓ Block Hash: BLOCK-A1B2C3D4E5F6G7H8
✓ Block #1 created
✓ Status: MANUFACTURED
```

### Transfer Medicine (Any Owner)
```
1. Medicines tab → Find batch
2. Click 📦 Transfer
3. Confirm transfer to next stage
4. Note: Optional transfer notes

Result:
✓ New TX ID generated
✓ Block #2 created
✓ Status: IN_TRANSIT
✓ Ownership transferred
✓ Location updated
```

### Raise Problem (Any Stage)
```
1. Medicines → Find batch
2. Click 🚨 Raise Problem
3. Select type: QUALITY
4. Severity: HIGH
5. Describe: "Broken seals detected on 5 units"
6. Submit & Alert All

Result:
✓ Alert ID: ALERT-BATCH001-1705401500
✓ TX ID generated
✓ Block #3 created
✓ All users notified
✓ Problem visible in Alerts tab
✓ Blockchain entry: PROBLEM_REPORTED
```

---

## Data Storage

- **All data stored in browser localStorage**
- Persists across sessions
- Clear browser data = reset app
- Export/import not yet implemented

---

## Troubleshooting

### Can't register batch
- ✅ Must be logged in as Manufacturer
- ✅ Batch number must be unique
- ✅ All fields required

### Can't transfer
- ✅ Must own the batch
- ✅ Can only transfer to next stage
- ✅ Expired/recalled batches blocked

### Problem button doesn't work
- ✅ Check if batch exists
- ✅ Must be logged in
- ✅ Fill all fields in modal

### QR scan fails
- ✅ Check token is correct
- ✅ QR may already be used (one-time)

---

## Technical Details

- **Frontend:** Pure HTML/CSS/JavaScript
- **Storage:** Browser localStorage
- **Blockchain:** Simulated (generates TX IDs, block hashes)
- **No backend required** — runs entirely in browser

---

**Ready to use! Open `pharmatrust/index.html` and start.**
