
import type { PaymentStatus } from '@/services/payment';
import * as z from 'zod';
import type { Timestamp } from 'firebase/firestore';


export interface User {
  id: string;
  email: string;
  name?: string;
}

export interface Prize {
  id: string;
  name: string;
  brand?: string;
  model?: string;
  serial?: string;
  raffleId?: string; 
}

export interface VerificationInfo {
  adminId: string;
  adminName: string;
}

// Interfaz para un documento de pago pendiente en la subcolección
export interface RawPendingPublicPaymentEntry {
  id: string; // El ID del documento en la subcolección
  buyerName: string;
  buyerId: string;
  buyerPhoneNumber?: string;
  buyerEmail?: string;
  amount: number;
  reference: string;
  paymentDate: string; // Fecha que el usuario ingresó
  paymentMethod: string;
  ticketQuantity: number;
  clientSubmittedAt: Timestamp | Date; // Firestore Timestamp
  raffleTitle?: string; // Opcional, si se guarda
  beingVerifiedBy?: VerificationInfo | null; // Nuevo campo
}


// Define a type for the payment summary map
export type PaymentSummary = {
  [key in Exclude<PaymentStatus, 'pending'>]: Record<string, any>; 
};

export interface Raffle {
  id: string;
  title: string;
  imageUrl: string; 
  headerImageUrl?: string; // Opcional: URL para la imagen de cabecera del correo
  ticketQuantity: 999 | 9999; // Predefined quantities
  price: number;
  minTicketsPerPurchase: number; // Minimum tickets a person can buy
  maxTicketsPerPurchase: number; // Maximum tickets a person can buy
  closeDate?: Date | null; // Firestore will store null if undefined, Date if provided
  prizes: Prize[];
  status: 'open' | 'closed'; // Manual status for sales
  createdAt: Date; // Will be a Firestore Timestamp, converted to Date on fetch
  ticketsSold: number;
  availableTicketNumbers: string[]; // Array of shuffled ticket numbers
  purchasedTicketNumbers: string[]; // Array to store numbers of sold tickets, initially empty
  paymentSummary: PaymentSummary; 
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
  imageUrl: string; 
  headerImageUrl?: string;
  ticketQuantity: Raffle['ticketQuantity'];
  price: number;
  minTicketsPerPurchase: number;
  maxTicketsPerPurchase: number;
  closeDate?: Date;
  status: 'open' | 'closed';
  prizes: PrizeFormData[];
}

// Schema for Winner Form
export const winnerFormSchema = z.object({
  raffleId: z.string().min(1, "Debe seleccionar una rifa."),
  prizeId: z.string().min(1, "Debe seleccionar un premio."),
  winningTicketNumber: z.string()
    .regex(/^\d{3,4}$/, "El número de ticket debe ser de 3 o 4 dígitos numéricos.")
    .refine(val => {
      const num = parseInt(val, 10);
      return num >= 1;
    }, { message: "El número de ticket debe ser mayor a 0." }),
  awardDate: z.date({ required_error: "La fecha de premiación es obligatoria." }),
  winnerImage: z.string().min(1, "La URL de la imagen del ganador es obligatoria.").url({ message: "Por favor ingrese una URL válida para la imagen." }),
});

export type WinnerFormData = z.infer<typeof winnerFormSchema>;

export interface Winner extends WinnerFormData {
  id: string; // This will be the Firestore document ID like winner0001
  raffleTitle: string; // Denormalized for display
  prizeName: string; // Denormalized for display
  createdAt: Date; // Firestore Timestamp converted to Date
  // awardDate is already part of WinnerFormData as Date
}
