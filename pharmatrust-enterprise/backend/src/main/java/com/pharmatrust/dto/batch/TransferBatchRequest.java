package com.pharmatrust.dto.batch;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class TransferBatchRequest {
    @NotBlank
    private String batchNumber;

    @NotBlank
    private String toMsp;

    private String note;
}
