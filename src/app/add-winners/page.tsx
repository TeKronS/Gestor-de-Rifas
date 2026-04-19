
"use client";

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Image as ImageIcon, Award, Calendar as CalendarIconLucide, Ticket as TicketIconLucide } from 'lucide-react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect } from 'react';
import type { Raffle, Prize } from '@/types';
import { winnerFormSchema, type WinnerFormData } from '@/types';
import { getRaffles } from '@/lib/raffles';
import { cn } from '@/lib/utils';
import { db } from '@/lib/firebase';
import { collection, doc, runTransaction, serverTimestamp, Timestamp, getDoc } from 'firebase/firestore';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export default function AddWinnersPage() {
  const { toast } = useToast();
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [selectedRafflePrizes, setSelectedRafflePrizes] = useState<Prize[]>([]);
  const [isLoadingRaffles, setIsLoadingRaffles] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const { user, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();

  const form = useForm<WinnerFormData>({
    resolver: zodResolver(winnerFormSchema),
    defaultValues: {
      raffleId: '',
      prizeId: '',
      winningTicketNumber: '',
      awardDate: new Date(),
      winnerImage: '',
    },
  });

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
    async function loadRafflesData() {
      setIsLoadingRaffles(true);
      try {
        const fetchedRaffles = await getRaffles();
        setRaffles(fetchedRaffles);
      } catch (error) {
        console.error("Error fetching raffles:", error);
        toast({ title: "Error", description: "No se pudieron cargar las rifas.", variant: "destructive" });
      } finally {
        setIsLoadingRaffles(false);
      }
    }
    loadRafflesData();
  }, [toast]);

  const selectedRaffleId = form.watch('raffleId');

  useEffect(() => {
    if (selectedRaffleId) {
      const raffle = raffles.find(r => r.id === selectedRaffleId);
      setSelectedRafflePrizes(raffle ? raffle.prizes : []);
      form.setValue('prizeId', '');
    } else {
      setSelectedRafflePrizes([]);
    }
  }, [selectedRaffleId, raffles, form]);

  const onSubmit = async (data: WinnerFormData) => {
    if (!user) {
        toast({ title: "Error", description: "Debe estar autenticado.", variant: "destructive" });
        return;
    }
    setIsSubmitting(true);
    const counterRef = doc(db, "counters", "winnersCounter");
    
    try {
      const formattedWinnerId = await runTransaction(db, async (transaction) => {
        const counterDoc = await transaction.get(counterRef);
        let currentNumericId = 0;
        if (counterDoc.exists()) {
          currentNumericId = counterDoc.data()?.currentId || 0;
        } else {
          // This transaction will fail if the user is not an admin,
          // as they don't have permission to create the counter doc.
          transaction.set(counterRef, { currentId: 0 });
        }
        
        const nextNumericId = currentNumericId + 1;
        const generatedId = `winner${String(nextNumericId).padStart(4, '0')}`;
        
        transaction.update(counterRef, { currentId: nextNumericId });
        
        const raffle = raffles.find(r => r.id === data.raffleId);
        if (!raffle) throw new Error("Rifa no encontrada.");
        const prize = raffle.prizes.find(p => p.id === data.prizeId);
        if (!prize) throw new Error("Premio no encontrado.");

        const winnerDataForFirestore = {
          ...data,
          raffleTitle: raffle.title,
          prizeName: prize.name,
          awardDate: Timestamp.fromDate(data.awardDate),
          createdAt: serverTimestamp(),
          createdBy: {
            uid: user.id,
            name: user.name || user.email,
            email: user.email,
          },
        };

        const newWinnerDocRef = doc(db, "Ganadores", generatedId);
        transaction.set(newWinnerDocRef, winnerDataForFirestore);

        const auditRef = doc(collection(db, "Auditoria"));
        transaction.set(auditRef, {
            action: 'create_winner',
            userId: user.id,
            userName: user.name || user.email,
            userRole: user.role,
            timestamp: serverTimestamp(),
            details: {
                winnerId: generatedId,
                raffleId: data.raffleId,
                raffleTitle: raffle.title,
                prizeName: prize.name,
                winningTicketNumber: data.winningTicketNumber
            }
        });
        
        return generatedId;
      });
      
      toast({
        title: "Ganador Registrado",
        description: `El ganador con ID ${formattedWinnerId} y ticket ${data.winningTicketNumber} ha sido registrado exitosamente.`,
        variant: "default"
      });
      form.reset({
        raffleId: '',
        prizeId: '',
        winningTicketNumber: '',
        awardDate: new Date(),
        winnerImage: '',
      });
    } catch (error) {
      const permissionError = new FirestorePermissionError({
        path: `counters/winnersCounter or Ganadores collection`,
        operation: 'update', // This is a transaction, so it could be set, update, or get
        requestResourceData: data,
      });
      errorEmitter.emit('permission-error', permissionError);

      console.error("Error creating winner:", error);
      toast({ title: "Error al Registrar Ganador", description: (error as Error).message || "No se pudo registrar el ganador.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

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
        <Card className="w-full max-w-2xl mx-auto shadow-xl">
          <CardHeader>
            <CardTitle className="text-3xl font-bold text-primary flex items-center">
              <Award className="mr-3 h-8 w-8 text-accent" />
              Agregar Ganador
            </CardTitle>
            <CardDescription>
              Seleccione la rifa, el premio, el ticket ganador, la fecha y la URL de la imagen del ganador.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField
                  control={form.control}
                  name="raffleId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Seleccionar Rifa *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || ''} disabled={isLoadingRaffles}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={isLoadingRaffles ? "Cargando rifas..." : "Elija una rifa"} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {raffles.length === 0 && !isLoadingRaffles ? (
                            <div className="p-4 text-sm text-muted-foreground">No hay rifas disponibles.</div>
                          ) : (
                            raffles.map(raffle => (
                              <SelectItem key={raffle.id} value={raffle.id}>{raffle.title}</SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="prizeId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Seleccionar Premio Ganado *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || ''} disabled={!selectedRaffleId || selectedRafflePrizes.length === 0}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue 
                              placeholder={
                                !selectedRaffleId 
                                ? "Seleccione una rifa primero" 
                                : selectedRafflePrizes.length === 0 
                                ? "Esta rifa no tiene premios definidos" 
                                : "Elija un premio"
                              } 
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                           {selectedRafflePrizes.length === 0 && selectedRaffleId ? (
                            <div className="p-4 text-sm text-muted-foreground">No hay premios para la rifa seleccionada.</div>
                          ) : (
                            selectedRafflePrizes.map(prize => (
                              <SelectItem key={prize.id} value={prize.id}>{prize.name}</SelectItem>
                            ))
                           )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="winningTicketNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número de Ticket Ganador *</FormLabel>
                      <div className="relative">
                          <TicketIconLucide className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <FormControl>
                          <Input placeholder="001 - 9999" {...field} className="pl-10" maxLength={4} />
                          </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="awardDate"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Fecha de Premiación / Entrega *</FormLabel>
                      <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant={"outline"}
                              className={cn("w-full pl-3 text-left font-normal", !field.value && "text-muted-foreground")}
                            >
                              {field.value ? format(field.value, "PPP", { locale: es }) : <span>Seleccione una fecha</span>}
                              <CalendarIconLucide className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            onSelect={(selectedDate) => {
                              const newDateValue = selectedDate ? new Date(selectedDate.getTime()) : undefined;
                              field.onChange(newDateValue); 
                              setIsCalendarOpen(false);
                            }}
                            initialFocus
                            locale={es}
                          />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="winnerImage"
                  render={({ field }) => ( 
                    <FormItem>
                      <FormLabel>URL de la Imagen del Ganador *</FormLabel>
                      <div className="relative">
                          <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
                          <FormControl>
                              <Input 
                                type="text" 
                                placeholder="https://ejemplo.com/imagen-ganador.png" 
                                {...field} 
                                className="pl-10"
                              />
                          </FormControl>
                      </div>
                       {field.value && winnerFormSchema.shape.winnerImage.safeParse(field.value).success && (
                        <div className="mt-4 relative w-40 h-40 sm:w-48 sm:h-48 border-2 border-dashed border-primary/50 rounded-lg overflow-hidden mx-auto p-1 bg-muted/50">
                          <img src={field.value} alt="Vista previa del ganador" data-ai-hint="person award" className="object-contain w-full h-full rounded-md" />
                        </div>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isSubmitting || isLoadingRaffles}>
                  {isSubmitting ? "Guardando Ganador..." : "Registrar Ganador"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
