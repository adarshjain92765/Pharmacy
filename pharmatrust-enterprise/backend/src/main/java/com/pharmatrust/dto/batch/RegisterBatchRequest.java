package com.pharmatrust.dto.batch;

import jakarta.validation.constraints.*;
import lombok.Data;

import java.time.LocalDate;

@Data
public class RegisterBatchRequest {
    @NotBlank
    private String batchNumber;

    @NotBlank
    private String medicineName;

    @NotBlank
    private String composition;

    @NotNull
    private LocalDate manufacturingDate;

    @NotNull
    private LocalDate expiryDate;

    @Min(1)
    private int quantity;
}
