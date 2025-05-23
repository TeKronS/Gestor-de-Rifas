
import type { PaymentStatus } from '@/services/payment';
import * as z from 'zod';

export interface User {
  id: string;
  email: string;
  // Add other user-related fields if necessary
}

export interface Prize {
  id: string;
  name: string;
  brand?: string;
  model?: string;
  serial?: string;
  raffleId?: string; // Made optional as it's redundant for embedded prizes
}

// Define a type for the payment summary map
export type PaymentSummary = {
  [key in PaymentStatus]: Record<string, any>; // Cada estado es ahora un mapa
};

export interface Raffle {
  id: string;
  title: string;
  ticketQuantity: 999 | 9999; // Predefined quantities
  price: number;
  minTicketsPerPurchase: number; // Minimum tickets a person can buy
  closeDate?: Date | null; // Firestore will store null if undefined, Date if provided
  prizes: Prize[];
  createdAt: Date; // Will be a Firestore Timestamp, converted to Date on fetch
  ticketsSold: number;
  availableTicketNumbers: string[]; // Array of shuffled ticket numbers
  purchasedTicketNumbers: string[]; // Array to store numbers of sold tickets, initially empty
  paymentSummary: PaymentSummary; // New field for payment status summary
  imageUrl?: string; // Optional image URL for the raffle
}

export interface Ticket {
  id: string;
  raffleId: string;
  ticketNumber: string;
  buyerName: string;
  buyerId: string; // Cedula de identidad
  purchaseDate: Date;
  paymentId?: string; // Link to payment
  paymentStatus: PaymentStatus;
  buyerPhoneNumber?: string;
  buyerEmail?: string;
}

// For form handling
export interface PrizeFormData {
  name: string;
  brand?: string;
  model?: string;
  serial?: string;
}
export interface RaffleFormData {
  title: string;
  ticketQuantity: Raffle['ticketQuantity'];
  price: number;
  minTicketsPerPurchase: number;
  closeDate?: Date;
  prizes: PrizeFormData[];
  imageUrl?: string; // Optional image URL for the raffle
}

// Schema for Winner Form
export const winnerFormSchema = z.object({
  raffleId: z.string().min(1, "Debe seleccionar una rifa."),
  prizeId: z.string().min(1, "Debe seleccionar un premio."),
  winningTicketNumber: z.string().min(1, "El número del ticket ganador es obligatorio.").max(10, "El número de ticket no debe exceder los 10 caracteres."),
  awardDate: z.date({ required_error: "La fecha de premiación es obligatoria." }),
  winnerImage: z.string().min(1, "La imagen del ganador es obligatoria."), // Store as data URI
});

export type WinnerFormData = z.infer<typeof winnerFormSchema>;

export interface Winner extends WinnerFormData {
  id: string;
  raffleTitle: string; // Denormalized for display
  prizeName: string; // Denormalized for display
  createdAt: Date;
}
