# PharmaTrust — Complete Setup Guide

Step-by-step instructions for deploying the full blockchain healthcare supply chain.

---

## Prerequisites

### Install Required Tools

1. **Docker & Docker Compose**
   ```bash
   docker --version  # 20.10+
   docker-compose --version  # 1.29+
   ```

2. **Node.js**
   ```bash
   node --version  # v18+
   npm --version   # v9+
   ```

3. **MongoDB**
   ```bash
   # Install MongoDB Community Edition
   # Or use Docker:
   docker run -d -p 27017:27017 --name mongo mongo:latest
   ```

4. **Hyperledger Fabric Binaries**
   ```bash
   curl -sSL https://bit.ly/2ysbOFE | bash -s -- 2.5.0 1.5.5
   # This installs cryptogen, configtxgen, peer, orderer binaries
   export PATH=$PATH:$(pwd)/fabric-samples/bin
   ```

---

## Step 1: Network Setup

### 1.1 Generate Crypto Material

```bash
cd pharmatrust/network
export FABRIC_CFG_PATH=$PWD

# Generate certificates for all organizations
cryptogen generate --config=crypto-config.yaml --output=crypto-config
```

### 1.2 Generate Genesis Block & Channel TX

```bash
mkdir -p channel-artifacts

# Genesis block for orderer
configtxgen -profile PharmaOrdererGenesis \
  -channelID system-channel \
  -outputBlock ./channel-artifacts/genesis.block

# Channel creation transaction
configtxgen -profile PharmaChannel \
  -outputCreateChannelTx ./channel-artifacts/pharma-channel.tx \
  -channelID pharma-channel

# Anchor peer updates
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

### 1.3 Start Network

```bash
docker-compose up -d

# Verify all containers are running
docker ps
# Should show: orderer, 4 peers, 4 couchdb containers
```

### 1.4 Create Channel

```bash
# Set environment for Manufacturer peer
export CORE_PEER_TLS_ENABLED=true
export CORE_PEER_LOCALMSPID="ManufacturerMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/peers/peer0.manufacturer.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/users/Admin@manufacturer.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:7051

# Create channel
peer channel create -o localhost:7050 \
  -c pharma-channel \
  -f ./channel-artifacts/pharma-channel.tx \
  --outputBlock ./channel-artifacts/pharma-channel.block \
  --tls --cafile ${PWD}/crypto-config/ordererOrganizations/pharmatrust.com/orderers/orderer.pharmatrust.com/msp/tlscacerts/tlsca.pharmatrust.com-cert.pem

# Join Manufacturer peer
peer channel join -b ./channel-artifacts/pharma-channel.block
```

**Repeat for other organizations** (CFAgent, Distributor, MedicalStore) by changing the environment variables.

---

## Step 2: Deploy Chaincode

### 2.1 Package Chaincode

```bash
cd pharmatrust/chaincode/pharma-contract
npm install

cd ../..
peer lifecycle chaincode package pharma-contract.tar.gz \
  --path ./chaincode/pharma-contract \
  --lang node \
  --label pharma_1.0
```

### 2.2 Install on All Peers

```bash
# Manufacturer
export CORE_PEER_ADDRESS=localhost:7051
export CORE_PEER_LOCALMSPID="ManufacturerMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/network/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/peers/peer0.manufacturer.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/network/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/users/Admin@manufacturer.pharmatrust.com/msp
peer lifecycle chaincode install pharma-contract.tar.gz

# CFAgent
export CORE_PEER_ADDRESS=localhost:8051
export CORE_PEER_LOCALMSPID="CFAgentMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/network/crypto-config/peerOrganizations/cfagent.pharmatrust.com/peers/peer0.cfagent.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/network/crypto-config/peerOrganizations/cfagent.pharmatrust.com/users/Admin@cfagent.pharmatrust.com/msp
peer lifecycle chaincode install pharma-contract.tar.gz

# Distributor
export CORE_PEER_ADDRESS=localhost:9051
export CORE_PEER_LOCALMSPID="DistributorMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/network/crypto-config/peerOrganizations/distributor.pharmatrust.com/peers/peer0.distributor.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/network/crypto-config/peerOrganizations/distributor.pharmatrust.com/users/Admin@distributor.pharmatrust.com/msp
peer lifecycle chaincode install pharma-contract.tar.gz

# MedicalStore
export CORE_PEER_ADDRESS=localhost:10051
export CORE_PEER_LOCALMSPID="MedicalStoreMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/network/crypto-config/peerOrganizations/medicalstore.pharmatrust.com/peers/peer0.medicalstore.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/network/crypto-config/peerOrganizations/medicalstore.pharmatrust.com/users/Admin@medicalstore.pharmatrust.com/msp
peer lifecycle chaincode install pharma-contract.tar.gz
```

### 2.3 Approve & Commit

```bash
# Get package ID
peer lifecycle chaincode queryinstalled
# Copy the Package ID (e.g., pharma_1.0:abc123...)

export CC_PACKAGE_ID=<paste_package_id_here>

# Approve for each org (example for Manufacturer)
peer lifecycle chaincode approveformyorg \
  -o localhost:7050 --ordererTLSHostnameOverride orderer.pharmatrust.com \
  --channelID pharma-channel --name pharma-contract --version 1.0 \
  --package-id $CC_PACKAGE_ID --sequence 1 \
  --tls --cafile ${PWD}/network/crypto-config/ordererOrganizations/pharmatrust.com/orderers/orderer.pharmatrust.com/msp/tlscacerts/tlsca.pharmatrust.com-cert.pem

# Repeat approveformyorg for all 4 organizations

