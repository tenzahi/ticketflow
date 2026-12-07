package com.ticketflow.ticket_service.service;

import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.retry.Retry;
import io.github.resilience4j.retry.RetryConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.ws.WebServiceException;
import org.springframework.ws.client.WebServiceIOException;
import org.springframework.ws.client.core.WebServiceTemplate;
import org.springframework.xml.transform.StringSource;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

import javax.xml.transform.Source;
import javax.xml.transform.dom.DOMResult;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.function.Supplier;

@Service
public class BankPaymentClient {

    private static final Logger logger = LoggerFactory.getLogger(BankPaymentClient.class);
    private static final String NAMESPACE = "http://ticketflow.com/bank";

    private final WebServiceTemplate webServiceTemplate;
    private final String currency;
    private final Retry retry;
    private final CircuitBreaker circuitBreaker;

    public BankPaymentClient(
            WebServiceTemplate webServiceTemplate,
            @Value("${ticketflow.payment.currency:TND}") String currency) {
        if (!currency.matches("[A-Z]{3}")) {
            throw new IllegalArgumentException("Payment currency must be a three-letter uppercase code");
        }
        this.webServiceTemplate = webServiceTemplate;
        this.currency = currency;

        RetryConfig retryConfig = RetryConfig.custom()
                .maxAttempts(3)
                .waitDuration(Duration.ofMillis(200))
                .retryExceptions(WebServiceIOException.class)
                .build();
        this.retry = Retry.of("bankService", retryConfig);

        CircuitBreakerConfig circuitBreakerConfig = CircuitBreakerConfig.custom()
                .slidingWindowType(CircuitBreakerConfig.SlidingWindowType.COUNT_BASED)
                .slidingWindowSize(5)
                .minimumNumberOfCalls(3)
                .failureRateThreshold(50)
                .waitDurationInOpenState(Duration.ofSeconds(30))
                .recordExceptions(WebServiceIOException.class)
                .build();
        this.circuitBreaker = CircuitBreaker.of("bankService", circuitBreakerConfig);
    }

    public BankTransactionResult authorize(String paymentId, BigDecimal amount) {
        return invoke("AuthorizePayment", paymentId, amount);
    }

    public BankTransactionResult refund(String paymentId, BigDecimal amount) {
        return invoke("RefundPayment", paymentId, amount);
    }

    private BankTransactionResult invoke(String operation, String paymentId, BigDecimal amount) {
        Supplier<BankTransactionResult> retriedCall =
                Retry.decorateSupplier(retry, () -> send(operation, paymentId, amount));
        try {
            BankTransactionResult result = CircuitBreaker.decorateSupplier(circuitBreaker, retriedCall).get();
            if (!result.success()) {
                logger.warn("Bank service rejected {} for payment {}", operation, paymentId);
            }
            return result;
        } catch (CallNotPermittedException exception) {
            logger.warn("Bank circuit breaker is open; {} for payment {} remains pending", operation, paymentId);
            return new BankTransactionResult(false, false, null, "Bank circuit is open");
        } catch (WebServiceException | BankSoapResponseException exception) {
            logger.warn("Bank service call {} failed; payment {} remains pending", operation, paymentId, exception);
            return new BankTransactionResult(false, false, null, exception.getMessage());
        }
    }

    private BankTransactionResult send(String operation, String paymentId, BigDecimal amount) {
        Source request = new StringSource(requestXml(operation, paymentId, amount.toPlainString(), currency));
        DOMResult response = new DOMResult();
        if (!webServiceTemplate.sendSourceAndReceiveToResult(request, response)) {
            throw new BankSoapResponseException("Bank service returned no SOAP response");
        }
        Element root = responseRoot(response.getNode());
        return new BankTransactionResult(
                true,
                Boolean.parseBoolean(requiredText(root, "success")),
                optionalText(root, "transactionId"),
                requiredText(root, "message"));
    }

    private Element responseRoot(Node node) {
        if (node instanceof Document document) {
            return document.getDocumentElement();
        }
        if (node instanceof Element element) {
            return element;
        }
        throw new BankSoapResponseException("Bank service returned an invalid SOAP response");
    }

    private String requiredText(Element root, String name) {
        String value = optionalText(root, name);
        if (value == null || value.isBlank()) {
            throw new BankSoapResponseException("Bank response is missing " + name);
        }
        return value;
    }

    private String optionalText(Element root, String name) {
        NodeList nodes = root.getElementsByTagNameNS(NAMESPACE, name);
        return nodes.getLength() == 0 ? null : nodes.item(0).getTextContent().trim();
    }

    private String requestXml(String operation, String paymentId, String amount, String currency) {
        String requestName = operation + "Request";
        return "<tns:" + requestName + " xmlns:tns=\"" + NAMESPACE + "\">"
                + element("paymentId", paymentId)
                + element("amount", amount)
                + element("currency", currency)
                + "</tns:" + requestName + ">";
    }

    private String element(String name, String value) {
        return "<tns:" + name + ">" + escapeXml(value) + "</tns:" + name + ">";
    }

    private String escapeXml(String value) {
        return value.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }

    private static final class BankSoapResponseException extends RuntimeException {
        private BankSoapResponseException(String message) {
            super(message);
        }
    }
}
