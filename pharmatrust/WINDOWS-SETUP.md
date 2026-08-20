# PharmaTrust — Windows Setup Guide (Complete)

Step-by-step guide for Windows systems.

---

## Prerequisites Installation

### 1. Install Node.js

Download and install from: https://nodejs.org/
- Download LTS version (v18 or v20)
- Run installer → Next → Next → Install
- Restart terminal after installation

**Verify:**
```powershell
node --version
npm --version
```

### 2. Install Docker Desktop

Download from: https://www.docker.com/products/docker-desktop/
- Install Docker Desktop for Windows
- Enable WSL 2 if prompted
- Start Docker Desktop
- Wait until Docker icon shows "running"

**Verify:**
```powershell
docker --version
docker-compose --version
```

### 3. Install MongoDB

**Option A: Docker (Recommended)**
```powershell
docker run -d -p 27017:27017 --name mongo --restart always mongo:latest
```

**Option B: Download installer**
https://www.mongodb.com/try/download/community

**Verify:**
```powershell
docker ps | findstr mongo
```

### 4. Install Git Bash (For Hyperledger scripts)

Download from: https://git-scm.com/download/win

**Important:** Hyperledger Fabric scripts require bash. Use Git Bash terminal for network setup.

---

## Quick Start (Without Hyperledger Fabric)

If you just want to test the **frontend + backend** without blockchain:

### 1. Backend Setup

```powershell
cd pharmatrust\backend
npm install

# Create .env file
Copy-Item .env .env.local
notepad .env.local
```

**Edit `.env.local`** — minimal config:
```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/pharmatrust
JWT_SECRET=my_super_secret_jwt_key_12345
JWT_EXPIRES_IN=7d

# Skip Fabric for testing
# FABRIC_CHANNEL=pharma-channel
# FABRIC_CHAINCODE=pharma-contract

# Skip OpenAI for testing
# OPENAI_API_KEY=

# Skip email for testing
# SMTP_HOST=
```

**Comment out Fabric imports in `app.js`:**
```powershell
notepad src\app.js
```

Comment these lines:
```javascript
// const { runExpiryCheck } = require('./services/expiryChecker.service');
// runExpiryCheck(io);
```

**Start backend:**
```powershell
npm run dev
```

Backend running on: http://localhost:5000

### 2. Frontend Setup

Open **new terminal**:

```powershell
cd pharmatrust\frontend
npm install

# Check .env.local exists
type .env.local
# Should show: NEXT_PUBLIC_API_URL=http://localhost:5000/api

npm run dev
```

Frontend running on: http://localhost:3000

### 3. Test Without Blockchain

- Open http://localhost:3000
- Register a user
- Login

**Note:** Medicine features won't work without blockchain, but you can test UI.

---

## Full Setup (With Hyperledger Fabric)

### Step 1: Install Hyperledger Fabric Binaries

Open **Git Bash** terminal (not PowerShell):

```bash
cd /c/Users/<YourUsername>/Documents/pharmatrust
mkdir fabric-tools
cd fabric-tools

# Download Fabric binaries
curl -sSL https://bit.ly/2ysbOFE | bash -s -- 2.5.0 1.5.5

# Add to PATH (add to ~/.bashrc)
export PATH=$PATH:/c/Users/<YourUsername>/Documents/pharmatrust/fabric-tools/fabric-samples/bin
```

**Verify:**
```bash
cryptogen version
configtxgen --version
peer version
```

### Step 2: Generate Network Config

Stay in **Git Bash**:

