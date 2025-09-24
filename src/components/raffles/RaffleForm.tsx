
"use client";

import type React from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarIcon, PlusCircle, Trash2, Package, Tag, Hash, Info, ListChecks, DollarSign, Image as ImageIcon, ToggleRight, CheckSquare } from 'lucide-react';
import type { RaffleFormData, PrizeFormData } from '@/types';
import { useToast } from '@/hooks/use-toast';

const prizeSchema = z.object({
  name: z.string().min(1, { message: 'El nombre del premio es obligatorio.' }),
  brand: z.string().optional(),
  model: z.string().optional(),
  serial: z.string().optional(),
});

const raffleFormSchema = z.object({
  title: z.string().min(3, { message: 'El título debe tener al menos 3 caracteres.' }),
  imageUrl: z.string().min(1, { message: "La URL de la imagen es obligatoria." }).url({ message: "Por favor ingrese una URL válida para la imagen." }),
  headerImageUrl: z.string().url({ message: "Por favor ingrese una URL válida para la imagen de cabecera." }).optional().or(z.literal('')),
  ticketQuantity: z.union([
    z.literal(999),
    z.literal(9999),
  ]),
  price: z.coerce.number().min(1, { message: 'El precio por ticket debe ser al menos 1.' }),
  minTicketsPerPurchase: z.coerce.number()
    .int({ message: 'La cantidad mínima de tickets por compra debe ser un número entero.' })
    .min(1, {message: 'La cantidad mínima de tickets por compra debe ser al menos 1.'}),
  maxTicketsPerPurchase: z.coerce.number()
    .int({ message: 'La cantidad máxima de tickets por compra debe ser un número entero.' })
    .min(1, {message: 'La cantidad máxima de tickets por compra debe ser al menos 1.'}),
  closeDate: z.date().optional(),
  status: z.enum(['open', 'closed'], { required_error: 'Debe seleccionar un estado para la rifa.' }),
  prizes: z.array(prizeSchema).min(1, { message: 'Debe agregar al menos un premio.' }),
}).refine(data => data.maxTicketsPerPurchase >= data.minTicketsPerPurchase, {
  message: "El máximo de tickets no puede ser menor que el mínimo.",
  path: ["maxTicketsPerPurchase"],
}).refine(data => data.maxTicketsPerPurchase <= data.ticketQuantity, {
  message: "El máximo por compra no puede ser mayor al total de tickets.",
  path: ["maxTicketsPerPurchase"],
});


interface RaffleFormProps {
  onSubmit: (data: RaffleFormData) => Promise<void>;
  initialData?: Partial<RaffleFormData>;
  isLoading?: boolean;
}

