
/**
 * Represents a payment status.
 */
export type PaymentStatus = "pending" | "late" | "confirmed" | "invalid_date" | "invalid_amount" | "null_reference" | "rejected";

/**
 * Represents payment information for a raffle ticket.
 * This interface is more for "internal" payments or already processed ones.
 * For pending public payments, see RawPendingPublicPayment in ManagePayments.tsx
 */
export interface Payment {
  /**
   * The payment ID.
   */
  paymentId: string;
  /**
   * The ticket number associated with the payment.
   */
  ticketNumber?: string;
  /**
   * The list of ticket numbers associated with the payment.
   */
  ticketNumbers?: string[];
  /**
   * The quantity of tickets covered by this payment.
   */
  ticketQuantity?: number;
  /**
   * The amount paid.
   */
  amount: number;
  /**
   * The date of the payment.
   */
  paymentDate: Date;
  /**
   * The status of the payment.
   */
  status: PaymentStatus;
  /**
   * The reference number for the payment.
   */
  referenceNumber?: string;
  /**
   * The name of the buyer.
   */
  buyerName?: string;
  /**
   * The ID (e.g., Cédula) of the buyer.
   */
  buyerId?: string;
  /**
   * The phone number of the buyer.
   */
  buyerPhoneNumber?: string;
  /**
   * The email of the buyer.
   */
  buyerEmail?: string;
}

// Import the mock update function from raffles.ts (or actual update function later)
import { updateMockTicketPaymentStatus } from '@/lib/raffles';


/**
 * Asynchronously retrieves payments based on the provided criteria.
 * This function is now less relevant for "pending" status if those are in a subcollection.
 * It might be used for 'confirmed', 'rejected' (internal), etc. from mock data or main raffle doc.
 * @param status The status of payments to retrieve.
 * @returns A promise that resolves to an array of Payment objects.
 */
export async function getPayments(status: PaymentStatus): Promise<Payment[]> {
  console.warn("getPayments function in services/payment.ts might be deprecated or need adjustment for new subcollection flow. Check lib/raffles.ts for data fetching.")
  return [];
}

/**
 * Updates the status of an "internal" payment (e.g., one in mockTickets or already in paymentSummary).
 *
 * @param paymentId The ID of the payment to update.
 * @param status The new status of the payment.
 * @returns A promise that resolves when the payment status is updated.
 */
export async function updatePaymentStatus(paymentId: string, status: PaymentStatus): Promise<void> {
  // This would call a real API or update Firestore in a real application.
  // For mock data, we call the function from lib/raffles.ts.
  console.log(`Updating internal/mock payment ${paymentId} to status ${status}.`);
  const success = await updateMockTicketPaymentStatus(paymentId, status);
  if (!success) {
    console.warn(`Mock/Internal payment with ID ${paymentId} not found for status update.`);
    // Consider throwing an error if an update is expected to always succeed.
  }
}

// Functions to interact with the PagosPublicosPendientes subcollection
// will now reside in lib/raffles.ts to keep Firestore logic centralized there.
// Examples: getPendingPublicPayments, processPendingPayment, rejectPendingPayment.
