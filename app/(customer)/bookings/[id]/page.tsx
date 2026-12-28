import BookingDetail from "@/app/components/bookings/BookingDetail";
import { bookingViewFrom } from "@/app/lib/booking-routing";
export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ as?: string | string[] }> }) {
  const [{ id }, { as }] = await Promise.all([params, searchParams]);
  return <BookingDetail id={id} view={bookingViewFrom(as, "customer")} />;
}
