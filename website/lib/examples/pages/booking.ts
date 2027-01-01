import type { ExamplePage } from "../example-pages";

export const bookingExample: ExamplePage = {
  id: "booking",
  title: "Hotel Booking Database Schema",
  description:
    "A booking system's database in 9 tables: places, room types, rooms, guests, bookings, payments and reviews. With its ER diagram and SQL to copy.",
  heading: "Hotel booking database schema",
  intro:
    "The database of a site where guests book a room in a hotel, a guest house or a holiday home. It knows which rooms there are and what they cost, who stays when, and what has been paid.",
  summary: "Rooms, guests, stays and payments, for hotels and holiday homes.",
  tableLines: {
    amenities: "What a room can have, each listed once",
    bookings: "One stay of a guest in a room",
  },
  decisions: [
    {
      title: "The price belongs to the type, the stay to the room",
      reason:
        "Ten double rooms have one price, in room_types. A booking names the room itself and keeps its own total, so a new price does not change a stay that is already booked.",
      sql: [
        "price_per_night numeric(8, 2) NOT NULL",
        "total_amount numeric(10, 2) NOT NULL",
        "ALTER TABLE bookings ADD FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE RESTRICT;",
      ],
    },
    {
      title: "A stay has at least one night",
      reason:
        "leaves_on is the morning after the last night, and a check keeps it after arrives_on. That two stays in a room do not overlap is not checked here: your app has to look before it books.",
      sql: ["CONSTRAINT bookings_at_least_one_night CHECK (leaves_on > arrives_on)"],
    },
    {
      title: "A review needs a stay",
      reason:
        "It points to a booking, not to a guest or a place, and only one review can point to the same booking. A review without a stay, or a second one, is refused.",
      sql: ["booking_id bigint NOT NULL UNIQUE"],
    },
  ],
  sqlNotes: [],
  relatedSearchPage: "postgresql-er-diagram",
};
