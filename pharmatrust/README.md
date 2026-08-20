# PharmaTrust — Blockchain Medicine Supply Chain

Hyperledger Fabric-based pharmaceutical supply chain tracking system with AI composition analysis, one-time QR verification, expiry alerts, and problem reporting.

**✨ New: Demo Mode** — Works without blockchain! Perfect for testing UI/features before setting up Hyperledger Fabric.

---

## Quick Start (3 steps)

**Prerequisites:** Node.js 18+ | MongoDB (Docker recommended) | Git

### 1. Install

```powershell
# In PowerShell (from pharmatrust folder)
.\install.ps1
```

This will:
- Install all dependencies (backend, frontend, chaincode)
- Start MongoDB in Docker
- Configure for demo mode (no blockchain needed)

### 2. Start Backend

Open Terminal 1:
```powershell
cd backend
npm run dev
```

Backend running on: http://localhost:5000

### 3. Start Frontend

Open Terminal 2:
```powershell
cd frontend
npm run dev
```

Frontend running on: http://localhost:3000

**🎉 Done!** Open http://localhost:3000 and register a user.

---

## Demo Mode vs Blockchain Mode

### Demo Mode (Default)
- **No blockchain needed** — works immediately
- Data stored in-memory (resets on restart)
- Perfect for testing UI and features
- Config: `FABRIC_ENABLED=false` in backend/.env

### Blockchain Mode
- Full Hyperledger Fabric network
- Immutable, distributed ledger
- Production-ready
- Setup: See [WINDOWS-SETUP.md](WINDOWS-SETUP.md) or [SETUP.md](SETUP.md)

---

## Features

✅ **Full Supply Chain Tracking** — Manufacturer → C&F Agent → Distributor → Medical Store  
✅ **AI Composition Analysis** — OpenAI GPT-4 validates medicine composition safety  
✅ **One-Time QR Code** — Scan once and expires (anti-counterfeit)  
✅ **Expiry Warning System** — Auto-alert 30 days before expiry, blocks sale/transfer  
✅ **Problem Alerts** — Any participant can raise issues, broadcast to all  
✅ **Real-Time Notifications** — Socket.io + Email alerts  
✅ **Immutable Blockchain** — Hyperledger Fabric (4 orgs, 1 channel)

---

## Architecture

```
┌─────────────────────┐
│  Next.js Frontend   │
│  (Socket.io Client) │
└──────────┬──────────┘
           │
┌──────────▼──────────┐
│   Node.js Backend   │
│ (Express + Fabric)  │
│ - Cron Job (Expiry) │
│ - Socket.io Server  │
│ - Email Service     │
└──────────┬──────────┘
           │
┌──────────▼──────────────────────────┐
│   Hyperledger Fabric Network        │
│  4 Orgs: Manufacturer, C&F Agent,   │
│          Distributor, Medical Store │
│  Chaincode: pharma-contract (JS)    │
└─────────────────────────────────────┘
```

---

## Setup Instructions

### Prerequisites
- Docker & Docker Compose
- Node.js 18+
- MongoDB
- Hyperledger Fabric binaries (cryptogen, configtxgen)

### 1. Network Setup

```bash
cd network
export FABRIC_CFG_PATH=$PWD
chmod +x scripts/bootstrap.sh
./scripts/bootstrap.sh
```

This will:
- Generate crypto material
- Create genesis block
- Start all peers & orderer (Docker)

### 2. Deploy Chaincode

```bash
# Package chaincode
peer lifecycle chaincode package pharma-contract.tar.gz \
  --path ../chaincode/pharma-contract \
  --lang node --label pharma_1

# Install on all peers (repeat for each org)
peer lifecycle chaincode install pharma-contract.tar.gz

# Approve & commit (see Fabric docs for full lifecycle)
```

### 3. Backend

```bash
cd backend
npm install
```

**Edit `.env`:**
```
OPENAI_API_KEY=your_openai_key
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
FABRIC_CONNECTION_PROFILE=./connection-profile.json
```

**Start:**
```bash
npm run dev
```

### 4. Frontend

```bash
cd frontend
npm install
npm run dev
```

Visit: `http://localhost:3000`

---

## Key Flows

### 1. Register Medicine (Manufacturer)
- Enter batch details + composition
- AI analyzes composition → SAFE / WARNING / UNSAFE
- Batch registered on blockchain

