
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
import { useState, useEffect, type ChangeEvent } from 'react';
import type { Raffle, Prize, Winner } from '@/types';
import { winnerFormSchema, type WinnerFormData } from '@/types';
import { getRaffles, getWinnerById, updateWinner } from '@/lib/raffles';
import { cn } from '@/lib/utils';
import { useParams, useRouter } from 'next/navigation';

export default function EditWinnerPage() {
  const { toast } = useToast();
  const router = useRouter();
  const params = useParams();
  const winnerId = params.winnerId as string;

  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [winnerToEdit, setWinnerToEdit] = useState<Winner | null>(null);
  const [selectedRafflePrizes, setSelectedRafflePrizes] = useState<Prize[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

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
    async function loadInitialData() {
      setIsLoadingData(true);
      try {
        const [fetchedRaffles, fetchedWinner] = await Promise.all([
          getRaffles(),
          getWinnerById(winnerId)
        ]);
        
        setRaffles(fetchedRaffles);

        if (fetchedWinner) {
          setWinnerToEdit(fetchedWinner);
          // Ensure awardDate is a Date object
          const awardDate = typeof fetchedWinner.awardDate === 'string' 
                            ? parseISO(fetchedWinner.awardDate) 
                            : fetchedWinner.awardDate;

          form.reset({
            ...fetchedWinner,
            awardDate: awardDate,
          });
          setImagePreview(fetchedWinner.winnerImage);

          // Populate prizes for the initial raffle
          const initialRaffle = fetchedRaffles.find(r => r.id === fetchedWinner.raffleId);
          if (initialRaffle) {
            setSelectedRafflePrizes(initialRaffle.prizes);
          }

        } else {
          toast({ title: "Error", description: "Ganador no encontrado.", variant: "destructive" });
          router.push('/manage-winners');
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({ title: "Error", description: "No se pudieron cargar los datos para editar.", variant: "destructive" });
      } finally {
        setIsLoadingData(false);
      }
    }
    if (winnerId) {
      loadInitialData();
    }
  }, [winnerId, toast, router, form]);

  const selectedRaffleId = form.watch('raffleId');

  useEffect(() => {
    if (selectedRaffleId && raffles.length > 0) {
      const raffle = raffles.find(r => r.id === selectedRaffleId);
      setSelectedRafflePrizes(raffle ? raffle.prizes : []);
      // Only reset prizeId if it's not the initial load or if raffleId changed
      if (winnerToEdit && selectedRaffleId !== winnerToEdit.raffleId) {
         form.setValue('prizeId', ''); 
      }
    } else if (!selectedRaffleId) {
      setSelectedRafflePrizes([]);
    }
  }, [selectedRaffleId, raffles, form, winnerToEdit]);

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        toast({ title: "Error", description: "La imagen es demasiado grande. Máximo 5MB.", variant: "destructive" });
        form.setValue('winnerImage', winnerToEdit?.winnerImage || ''); // Reset to original if too large
        setImagePreview(winnerToEdit?.winnerImage || null);
        event.target.value = ""; 
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUri = reader.result as string;
        form.setValue('winnerImage', dataUri);
        setImagePreview(dataUri);
      };
      reader.onerror = () => {
        toast({ title: "Error", description: "No se pudo leer la imagen.", variant: "destructive" });
        form.setValue('winnerImage', winnerToEdit?.winnerImage || '');
        setImagePreview(winnerToEdit?.winnerImage || null);
      }
      reader.readAsDataURL(file);
    } else {
      // If no file is selected, keep the existing image or clear if it was new
      const currentImage = form.getValues('winnerImage');
      if (!currentImage && winnerToEdit?.winnerImage) { // If field was cleared, revert to original
        form.setValue('winnerImage', winnerToEdit.winnerImage);
        setImagePreview(winnerToEdit.winnerImage);
      } else if (!currentImage) { // If field was cleared and no original, clear preview
         setImagePreview(null);
      }
    }
  };

  const onSubmit = async (data: WinnerFormData) => {
    setIsSubmitting(true);
    try {
      await updateWinner(winnerId, data, raffles);
      toast({
        title: "Ganador Actualizado",
        description: `El ganador con el ticket ${data.winningTicketNumber} ha sido actualizado exitosamente.`,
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

  if (isLoadingData) {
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
            <p>Ganador no encontrado. Redirigiendo...</p>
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
              Editar Ganador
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
                      <Select onValueChange={field.onChange} value={field.value || ''} disabled={isLoadingData}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={isLoadingData ? "Cargando..." : "Elija una rifa"} />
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
                          <Input placeholder="Ej: 001 o 1234" {...field} className="pl-10" />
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
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant={"outline"}
                              className={cn("w-full pl-3 text-left font-normal", !field.value && "text-muted-foreground")}
                            >
                              {field.value ? format(new Date(field.value), "PPP", { locale: es }) : <span>Seleccione una fecha</span>}
                              <CalendarIconLucide className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value ? new Date(field.value) : undefined}
                            onSelect={field.onChange}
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
                      <FormLabel>Imagen del Ganador *</FormLabel>
                      <div className="relative">
                          <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
                          <FormControl>
                              <Input 
                                type="file" 
                                accept="image/png, image/jpeg, image/webp" 
                                onChange={handleImageChange}
                                // Do not directly bind field.value here for file inputs
                                className="pl-10 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border file:border-input file:bg-transparent file:text-sm file:font-medium file:text-foreground hover:file:bg-accent hover:file:text-accent-foreground cursor-pointer"
                              />
                          </FormControl>
                      </div>
                      {imagePreview && (
                        <div className="mt-4 relative w-40 h-40 sm:w-48 sm:h-48 border-2 border-dashed border-primary/50 rounded-lg overflow-hidden mx-auto p-1 bg-muted/50">
                          <img src={imagePreview} alt="Vista previa del ganador" data-ai-hint="person award" className="object-contain w-full h-full rounded-md" />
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
