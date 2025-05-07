"use client";

import RaffleForm from '@/components/raffles/RaffleForm';
import type { RaffleFormData } from '@/types';
import { createRaffle } from '@/lib/raffles';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';

export default function CreateRafflePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (data: RaffleFormData) => {
    setIsLoading(true);
    try {
      const newRaffle = await createRaffle(data);
      toast({
        title: "Rifa Creada Exitosamente",
        description: `La rifa "${newRaffle.title}" ha sido creada.`,
        variant: "default",
      });
      router.push('/manage-raffles');
    } catch (error) {
      console.error("Error creating raffle:", error);
      toast({
        title: "Error al Crear Rifa",
        description: "Hubo un problema al intentar crear la rifa. Por favor, inténtelo de nuevo.",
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
