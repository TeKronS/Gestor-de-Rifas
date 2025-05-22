
"use client";

import RaffleForm from '@/components/raffles/RaffleForm';
import type { RaffleFormData } from '@/types';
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

      const raffleToCreate = {
        title: data.title,
        ticketQuantity: data.ticketQuantity,
        price: data.price,
        minTicketsPerPurchase: data.minTicketsPerPurchase,
        closeDate: data.closeDate || null, // Firestore handles undefined as null, or explicitly null
        prizes: prizesForFirestore,
        createdAt: serverTimestamp(),
        ticketsSold: 0,
      };

      const docRef = await addDoc(collection(db, "Rifas"), raffleToCreate);
      
      toast({
        title: "Rifa Creada Exitosamente",
        description: `La rifa "${raffleToCreate.title}" ha sido creada con ID: ${docRef.id}.`,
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
