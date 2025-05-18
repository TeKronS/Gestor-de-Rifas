
"use client";

import React, { useState, useEffect, useCallback, type ElementType } from 'react';
import type { Payment, PaymentStatus } from '@/services/payment';
import { getPaymentsForRaffle } from '@/lib/raffles';
import { updatePaymentStatus } from '@/services/payment';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { AlertCircle, CheckCircle2, Clock, FileWarning, HelpCircle, DollarSign, CalendarDays, Hash, User, XCircle, Ban, ShoppingCart, Copy, UserCircle2, Fingerprint, Phone, Mail, Undo2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface ManagePaymentsProps {
  raffleId: string;
}

const paymentStatusConfig: Record<PaymentStatus, { label: string; icon: ElementType; color: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Por Confirmar", icon: Clock, color: "bg-yellow-500", variant: "secondary" },
  late: { label: "Compra Tardía", icon: FileWarning, color: "bg-orange-500", variant: "secondary" },
  confirmed: { label: "Confirmado", icon: CheckCircle2, color: "bg-green-500", variant: "default" },
  invalid_date: { label: "Fecha Inválida", icon: CalendarDays, color: "bg-red-500", variant: "destructive" },
  invalid_amount: { label: "Monto Inválido", icon: DollarSign, color: "bg-red-600", variant: "destructive" }, // color property is not directly used for badge bg
  null_reference: { label: "Referencia Nula", icon: HelpCircle, color: "bg-purple-500", variant: "outline" },
  rejected: { label: "Rechazado", icon: XCircle, color: "bg-red-700", variant: "destructive" },
};

const paymentStatusOptions: { value: PaymentStatus; label: string }[] = [
  { value: 'pending', label: 'Pagos por Confirmar' },
  { value: 'confirmed', label: 'Confirmados' },
  { value: 'rejected', label: 'Rechazados (Todos)' }, // Changed label for clarity
  { value: 'late', label: paymentStatusConfig.late.label },
  { value: 'invalid_date', label: paymentStatusConfig.invalid_date.label },
  { value: 'invalid_amount', label: paymentStatusConfig.invalid_amount.label },
  { value: 'null_reference', label: paymentStatusConfig.null_reference.label },
];

const rejectionReasonOptions: { value: PaymentStatus; label: string }[] = [
  { value: 'late', label: paymentStatusConfig.late.label },
  { value: 'invalid_date', label: paymentStatusConfig.invalid_date.label },
  { value: 'invalid_amount', label: paymentStatusConfig.invalid_amount.label },
  { value: 'null_reference', label: paymentStatusConfig.null_reference.label },
  { value: 'rejected', label: paymentStatusConfig.rejected.label }, // Generic rejection
];


export default function ManagePayments({ raffleId }: ManagePaymentsProps) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<PaymentStatus>('pending');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const [isRejectionDialogOpen, setIsRejectionDialogOpen] = useState(false);
  const [paymentToRejectId, setPaymentToRejectId] = useState<string | null>(null);
  const [selectedRejectionReason, setSelectedRejectionReason] = useState<PaymentStatus | null>(null);

  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [paymentToConfirm, setPaymentToConfirm] = useState<Payment | null>(null);

  const [isUnconfirmDialogOpen, setIsUnconfirmDialogOpen] = useState(false);
  const [paymentToUnconfirm, setPaymentToUnconfirm] = useState<Payment | null>(null);


  const statusesToHideTicketNumber: PaymentStatus[] = ['rejected', 'late', 'invalid_date', 'invalid_amount', 'null_reference'];


  const fetchPayments = useCallback(async (statusToFilterBy: PaymentStatus) => {
    setIsLoading(true);
    try {
      let fetchedPayments: Payment[] = [];
      if (statusToFilterBy === 'rejected') {
        // When "Rechazados (Todos)" is selected, fetch all types of rejected/problematic payments
        const rejectionStatuses: PaymentStatus[] = ['rejected', 'late', 'invalid_date', 'invalid_amount', 'null_reference'];
        const promises = rejectionStatuses.map(s => getPaymentsForRaffle(raffleId, s) as Promise<Payment[]>);
        const results = await Promise.all(promises);
        fetchedPayments = results.flat().sort((a,b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime()); // Sort by date, newest first
      } else {
        // Fetch for a single specific status (e.g., 'pending', 'confirmed')
        fetchedPayments = await getPaymentsForRaffle(raffleId, statusToFilterBy) as Payment[];
      }
      setPayments(fetchedPayments);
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
      await updatePaymentStatus(paymentId, newStatus);
      toast({ title: "Éxito", description: `Estado del pago ${paymentId} actualizado a ${paymentStatusConfig[newStatus].label}.` });
      fetchPayments(selectedStatus); 
    } catch (error) {
      console.error("Error updating payment status:", error);
      toast({ title: "Error", description: "No se pudo actualizar el estado del pago.", variant: "destructive" });
    }
  };

  const openRejectionDialog = (paymentId: string) => {
    setPaymentToRejectId(paymentId);
    setSelectedRejectionReason(null);
    setIsRejectionDialogOpen(true);
  };

  const handleConfirmRejection = () => {
    if (paymentToRejectId && selectedRejectionReason) {
      handleStatusChange(paymentToRejectId, selectedRejectionReason);
    }
    setIsRejectionDialogOpen(false);
    setPaymentToRejectId(null);
    setSelectedRejectionReason(null);
  };

  const openConfirmDialog = (payment: Payment) => {
    setPaymentToConfirm(payment);
    setIsConfirmDialogOpen(true);
  };

  const handleConfirmPayment = () => {
    if (paymentToConfirm) {
      handleStatusChange(paymentToConfirm.paymentId, 'confirmed');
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
      handleStatusChange(paymentToUnconfirm.paymentId, 'pending');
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

  const renderPaymentContent = () => {
    if (isLoading) {
      return (
        <div className="text-center py-8">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Cargando pagos...</p>
        </div>
      );
    }

    if (payments.length === 0) {
      const message = selectedStatus === 'pending'
        ? "No hay pagos pendientes de confirmación en este momento."
        : `No hay pagos en estado "${paymentStatusConfig[selectedStatus]?.label || selectedStatus}".`;
      const subMessage = selectedStatus === 'pending'
        ? "Todos los pagos han sido procesados o no hay pagos nuevos."
        : "Seleccione otro estado o verifique más tarde.";
      return (
        <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
          <AlertCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <p className="text-lg font-medium">{message}</p>
          <p className="text-muted-foreground">{subMessage}</p>
        </div>
      );
    }
    
    if (selectedStatus === 'pending') {
        return (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {payments.map((payment) => (
                <Card key={payment.paymentId} className="flex flex-col shadow-md hover:shadow-lg transition-shadow">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <CardTitle className="text-lg break-all">
                           Ref: {payment.referenceNumber || 'N/A'}
                        </CardTitle>
                        {payment.referenceNumber && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="p-1 h-auto"
                                onClick={() => handleCopyReference(payment.referenceNumber)}
                                title="Copiar referencia"
                            >
                                <Copy className="h-4 w-4 text-muted-foreground hover:text-primary" />
                            </Button>
                        )}
                    </div>
                    <CardDescription>
                       Fecha: {format(new Date(payment.paymentDate), "PPP p", { locale: es })}
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex-grow space-y-2">
                    <div className="flex items-center">
                        <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground" />
                        <p className="text-sm">Cantidad de Tickets: <span className="font-semibold">{payment.ticketQuantity || 'N/A'}</span></p>
                    </div>
                    <div className="flex items-center">
                        <DollarSign className="mr-2 h-4 w-4 text-muted-foreground" />
                        <p className="text-sm">Monto: <span className="font-semibold">{payment.amount.toFixed(2)} Bs.</span></p>
                    </div>
                </CardContent>
                <CardFooter className="flex flex-col sm:flex-row justify-end gap-2 border-t pt-4 mt-auto">
                    <Button
                    size="sm"
                    variant="outline"
                    className="w-full sm:w-auto text-red-600 hover:bg-red-100 hover:text-red-700 border-red-500 hover:border-red-600"
                    onClick={() => openRejectionDialog(payment.paymentId)}
                    >
                    <XCircle className="mr-2 h-4 w-4" /> Rechazar
                    </Button>
                    <Button
                    size="sm"
                    className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => openConfirmDialog(payment)}
                    >
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Confirmar
                    </Button>
                </CardFooter>
                </Card>
            ))}
            </div>
        );
    }
    
    // Default case (other statuses, including 'rejected' which now shows multiple types)
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {/* Ticket Number Header - only render if the column should be visible for the selectedStatus */}
              {!statusesToHideTicketNumber.includes(selectedStatus) && (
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
                {/* Ticket Number Cell - Render based on selectedStatus and individual payment.status */}
                {!statusesToHideTicketNumber.includes(selectedStatus) && (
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
                      payment.status === 'invalid_amount' && "bg-purple-600 text-white hover:bg-purple-700 border-transparent"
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
                      <Undo2 className="h-3 w-3 md:mr-1"/> <span className="hidden md:inline">Revertir a Pendiente</span>
                    </Button>
                  ) : payment.status !== 'pending' ? ( // If not pending and not confirmed, it's some form of rejected/issue
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs text-green-600 hover:bg-green-100 hover:text-green-700 border-green-500 hover:border-green-600 md:w-[130px]"
                        onClick={() => openConfirmDialog(payment)}
                      >
                        <CheckCircle2 className="h-3 w-3 md:mr-1"/> <span className="hidden md:inline">Confirmar</span>
                      </Button>
                      <Select
                        onValueChange={(newStatus: PaymentStatus) => handleStatusChange(payment.paymentId, newStatus)}
                        value={payment.status} 
                      >
                        <SelectTrigger className="h-8 w-auto md:w-[130px] text-xs">
                          <SelectValue placeholder="Cambiar" />
                        </SelectTrigger>
                        <SelectContent>
                          {rejectionReasonOptions 
                            .filter(opt => opt.value !== payment.status && opt.value !== 'pending' && opt.value !== 'confirmed') // Can't change to self, pending, or confirmed from here
                            .map(opt => (
                              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                {opt.label}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </>
                  ) : (
                     <span className="text-xs text-muted-foreground">N/A</span> // Should not happen if logic is right for pending tab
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
          {/* Pagos por Confirmar - Full Width */}
          {paymentStatusOptions.filter(opt => opt.value === 'pending').map(opt => (
            <Button
              key={opt.value}
              variant={selectedStatus === opt.value ? "default" : "outline"}
              onClick={() => setSelectedStatus(opt.value)}
              className={`w-full text-sm py-2.5 px-2 h-auto min-h-[44px] shadow-md hover:shadow-lg transition-shadow ${selectedStatus === opt.value ? 'bg-accent text-accent-foreground hover:bg-accent/90' : 'text-primary hover:bg-primary/10'}`}
            >
              {paymentStatusConfig[opt.value]?.icon && React.createElement(paymentStatusConfig[opt.value].icon, { className: "h-5 w-5 mr-2" })}
              <span className="truncate">{opt.label}</span>
            </Button>
          ))}
          
          {/* Other buttons in two rows of three */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 md:gap-3">
            {paymentStatusOptions.filter(opt => opt.value !== 'pending').map(opt => (
              <Button
                key={opt.value}
                variant={selectedStatus === opt.value ? "default" : "outline"}
                onClick={() => setSelectedStatus(opt.value)}
                className={`w-full text-xs md:text-sm py-2 px-1 h-auto min-h-[40px] shadow-md hover:shadow-lg transition-shadow ${selectedStatus === opt.value ? 'bg-accent text-accent-foreground hover:bg-accent/90' : 'text-primary hover:bg-primary/10'}`}
              >
                {paymentStatusConfig[opt.value]?.icon && React.createElement(paymentStatusConfig[opt.value].icon, { className: "h-4 w-4 mr-1.5 hidden sm:inline-block" })}
                <span className="truncate">{opt.label}</span>
              </Button>
            ))}
          </div>
        </div>
        {renderPaymentContent()}
      </CardContent>
      <AlertDialog open={isRejectionDialogOpen} onOpenChange={setIsRejectionDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Seleccionar Motivo de Rechazo</AlertDialogTitle>
            <AlertDialogDescription>
              Elija el motivo por el cual se rechaza este pago. Esta acción actualizará el estado del pago.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Select
              value={selectedRejectionReason || ''}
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
            {isRejectionDialogOpen && !selectedRejectionReason && ( 
                <p className="text-sm text-red-500 mt-2">Debe seleccionar un motivo.</p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setIsRejectionDialogOpen(false);
              setPaymentToRejectId(null);
              setSelectedRejectionReason(null);
            }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRejection} disabled={!selectedRejectionReason}>
              Confirmar Rechazo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isConfirmDialogOpen} onOpenChange={setIsConfirmDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Pago</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Está seguro de que desea confirmar este pago? Esta acción es irreversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {paymentToConfirm && (
            <div className="py-4 space-y-2">
              <p className="text-sm">
                <span className="font-semibold text-muted-foreground">Referencia:</span> 
                <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.referenceNumber || 'N/A'}</span>
              </p>
              <p className="text-sm">
                <span className="font-semibold text-muted-foreground">Cantidad Tickets:</span>
                <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.ticketQuantity || 'N/A'}</span>
              </p>
              <p className="text-sm">
                <span className="font-semibold text-muted-foreground">Monto:</span>
                <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.amount.toFixed(2)} Bs.</span>
              </p>
               <p className="text-sm">
                <span className="font-semibold text-muted-foreground">Fecha:</span>
                <span className="ml-2 p-1 bg-secondary rounded">{format(new Date(paymentToConfirm.paymentDate), "PPP p", { locale: es })}</span>
              </p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setIsConfirmDialogOpen(false);
              setPaymentToConfirm(null);
            }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmPayment} className="bg-green-600 hover:bg-green-700 text-white">
              Confirmar Pago
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isUnconfirmDialogOpen} onOpenChange={setIsUnconfirmDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revertir Confirmación de Pago</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Está seguro de que desea revertir este pago a "Pendiente"? 
              El ticket asociado podría ser invalidado si no se vuelve a confirmar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {paymentToUnconfirm && (
            <div className="py-4 space-y-2">
              <p className="text-sm">
                <span className="font-semibold text-muted-foreground">Referencia:</span> 
                <span className="ml-2 p-1 bg-secondary rounded">{paymentToUnconfirm.referenceNumber || 'N/A'}</span>
              </p>
              <p className="text-sm">
                <span className="font-semibold text-muted-foreground">Comprador:</span>
                <span className="ml-2 p-1 bg-secondary rounded">{paymentToUnconfirm.buyerName || 'N/A'}</span>
              </p>
              <p className="text-sm">
                <span className="font-semibold text-muted-foreground">Monto:</span>
                <span className="ml-2 p-1 bg-secondary rounded">{paymentToUnconfirm.amount.toFixed(2)} Bs.</span>
              </p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setIsUnconfirmDialogOpen(false);
              setPaymentToUnconfirm(null);
            }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleConfirmUnconfirmation} 
              className="bg-orange-600 hover:bg-orange-700 text-white" // Orange color for destructive-like action
            >
              Sí, Revertir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

