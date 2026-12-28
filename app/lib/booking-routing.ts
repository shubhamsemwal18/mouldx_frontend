import type { BookingView } from "./booking-types";

export const bookingBasePath = (view: BookingView) =>
  view === "admin" ? "/admin/bookings" : view === "host" ? "/owner/bookings" : "/bookings";

type ParticipantView = Exclude<BookingView, "admin">;

/**
 * Booking details inside the area of the mode the user is browsing in. A user can
 * be the host of one booking and the customer of another whatever their mode, so
 * `as` carries their side of this booking when it differs from the mode. It only
 * picks labels and forms; the backend decides access.
 */
export const bookingDetailPath = (id: string, role: ParticipantView, mode: ParticipantView) =>
  `${bookingBasePath(mode)}/${encodeURIComponent(id)}${role === mode ? "" : `?as=${role}`}`;

/** Reads `as` back on the booking pages; anything else falls back to the area's own side. */
export const bookingViewFrom = (as: unknown, mode: ParticipantView): ParticipantView =>
  as === "host" || as === "customer" ? as : mode;
