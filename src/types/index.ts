
import * as z from 'zod';
import type { Timestamp } from 'firebase/firestore';

/**
 * Represents a payment status.
 */
export type PaymentStatus = "pending" | "late" | "confirmed" | "invalid_date" | "invalid_amount" | "null_reference" | "rejected";

/**
 * Represents payment information for a raffle ticket, typically used for displaying processed payments.
 */
export interface Payment {
  paymentId: string;
  ticketNumber?: string;
  ticketNumbers?: string[];
  ticketQuantity?: number;
  amount: number;
  paymentDate: Date;
  status: PaymentStatus;
  referenceNumber?: string;
  buyerName?: string;
  buyerId?: string;
  buyerPhoneNumber?: string;
  buyerEmail?: string;
  issuingBank?: string;
  receivingBank?: string;
}

/**
 * Represents a detailed log of a payment event, stored within the Raffle's paymentSummary.
 */
export interface PaymentLog {
  // Common fields
  buyerName: string;
  buyerId: string;
  amount: number;
  ticketQuantity: number;
  paymentMethod: string;
  paymentDate: string | Date | Timestamp;
  referenceNumber?: string; // For confirmed
  reference?: string; // For rejected from pending
  buyerPhoneNumber?: string;
  buyerEmail?: string;
  issuingBank?: string;
  receivingBank?: string;
  raffleTitle?: string;

  // Status specific
  status?: PaymentStatus;
  ticketNumbers?: string[]; // confirmed
  
  // Timestamps
  processedAt?: Timestamp; // confirmed
  rejectedAt?: Timestamp; // rejected
  revertedAt?: Timestamp; // reverted
  clientSubmittedAt?: Timestamp | Date; // from pending

  // Auditoria
  confirmedBy?: { uid: string; name: string; email: string; };
  rejectedBy?: { uid: string; name: string; email: string; };
  revertedBy?: { uid: string; name: string; email: string; };

  // Tracing
  originalPendingId?: string;
  rejectionReason?: PaymentStatus;
}


export interface User {
  id: string;
  email: string;
  name?: string;
  cedula?: string;
  role: 'admin' | 'employee';
}

export interface Prize {
  id:string;
  name: string;
  brand?: string;
  model?: string;
  serial?: string;
  cost?: number;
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
  buyerPhoneNumber: string;
  buyerEmail: string;
  amount: number;
  reference: string;
  paymentDate: string; // Fecha que el usuario ingresó
  paymentMethod: string;
  ticketQuantity: number;
  raffleTitle: string;
  issuingBank: string;
  receivingBank: string;
  clientSubmittedAt: Timestamp | Date; // Firestore Timestamp
  status: 'pending';
  beingVerifiedBy?: VerificationInfo | null; // Nuevo campo
}


// Define a type for the payment summary map
export type PaymentSummary = {
  // The value is a map of paymentId -> PaymentLog
  [key in Exclude<PaymentStatus, 'pending'>]?: Record<string, PaymentLog>; 
};

export interface Raffle {
  id: string;
  title: string;
  imageUrl: string; 
  ticketQuantity: 999 | 9999; // Predefined quantities
  price: number;
  minTicketsPerPurchase: number; // Minimum tickets a person can buy
  maxTicketsPerPurchase: number; // Maximum tickets a person can buy
  closeDate: Date;
  prizes: Prize[];
  status: 'open' | 'closed' | 'paused' | 'deleted'; // Manual status for sales
  createdAt: Date; // Will be a Firestore Timestamp, converted to Date on fetch
  createdBy?: {
    uid: string;
    name: string;
    email: string;
  };
  ticketsSold: number;
  availableTicketNumbers: string[]; // Array of shuffled ticket numbers
  purchasedTicketNumbers: string[]; // Array to store numbers of sold tickets, initially empty
  paymentSummary: PaymentSummary; 
  hasBeenExtended?: boolean;
  conalotFeePercentage?: number;
  beneficencePercentage?: number;
  prizeCost?: number;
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
export const prizeSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, { message: 'El nombre del premio es obligatorio.' }),
  brand: z.string().optional(),
  model: z.string().optional(),
  serial: z.string().optional(),
  cost: z.coerce.number().min(0, "El costo no puede ser negativo.").optional(),
});

export type PrizeFormData = z.infer<typeof prizeSchema>;

const MAX_IMAGE_SIZE_MB = 4;
const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

export const raffleFormSchema = z.object({
  title: z.string().min(3, { message: 'El título debe tener al menos 3 caracteres.' }),
  imageUrl: z.string()
    .min(1, { message: "La imagen es obligatoria." })
    .refine((dataUrl) => {
        if (!dataUrl.startsWith('data:image/')) return false;
        const base64 = dataUrl.split(',')[1];
        if (!base64) return false;
        // Estimate byte size from base64 string length
        const byteLength = base64.length * (3 / 4) - 2;
        return byteLength <= MAX_IMAGE_SIZE_BYTES;
    }, `El tamaño de la imagen no debe superar los ${MAX_IMAGE_SIZE_MB}MB.`),
  ticketQuantity: z.union([
    z.literal(999),
    z.literal(9999),
  ]),
  price: z.coerce.number().min(1, { message: 'El precio por ticket debe ser al menos 1.' }),
  minTicketsPerPurchase: z.coerce.number()
    .int({ message: 'La cantidad mínima de tickets por compra debe ser un número entero.' })
    .min(1, {message: 'La cantidad mínima de tickets por compra debe ser al menos 1.'}),
  maxTicketsPerPurchase: z.coerce.number()
    .int({ message: 'La cantidad máxima de tickets por compra debe ser un número entero.' })
    .min(1, {message: 'La cantidad máxima de tickets por compra debe ser al menos 1.'}),
  closeDate: z.date({ required_error: "La fecha de cierre es obligatoria." }),
  status: z.enum(['open', 'closed', 'paused'], { required_error: 'Debe seleccionar un estado para la rifa.' }),
  prizes: z.array(prizeSchema).min(1, { message: 'Debe agregar al menos un premio.' }),
  conalotFeePercentage: z.coerce.number().min(0, "El porcentaje no puede ser negativo.").max(100, "El porcentaje no puede ser mayor a 100.").optional(),
  beneficencePercentage: z.coerce.number().min(0, "El porcentaje no puede ser negativo.").max(100, "El porcentaje no puede ser mayor a 100.").optional(),
}).refine(data => data.maxTicketsPerPurchase >= data.minTicketsPerPurchase, {
  message: "El máximo de tickets no puede ser menor que el mínimo.",
  path: ["maxTicketsPerPurchase"],
}).refine(data => data.maxTicketsPerPurchase <= data.ticketQuantity, {
  message: "El máximo por compra no puede ser mayor al total de tickets.",
  path: ["maxTicketsPerPurchase"],
});

export type RaffleFormData = z.infer<typeof raffleFormSchema>;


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
  createdBy?: {
    uid: string;
    name: string;
    email: string;
  };
  // awardDate is already part of WinnerFormData as Date
}

// Schema for Create User Form
export const createUserFormSchema = z.object({
  name: z.string().min(3, "El nombre debe tener al menos 3 caracteres."),
  cedula: z.string().min(5, "La cédula debe tener al menos 5 caracteres."),
  email: z.string().email("Debe proporcionar un correo electrónico válido."),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres."),
  confirmPassword: z.string().min(6, "La confirmación de contraseña debe tener al menos 6 caracteres."),
}).refine(data => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden.",
  path: ["confirmPassword"], // Set error on the confirmPassword field
});

export type CreateUserFormData = z.infer<typeof createUserFormSchema>;
