
"use client";

import { useState, useEffect } from 'react';
import type { Raffle } from '@/types';
import { getRaffles } from '@/lib/raffles';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import TotalEarnings from '@/components/dashboard/TotalEarnings';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function FinancialSummaryPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [isLoadingRaffles, setIsLoadingRaffles] = useState(true);

  useEffect(() => {
    if (!isAuthLoading && user?.role !== 'admin') {
      toast({
        title: "Acceso Denegado",
        description: "No tiene permiso para acceder a esta página.",
        variant: "destructive",
      });
      router.push('/');
    }
  }, [user, isAuthLoading, router, toast]);

  useEffect(() => {
    if (user?.role === 'admin') {
      async function loadRafflesData() {
        setIsLoadingRaffles(true);
        try {
          const fetchedRaffles = await getRaffles();
          setRaffles(fetchedRaffles);
        } catch (error) {
          console.error("Error fetching raffles for summary:", error);
          toast({
            title: "Error al Cargar Resumen",
            description: "No se pudieron cargar los datos de las rifas.",
            variant: "destructive",
          });
        } finally {
          setIsLoadingRaffles(false);
        }
      }
      loadRafflesData();
    }
  }, [user, toast]);

  if (isAuthLoading || user?.role !== 'admin') {
    return (
      <ProtectedRoute>
        <div className="flex justify-center items-center min-h-[calc(100vh-10rem)]">
          <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-primary"></div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6 pb-8">
        <Button variant="outline" asChild className="mb-6">
          <Link href="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver al Inicio
          </Link>
        </Button>
        {isLoadingRaffles ? (
           <div className="flex justify-center items-center min-h-[calc(100vh-20rem)]">
            <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-primary"></div>
          </div>
        ) : (
          <TotalEarnings raffles={raffles} />
        )}
      </div>
    </ProtectedRoute>
  );
}
