
"use client";

import React, { useState, useEffect, useCallback, type ElementType } from 'react';
import type { Payment, PaymentStatus } from '@/services/payment'; // Payment puede necesitar un ajuste para los pendientes
import { getPaymentsForRaffle, getPendingPublicPayments, processPendingPayment, rejectPendingPayment } from '@/lib/raffles'; // Nuevas funciones
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { AlertCircle, CheckCircle2, Clock, FileWarning, HelpCircle, DollarSign, CalendarDays, Hash, User, XCircle, Ban, ShoppingCart, Copy, UserCircle2, Fingerprint, Phone, Mail, Undo2, ListChecks, Inbox } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { Timestamp } from 'firebase/firestore';

interface ManagePaymentsProps {
  raffleId: string;
}

// Interfaz para los datos crudos de un pago público pendiente
export interface RawPendingPublicPayment {
  id: string; // Document ID from PagosPublicosPendientes
  buyerName: string;
  buyerId: string;
  buyerPhoneNumber?: string;
  buyerEmail?: string;
  amount: number;
  reference: string;
  paymentDate: string; // Fecha que el usuario ingresó
  paymentMethod: string;
  ticketQuantity: number;
  clientSubmittedAt: Timestamp | Date; // Firestore Timestamp
  raffleTitle?: string; // Opcional, si se guarda
  // otros campos que tu formulario envíe...
}


const paymentStatusConfig: Record<PaymentStatus | "public_pending", { label: string; icon: ElementType; color: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Por Confirmar (Interno)", icon: Clock, color: "bg-yellow-500", variant: "secondary" }, // Podrías renombrar o no usar si todo va a la nueva subcolección.
  public_pending: { label: "Pagos Enviados por Clientes", icon: Inbox, color: "bg-blue-500", variant: "default"},
  late: { label: "Compra Tardía", icon: FileWarning, color: "bg-orange-500", variant: "secondary" },
  confirmed: { label: "Confirmado", icon: CheckCircle2, color: "bg-green-500", variant: "default" },
  invalid_date: { label: "Fecha Inválida", icon: CalendarDays, color: "bg-red-500", variant: "destructive" },
  invalid_amount: { label: "Monto Inválido", icon: DollarSign, color: "bg-red-600", variant: "destructive" },
  null_reference: { label: "Referencia Nula", icon: HelpCircle, color: "bg-purple-500", variant: "outline" },
  rejected: { label: "Rechazado (Interno)", icon: XCircle, color: "bg-red-700", variant: "destructive" },
};

const paymentStatusOptions: { value: PaymentStatus | "public_pending"; label: string }[] = [
  { value: 'public_pending', label: paymentStatusConfig.public_pending.label }, // Nuevo filtro principal
  { value: 'confirmed', label: paymentStatusConfig.confirmed.label },
  // Podrías tener un filtro "Rechazados (Subcolección)" para los rechazados desde PagosPublicosPendientes si les pones un estado.
  { value: 'rejected', label: 'Rechazados (General)' }, // Mantenlo si aún usas el estado 'rejected' en tickets
  { value: 'late', label: paymentStatusConfig.late.label },
  { value: 'invalid_date', label: paymentStatusConfig.invalid_date.label },
  { value: 'invalid_amount', label: paymentStatusConfig.invalid_amount.label },
  { value: 'null_reference', label: paymentStatusConfig.null_reference.label },
];

// Ajustar rejectionReasonOptions si es necesario, o si el rechazo se maneja directamente en la subcolección.
const rejectionReasonOptions: { value: PaymentStatus; label: string }[] = [
  { value: 'late', label: paymentStatusConfig.late.label },
  { value: 'invalid_date', label: paymentStatusConfig.invalid_date.label },
  { value: 'invalid_amount', label: paymentStatusConfig.invalid_amount.label },
  { value: 'null_reference', label: paymentStatusConfig.null_reference.label },
  { value: 'rejected', label: "Rechazo Genérico (Interno)" },
];


