package com.pharmatrust.dto.complaint;

import com.pharmatrust.model.Complaint;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.UUID;

@Data
public class ComplaintRequest {
    @NotNull
    private UUID batchId;

    @NotNull
    private Complaint.ComplaintType complaintType;

    @NotNull
    private Complaint.Severity severity;

    @NotBlank
    private String description;
}
