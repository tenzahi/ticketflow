package com.ticketflow.seat_service;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(classes = SeatServiceApplication.class, properties = {
		"spring.datasource.url=jdbc:h2:mem:seatdb;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
		"spring.datasource.username=sa",
		"spring.datasource.password=",
		"spring.datasource.driver-class-name=org.h2.Driver",
		"spring.jpa.hibernate.ddl-auto=create-drop",
		"grpc.server.port=-1"
})
class SeatServiceApplicationTests {

	@Test
	void contextLoads() {
	}

}
