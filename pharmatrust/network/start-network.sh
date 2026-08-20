#!/bin/bash
# Quick start script for PharmaTrust network

set -e

echo "======================================"
echo "PharmaTrust Network - Quick Start"
echo "======================================"

# Check if running in network directory
if [ ! -f "crypto-config.yaml" ]; then
  echo "Error: Please run this script from the network/ directory"
  exit 1
fi

export FABRIC_CFG_PATH=$PWD

# Step 1: Generate crypto material
echo ""
echo "Step 1/5: Generating crypto material..."
if [ -d "crypto-config" ]; then
  echo "  crypto-config already exists, skipping..."
else
  cryptogen generate --config=crypto-config.yaml --output=crypto-config
  echo "  ✓ Crypto material generated"
fi

# Step 2: Generate genesis block and channel artifacts
echo ""
echo "Step 2/5: Generating channel artifacts..."
mkdir -p channel-artifacts

if [ -f "channel-artifacts/genesis.block" ]; then
  echo "  Genesis block already exists, skipping..."
else
  configtxgen -profile PharmaOrdererGenesis \
    -channelID system-channel \
    -outputBlock ./channel-artifacts/genesis.block
  echo "  ✓ Genesis block created"
fi

if [ -f "channel-artifacts/pharma-channel.tx" ]; then
  echo "  Channel tx already exists, skipping..."
else
  configtxgen -profile PharmaChannel \
    -outputCreateChannelTx ./channel-artifacts/pharma-channel.tx \
    -channelID pharma-channel
  echo "  ✓ Channel transaction created"
fi

# Generate anchor peer updates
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

echo "  ✓ Anchor peer updates created"

# Step 3: Start Docker containers
echo ""
echo "Step 3/5: Starting Docker containers..."
docker-compose up -d

echo "  Waiting for containers to start..."
sleep 10

# Verify containers
RUNNING=$(docker ps --filter "name=pharmatrust" --format "{{.Names}}" | wc -l)
echo "  ✓ $RUNNING containers running"

# Step 4: Create channel
echo ""
echo "Step 4/5: Creating and joining channel..."
export CORE_PEER_TLS_ENABLED=true
export CORE_PEER_LOCALMSPID="ManufacturerMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/peers/peer0.manufacturer.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/manufacturer.pharmatrust.com/users/Admin@manufacturer.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:7051
export ORDERER_CA=${PWD}/crypto-config/ordererOrganizations/pharmatrust.com/orderers/orderer.pharmatrust.com/msp/tlscacerts/tlsca.pharmatrust.com-cert.pem

if [ -f "channel-artifacts/pharma-channel.block" ]; then
  echo "  Channel block already exists, joining channel..."
else
  peer channel create -o localhost:7050 \
    -c pharma-channel \
    -f ./channel-artifacts/pharma-channel.tx \
    --outputBlock ./channel-artifacts/pharma-channel.block \
    --tls --cafile $ORDERER_CA
  echo "  ✓ Channel created"
fi

peer channel join -b ./channel-artifacts/pharma-channel.block
echo "  ✓ Manufacturer joined channel"

# Join other peers
export CORE_PEER_LOCALMSPID="CFAgentMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/cfagent.pharmatrust.com/peers/peer0.cfagent.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/cfagent.pharmatrust.com/users/Admin@cfagent.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:8051
peer channel join -b ./channel-artifacts/pharma-channel.block
echo "  ✓ CFAgent joined channel"

export CORE_PEER_LOCALMSPID="DistributorMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/distributor.pharmatrust.com/peers/peer0.distributor.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/distributor.pharmatrust.com/users/Admin@distributor.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:9051
peer channel join -b ./channel-artifacts/pharma-channel.block
echo "  ✓ Distributor joined channel"

export CORE_PEER_LOCALMSPID="MedicalStoreMSP"
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/crypto-config/peerOrganizations/medicalstore.pharmatrust.com/peers/peer0.medicalstore.pharmatrust.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/crypto-config/peerOrganizations/medicalstore.pharmatrust.com/users/Admin@medicalstore.pharmatrust.com/msp
export CORE_PEER_ADDRESS=localhost:10051
peer channel join -b ./channel-artifacts/pharma-channel.block
echo "  ✓ MedicalStore joined channel"

# Step 5: Summary
echo ""
echo "======================================"
echo "✓ Network started successfully!"
echo "======================================"
echo ""
echo "Next steps:"
echo "1. Deploy chaincode (see SETUP.md Step 2)"
echo "2. Start backend: cd ../backend && npm install && npm run dev"
echo "3. Start frontend: cd ../frontend && npm install && npm run dev"
echo ""
echo "To stop network: docker-compose down"
echo "To clean everything: docker-compose down -v && rm -rf crypto-config channel-artifacts"
