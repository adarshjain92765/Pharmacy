package com.pharmatrust.dto.qr;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.util.List;

@Data
public class SplitQrRequest {

    @NotBlank
    private String parentToken;

    @NotEmpty
    private List<Split> splits;

    @Data
    public static class Split {
        @Min(1)
        private int quantity;
        private String recipientMsp;
    }
}