```bash
cd /c/Users/<YourUsername>/Documents/pharmatrust/pharmatrust/network
export FABRIC_CFG_PATH=$PWD

# Generate crypto
cryptogen generate --config=crypto-config.yaml --output=crypto-config

# Generate genesis block
mkdir -p channel-artifacts
configtxgen -profile PharmaOrdererGenesis \
  -channelID system-channel \
  -outputBlock ./channel-artifacts/genesis.block

# Generate channel tx
configtxgen -profile PharmaChannel \
  -outputCreateChannelTx ./channel-artifacts/pharma-channel.tx \
  -channelID pharma-channel

# Anchor peers
configtxgen -profile PharmaChannel \
  -outputAnchorPeersUpdate ./channel-artifacts/ManufacturerMSPanchors.tx \
  -channelID pharma-channel -asOrg ManufacturerMSP

configtxgen -profile PharmaChannel \
  -outputAnchorPeersUpdate ./channel-artifacts/CFAgentMSPanchors.tx \
  -channelID pharma-channel -asOrg CFAgentMSP

configtxgen -profile PharmaChannel \
  -outputAnchorPeersUpdate ./channel-artifacts/DistributorMSPanchors.tx \
  -channelID pharma-channel -asOrg DistributorMSP

configtxgen -profile PharmaChannel \
  -outputAnchorPeersUpdate ./channel-artifacts/MedicalStoreMSPanchors.tx \
  -channelID pharma-channel -asOrg MedicalStoreMSP
```

### Step 3: Start Docker Network

In **PowerShell** (or Git Bash):

```powershell
cd pharmatrust\network
docker-compose up -d

# Verify containers
docker ps
```

You should see: 1 orderer + 4 peers + 4 couchdb = 9 containers

### Step 4: Create & Join Channel

**Git Bash**:

```bash
cd /c/Users/<YourUsername>/Documents/pharmatrust/pharmatrust/network

export CORE_PEER_TLS_ENABLED=true
export CORE_PEER_LOCALMSPID="ManufacturerMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/peers/peer0.manufacturer.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/users/Admin@manufacturer.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:7051
export ORDERER_CA=${PWD}/crypto-config/ordererOrganizations/pharmatrust.com/orderers/orderer.pharmatrust.com/msp/tlscacerts/tlsca.pharmatrust.com-cert.pem

# Create channel
peer channel create -o localhost:7050 \
  -c pharma-channel \
  -f ./channel-artifacts/pharma-channel.tx \
  --outputBlock ./channel-artifacts/pharma-channel.block \
  --tls --cafile $ORDERER_CA

# Join Manufacturer
peer channel join -b ./channel-artifacts/pharma-channel.block

# Join CFAgent
export CORE_PEER_LOCALMSPID="CFAgentMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/cfagent.pharmatrust.com/peers/peer0.cfagent.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/cfagent.pharmatrust.com/users/Admin@cfagent.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:8051
peer channel join -b ./channel-artifacts/pharma-channel.block

# Join Distributor
export CORE_PEER_LOCALMSPID="DistributorMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/distributor.pharmatrust.com/peers/peer0.distributor.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/distributor.pharmatrust.com/users/Admin@distributor.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:9051
peer channel join -b ./channel-artifacts/pharma-channel.block

# Join MedicalStore
export CORE_PEER_LOCALMSPID="MedicalStoreMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/medicalstore.pharmatrust.com/peers/peer0.medicalstore.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/medicalstore.pharmatrust.com/users/Admin@medicalstore.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:10051
peer channel join -b ./channel-artifacts/pharma-channel.block
```

### Step 5: Deploy Chaincode

