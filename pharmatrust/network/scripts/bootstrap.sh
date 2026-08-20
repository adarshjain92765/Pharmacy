#!/bin/bash
set -e

CHANNEL_NAME="pharma-channel"
FABRIC_CFG_PATH=${PWD}/..

echo "===> Generating crypto material..."
cryptogen generate --config=../crypto-config.yaml --output="../crypto-config"

echo "===> Generating genesis block..."
mkdir -p ../channel-artifacts
configtxgen -profile PharmaOrdererGenesis -channelID system-channel -outputBlock ../channel-artifacts/genesis.block

echo "===> Generating channel transaction..."
configtxgen -profile PharmaChannel -outputCreateChannelTx ../channel-artifacts/pharma-channel.tx -channelID $CHANNEL_NAME

echo "===> Generating anchor peer updates..."
configtxgen -profile PharmaChannel -outputAnchorPeersUpdate ../channel-artifacts/ManufacturerMSPanchors.tx -channelID $CHANNEL_NAME -asOrg ManufacturerMSP
configtxgen -profile PharmaChannel -outputAnchorPeersUpdate ../channel-artifacts/CFAgentMSPanchors.tx -channelID $CHANNEL_NAME -asOrg CFAgentMSP
configtxgen -profile PharmaChannel -outputAnchorPeersUpdate ../channel-artifacts/DistributorMSPanchors.tx -channelID $CHANNEL_NAME -asOrg DistributorMSP
configtxgen -profile PharmaChannel -outputAnchorPeersUpdate ../channel-artifacts/MedicalStoreMSPanchors.tx -channelID $CHANNEL_NAME -asOrg MedicalStoreMSP

echo "===> Starting network..."
cd ..
docker-compose up -d

echo "===> Network started successfully!"
