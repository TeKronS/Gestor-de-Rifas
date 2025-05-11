import type { PaymentStatus } from '@/services/payment';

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
  raffleId: string;
}

export interface Raffle {
  id: string;
  title: string;
  ticketQuantity: 999 | 9999; // Predefined quantities
  price: number;
  minTicketsPerPurchase: number; // Minimum tickets a person can buy
  closeDate?: Date;
  prizes: Prize[];
  createdAt: Date;
  ticketsSold: number;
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
}
