
"use client";

import RaffleForm from '@/components/raffles/RaffleForm';
import type { RaffleFormData, PaymentSummary } from '@/types';
// import { createRaffle } from '@/lib/raffles'; // No longer using mock
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid'; // For prize IDs
import type { PaymentStatus } from '@/services/payment';

// Helper function to format ticket numbers with leading zeros
function formatTicketNumber(number: number, totalTickets: 999 | 9999): string {
  const numDigits = totalTickets === 999 ? 3 : 4;
  return String(number).padStart(numDigits, '0');
}

// Helper function to shuffle an array (Fisher-Yates algorithm)
function shuffleArray<T>(array: T[]): T[] {
  const shuffledArray = [...array];
  for (let i = shuffledArray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledArray[i], shuffledArray[j]] = [shuffledArray[j], shuffledArray[i]];
  }
  return shuffledArray;
}

export default function CreateRafflePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (data: RaffleFormData) => {
    setIsLoading(true);
    try {
      const prizesForFirestore = data.prizes.map((prizeData) => ({
        ...prizeData,
        id: uuidv4(), // Generate unique ID for each prize
      }));

      // Generate and shuffle ticket numbers
      const ticketNumbers: string[] = [];
      for (let i = 1; i <= data.ticketQuantity; i++) {
        ticketNumbers.push(formatTicketNumber(i, data.ticketQuantity));
      }
      const shuffledTicketNumbers = shuffleArray(ticketNumbers);

      // Initialize payment summary map with empty maps for each status
      const initialPaymentSummary: PaymentSummary = {
        pending: {},
        late: {},
        confirmed: {},
        invalid_date: {},
        invalid_amount: {},
        null_reference: {},
        rejected: {},
      };

      const raffleToCreate = {
        title: data.title,
        ticketQuantity: data.ticketQuantity,
        price: data.price,
        minTicketsPerPurchase: data.minTicketsPerPurchase,
        closeDate: data.closeDate || null, // Firestore handles undefined as null, or explicitly null
        prizes: prizesForFirestore,
        createdAt: serverTimestamp(),
        ticketsSold: 0,
        availableTicketNumbers: shuffledTicketNumbers, // Add shuffled ticket numbers
        purchasedTicketNumbers: [], // Initialize empty array for sold tickets
        paymentSummary: initialPaymentSummary, // Add initialized payment summary
      };

      const docRef = await addDoc(collection(db, "Rifas"), raffleToCreate);
      
      toast({
        title: "Rifa Creada Exitosamente",
        description: `La rifa "${raffleToCreate.title}" ha sido creada con ID: ${docRef.id}. Se generaron ${shuffledTicketNumbers.length} números de ticket.`,
        variant: "default",
      });
      router.push('/manage-raffles');
    } catch (error) {
      console.error("Error creating raffle in Firestore:", error);
      toast({
        title: "Error al Crear Rifa",
        description: (error instanceof Error ? error.message : "Hubo un problema al intentar crear la rifa. Por favor, inténtelo de nuevo."),
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
         <Button variant="outline" asChild className="mb-6">
          <Link href="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver al Inicio
          </Link>
        </Button>
        <RaffleForm onSubmit={handleSubmit} isLoading={isLoading} />
      </div>
    </ProtectedRoute>
  );
}