export default function RaffleForm({ onSubmit, initialData, isLoading = false }: RaffleFormProps) {
  const { toast } = useToast();
  const form = useForm<RaffleFormData>({
    resolver: zodResolver(raffleFormSchema),
    defaultValues: initialData || {
      title: '',
      imageUrl: '',
      headerImageUrl: '',
      ticketQuantity: 999,
      price: 1, 
      minTicketsPerPurchase: 1,
      maxTicketsPerPurchase: 100, // Default value for max tickets
      status: 'open',
      prizes: [{ name: '', brand: '', model: '', serial: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'prizes',
  });

  const handleFormSubmit = async (data: RaffleFormData) => {
    // Validations are now fully handled by the Zod schema with refine.
    await onSubmit(data);
  };

  return (
    <Card className="w-full max-w-2xl mx-auto shadow-xl">
      <CardHeader>
        <CardTitle className="text-3xl font-bold text-primary">
          {initialData ? 'Editar Rifa' : 'Crear Nueva Rifa'}
        </CardTitle>
        <CardDescription>
          Complete los detalles de la rifa. Los campos marcados con * son obligatorios.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-8">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Título de la Rifa *</FormLabel>
                  <FormControl>
                    <Input placeholder="Ej: Rifa Increíble de Fin de Año" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="imageUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>URL de la Imagen Principal de la Rifa *</FormLabel>
                  <div className="relative">
                    <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <FormControl>
                      <Input 
                        type="text" 
                        placeholder="https://ejemplo.com/imagen-rifa.png" 
                        {...field} 
                        className="pl-10" 
                      />
                    </FormControl>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="headerImageUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>URL de Imagen para Cabecera de Correo (Opcional)</FormLabel>
                  <div className="relative">
                    <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <FormControl>
                      <Input 
                        type="text" 
                        placeholder="https://ejemplo.com/cabecera-correo.png" 
                        {...field} 
                        className="pl-10" 
                      />
                    </FormControl>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="ticketQuantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cantidad de Tickets *</FormLabel>
                    <Select onValueChange={(value) => field.onChange(Number(value) as RaffleFormData['ticketQuantity'])} defaultValue={String(field.value)}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccione cantidad" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {[999, 9999].map(qty => (
                          <SelectItem key={qty} value={String(qty)}>{qty} tickets</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Precio por Ticket (Bs.) *</FormLabel>
                     <div className="relative">
                        <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <FormControl>
                          <Input type="number" placeholder="Ej: 50" {...field} className="pl-10" min="1"/>
                        </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="minTicketsPerPurchase"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Mínimo de Tickets por Compra *</FormLabel>
                    <div className="relative">
                      <ListChecks className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <FormControl>
                        <Input type="number" placeholder="Ej: 1" {...field} className="pl-10" min="1"/>
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="maxTicketsPerPurchase"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Máximo de Tickets por Compra *</FormLabel>
                    <div className="relative">
                      <CheckSquare className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <FormControl>
                        <Input type="number" placeholder="Ej: 100" {...field} className="pl-10" min="1"/>
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado de la Rifa *</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                           <ToggleRight className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <SelectValue placeholder="Seleccione un estado" className="pl-10"/>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="open">Abierta (Se pueden comprar tickets)</SelectItem>
                        <SelectItem value="closed">Cerrada (No se pueden comprar tickets)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="closeDate"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Fecha de Cierre (Opcional)</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={"outline"}
                            className={cn(
                              "w-full pl-3 text-left font-normal",
                              !field.value && "text-muted-foreground"
                            )}
                          >
                            {field.value ? (
                              format(field.value, "PPP", { locale: es })
                            ) : (
                              <span>Seleccione una fecha</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          disabled={(date) => date < new Date(new Date().setHours(0,0,0,0)) } // Disable past dates
                          initialFocus
                          locale={es}
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div>
              <FormLabel className="text-lg font-semibold">Lista de Premios *</FormLabel>
              {fields.map((item, index) => (
                <Card key={item.id} className="mt-4 p-4 space-y-4 border-dashed border-accent">
                  <div className="flex justify-between items-center">
                    <h4 className="font-medium text-md text-primary">Premio #{index + 1}</h4>
                    {fields.length > 1 && (
                       <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} className="text-destructive hover:bg-destructive/10">
                         <Trash2 className="h-5 w-5" />
                       </Button>
                    )}
                  </div>
                  <FormField
                    control={form.control}
                    name={`prizes.${index}.name`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre del Premio *</FormLabel>
                         <div className="relative">
                          <Package className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <FormControl>
                            <Input placeholder="Ej: TV LED 50 pulgadas o $100 en efectivo" {...field} className="pl-10"/>
                          </FormControl>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <FormField
                      control={form.control}
                      name={`prizes.${index}.brand`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Marca (Opcional)</FormLabel>
                          <div className="relative">
                            <Tag className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <FormControl>
                              <Input placeholder="Ej: Samsung" {...field} className="pl-10"/>
                            </FormControl>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`prizes.${index}.model`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Modelo (Opcional)</FormLabel>
                          <div className="relative">
                            <Info className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <FormControl>
                              <Input placeholder="Ej: QN50Q60A" {...field} className="pl-10"/>
                            </FormControl>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`prizes.${index}.serial`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Serial (Opcional)</FormLabel>
                          <div className="relative">
                           <Hash className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <FormControl>
                              <Input placeholder="Ej: SN123ABC456" {...field} className="pl-10"/>
                            </FormControl>
                           </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </Card>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4 border-accent text-accent hover:bg-accent/10 hover:text-accent"
                onClick={() => append({ name: '', brand: '', model: '', serial: '' })}
              >
                <PlusCircle className="mr-2 h-4 w-4" />
                Agregar Otro Premio
              </Button>
            </div>

            <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isLoading}>
              {isLoading ? 'Guardando...' : (initialData ? 'Actualizar Rifa' : 'Crear Rifa')}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
