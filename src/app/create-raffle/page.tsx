
"use client";

import RaffleForm from '@/components/raffles/RaffleForm';
import type { RaffleFormData, PaymentSummary } from '@/types';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { db } from '@/lib/firebase';
import { collection, doc, runTransaction, serverTimestamp, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid'; // For prize IDs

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
      const counterRef = doc(db, "counters", "rafflesCounter");
      const newRaffleId = await runTransaction(db, async (transaction) => {
        const counterDoc = await transaction.get(counterRef);
        let currentNumericId = 0;
        if (counterDoc.exists()) {
          currentNumericId = counterDoc.data()?.currentId || 0;
        } else {
          // Initialize counter if it doesn't exist
          transaction.set(counterRef, { currentId: 0 });
        }
        
        const nextNumericId = currentNumericId + 1;
        const formattedRaffleId = `raffleid${String(nextNumericId).padStart(5, '0')}`;
        
        transaction.update(counterRef, { currentId: nextNumericId });

        const prizesForFirestore = data.prizes.map((prizeData) => ({
          ...prizeData,
          id: uuidv4(),
        }));

        const ticketNumbers: string[] = [];
        for (let i = 1; i <= data.ticketQuantity; i++) {
          ticketNumbers.push(formatTicketNumber(i, data.ticketQuantity));
        }
        const shuffledTicketNumbers = shuffleArray(ticketNumbers);

        const initialPaymentSummary: Omit<PaymentSummary, 'pending'> = { // Omitting 'pending'
          late: {},
          confirmed: {},
          invalid_date: {},
          invalid_amount: {},
          null_reference: {},
          rejected: {},
        };

        const raffleToCreate = {
          title: data.title,
          imageUrl: data.imageUrl, // Now mandatory
          ticketQuantity: data.ticketQuantity,
          price: data.price,
          minTicketsPerPurchase: data.minTicketsPerPurchase,
          closeDate: data.closeDate || null,
          prizes: prizesForFirestore,
          createdAt: serverTimestamp(),
          ticketsSold: 0,
          availableTicketNumbers: shuffledTicketNumbers,
          purchasedTicketNumbers: [],
          paymentSummary: initialPaymentSummary,
          PagosPublicosPendientes: {}, // Inicializar como un objeto vacío
        };

        const newRaffleDocRef = doc(db, "Rifas", formattedRaffleId);
        transaction.set(newRaffleDocRef, raffleToCreate);
        
        // No es necesario crear la subcolección PagosPublicosPendientes aquí.
        // Se creará automáticamente cuando se añada el primer documento a ella.

        return formattedRaffleId;
      });
      
      toast({
        title: "Rifa Creada Exitosamente",
        description: `La rifa "${data.title}" ha sido creada con ID: ${newRaffleId}. Se generaron ${data.ticketQuantity} números de ticket.`,
        variant: "default",
      });
      router.push('/manage-raffles');
    } catch (error) {
      console.error("Error creating raffle with sequential ID in Firestore:", error);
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
