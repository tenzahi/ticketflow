package com.ticketflow.ticket_service.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.ws.client.core.WebServiceTemplate;
import org.springframework.ws.transport.http.HttpUrlConnectionMessageSender;

import java.time.Duration;

@Configuration
public class BankSoapClientConfig {

    @Bean
    WebServiceTemplate bankWebServiceTemplate(
            @Value("${ticketflow.bank.soap-url}") String bankUrl,
            @Value("${ticketflow.payment.timeout:2s}") Duration timeout) {
        HttpUrlConnectionMessageSender messageSender = new HttpUrlConnectionMessageSender();
        messageSender.setConnectionTimeout(timeout);
        messageSender.setReadTimeout(timeout);

        WebServiceTemplate template = new WebServiceTemplate();
        template.setDefaultUri(bankUrl);
        template.setMessageSender(messageSender);
        return template;
    }
}
