package com.pharmatrust.dto.qr;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class ChildQrResponse {
    private String token;
    private int quantity;
    private String qrImageBase64;
    private String ownerMsp;
}
