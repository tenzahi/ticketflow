package com.ticketflow.ticket_service.service;

import org.junit.jupiter.api.Test;
import org.springframework.ws.client.WebServiceIOException;
import org.springframework.ws.client.core.WebServiceTemplate;
import org.springframework.ws.test.client.MockWebServiceServer;
import org.springframework.xml.transform.StringSource;

import javax.xml.transform.Source;
import javax.xml.transform.dom.DOMResult;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.ws.test.client.RequestMatchers.payload;
import static org.springframework.ws.test.client.ResponseCreators.withPayload;

class BankPaymentClientTest {

    @Test
    void sendsSeatPriceAndParsesBankAuthorization() {
        WebServiceTemplate template = new WebServiceTemplate();
        template.setDefaultUri("http://bank.test/ws");
        MockWebServiceServer server = MockWebServiceServer.createServer(template);
        server.expect(payload(new StringSource("""
                        <tns:AuthorizePaymentRequest xmlns:tns="http://ticketflow.com/bank">
                          <tns:paymentId>ticket-11</tns:paymentId>
                          <tns:amount>72.50</tns:amount>
                          <tns:currency>TND</tns:currency>
                        </tns:AuthorizePaymentRequest>
                        """)))
                .andRespond(withPayload(new StringSource("""
                        <tns:AuthorizePaymentResponse xmlns:tns="http://ticketflow.com/bank">
                          <tns:success>true</tns:success>
                          <tns:transactionId>TX-11</tns:transactionId>
                          <tns:message>approved</tns:message>
                        </tns:AuthorizePaymentResponse>
                        """)));

        BankPaymentClient client = new BankPaymentClient(template, "TND");
        BankTransactionResult result = client.authorize("ticket-11", new java.math.BigDecimal("72.50"));

        assertTrue(result.available());
        assertTrue(result.success());
        assertEquals("TX-11", result.transactionId());
        server.verify();
    }

    @Test
    void retriesTransportFailuresThreeTimesThenReturnsPending() {
        WebServiceTemplate template = mock(WebServiceTemplate.class);
        doThrow(new WebServiceIOException("bank unavailable"))
                .when(template)
                .sendSourceAndReceiveToResult(any(Source.class), any(DOMResult.class));
        BankPaymentClient client = new BankPaymentClient(template, "TND");

        BankTransactionResult result = client.authorize("ticket-11", new java.math.BigDecimal("72.50"));

        assertFalse(result.available());
        assertFalse(result.success());
        verify(template, times(3))
                .sendSourceAndReceiveToResult(any(Source.class), any(DOMResult.class));
    }

    @Test
    void returnsPendingWithoutCallingBankWhenCircuitBreakerIsOpen() {
        WebServiceTemplate template = mock(WebServiceTemplate.class);
        doThrow(new WebServiceIOException("bank unavailable"))
                .when(template)
                .sendSourceAndReceiveToResult(any(Source.class), any(DOMResult.class));
        BankPaymentClient client = new BankPaymentClient(template, "TND");

        for (int attempt = 0; attempt < 3; attempt++) {
            BankTransactionResult result = client.authorize("ticket-" + attempt, new java.math.BigDecimal("72.50"));
            assertFalse(result.available());
        }
        BankTransactionResult openCircuit = client.authorize("ticket-open", new java.math.BigDecimal("72.50"));

        assertFalse(openCircuit.available());
        verify(template, times(9))
                .sendSourceAndReceiveToResult(any(Source.class), any(DOMResult.class));
    }
}
