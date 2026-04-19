
"use client";

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Image as ImageIcon, Award, Calendar as CalendarIconLucide, Ticket as TicketIconLucide, Edit } from 'lucide-react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect } from 'react';
import type { Raffle, Prize, Winner } from '@/types';
import { winnerFormSchema, type WinnerFormData } from '@/types';
// getRaffles, getWinnerById, updateWinner will now fetch/update from Firestore
import { getRaffles, getWinnerById, updateWinner } from '@/lib/raffles'; 
import { cn } from '@/lib/utils';
import { useParams, useRouter } from 'next/navigation';
import { Timestamp } from 'firebase/firestore';
import { useAuth } from '@/contexts/AuthContext';


export default function EditWinnerPage() {
  const { toast } = useToast();
  const router = useRouter();
  const params = useParams();
  const winnerId = params.winnerId as string;
  const { user, isLoading: isAuthLoading } = useAuth();

  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [winnerToEdit, setWinnerToEdit] = useState<Winner | null>(null);
  const [selectedRafflePrizes, setSelectedRafflePrizes] = useState<Prize[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  const form = useForm<WinnerFormData>({
    resolver: zodResolver(winnerFormSchema),
    defaultValues: { // These will be overridden by fetched data
      raffleId: '',
      prizeId: '',
      winningTicketNumber: '',
      awardDate: new Date(), // Default to today, will be overridden by fetched data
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
    if (user?.role !== 'admin') return;
    
    async function loadInitialData() {
      if (!winnerId) {
        toast({ title: "Error", description: "ID de ganador no proporcionado.", variant: "destructive" });
        router.push('/manage-winners');
        return;
      }
      setIsLoadingData(true);
      try {
        const [fetchedRaffles, fetchedWinner] = await Promise.all([
          getRaffles(),
          getWinnerById(winnerId) 
        ]);
        
        setRaffles(fetchedRaffles);

        if (fetchedWinner) {
          setWinnerToEdit(fetchedWinner);
          // Ensure awardDate is a JavaScript Date object for the form
          let awardDateToSet: Date;
          if (fetchedWinner.awardDate instanceof Timestamp) {
            awardDateToSet = fetchedWinner.awardDate.toDate();
          } else if (typeof fetchedWinner.awardDate === 'string') {
            awardDateToSet = parseISO(fetchedWinner.awardDate);
          } else if (fetchedWinner.awardDate instanceof Date) { 
            awardDateToSet = fetchedWinner.awardDate;
          } else {
            console.warn("Unexpected awardDate format from Firestore, defaulting to today for form:", fetchedWinner.awardDate);
            awardDateToSet = new Date(); 
          }


          form.reset({
            raffleId: fetchedWinner.raffleId,
            prizeId: fetchedWinner.prizeId,
            winningTicketNumber: fetchedWinner.winningTicketNumber,
            awardDate: awardDateToSet,
            winnerImage: fetchedWinner.winnerImage,
          });

          const initialRaffle = fetchedRaffles.find(r => r.id === fetchedWinner.raffleId);
          if (initialRaffle) {
            setSelectedRafflePrizes(initialRaffle.prizes);
          }

        } else {
          toast({ title: "Error", description: "Ganador no encontrado.", variant: "destructive" });
          router.push('/manage-winners');
        }
      } catch (error) {
        console.error("Error fetching data for edit:", error);
        toast({ title: "Error", description: "No se pudieron cargar los datos para editar.", variant: "destructive" });
      } finally {
        setIsLoadingData(false);
      }
    }
    loadInitialData();
  }, [winnerId, toast, router, form, user]);

  const selectedRaffleId = form.watch('raffleId');

  useEffect(() => {
    if (selectedRaffleId && raffles.length > 0) {
      const raffle = raffles.find(r => r.id === selectedRaffleId);
      setSelectedRafflePrizes(raffle ? raffle.prizes : []);
      // If raffle changes and it's different from the original winner's raffle, reset prizeId
      if (winnerToEdit && selectedRaffleId !== winnerToEdit.raffleId) {
         form.setValue('prizeId', ''); 
      }
    } else if (!selectedRaffleId) {
      setSelectedRafflePrizes([]);
    }
  }, [selectedRaffleId, raffles, form, winnerToEdit]);

  const onSubmit = async (data: WinnerFormData) => {
    if (!winnerId || !user) return;
    setIsSubmitting(true);
    try {
      // Pass allRaffles so updateWinner can denormalize raffleTitle and prizeName
      await updateWinner(winnerId, data, raffles, user); 
      toast({
        title: "Ganador Actualizado",
        description: `El ganador con ID ${winnerId} ha sido actualizado exitosamente.`,
        variant: "default"
      });
      router.push('/manage-winners');
    } catch (error) {
      console.error("Error updating winner:", error);
      toast({ title: "Error al Actualizar Ganador", description: (error as Error).message || "No se pudo actualizar el ganador.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading || user?.role !== 'admin' || isLoadingData) {
    return (
      <ProtectedRoute>
        <div className="flex justify-center items-center min-h-[calc(100vh-10rem)]">
          <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-primary"></div>
        </div>
      </ProtectedRoute>
    );
  }

  if (!winnerToEdit && !isLoadingData) {
     return (
      <ProtectedRoute>
        <div className="text-center py-10">
            <p>Ganador no encontrado o error al cargar. Redirigiendo...</p>
        </div>
      </ProtectedRoute>
     )
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6 pb-8">
        <Button variant="outline" asChild className="mb-6 print:hidden">
          <Link href="/manage-winners">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver a Gestionar Ganadores
          </Link>
        </Button>
        <Card className="w-full max-w-2xl mx-auto shadow-xl">
          <CardHeader>
            <CardTitle className="text-3xl font-bold text-primary flex items-center">
              <Edit className="mr-3 h-8 w-8 text-accent" />
              Editar Ganador (ID: {winnerId})
            </CardTitle>
            <CardDescription>
              Modifique la información del ganador y guarde los cambios.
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
                      <Select onValueChange={field.onChange} value={field.value || ''} disabled={isLoadingData || raffles.length === 0}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={isLoadingData ? "Cargando..." : (raffles.length === 0 ? "No hay rifas" : "Elija una rifa")} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {raffles.map(raffle => (
                            <SelectItem key={raffle.id} value={raffle.id}>{raffle.title}</SelectItem>
                          ))}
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
                                ? "Esta rifa no tiene premios" 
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
                          <Input placeholder="001 - 9999" {...field} className="pl-10" maxLength={4}/>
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
                          <img src={field.value} alt="Vista previa del ganador" data-ai-hint="person award" className="object-contain w-full h-full rounded-md" 
                           onError={(e) => (e.currentTarget.src = 'https://placehold.co/300x200.png?text=Error+URL')}
                          />
                        </div>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isSubmitting || isLoadingData}>
                  {isSubmitting ? "Guardando Cambios..." : "Actualizar Ganador"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
