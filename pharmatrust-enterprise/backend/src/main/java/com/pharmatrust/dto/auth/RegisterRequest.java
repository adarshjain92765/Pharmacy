package com.pharmatrust.dto.auth;

import com.pharmatrust.model.User;
import jakarta.validation.constraints.*;
import lombok.Data;

@Data
public class RegisterRequest {
    @NotBlank @Size(min = 2, max = 200)
    private String name;

    @NotBlank @Email
    private String email;

    @NotBlank @Size(min = 8, max = 100)
    private String password;

    @NotNull
    private User.Role role;

    private String organisationName;
    private String region;
    private String licenseNo;
}