# Commit chaincode
peer lifecycle chaincode commit \
  -o localhost:7050 --ordererTLSHostnameOverride orderer.pharmatrust.com \
  --channelID pharma-channel --name pharma-contract --version 1.0 \
  --sequence 1 \
  --tls --cafile ${PWD}/network/crypto-config/ordererOrganizations/pharmatrust.com/orderers/orderer.pharmatrust.com/msp/tlscacerts/tlsca.pharmatrust.com-cert.pem \
  --peerAddresses localhost:7051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/peers/peer0.manufacturer.pharmatrust.com/tls/ca.crt \
  --peerAddresses localhost:8051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/cfagent.pharmatrust.com/peers/peer0.cfagent.pharmatrust.com/tls/ca.crt \
  --peerAddresses localhost:9051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/distributor.pharmatrust.com/peers/peer0.distributor.pharmatrust.com/tls/ca.crt \
  --peerAddresses localhost:10051 --tlsRootCertFiles ${PWD}/network/crypto-config/peerOrganizations/medicalstore.pharmatrust.com/peers/peer0.medicalstore.pharmatrust.com/tls/ca.crt
```

---

## Step 3: Backend Setup

### 3.1 Install Dependencies

```bash
cd pharmatrust/backend
npm install
```

### 3.2 Configure Environment

Copy `.env` and update:

```bash
cp .env .env.local
nano .env.local
```

**Required values:**
```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/pharmatrust
JWT_SECRET=your_random_secret_key_here

FABRIC_CHANNEL=pharma-channel
FABRIC_CHAINCODE=pharma-contract
FABRIC_WALLET_PATH=./wallet
FABRIC_CONNECTION_PROFILE=./connection-profile.json

# Optional: AI composition analysis
OPENAI_API_KEY=sk-your-openai-key

# Optional: Email alerts
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
ALERT_FROM_EMAIL=alerts@pharmatrust.com
```

### 3.3 Setup Fabric Connection

Copy connection profile template:
```bash
cp connection-profile.template.json connection-profile.json
```

Update paths in `connection-profile.json` if needed (paths are relative from backend folder).

### 3.4 Create Wallet & Identity

Create `wallet` folder and add admin identity:

```bash
mkdir -p wallet

# You need to manually copy identity files from crypto-config
# This creates an identity the backend can use
```

**Alternative:** Use fabric-ca-client to enroll admin (recommended for production).

### 3.5 Start Backend

```bash
npm run dev
# Backend will run on http://localhost:5000
```

---

## Step 4: Frontend Setup

### 4.1 Install Dependencies

```bash
cd pharmatrust/frontend
npm install
```

### 4.2 Configure Environment

```bash
# Already created: .env.local
# Verify it contains:
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

### 4.3 Start Frontend

```bash
npm run dev
# Frontend will run on http://localhost:3000
```

---

## Step 5: Test the System

### 5.1 Register Users

Open `http://localhost:3000` and register 4 users:

1. **Manufacturer** — organization: `ManufacturerMSP`
2. **C&F Agent** — organization: `CFAgentMSP`
3. **Distributor** — organization: `DistributorMSP`
4. **Medical Store** — organization: `MedicalStoreMSP`

### 5.2 Register Medicine Batch

Login as **Manufacturer** → Go to **Medicines** → **Register Batch**

- Enter batch details
- Click **AI Check** to analyze composition (requires OpenAI API key)
- Submit batch → It's now on blockchain

### 5.3 Generate QR Code

Medicines page → Click batch → **Generate QR**  
Download QR image (one-time use only)

### 5.4 Transfer Batch

Manufacturer → **Transfer** → Sends to C&F Agent  
Login as **C&F Agent** → Confirm receipt → Transfer to Distributor  
And so on...

### 5.5 Test Expiry Warning

Manually test cron job:
```bash
# In backend terminal
curl http://localhost:5000/health
# Or trigger manually by updating batch expiry date to <30 days
```

Cron runs daily at 8 AM automatically.

### 5.6 Raise Problem Alert

Any user → **Alerts** → **Raise Alert**  
Select batch, type, severity → All users get real-time notification + email

---

## Troubleshooting

**Network not starting:**
```bash
docker-compose down -v
docker system prune -a
# Then restart from Step 1.3
```

**Chaincode errors:**
```bash
# Check chaincode logs
docker logs <chaincode_container_name>
```

**Backend connection failed:**
- Verify `connection-profile.json` paths are correct
- Check all Docker containers are running: `docker ps`
- Verify MongoDB is accessible

**Frontend not connecting:**
- Check backend is running on port 5000
- Verify CORS is enabled in backend
- Check browser console for errors

---

## Production Considerations

1. **TLS Certificates:** Use proper CA-signed certificates
2. **Wallet Management:** Use Fabric CA for identity management
3. **Database:** Use MongoDB Atlas or similar managed service
4. **Email:** Configure production SMTP service
5. **Hosting:** Deploy backend on cloud (AWS, Azure, GCP)
6. **Frontend:** Build production bundle: `npm run build && npm start`
7. **Environment Variables:** Use secrets manager (AWS Secrets Manager, etc.)

---

## Useful Commands

```bash
# Stop network
docker-compose down

# Clean everything
docker-compose down -v
rm -rf crypto-config channel-artifacts

# View logs
docker logs -f peer0.manufacturer.pharmatrust.com
docker logs -f orderer.pharmatrust.com

# Query chaincode
peer chaincode query -C pharma-channel -n pharma-contract \
  -c '{"Args":["getBatch","BATCH001"]}'
```

---

**Setup complete!** Your blockchain pharma supply chain is now running.