```bash
cd /c/Users/<YourUsername>/Documents/pharmatrust/pharmatrust/chaincode/pharma-contract
npm install

cd ../..
peer lifecycle chaincode package pharma-contract.tar.gz \
  --path ./chaincode/pharma-contract \
  --lang node \
  --label pharma_1.0

# Install on Manufacturer
export CORE_PEER_LOCALMSPID="ManufacturerMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/network/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/peers/peer0.manufacturer.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/network/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/users/Admin@manufacturer.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:7051
peer lifecycle chaincode install pharma-contract.tar.gz

# Get package ID
peer lifecycle chaincode queryinstalled
# Copy the Package ID

export CC_PACKAGE_ID="<paste-package-id-here>"

# Approve for Manufacturer
export ORDERER_CA=${PWD}/network/crypto-config/ordererOrganizations/pharmatrust.com/orderers/orderer.pharmatrust.com/msp/tlscacerts/tlsca.pharmatrust.com-cert.pem

peer lifecycle chaincode approveformyorg \
  -o localhost:7050 --ordererTLSHostnameOverride orderer.pharmatrust.com \
  --channelID pharma-channel --name pharma-contract --version 1.0 \
  --package-id $CC_PACKAGE_ID --sequence 1 \
  --tls --cafile $ORDERER_CA

# Repeat install + approve for CFAgent, Distributor, MedicalStore
# (Change CORE_PEER_LOCALMSPID, CORE_PEER_TLS_ROOTCERT_FILE, CORE_PEER_MSPCONFIGPATH, CORE_PEER_ADDRESS)

# Commit chaincode (after all 4 orgs approved)
peer lifecycle chaincode commit \
  -o localhost:7050 --ordererTLSHostnameOverride orderer.pharmatrust.com \
  --channelID pharma-channel --name pharma-contract --version 1.0 \
  --sequence 1 \
  --tls --cafile $ORDERER_CA \
  --peerAddresses localhost:7051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/peers/peer0.manufacturer.pharmatrust.com/tls/ca.crt \
  --peerAddresses localhost:8051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/cfagent.pharmatrust.com/peers/peer0.cfagent.pharmatrust.com/tls/ca.crt \
  --peerAddresses localhost:9051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/distributor.pharmatrust.com/peers/peer0.distributor.pharmatrust.com/tls/ca.crt \
  --peerAddresses localhost:10051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/medicalstore.pharmatrust.com/peers/peer0.medicalstore.pharmatrust.com/tls/ca.crt

# Test chaincode
peer chaincode invoke \
  -o localhost:7050 --ordererTLSHostnameOverride orderer.pharmatrust.com \
  --tls --cafile $ORDERER_CA \
  -C pharma-channel -n pharma-contract \
  --peerAddresses localhost:7051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/peers/peer0.manufacturer.pharmatrust.com/tls/ca.crt \
  -c '{"Args":["registerMedicineBatch","BATCH001","Paracetamol","Paracetamol 500mg","TestManuf","2024-01-01","2026-01-01","1000"]}'
```

### Step 6: Backend with Fabric

**PowerShell**:

```powershell
cd pharmatrust\backend

# Copy connection profile
Copy-Item connection-profile.template.json connection-profile.json

# Update .env
notepad .env.local
```

Add Fabric config:
```
FABRIC_CHANNEL=pharma-channel
FABRIC_CHAINCODE=pharma-contract
FABRIC_WALLET_PATH=./wallet
FABRIC_CONNECTION_PROFILE=./connection-profile.json
```

**Create wallet:**

You need to manually create wallet with admin identity. For testing, you can skip Fabric in backend initially.

**Start:**
```powershell
npm run dev
```

### Step 7: Frontend

```powershell
cd pharmatrust\frontend
npm run dev
```

---

## Troubleshooting

### Docker not starting
```powershell
# Restart Docker Desktop
# Or in PowerShell (admin):
Restart-Service docker
```

### Network fails
```powershell
cd pharmatrust\network
docker-compose down -v
docker system prune -a

# Then restart from Step 3
```

### Chaincode errors
```bash
# View chaincode logs
docker logs dev-peer0.manufacturer.pharmatrust.com-pharma-contract-1.0
```

### Backend connection failed
- Make sure all 9 Docker containers are running
- Check `connection-profile.json` paths
- MongoDB must be running

---

## Recommended: Test Frontend Only First

1. Start MongoDB (Docker)
2. Start Backend (without Fabric) — comment out Fabric code
3. Start Frontend
4. Test UI — register, login
5. Then add Fabric step-by-step

---

## Need Help?

Common issues:
- **npm not found** → Install Node.js from nodejs.org
- **docker not found** → Install Docker Desktop
- **cryptogen not found** → Install Fabric binaries (Git Bash)
- **Port already in use** → Stop other apps on ports 3000, 5000, 7050-10051

---

**Windows tip:** Use **Git Bash** for Fabric commands, **PowerShell** for Node.js/npm commands.
