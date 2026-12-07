package com.ticketflow.bank_service.endpoint;

import com.ticketflow.bank_service.service.BankPaymentService;
import org.springframework.ws.server.endpoint.annotation.Endpoint;
import org.springframework.ws.server.endpoint.annotation.PayloadRoot;
import org.springframework.ws.server.endpoint.annotation.RequestPayload;
import org.springframework.ws.server.endpoint.annotation.ResponsePayload;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

import javax.xml.XMLConstants;
import javax.xml.parsers.ParserConfigurationException;
import java.math.BigDecimal;

@Endpoint
public class BankEndpoint {

    private static final String NAMESPACE_URI =
            "http://ticketflow.com/bank";

    private final BankPaymentService paymentService;

    public BankEndpoint(BankPaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PayloadRoot(
            namespace = NAMESPACE_URI,
            localPart = "AuthorizePaymentRequest"
    )
    @ResponsePayload
    public Element authorizePayment(@RequestPayload Element request) {
        var transaction = paymentService.authorize(
                getText(request, "paymentId"),
                getAmount(request),
                getText(request, "currency"));
        return createResponse("AuthorizePaymentResponse", transaction.transactionId(), transaction.message());
    }

    @PayloadRoot(
            namespace = NAMESPACE_URI,
            localPart = "RefundPaymentRequest"
    )
    @ResponsePayload
    public Element refundPayment(@RequestPayload Element request) {
        var transaction = paymentService.refund(
                getText(request, "paymentId"),
                getAmount(request),
                getText(request, "currency"));
        return createResponse("RefundPaymentResponse", transaction.transactionId(), transaction.message());
    }

    private BigDecimal getAmount(Element request) {
        return new BigDecimal(getText(request, "amount"));
    }

    private String getText(Element request, String name) {
        NodeList nodes = request.getElementsByTagNameNS(NAMESPACE_URI, name);
        if (nodes.getLength() == 0 || nodes.item(0).getTextContent().isBlank()) {
            throw new IllegalArgumentException(name + " est obligatoire");
        }
        return nodes.item(0).getTextContent().trim();
    }

    private Element createResponse(String responseName, String transactionId, String message) {
        try {
            var document = javax.xml.parsers.DocumentBuilderFactory
                    .newInstance()
                    .newDocumentBuilder()
                    .newDocument();

            Element response = document.createElementNS(
                    NAMESPACE_URI,
                    "tns:" + responseName);
            response.setAttributeNS(
                    XMLConstants.XMLNS_ATTRIBUTE_NS_URI,
                    "xmlns:tns",
                    NAMESPACE_URI);
            document.appendChild(response);

            appendText(response, "success", "true");
            appendText(response, "transactionId", transactionId);
            appendText(response, "message", message);
            return response;
        } catch (ParserConfigurationException exception) {
            throw new IllegalStateException("Erreur lors de la création de la réponse SOAP", exception);
        }
    }

    private void appendText(Element parent, String name, String value) {
        Node child = parent.getOwnerDocument().createElementNS(
                NAMESPACE_URI,
                "tns:" + name);
        child.setTextContent(value);
        parent.appendChild(child);
    }
}