export default function ManagePayments({ raffleId }: ManagePaymentsProps) {
  const [payments, setPayments] = useState<Payment[]>([]); // Para pagos ya procesados (confirmados, etc.)
  const [publicPendingPayments, setPublicPendingPayments] = useState<RawPendingPublicPayment[]>([]); // Para pagos de la nueva subcolección
  const [selectedFilter, setSelectedFilter] = useState<PaymentStatus | "public_pending">('public_pending');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const [isRejectionDialogOpen, setIsRejectionDialogOpen] = useState(false);
  const [paymentToModifyId, setPaymentToModifyId] = useState<string | null>(null); // Puede ser un ID de `Payment` o de `RawPendingPublicPayment`
  const [isModifyingPublicPending, setIsModifyingPublicPending] = useState(false);
  const [selectedRejectionReason, setSelectedRejectionReason] = useState<PaymentStatus | string | null>(null); // string para razones personalizadas de rechazo de subcolección

  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [paymentToConfirm, setPaymentToConfirm] = useState<Payment | RawPendingPublicPayment | null>(null);

  const [isUnconfirmDialogOpen, setIsUnconfirmDialogOpen] = useState(false);
  const [paymentToUnconfirm, setPaymentToUnconfirm] = useState<Payment | null>(null);


  const statusesToHideTicketNumber: (PaymentStatus | "public_pending")[] = ['rejected', 'late', 'invalid_date', 'invalid_amount', 'null_reference', 'public_pending'];


  const fetchPaymentsData = useCallback(async (filter: PaymentStatus | "public_pending") => {
    setIsLoading(true);
    setPayments([]);
    setPublicPendingPayments([]);
    try {
      if (filter === 'public_pending') {
        const fetchedPublicPendings = await getPendingPublicPayments(raffleId);
        setPublicPendingPayments(fetchedPublicPendings);
      } else {
        // Lógica existente para otros estados (confirmados, rechazados internos, etc.)
        let fetchedPayments: Payment[] = [];
        if (filter === 'rejected') {
          const rejectionStatuses: PaymentStatus[] = ['rejected', 'late', 'invalid_date', 'invalid_amount', 'null_reference'];
          const promises = rejectionStatuses.map(s => getPaymentsForRaffle(raffleId, s) as Promise<Payment[]>);
          const results = await Promise.all(promises);
          fetchedPayments = results.flat().sort((a,b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
        } else {
          fetchedPayments = await getPaymentsForRaffle(raffleId, filter as PaymentStatus);
        }
        setPayments(fetchedPayments);
      }
    } catch (error) {
      console.error("Error fetching payments:", error);
      toast({ title: "Error", description: "No se pudieron cargar los pagos.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [raffleId, toast]);

  useEffect(() => {
    fetchPaymentsData(selectedFilter);
  }, [selectedFilter, fetchPaymentsData]);

  const handleInternalStatusChange = async (paymentId: string, newStatus: PaymentStatus) => {
    // Esta función es para cambiar el estado de pagos ya "internalizados" (en mockTickets o paymentSummary)
    try {
      await updatePaymentStatus(paymentId, newStatus); // Esta función necesitará existir o adaptarse
      toast({ title: "Éxito", description: `Estado del pago ${paymentId} actualizado a ${paymentStatusConfig[newStatus].label}.` });
      fetchPaymentsData(selectedFilter); 
    } catch (error) {
      console.error("Error updating payment status:", error);
      toast({ title: "Error", description: "No se pudo actualizar el estado del pago.", variant: "destructive" });
    }
  };
  
  const openRejectionDialogForPublicPending = (pendingPaymentId: string) => {
    setPaymentToModifyId(pendingPaymentId);
    setIsModifyingPublicPending(true);
    setSelectedRejectionReason(null); // o un valor por defecto para rechazos de subcolección
    setIsRejectionDialogOpen(true);
  };

  const openRejectionDialogForInternal = (paymentId: string) => {
    setPaymentToModifyId(paymentId);
    setIsModifyingPublicPending(false);
    setSelectedRejectionReason(null);
    setIsRejectionDialogOpen(true);
  };


  const handleConfirmRejection = async () => {
    if (!paymentToModifyId || !selectedRejectionReason) {
      toast({ title: "Error", description: "ID de pago o motivo de rechazo no seleccionado.", variant: "destructive" });
      return;
    }

    try {
      if (isModifyingPublicPending) {
        // Lógica para rechazar un pago de la subcolección PagosPublicosPendientes
        await rejectPendingPayment(raffleId, paymentToModifyId, selectedRejectionReason as string); // `rejectPendingPayment` debe actualizar el doc en la subcolección
        toast({ title: "Pago Pendiente Actualizado", description: `El pago ${paymentToModifyId} ha sido marcado como rechazado.`});
      } else {
        // Lógica para rechazar un pago "interno"
        await handleInternalStatusChange(paymentToModifyId, selectedRejectionReason as PaymentStatus);
      }
      fetchPaymentsData(selectedFilter);
    } catch (error) {
       console.error("Error al rechazar pago:", error);
       toast({ title: "Error", description: "No se pudo procesar el rechazo del pago.", variant: "destructive" });
    }

    setIsRejectionDialogOpen(false);
    setPaymentToModifyId(null);
    setSelectedRejectionReason(null);
    setIsModifyingPublicPending(false);
  };

  const openConfirmDialog = (payment: Payment | RawPendingPublicPayment) => {
    setPaymentToConfirm(payment);
    setIsConfirmDialogOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (!paymentToConfirm) return;

    try {
      if ('clientSubmittedAt' in paymentToConfirm) { // Es RawPendingPublicPayment
        // Lógica para confirmar un pago de la subcolección PagosPublicosPendientes
        // Esto implica moverlo al paymentSummary de la rifa, generar tickets, etc.
        await processPendingPayment(raffleId, paymentToConfirm.id, paymentToConfirm);
        toast({ title: "Pago Confirmado", description: `El pago pendiente ${paymentToConfirm.id} ha sido confirmado y procesado.` });
      } else { // Es Payment (interno)
        await handleInternalStatusChange(paymentToConfirm.paymentId, 'confirmed');
      }
      fetchPaymentsData(selectedFilter);
    } catch(error) {
        console.error("Error al confirmar pago:", error);
        const errorMessage = error instanceof Error ? error.message : "Ocurrió un error desconocido.";
        toast({ title: "Error al Confirmar", description: `No se pudo confirmar el pago. ${errorMessage}`, variant: "destructive" });
    }

    setIsConfirmDialogOpen(false);
    setPaymentToConfirm(null);
  };

  const openUnconfirmDialog = (payment: Payment) => {
    setPaymentToUnconfirm(payment);
    setIsUnconfirmDialogOpen(true);
  };

  const handleConfirmUnconfirmation = () => {
    if (paymentToUnconfirm) {
      handleInternalStatusChange(paymentToUnconfirm.paymentId, 'pending'); // Asumiendo que 'pending' es el estado al que se revierte
    }
    setIsUnconfirmDialogOpen(false);
    setPaymentToUnconfirm(null);
  };

  const handleCopyReference = (referenceNumber: string | undefined) => {
    if (referenceNumber) {
      navigator.clipboard.writeText(referenceNumber)
        .then(() => {
          toast({ title: "Copiado", description: "Número de referencia copiado al portapapeles." });
        })
        .catch(err => {
          console.error("Error al copiar referencia:", err);
          toast({ title: "Error", description: "No se pudo copiar el número de referencia.", variant: "destructive" });
        });
    }
  };

  const renderPublicPendingPayments = () => {
    if (isLoading) return <div className="text-center py-8"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div><p className="mt-4 text-muted-foreground">Cargando pagos enviados...</p></div>;
    if (publicPendingPayments.length === 0) return <div className="text-center py-12 border-2 border-dashed border-border rounded-lg"><Inbox className="mx-auto h-12 w-12 text-muted-foreground mb-4" /><p className="text-lg font-medium">No hay pagos enviados por clientes pendientes de revisión.</p><p className="text-muted-foreground">Los nuevos envíos aparecerán aquí.</p></div>;

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {publicPendingPayments.map((pending) => (
          <Card key={pending.id} className="flex flex-col shadow-md hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex justify-between items-start">
                <CardTitle className="text-lg break-all">
                  Ref: {pending.reference || 'N/A'}
                </CardTitle>
                {pending.reference && (
                  <Button variant="ghost" size="sm" className="p-1 h-auto" onClick={() => handleCopyReference(pending.reference)} title="Copiar referencia">
                    <Copy className="h-4 w-4 text-muted-foreground hover:text-primary" />
                  </Button>
                )}
              </div>
              <CardDescription>
                Enviado: {pending.clientSubmittedAt ? format( (pending.clientSubmittedAt as Timestamp).toDate ? (pending.clientSubmittedAt as Timestamp).toDate() : new Date(pending.clientSubmittedAt as Date), "PPP p", { locale: es }) : 'Fecha desconocida'}
                <br />
                Por: {pending.buyerName} (CI: {pending.buyerId})
              </CardDescription>
            </CardHeader>
            <CardContent className="flex-grow space-y-2">
              <div className="flex items-center text-sm">
                <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground" />
                Tickets Solicitados: <span className="font-semibold ml-1">{pending.ticketQuantity}</span>
              </div>
              <div className="flex items-center text-sm">
                <DollarSign className="mr-2 h-4 w-4 text-muted-foreground" />
                Monto Reportado: <span className="font-semibold ml-1">{pending.amount.toFixed(2)} Bs.</span>
              </div>
              <div className="flex items-center text-sm">
                <ListChecks className="mr-2 h-4 w-4 text-muted-foreground" />
                Método: <span className="font-semibold ml-1">{pending.paymentMethod}</span>
              </div>
              <div className="flex items-center text-sm">
                <CalendarDays className="mr-2 h-4 w-4 text-muted-foreground" />
                Fecha Pago (Usuario): <span className="font-semibold ml-1">{pending.paymentDate}</span>
              </div>
              {pending.buyerPhoneNumber && <div className="flex items-center text-sm"><Phone className="mr-2 h-4 w-4 text-muted-foreground" />Tel: <span className="font-semibold ml-1">{pending.buyerPhoneNumber}</span></div>}
              {pending.buyerEmail && <div className="flex items-center text-sm"><Mail className="mr-2 h-4 w-4 text-muted-foreground" />Email: <span className="font-semibold ml-1">{pending.buyerEmail}</span></div>}

            </CardContent>
            <CardFooter className="flex flex-col sm:flex-row justify-end gap-2 border-t pt-4 mt-auto">
              <Button
                size="sm"
                variant="outline"
                className="w-full sm:w-auto text-red-600 hover:bg-red-100 hover:text-red-700 border-red-500 hover:border-red-600"
                onClick={() => openRejectionDialogForPublicPending(pending.id)}
              >
                <XCircle className="mr-2 h-4 w-4" /> Rechazar
              </Button>
              <Button
                size="sm"
                className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white"
                onClick={() => openConfirmDialog(pending)}
              >
                <CheckCircle2 className="mr-2 h-4 w-4" /> Confirmar y Procesar
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
    );
  };


  const renderInternalPaymentsTable = () => { // Para estados como confirmed, rejected (interno), etc.
    if (isLoading) return <div className="text-center py-8"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div><p className="mt-4 text-muted-foreground">Cargando pagos...</p></div>;
    if (payments.length === 0) return <div className="text-center py-12 border-2 border-dashed border-border rounded-lg"><AlertCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" /><p className="text-lg font-medium">No hay pagos en estado "{paymentStatusConfig[selectedFilter as PaymentStatus]?.label || selectedFilter}".</p><p className="text-muted-foreground">Seleccione otro estado o verifique más tarde.</p></div>;
    
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {!statusesToHideTicketNumber.includes(selectedFilter) && (
                <TableHead className="text-center"><Hash className="h-4 w-4 inline mr-1"/>Ticket Nº</TableHead>
              )}
              <TableHead className="text-center"><UserCircle2 className="h-4 w-4 inline mr-1"/>Comprador</TableHead>
              <TableHead className="text-center"><Fingerprint className="h-4 w-4 inline mr-1"/>Cédula</TableHead>
              <TableHead className="text-center"><Phone className="h-4 w-4 inline mr-1"/>Teléfono</TableHead>
              <TableHead className="text-center"><Mail className="h-4 w-4 inline mr-1"/>Correo</TableHead>
              <TableHead className="text-center"><DollarSign className="h-4 w-4 inline mr-1"/>Monto</TableHead>
              <TableHead className="text-center"><ShoppingCart className="h-4 w-4 inline mr-1"/>Cant. Tickets</TableHead>
              <TableHead className="text-center"><CalendarDays className="h-4 w-4 inline mr-1"/>Fecha Pago</TableHead>
              <TableHead className="text-center"><User className="h-4 w-4 inline mr-1"/>Referencia</TableHead>
              <TableHead className="text-center">Estado Actual</TableHead>
              <TableHead className="text-center">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((payment) => (
              <TableRow key={payment.paymentId}>
                {!statusesToHideTicketNumber.includes(selectedFilter) && (
                  !statusesToHideTicketNumber.includes(payment.status)
                  ? <TableCell className="font-medium text-center">{payment.ticketNumber}</TableCell>
                  : <TableCell className="text-center">-</TableCell>
                )}
                <TableCell className="text-center">{payment.buyerName || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.buyerId || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.buyerPhoneNumber || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.buyerEmail || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.amount.toFixed(2)} Bs.</TableCell>
                <TableCell className="text-center">{payment.ticketQuantity || 'N/A'}</TableCell>
                <TableCell className="text-center">{format(new Date(payment.paymentDate), "dd/MM/yyyy p", { locale: es })}</TableCell>
                <TableCell className="text-center">{payment.referenceNumber || 'N/A'}</TableCell>
                <TableCell className="text-center">
                  <Badge 
                    variant={paymentStatusConfig[payment.status]?.variant || "default"} 
                    className={cn(
                      "whitespace-nowrap",
                      payment.status === 'invalid_amount' && "bg-purple-600 text-white hover:bg-purple-700 border-transparent",
                      payment.status === 'null_reference' && "bg-indigo-600 text-white hover:bg-indigo-700 border-transparent"
                    )}
                  >
                    {paymentStatusConfig[payment.status]?.icon && React.createElement(paymentStatusConfig[payment.status].icon, { className: "h-3.5 w-3.5 mr-1.5" })}
                    {paymentStatusConfig[payment.status]?.label || payment.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-center space-x-2">
                  {payment.status === 'confirmed' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs text-orange-600 hover:bg-orange-100 hover:text-orange-700 border-orange-500 hover:border-orange-600 md:w-[150px]"
                      onClick={() => openUnconfirmDialog(payment)}
                    >
                      <Undo2 className="h-3 w-3 md:mr-1"/> <span className="hidden md:inline">Revertir</span>
                    </Button>
                  ) : ( // Para otros estados internos no pendientes
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs text-green-600 hover:bg-green-100 hover:text-green-700 border-green-500 hover:border-green-600 md:w-[130px]"
                        onClick={() => openConfirmDialog(payment)} // Confirmar un pago que estaba, por ej, rechazado
                      >
                        <CheckCircle2 className="h-3 w-3 md:mr-1"/> <span className="hidden md:inline">Confirmar</span>
                      </Button>
                      <Select
                        onValueChange={(newStatus: PaymentStatus) => handleInternalStatusChange(payment.paymentId, newStatus)}
                        value={payment.status} 
                      >
                        <SelectTrigger className="h-8 w-auto md:w-[130px] text-xs">
                          <SelectValue placeholder="Cambiar" />
                        </SelectTrigger>
                        <SelectContent>
                          {rejectionReasonOptions 
                            .filter(opt => opt.value !== payment.status && opt.value !== 'pending' && opt.value !== 'confirmed')
                            .map(opt => (
                              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                {opt.label}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl text-primary">Gestionar Pagos de la Rifa</CardTitle>
        <CardDescription>Seleccione un estado para ver y gestionar los pagos correspondientes.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2 md:space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 md:gap-3">
            {paymentStatusOptions.map(opt => (
              <Button
                key={opt.value}
                variant={selectedFilter === opt.value ? "default" : "outline"}
                onClick={() => setSelectedFilter(opt.value)}
                className={`w-full text-xs md:text-sm py-2.5 px-2 h-auto min-h-[44px] shadow-md hover:shadow-lg transition-shadow 
                  ${selectedFilter === opt.value 
                    ? (opt.value === 'public_pending' ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-accent text-accent-foreground hover:bg-accent/90') 
                    : 'text-primary hover:bg-primary/10'
                  }
                  ${opt.value === 'public_pending' ? 'col-span-1 sm:col-span-2 lg:col-span-3' : ''}
                `}
              >
                {paymentStatusConfig[opt.value]?.icon && React.createElement(paymentStatusConfig[opt.value].icon, { className: "h-5 w-5 mr-1.5" })}
                <span className="truncate">{opt.label}</span>
              </Button>
            ))}
          </div>
        </div>
        {selectedFilter === 'public_pending' ? renderPublicPendingPayments() : renderInternalPaymentsTable()}
      </CardContent>

      {/* AlertDialog para Rechazar */}
      <AlertDialog open={isRejectionDialogOpen} onOpenChange={setIsRejectionDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isModifyingPublicPending ? "Rechazar Pago Enviado por Cliente" : "Seleccionar Motivo de Rechazo (Interno)"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isModifyingPublicPending 
                ? "Escriba un motivo breve para el rechazo. Esto podría ser visible para el usuario o para referencia interna." 
                : "Elija el motivo por el cual se rechaza este pago (interno)."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            {isModifyingPublicPending ? (
              <Input 
                placeholder="Motivo del rechazo (ej: Referencia no encontrada, Monto incorrecto)"
                value={typeof selectedRejectionReason === 'string' ? selectedRejectionReason : ''}
                onChange={(e) => setSelectedRejectionReason(e.target.value)}
              />
            ) : (
              <Select
                value={selectedRejectionReason as PaymentStatus || ''}
                onValueChange={(value) => setSelectedRejectionReason(value as PaymentStatus)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccione un motivo..." />
                </SelectTrigger>
                <SelectContent>
                  {rejectionReasonOptions.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {isRejectionDialogOpen && !selectedRejectionReason && ( 
                <p className="text-sm text-red-500 mt-2">Debe seleccionar o ingresar un motivo.</p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setIsRejectionDialogOpen(false);
              setPaymentToModifyId(null);
              setSelectedRejectionReason(null);
              setIsModifyingPublicPending(false);
            }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRejection} disabled={!selectedRejectionReason}>
              Confirmar Rechazo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog para Confirmar */}
      <AlertDialog open={isConfirmDialogOpen} onOpenChange={setIsConfirmDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Pago</AlertDialogTitle>
            <AlertDialogDescription>
              {paymentToConfirm && 'clientSubmittedAt' in paymentToConfirm 
                ? "¿Está seguro de procesar este pago enviado por el cliente? Se asignarán tickets y se registrará como confirmado."
                : "¿Está seguro de que desea confirmar este pago (interno)? Esta acción es irreversible."
              }
            </AlertDialogDescription>
          </AlertDialogHeader>
          {paymentToConfirm && (
            <div className="py-4 space-y-2">
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Referencia:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.referenceNumber || (paymentToConfirm as RawPendingPublicPayment).reference || 'N/A'}</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Cantidad Tickets:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.ticketQuantity || 'N/A'}</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Monto:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.amount.toFixed(2)} Bs.</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Comprador:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.buyerName || 'N/A'}</span></p>
               {'clientSubmittedAt' in paymentToConfirm ? (
                 <p className="text-sm"><span className="font-semibold text-muted-foreground">Enviado (Cliente):</span> <span className="ml-2 p-1 bg-secondary rounded">{format((paymentToConfirm.clientSubmittedAt as Timestamp).toDate(), "PPP p", { locale: es })}</span></p>
               ) : (
                 <p className="text-sm"><span className="font-semibold text-muted-foreground">Fecha Pago (Interno):</span> <span className="ml-2 p-1 bg-secondary rounded">{format(new Date(paymentToConfirm.paymentDate), "PPP p", { locale: es })}</span></p>
               )}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setIsConfirmDialogOpen(false); setPaymentToConfirm(null); }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmPayment} className="bg-green-600 hover:bg-green-700 text-white">
              Confirmar Pago
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog para Revertir Confirmación (solo pagos internos) */}
      <AlertDialog open={isUnconfirmDialogOpen} onOpenChange={setIsUnconfirmDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revertir Confirmación de Pago</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Está seguro de que desea revertir este pago (interno) a "Pendiente"? 
              El ticket asociado podría ser invalidado si no se vuelve a confirmar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {paymentToUnconfirm && (
            <div className="py-4 space-y-2">
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Referencia:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToUnconfirm.referenceNumber || 'N/A'}</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Comprador:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToUnconfirm.buyerName || 'N/A'}</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Monto:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToUnconfirm.amount.toFixed(2)} Bs.</span></p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setIsUnconfirmDialogOpen(false); setPaymentToUnconfirm(null); }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmUnconfirmation} className="bg-orange-600 hover:bg-orange-700 text-white">
              Sí, Revertir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