### 2. Generate QR Code (Manufacturer)
- One-time use token stored on blockchain
- Scan once → expires immediately
- Prevents counterfeit duplication

### 3. Transfer Batch
- Manufacturer → C&F → Distributor → Medical Store
- Each transfer recorded immutably
- **Blocked if batch is EXPIRY_WARNING, EXPIRED, or RECALLED**

### 4. Expiry Warning (Automated)
- Cron job runs daily at 8 AM
- Checks batches expiring within 30 days
- Marks batch as `EXPIRY_WARNING` on blockchain
- Sends email + socket alert to ALL participants
- **Sale/transfer automatically blocked**

### 5. Raise Problem Alert
- Any participant can raise alert (QUALITY, TAMPERING, RECALL)
- Stored on blockchain (immutable)
- Broadcast via Socket.io + Email to all users

---

## API Endpoints

### Auth
- `POST /api/auth/register` — Register user
- `POST /api/auth/login` — Login
- `GET /api/auth/me` — Get current user

### Medicines
- `POST /api/medicines/register` — Register batch (Manufacturer)
- `POST /api/medicines/transfer` — Transfer to next party
- `POST /api/medicines/confirm/:batchNumber` — Confirm receipt
- `GET /api/medicines/my` — Get my batches
- `GET /api/medicines/:batchNumber` — Get batch details
- `GET /api/medicines/:batchNumber/history` — Full blockchain history

### Alerts
- `POST /api/alerts/raise` — Raise problem alert
- `POST /api/alerts/resolve` — Resolve alert
- `GET /api/alerts` — Get all alerts

### QR Code
- `POST /api/qr/generate` — Generate one-time QR (Manufacturer)
- `POST /api/qr/scan` — Scan QR (expires after first scan)

### AI
- `POST /api/ai/analyze-composition` — Analyze medicine composition with GPT-4

---

## Chaincode Functions

| Function | Description | Who Can Call |
|----------|-------------|--------------|
| `registerMedicineBatch` | Register new batch | Manufacturer |
| `transferBatch` | Transfer to next party | Current owner |
| `confirmReceipt` | Confirm receipt | Receiver |
| `raiseAlert` | Raise problem | Anyone |
| `resolveAlert` | Resolve alert | Anyone |
| `registerQR` | Register one-time QR | Manufacturer |
| `scanQR` | Scan & expire QR | Anyone |
| `markExpiryWarning` | Mark batch expiring soon | Backend (cron) |
| `markExpired` | Mark fully expired | Backend (cron) |
| `getBatchesExpiringWithin` | Query expiring batches | Anyone |
| `getBatch` | Get batch details | Anyone |
| `getBatchHistory` | Full blockchain history | Anyone |

---

## Environment Variables

**Backend `.env`:**
```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/pharmatrust
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d

FABRIC_CHANNEL=pharma-channel
FABRIC_CHAINCODE=pharma-contract
FABRIC_WALLET_PATH=./wallet
FABRIC_CONNECTION_PROFILE=./connection-profile.json

OPENAI_API_KEY=your_openai_key

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
ALERT_FROM_EMAIL=alerts@pharmatrust.com
```

**Frontend `.env`:**
```
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

---

## Tech Stack

- **Blockchain:** Hyperledger Fabric 2.5
- **Chaincode:** JavaScript (fabric-contract-api)
- **Backend:** Node.js, Express, Fabric SDK
- **Database:** MongoDB (off-chain data), CouchDB (world state)
- **Frontend:** Next.js 14, React, TailwindCSS
- **Real-Time:** Socket.io
- **AI:** OpenAI GPT-4
- **Email:** Nodemailer
- **QR:** qrcode, uuid

---

## Security Features

1. **Immutable Records** — All transactions on blockchain
2. **One-Time QR** — Expires after first scan (anti-duplicate)
3. **Automatic Sale Block** — Expiring/expired batches cannot be transferred
4. **Alert Broadcast** — All participants notified of problems
5. **Role-Based Access** — Only Manufacturer can register batches

---

## License

MIT License — Feel free to use for your projects.

---

## Contact

For issues or queries, raise an issue on GitHub or contact: support@pharmatrust.com

---

**Made with ❤️ for safer medicine supply chains.**
