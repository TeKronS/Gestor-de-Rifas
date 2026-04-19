
"use client";

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Edit, Gift, CalendarDays as CalendarIcon, Ticket as TicketIcon, Award } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Winner } from '@/types';
import { getWinners } from '@/lib/raffles'; // This will now fetch from Firestore
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
// import Image from 'next/image'; // Using img tag directly for simplicity with potentially internal/external URLs

export default function ManageWinnersPage() {
  const [winners, setWinners] = useState<Winner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const { user, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();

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
      async function loadWinners() {
        setIsLoading(true);
        try {
          const fetchedWinners = await getWinners();
          setWinners(fetchedWinners);
        } catch (error) {
          console.error("Error fetching winners:", error);
          toast({ title: "Error", description: "No se pudieron cargar los ganadores.", variant: "destructive" });
        } finally {
          setIsLoading(false);
        }
      }
      loadWinners();
    }
  }, [toast, user]);

  if (isAuthLoading || user?.role !== 'admin') {
    return (
      <div className="flex justify-center items-center min-h-[calc(100vh-10rem)]">
        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-primary"></div>
      </div>
    );
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6 pb-8">
        <Button variant="outline" asChild className="mb-6 print:hidden">
          <Link href="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver al Inicio
          </Link>
        </Button>
        <Card className="w-full shadow-xl">
          <CardHeader>
            <CardTitle className="text-3xl font-bold text-primary flex items-center">
              <Award className="mr-3 h-8 w-8 text-accent" />
              Gestionar Ganadores
            </CardTitle>
            <CardDescription>
              Aquí puede ver y gestionar la lista de ganadores de todas sus rifas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center items-center py-10">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
              </div>
            ) : winners.length === 0 ? (
              <p className="text-muted-foreground text-center py-10">No hay ganadores registrados todavía.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {winners.map((winner) => (
                  <Card key={winner.id} className="flex flex-col overflow-hidden shadow-lg hover:shadow-xl transition-shadow">
                    <div className="relative w-full h-48 bg-muted">
                      {/* Using img tag directly */}
                      <img 
                        src={winner.winnerImage} 
                        alt={`Ganador de ${winner.raffleTitle}`}
                        className="object-contain w-full h-full" 
                        data-ai-hint="person award celebration"
                        onError={(e) => (e.currentTarget.src = 'https://placehold.co/300x200.png?text=Error+Imagen')}
                      />
                    </div>
                    <CardHeader>
                      <CardTitle className="text-lg text-primary truncate" title={winner.raffleTitle}>
                        Rifa: {winner.raffleTitle}
                      </CardTitle>
                      <CardDescription className="text-sm">
                        Premio: {winner.prizeName}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm flex-grow">
                       <div className="flex items-center">
                        <TicketIcon className="mr-2 h-4 w-4 text-accent" />
                        Ticket Ganador: {winner.winningTicketNumber}
                      </div>
                      <div className="flex items-center">
                        <CalendarIcon className="mr-2 h-4 w-4 text-accent" />
                        Fecha Premiación: {winner.awardDate && new Date(winner.awardDate).getTime() ? format(new Date(winner.awardDate), "PPP", { locale: es }) : 'N/A'}
                      </div>
                      <p className="text-xs text-muted-foreground pt-1">ID Ganador: {winner.id}</p>
                    </CardContent>
                    <CardFooter className="border-t pt-4">
                      <Button asChild variant="secondary" className="w-full shadow-md hover:shadow-lg transition-shadow">
                        <Link href={`/manage-winners/${winner.id}/edit`}>
                          <Edit className="mr-2 h-4 w-4" />
                          Editar Ganador
                        </Link>
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
