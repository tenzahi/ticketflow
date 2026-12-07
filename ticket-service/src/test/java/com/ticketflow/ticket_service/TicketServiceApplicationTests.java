package com.ticketflow.ticket_service;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(classes = TicketServiceApplication.class, properties = {
		"spring.datasource.url=jdbc:h2:mem:ticketdb;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
		"spring.datasource.username=sa",
		"spring.datasource.password=",
		"spring.datasource.driver-class-name=org.h2.Driver",
		"spring.jpa.hibernate.ddl-auto=create-drop"
})
class TicketServiceApplicationTests {

	@Test
	void contextLoads() {
	}

}
