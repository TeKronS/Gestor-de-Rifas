
"use client";

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Image as ImageIcon, Award, Calendar as CalendarIconLucide, User, Hash as HashIcon, Ticket as TicketIcon } from 'lucide-react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect, type ChangeEvent } from 'react';
import type { Raffle, Prize } from '@/types';
import { getRaffles } from '@/lib/raffles';
import { cn } from '@/lib/utils';

const winnerFormSchema = z.object({
  raffleId: z.string().min(1, "Debe seleccionar una rifa."),
  prizeId: z.string().min(1, "Debe seleccionar un premio."),
  winnerName: z.string().min(3, "El nombre del ganador es obligatorio.").max(100, "El nombre no debe exceder los 100 caracteres."),
  winnerId: z.string().min(1, "La cédula del ganador es obligatoria.").max(20, "La cédula no debe exceder los 20 caracteres."),
  winningTicketNumber: z.string().min(1, "El número del ticket ganador es obligatorio.").max(10, "El número de ticket no debe exceder los 10 caracteres."),
  awardDate: z.date({ required_error: "La fecha de premiación es obligatoria." }),
  winnerImage: z.string().optional(), // Store as data URI
});

type WinnerFormData = z.infer<typeof winnerFormSchema>;

export default function AddWinnersPage() {
  const { toast } = useToast();
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [selectedRafflePrizes, setSelectedRafflePrizes] = useState<Prize[]>([]);
  const [isLoadingRaffles, setIsLoadingRaffles] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const form = useForm<WinnerFormData>({
    resolver: zodResolver(winnerFormSchema),
    defaultValues: {
      raffleId: '',
      prizeId: '',
      winnerName: '',
      winnerId: '',
      winningTicketNumber: '',
      awardDate: new Date(),
      winnerImage: undefined,
    },
  });

  useEffect(() => {
    async function loadRafflesData() {
      setIsLoadingRaffles(true);
      try {
        const fetchedRaffles = await getRaffles();
        // Consider filtering for raffles that are closed or past their closeDate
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

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        toast({ title: "Error", description: "La imagen es demasiado grande. Máximo 5MB.", variant: "destructive" });
        form.setValue('winnerImage', undefined);
        setImagePreview(null);
        event.target.value = ""; // Clear the input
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
        form.setValue('winnerImage', undefined);
        setImagePreview(null);
      }
      reader.readAsDataURL(file);
    } else {
      form.setValue('winnerImage', undefined);
      setImagePreview(null);
    }
  };

  const onSubmit = async (data: WinnerFormData) => {
    setIsSubmitting(true);
    console.log("Winner data:", data);
    // In a real application, you would send this data to your backend to store it.
    // This could involve uploading the image (if present) to a storage service
    // and then saving the winner's details along with the image URL.
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1000));

    toast({
      title: "Ganador Registrado (Simulado)",
      description: `El ganador ${data.winnerName} con el ticket ${data.winningTicketNumber} ha sido registrado para la rifa y premio seleccionado.`,
      variant: "default"
    });
    form.reset();
    setImagePreview(null);
    // Consider resetting raffle/prize selections or redirecting.
    // For now, just resets the form fields.
     form.reset({
      raffleId: '',
      prizeId: '',
      winnerName: '',
      winnerId: '',
      winningTicketNumber: '',
      awardDate: new Date(),
      winnerImage: undefined,
    });
    setIsSubmitting(false);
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
              Seleccione la rifa, el premio y complete los datos del ganador.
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
                  name="winnerName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nombre Completo del Ganador *</FormLabel>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <FormControl>
                          <Input placeholder="Ej: Juan Alberto Pérez Gómez" {...field} className="pl-10" />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                    control={form.control}
                    name="winnerId"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Cédula del Ganador *</FormLabel>
                        <div className="relative">
                            <HashIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <FormControl>
                            <Input placeholder="Ej: V-12.345.678" {...field} className="pl-10" />
                            </FormControl>
                        </div>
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
                            <TicketIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <FormControl>
                            <Input placeholder="Ej: 001 o 1234" {...field} className="pl-10" />
                            </FormControl>
                        </div>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
                </div>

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
                              {field.value ? format(field.value, "PPP", { locale: es }) : <span>Seleccione una fecha</span>}
                              <CalendarIconLucide className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value}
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

                <FormItem>
                  <FormLabel>Imagen del Ganador (Opcional)</FormLabel>
                  <div className="relative">
                      <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
                      <FormControl>
                          <Input 
                            type="file" 
                            accept="image/png, image/jpeg, image/webp" 
                            onChange={handleImageChange} 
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

