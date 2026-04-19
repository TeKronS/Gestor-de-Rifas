
"use client";

import React, { useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarIcon, PlusCircle, Trash2, Package, Tag, Hash, Info, ListChecks, DollarSign, Image as ImageIcon, ToggleRight, CheckSquare, Upload, Banknote, Landmark, Gift } from 'lucide-react';
import type { RaffleFormData } from '@/types';
import { raffleFormSchema } from '@/types';
import { useToast } from '@/hooks/use-toast';

interface RaffleFormProps {
  onSubmit: (data: RaffleFormData) => Promise<void>;
  initialData?: Partial<RaffleFormData>;
  isLoading?: boolean;
}

export default function RaffleForm({ onSubmit, initialData, isLoading = false }: RaffleFormProps) {
  const { toast } = useToast();
  const [imagePreview, setImagePreview] = useState<string | null>(initialData?.imageUrl || null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const form = useForm<RaffleFormData>({
    resolver: zodResolver(raffleFormSchema),
    defaultValues: initialData || {
      title: '',
      imageUrl: '',
      ticketQuantity: 999,
      price: 1, 
      minTicketsPerPurchase: 1,
      maxTicketsPerPurchase: 100, 
      status: 'open',
      prizes: [{ name: '', brand: '', model: '', serial: '', cost: 0 }],
      conalotFeePercentage: 7,
      beneficencePercentage: 0,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'prizes',
  });

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const MAX_IMAGE_SIZE_MB = 4;
    const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
        form.setError("imageUrl", { type: "manual", message: `El archivo es demasiado grande. El máximo es ${MAX_IMAGE_SIZE_MB}MB.` });
        return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
        const dataUrl = reader.result as string;

        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            // Simple compression by resizing if image is large
            let { width, height } = img;
            const MAX_DIMENSION = 1200; // Resize images to a max width/height of 1200px
            if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
                if (width > height) {
                    height = Math.round((height * MAX_DIMENSION) / width);
                    width = MAX_DIMENSION;
                } else {
                    width = Math.round((width * MAX_DIMENSION) / height);
                    height = MAX_DIMENSION;
                }
            }
            
            canvas.width = width;
            canvas.height = height;
            ctx?.drawImage(img, 0, 0, width, height);

            const compressedDataUrl = canvas.toDataURL(file.type, 0.9); // 0.9 is JPEG/WebP quality

            form.setValue('imageUrl', compressedDataUrl, { shouldValidate: true });
            setImagePreview(compressedDataUrl);
        };
        img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };


  const handleFormSubmit = async (data: RaffleFormData) => {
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
                  <FormLabel>Imagen Principal de la Rifa *</FormLabel>
                  <FormControl>
                    <div>
                      <input 
                        type="file" 
                        ref={fileInputRef} 
                        onChange={handleImageUpload} 
                        accept="image/png, image/jpeg, image/webp" 
                        className="hidden" 
                      />
                      <Button 
                        type="button" 
                        variant="outline" 
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full"
                      >
                        <Upload className="mr-2 h-4 w-4" />
                        Seleccionar Imagen
                      </Button>
                    </div>
                  </FormControl>
                  {imagePreview && (
                    <div className="mt-4 relative w-full aspect-video border-2 border-dashed border-primary/50 rounded-lg overflow-hidden mx-auto p-1 bg-muted/50">
                      <img src={imagePreview} alt="Vista previa de la rifa" className="object-contain w-full h-full rounded-md" />
                    </div>
                  )}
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
                    name="conalotFeePercentage"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>% Tarifa CONALOT</FormLabel>
                        <div className="relative">
                            <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <FormControl>
                                <Input type="number" placeholder="Ej: 7" {...field} className="pl-10" min="0" max="100" step="0.01" />
                            </FormControl>
                        </div>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                 <FormField
                    control={form.control}
                    name="beneficencePercentage"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>% Contribución Benéfica</FormLabel>
                        <div className="relative">
                            <Landmark className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <FormControl>
                                <Input type="number" placeholder="Ej: 10" {...field} className="pl-10" min="0" max="100" step="0.01" />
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
                        <SelectItem value="paused">En Pausa (Venta temporalmente detenida)</SelectItem>
                        <SelectItem value="closed">Cerrada (Venta finalizada permanentemente)</SelectItem>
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
                    <FormLabel>Fecha de Cierre *</FormLabel>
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
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <FormField
                      control={form.control}
                      name={`prizes.${index}.cost`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Costo (Bs.) (Opcional)</FormLabel>
                          <div className="relative">
                            <Gift className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <FormControl>
                              <Input type="number" placeholder="Ej: 350" {...field} className="pl-10" min="0" step="0.01"/>
                            </FormControl>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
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
                onClick={() => append({ name: '', brand: '', model: '', serial: '', cost: 0 })}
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
