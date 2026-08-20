package com.pharmatrust;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class PharmaTrustApplication {
    public static void main(String[] args) {
        SpringApplication.run(PharmaTrustApplication.class, args);
    }
}
