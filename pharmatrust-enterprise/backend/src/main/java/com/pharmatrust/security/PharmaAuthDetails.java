package com.pharmatrust.security;

import io.jsonwebtoken.Claims;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

import java.util.UUID;

@Getter
@RequiredArgsConstructor
public class PharmaAuthDetails {
    private final UUID userId;
    private final String role;
    private final String mspId;
    private final Claims claims;
}
