package com.pharmatrust.dto.qr;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class MasterQrResponse {
    private String token;
    private String batchNumber;
    private String qrImageBase64;
    private String blockchainTxHash;
}
