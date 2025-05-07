"use client";

import type React from 'react';
import { useState, useEffect, useCallback } from 'react';
import type { Payment, PaymentStatus } from '@/services/payment';
import { getPaymentsForRaffle } from '@/lib/raffles'; // Using mock raffle service for now
import { updatePaymentStatus } from '@/services/payment';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertCircle, CheckCircle2, Clock, XCircle, FileWarning, HelpCircle, DollarSign, CalendarDays, Hash, User } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ManagePaymentsProps {
  raffleId: string;
}

const paymentStatusConfig: Record<PaymentStatus, { label: string; icon: React.ElementType; color: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Por Confirmar", icon: Clock, color: "bg-yellow-500", variant: "secondary" },
  late: { label: "Compra Tardía", icon: FileWarning, color: "bg-orange-500", variant: "secondary" },
  confirmed: { label: "Confirmado", icon: CheckCircle2, color: "bg-green-500", variant: "default" },
  invalid_date: { label: "Fecha Inválida", icon: CalendarDays, color: "bg-red-500", variant: "destructive" },
  invalid_amount: { label: "Monto Inválido", icon: DollarSign, color: "bg-red-600", variant: "destructive" },
  null_reference: { label: "Referencia Nula", icon: HelpCircle, color: "bg-purple-500", variant: "outline" },
};

const paymentStatusOptions: { value: PaymentStatus; label: string }[] = [
  { value: 'pending', label: 'Pagos por Confirmar' },
  { value: 'late', label: 'Compra Tardía' },
  { value: 'confirmed', label: 'Confirmados' },
  { value: 'invalid_date', label: 'Fecha Inválida' },
  { value: 'invalid_amount', label: 'Monto Inválido' },
  { value: 'null_reference', label: 'Referencia Nula' },
];


export default function ManagePayments({ raffleId }: ManagePaymentsProps) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<PaymentStatus>('pending');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const fetchPayments = useCallback(async (status: PaymentStatus) => {
    setIsLoading(true);
    try {
      // In a real app, getPayments from '@/services/payment' would be used here.
      // For now, we use getPaymentsForRaffle from lib/raffles which has mock data.
      const data = await getPaymentsForRaffle(raffleId, status) as Payment[];
      setPayments(data);
    } catch (error) {
      console.error("Error fetching payments:", error);
      toast({ title: "Error", description: "No se pudieron cargar los pagos.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [raffleId, toast]);

  useEffect(() => {
    fetchPayments(selectedStatus);
  }, [selectedStatus, fetchPayments]);

  const handleStatusChange = async (paymentId: string, newStatus: PaymentStatus) => {
    try {
      await updatePaymentStatus(paymentId, newStatus); // This is a mock call
      toast({ title: "Éxito", description: `Estado del pago ${paymentId} actualizado a ${paymentStatusConfig[newStatus].label}.` });
      // Re-fetch payments for the current view or update local state optimistically
      fetchPayments(selectedStatus); 
    } catch (error) {
      console.error("Error updating payment status:", error);
      toast({ title: "Error", description: "No se pudo actualizar el estado del pago.", variant: "destructive" });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl text-primary">Gestionar Pagos de la Rifa</CardTitle>
        <CardDescription>Seleccione un estado para ver y gestionar los pagos correspondientes.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 md:gap-4">
          {paymentStatusOptions.map(opt => (
            <Button
              key={opt.value}
              variant={selectedStatus === opt.value ? "default" : "outline"}
              onClick={() => setSelectedStatus(opt.value)}
              className={`w-full text-xs md:text-sm ${selectedStatus === opt.value ? 'bg-accent text-accent-foreground hover:bg-accent/90' : 'text-primary hover:bg-primary/10'}`}
            >
              <span className="truncate">{opt.label}</span>
            </Button>
          ))}
        </div>

        {isLoading ? (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div>
            <p className="mt-4 text-muted-foreground">Cargando pagos...</p>
          </div>
        ) : payments.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
            <AlertCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium">No hay pagos en estado "{paymentStatusConfig[selectedStatus].label}".</p>
            <p className="text-muted-foreground">Seleccione otro estado o verifique más tarde.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><Hash className="h-4 w-4 inline mr-1"/>Ticket Nº</TableHead>
                  <TableHead><DollarSign className="h-4 w-4 inline mr-1"/>Monto</TableHead>
                  <TableHead><CalendarDays className="h-4 w-4 inline mr-1"/>Fecha Pago</TableHead>
                  <TableHead><User className="h-4 w-4 inline mr-1"/>Referencia</TableHead>
                  <TableHead>Estado Actual</TableHead>
                  {selectedStatus !== 'confirmed' && <TableHead className="text-right">Acciones</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((payment) => (
                  <TableRow key={payment.paymentId}>
                    <TableCell className="font-medium">{payment.ticketNumber}</TableCell>
                    <TableCell>{payment.amount.toFixed(2)} Bs.</TableCell>
                    <TableCell>{format(new Date(payment.paymentDate), "dd/MM/yyyy p", { locale: es })}</TableCell>
                    <TableCell>{payment.referenceNumber || 'N/A'}</TableCell>
                    <TableCell>
                      <Badge variant={paymentStatusConfig[payment.status].variant} className="whitespace-nowrap">
                        <paymentStatusConfig[payment.status].icon className="h-3.5 w-3.5 mr-1.5" />
                        {paymentStatusConfig[payment.status].label}
                      </Badge>
                    </TableCell>
                    {selectedStatus !== 'confirmed' && (
                        <TableCell className="text-right space-x-1">
                        {payment.status !== 'confirmed' && (
                            <Button 
                            size="sm" 
                            variant="ghost" 
                            className="text-green-600 hover:bg-green-100 hover:text-green-700"
                            onClick={() => handleStatusChange(payment.paymentId, 'confirmed')}
                            >
                            <CheckCircle2 className="h-4 w-4 mr-1"/> Confirmar
                            </Button>
                        )}
                        {payment.status === 'pending' && (
                           <Select onValueChange={(newStatus: PaymentStatus) => handleStatusChange(payment.paymentId, newStatus)}>
                             <SelectTrigger className="h-8 w-[150px] text-xs">
                               <SelectValue placeholder="Cambiar estado" />
                             </SelectTrigger>
                             <SelectContent>
                               {paymentStatusOptions
                                 .filter(opt => opt.value !== 'pending' && opt.value !== 'confirmed') // Don't show current or confirmed
                                 .map(opt => (
                                 <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                   {opt.label}
                                 </SelectItem>
                               ))}
                             </SelectContent>
                           </Select>
                        )}
                        </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
