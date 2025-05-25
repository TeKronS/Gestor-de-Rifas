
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

export default function AddWinnersPage() {
  const { toast } = useToast();
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [selectedRafflePrizes, setSelectedRafflePrizes] = useState<Prize[]>([]);
  const [isLoadingRaffles, setIsLoadingRaffles] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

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
    setIsSubmitting(true);
    try {
      const raffle = raffles.find(r => r.id === data.raffleId);
      if (!raffle) {
        toast({ title: "Error", description: "Rifa no encontrada.", variant: "destructive" });
        setIsSubmitting(false);
        return;
      }
      const prize = raffle.prizes.find(p => p.id === data.prizeId);
      if (!prize) {
        toast({ title: "Error", description: "Premio no encontrado.", variant: "destructive" });
        setIsSubmitting(false);
        return;
      }

      const counterRef = doc(db, "counters", "winnersCounter");
      const formattedWinnerId = await runTransaction(db, async (transaction) => {
        const counterDoc = await transaction.get(counterRef);
        let currentNumericId = 0;
        if (counterDoc.exists()) {
          currentNumericId = counterDoc.data()?.currentId || 0;
        } else {
          transaction.set(counterRef, { currentId: 0 });
        }
        
        const nextNumericId = currentNumericId + 1;
        const generatedId = `winner${String(nextNumericId).padStart(4, '0')}`;
        
        transaction.update(counterRef, { currentId: nextNumericId });

        const winnerDataForFirestore = {
          ...data,
          raffleTitle: raffle.title,
          prizeName: prize.name,
          awardDate: Timestamp.fromDate(data.awardDate),
          createdAt: serverTimestamp(),
        };

        const newWinnerDocRef = doc(db, "Ganadores", generatedId);
        transaction.set(newWinnerDocRef, winnerDataForFirestore);
        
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
      console.error("Error creating winner:", error);
      toast({ title: "Error al Registrar Ganador", description: (error as Error).message || "No se pudo registrar el ganador.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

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
                          <Input placeholder="0001 - 9999" {...field} className="pl-10" maxLength={4} />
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
                            selected={field.value}
                            onSelect={(selectedDate) => {
                              console.log("[Calendar Debug] onSelect triggered. selectedDate:", selectedDate);
                              const newDateValue = selectedDate ? new Date(selectedDate.getTime()) : undefined;
                              console.log("[Calendar Debug] newDateValue created:", newDateValue);
                              console.log("[Calendar Debug] field.value BEFORE onChange:", field.value);
                              
                              field.onChange(newDateValue); // Use field.onChange provided by RHF
                              
                              // It's better to check RHF's form state for errors after the update cycle
                              setTimeout(() => {
                                console.log("[Calendar Debug] field.value AFTER onChange (in timeout):", form.getValues("awardDate"));
                                console.log("[Calendar Debug] formState.errors.awardDate (in timeout):", form.formState.errors.awardDate);
                              }, 0);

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

