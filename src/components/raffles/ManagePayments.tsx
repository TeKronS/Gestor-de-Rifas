
"use client";

import React, { useState, useEffect, useCallback, type ElementType } from 'react';
import type { RawPendingPublicPaymentEntry, Payment, User, VerificationInfo, Raffle, PaymentStatus } from '@/types';
import { getPaymentsForRaffle, processPendingPayment, rejectPendingPayment, setPendingPaymentVerificationStatus, revertConfirmedPayment, isReferenceNumberUnique, getRaffleById } from '@/lib/raffles';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { AlertCircle, CheckCircle2, Clock, FileWarning, HelpCircle, DollarSign, CalendarDays, Hash, User as UserIcon, XCircle, Ban, ShoppingCart, Copy, UserCircle2, Fingerprint, Phone, Mail, Undo2, ListChecks, Inbox, Lock, Unlock, Ticket as TicketIcon, Search, Landmark } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { Timestamp } from 'firebase/firestore';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

interface ManagePaymentsProps {
  raffleId: string;
}

const paymentStatusConfig: Record<PaymentStatus | "public_pending", { label: string; icon: ElementType; color: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Por Confirmar (Interno)", icon: Clock, color: "bg-yellow-500", variant: "secondary" }, // Legacy or internal use
  public_pending: { label: "Pagos Enviados por Clientes", icon: Inbox, color: "bg-blue-500", variant: "default"},
  late: { label: "Compra Tardía", icon: FileWarning, color: "bg-orange-500", variant: "secondary" },
  confirmed: { label: "Confirmado", icon: CheckCircle2, color: "bg-green-500", variant: "default" },
  invalid_date: { label: "Fecha Inválida", icon: CalendarDays, color: "bg-red-500", variant: "destructive" },
  invalid_amount: { label: "Monto Inválido", icon: DollarSign, color: "bg-red-600", variant: "destructive" },
  null_reference: { label: "Referencia Nula", icon: HelpCircle, color: "bg-purple-500", variant: "outline" },
  rejected: { label: "Rechazado (Otro)", icon: XCircle, color: "bg-red-700", variant: "destructive" },
};

const mainFilterOptions: { value: PaymentStatus | "public_pending"; label: string }[] = [
  { value: 'public_pending', label: paymentStatusConfig.public_pending.label },
  { value: 'confirmed', label: paymentStatusConfig.confirmed.label },
  { value: 'rejected', label: "Pagos Rechazados" },
];

const rejectionSubFilterOptions: { value: PaymentStatus | "all"; label: string; icon: ElementType }[] = [
    { value: 'all', label: 'Todos los Rechazados', icon: ListChecks },
    { value: 'late', label: paymentStatusConfig.late.label, icon: paymentStatusConfig.late.icon },
    { value: 'invalid_date', label: paymentStatusConfig.invalid_date.label, icon: paymentStatusConfig.invalid_date.icon },
    { value: 'invalid_amount', label: paymentStatusConfig.invalid_amount.label, icon: paymentStatusConfig.invalid_amount.icon },
    { value: 'null_reference', label: paymentStatusConfig.null_reference.label, icon: paymentStatusConfig.null_reference.icon },
    { value: 'rejected', label: paymentStatusConfig.rejected.label, icon: paymentStatusConfig.rejected.icon },
];

const rejectionReasonOptions: { value: PaymentStatus; label: string }[] = [
  { value: 'invalid_amount', label: 'Monto Inválido' },
  { value: 'invalid_date', label: 'Fecha Inválida' },
  { value: 'late', label: 'Compra Tardía (Fecha de pago fuera de término)' },
  { value: 'null_reference', label: 'Referencia no encontrada o inválida' },
  { value: 'rejected', label: "Otro motivo (Rechazo Genérico)" },
];

/**
 * Generates and opens a GMail compose URL in a new tab.
 * @param to The recipient's email address.
 * @param subject The email subject.
 * @param body The email body.
 */
const openGmailCompose = (to: string, subject: string, body: string) => {
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  window.open(gmailUrl, '_blank', 'noopener,noreferrer');
};


export default function ManagePayments({ raffleId }: ManagePaymentsProps) {
  const [allPayments, setAllPayments] = useState<Payment[]>([]); // For processed payments (confirmed, rejected, etc.)
  const [raffleDetails, setRaffleDetails] = useState<Raffle | null>(null);
  const [displayedPayments, setDisplayedPayments] = useState<Payment[]>([]); // What is actually shown in the table
  const [publicPendingEntries, setPublicPendingEntries] = useState<RawPendingPublicPaymentEntry[]>([]); // For payments from the subcollection
  const [selectedMainFilter, setSelectedMainFilter] = useState<PaymentStatus | "public_pending">('public_pending');
  const [selectedRejectionSubFilter, setSelectedRejectionSubFilter] = useState<PaymentStatus | 'all'>('all');
  const [confirmedSearchTerm, setConfirmedSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const { user: adminUser } = useAuth(); // Get admin user info

  const [isRejectionDialogOpen, setIsRejectionDialogOpen] = useState(false);
  const [paymentToModifyId, setPaymentToModifyId] = useState<string | null>(null); // This is the Document ID from the subcollection
  const [selectedRejectionReason, setSelectedRejectionReason] = useState<PaymentStatus | null>(null);

  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [paymentToConfirm, setPaymentToConfirm] = useState<RawPendingPublicPaymentEntry | null>(null);

  const [isUnconfirmDialogOpen, setIsUnconfirmDialogOpen] = useState(false);
  const [paymentToUnconfirm, setPaymentToUnconfirm] = useState<Payment | null>(null);
  
  const [duplicateReferences, setDuplicateReferences] = useState<string[]>([]); // Store IDs of payments with duplicate refs

  const statusesToHideTicketNumber: (PaymentStatus | "public_pending")[] = ['rejected', 'late', 'invalid_date', 'invalid_amount', 'null_reference', 'public_pending'];

  const fetchProcessedPayments = useCallback(async (status: PaymentStatus) => {
    setIsLoading(true);
    setAllPayments([]);
    try {
        const fetchedPayments = await getPaymentsForRaffle(raffleId, status);
        setAllPayments(fetchedPayments);
    } catch (error) {
      console.error("Error fetching processed payments:", error);
      toast({ title: "Error", description: "No se pudieron cargar los pagos.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [raffleId, toast]);

  // Effect to handle data fetching based on the selected main filter
  useEffect(() => {
    let unsubscribe = () => {};
    
    // Fetch raffle details once
    getRaffleById(raffleId).then(setRaffleDetails);

    if (selectedMainFilter === 'public_pending') {
      setIsLoading(true);
      const pendingPaymentsRef = collection(db, "Rifas", raffleId, "PagosPublicosPendientes");
      const q = query(pendingPaymentsRef, orderBy("clientSubmittedAt", "asc"));
      
      unsubscribe = onSnapshot(q, (snapshot) => {
        const entries: RawPendingPublicPaymentEntry[] = snapshot.docs.map(docSnap => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<RawPendingPublicPaymentEntry, 'id'>)
        }));
        setPublicPendingEntries(entries);
        setIsLoading(false);
      }, async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: `Rifas/${raffleId}/PagosPublicosPendientes`,
          operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);

        console.error(`Error listening to pending public payments for raffle ${raffleId}:`, serverError);
        toast({ title: "Error de Permisos", description: "No se pudo conectar para recibir actualizaciones de pagos.", variant: "destructive" });
        setIsLoading(false);
      });

    } else {
      fetchProcessedPayments(selectedMainFilter as PaymentStatus);
    }
    
    // Cleanup function to unsubscribe from the listener when the component unmounts or the filter changes
    return () => unsubscribe();

  }, [selectedMainFilter, raffleId, toast, fetchProcessedPayments]);

  // Effect to filter the displayed payments based on the sub-filter and search term
  useEffect(() => {
    let currentPayments = [...allPayments];
    
    // Sub-filter for rejections
    if (selectedMainFilter === 'rejected') {
      if (selectedRejectionSubFilter !== 'all') {
        currentPayments = currentPayments.filter(p => p.status === selectedRejectionSubFilter);
      }
    }

    // Search for confirmed payments
    if (selectedMainFilter === 'confirmed' && confirmedSearchTerm) {
      const term = confirmedSearchTerm.toLowerCase();
      currentPayments = currentPayments.filter(p => 
        p.buyerId?.toLowerCase().includes(term) ||
        (Array.isArray(p.ticketNumbers) && p.ticketNumbers.some(num => num.includes(term))) ||
        p.referenceNumber?.toLowerCase().includes(term)
      );
    }

    setDisplayedPayments(currentPayments);

  }, [allPayments, selectedRejectionSubFilter, selectedMainFilter, confirmedSearchTerm]);
  
  const openRejectionDialogForPublicPending = (pendingPaymentId: string) => {
    setPaymentToModifyId(pendingPaymentId);
    setSelectedRejectionReason(null);
    setIsRejectionDialogOpen(true);
  };

  const handleConfirmRejection = async () => {
    if (!paymentToModifyId || !selectedRejectionReason || !adminUser) {
      toast({ title: "Error", description: "Falta información para rechazar el pago.", variant: "destructive" });
      return;
    }

    try {
        await rejectPendingPayment(raffleId, paymentToModifyId, selectedRejectionReason, adminUser);
        toast({ title: "Pago Pendiente Actualizado", description: `El pago ${paymentToModifyId} ha sido marcado como rechazado.`});
    } catch (error) {
       console.error("Error al rechazar pago:", error);
       toast({ title: "Error", description: "No se pudo procesar el rechazo del pago.", variant: "destructive" });
    }

    setIsRejectionDialogOpen(false);
    setPaymentToModifyId(null);
    setSelectedRejectionReason(null);
  };

  const openConfirmDialog = (payment: RawPendingPublicPaymentEntry) => {
    setPaymentToConfirm(payment);
    setIsConfirmDialogOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (!paymentToConfirm || !adminUser || !raffleDetails) {
        toast({ title: "Error", description: "No se pudo obtener la información del pago, rifa o administrador.", variant: "destructive" });
        return;
    }

    try {
      const assignedTickets = await processPendingPayment(raffleId, paymentToConfirm.id, paymentToConfirm, adminUser);
      toast({ title: "Pago Confirmado", description: `El pago pendiente ${paymentToConfirm.id} ha sido confirmado.` });
      
      if (paymentToConfirm.buyerEmail) {
        const raffleTitle = raffleDetails.title || 'Nuestra Rifa';
        const subject = `[GanaconlosJ] Compra Aprobada - Rifa "${raffleTitle}"`;
        
        const ticketsFormatted = assignedTickets.map(ticket => `🎟️ **${ticket}**`).join('\n');
        
        const body = `🎉 COMPRA APROBADA 🎉\n\nHola ${paymentToConfirm.buyerName},\n\nTu compra para la rifa "${raffleTitle}" ha sido revisada y verificada por nuestro equipo. ¡Muchas gracias por participar!\n\n---\n\n**BOLETOS COMPRADOS:**\n${ticketsFormatted}\n\n---\n\nGracias por tu compra. ¡Guarda este correo! Si eres el afortunado ganador, el día del sorteo te contactaremos para darte la buena noticia.\n\n¡Mucha suerte!`;
        
        openGmailCompose(paymentToConfirm.buyerEmail, subject, body);
      }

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

  const handleConfirmUnconfirmation = async () => {
    if (paymentToUnconfirm && adminUser) {
        try {
            await revertConfirmedPayment(raffleId, paymentToUnconfirm.paymentId, adminUser);
            toast({ title: "Éxito", description: `La confirmación del pago ha sido revertida.` });
            fetchProcessedPayments(selectedMainFilter as PaymentStatus); 
        } catch (error) {
            console.error("Error reverting payment:", error);
            const errorMessage = error instanceof Error ? error.message : "Ocurrió un error desconocido.";
            toast({ title: "Error", description: `No se pudo revertir el pago. ${errorMessage}`, variant: "destructive" });
        }
    }
    setIsUnconfirmDialogOpen(false);
    setPaymentToUnconfirm(null);
  };

  const handleCopyReference = (referenceNumber: string | undefined) => {
    if (referenceNumber) {
      navigator.clipboard.writeText(referenceNumber)
        .then(() => {
          toast({ title: "Copiado", description: "Número de referencia copiado al portapeles." });
        })
        .catch(err => {
          console.error("Error al copiar referencia:", err);
          toast({ title: "Error", description: "No se pudo copiar el número de referencia.", variant: "destructive" });
        });
    }
  };

  const handleVerification = async (pendingPayment: RawPendingPublicPaymentEntry, lock: boolean) => {
    if (!adminUser) return;
    
    setDuplicateReferences(prev => prev.filter(id => id !== pendingPayment.id));

    if (lock) {
      try {
        const isUnique = await isReferenceNumberUnique(raffleId, pendingPayment.reference);
        if (!isUnique) {
          toast({
            title: "Referencia Duplicada",
            description: `La referencia "${pendingPayment.reference}" ya fue utilizada. Solo podrá rechazar este pago.`,
            variant: "destructive",
          });
          setDuplicateReferences(prev => [...prev, pendingPayment.id]);
        }
      } catch (error) {
        console.error("Error checking reference uniqueness uniqueness:", error);
        toast({ title: "Error de Verificación", description: "No se pudo comprobar la referencia. Intente de nuevo.", variant: "destructive" });
        return; 
      }
    }

    try {
        await setPendingPaymentVerificationStatus(raffleId, pendingPayment.id, lock ? { adminId: adminUser.id, adminName: adminUser.name || adminUser.email } : null);
    } catch (error) {
        console.error("Error updating verification status:", error);
        toast({ title: "Error", description: "No se pudo cambiar el estado de revisión.", variant: "destructive" });
    }
  };


  const renderPublicPendingPayments = () => {
    if (isLoading) return <div className="text-center py-8"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div><p className="mt-4 text-muted-foreground">Cargando pagos enviados...</p></div>;
    if (publicPendingEntries.length === 0) return <div className="text-center py-12 border-2 border-dashed border-border rounded-lg"><Inbox className="mx-auto h-12 w-12 text-muted-foreground mb-4" /><p className="text-lg font-medium">No hay pagos enviados por clientes pendientes de revisión.</p><p className="text-muted-foreground">La lista se actualizará en tiempo real.</p></div>;

    return (
       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {publicPendingEntries.map((pending) => {
          const isBeingVerified = !!pending.beingVerifiedBy;
          const isVerifiedByCurrentUser = isBeingVerified && pending.beingVerifiedBy?.adminId === adminUser?.id;
          const isDuplicate = duplicateReferences.includes(pending.id);
          const cardBorderColor = isVerifiedByCurrentUser && isDuplicate ? 'border-destructive' : isVerifiedByCurrentUser ? 'border-accent' : isBeingVerified ? 'border-orange-400' : 'border-border';

          return (
          <Card key={pending.id} className={cn("flex flex-col shadow-md hover:shadow-lg transition-all border-2", cardBorderColor)}>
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
                Enviado: {pending.clientSubmittedAt ? format( (pending.clientSubmittedAt as Timestamp)?.toDate ? (pending.clientSubmittedAt as Timestamp).toDate() : new Date(pending.clientSubmittedAt as Date), "PPP p", { locale: es }) : 'Fecha desconocida'}
                <br />
                Por: {pending.buyerName} (CI: {pending.buyerId})
              </CardDescription>
            </CardHeader>
            <CardContent className="flex-grow space-y-2 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-2">
                    <div className="flex items-center">
                        <ShoppingCart className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Tickets Solicitados:</span>
                    </div>
                    <span className="font-semibold">{pending.ticketQuantity}</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2">
                    <div className="flex items-center">
                        <DollarSign className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Monto Reportado:</span>
                    </div>
                    <span className="font-semibold">{pending.amount.toFixed(2)} Bs.</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2">
                    <div className="flex items-center">
                        <ListChecks className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Método:</span>
                    </div>
                    <span className="font-semibold">{pending.paymentMethod}</span>
                </div>
                {pending.issuingBank && (
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <div className="flex items-center">
                            <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                            <span>B. Emisor:</span>
                        </div>
                        <span className="font-semibold">{pending.issuingBank}</span>
                    </div>
                )}
                {pending.receivingBank && (
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <div className="flex items-center">
                            <Landmark className="mr-2 h-4 w-4 text-muted-foreground" />
                            <span>B. Receptor:</span>
                        </div>
                        <span className="font-semibold">{pending.receivingBank}</span>
                    </div>
                )}
                <div className="flex flex-wrap items-baseline gap-x-2">
                    <div className="flex items-center">
                        <CalendarDays className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Fecha Pago:</span>
                    </div>
                    <span className="font-semibold">{pending.paymentDate}</span>
                </div>
                {pending.buyerPhoneNumber && (
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <div className="flex items-center">
                        <Phone className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Tel:</span>
                        </div>
                        <span className="font-semibold">{pending.buyerPhoneNumber}</span>
                    </div>
                )}
                {pending.buyerEmail && (
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <div className="flex items-center">
                        <Mail className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Email:</span>
                        </div>
                        <span className="font-semibold break-all">{pending.buyerEmail}</span>
                    </div>
                )}
                {isBeingVerified && (
                  <div className={cn("mt-3 p-2 rounded-md text-xs font-medium flex items-center justify-center", isVerifiedByCurrentUser && isDuplicate ? "bg-destructive/20 text-destructive-foreground" : isVerifiedByCurrentUser ? "bg-accent/20 text-accent-foreground" : "bg-orange-100 text-orange-800")}>
                      <Lock className="mr-2 h-3 w-3" />
                      {isVerifiedByCurrentUser ? (isDuplicate ? "Ref. Duplicada - Solo Rechazar" : "Siendo revisado por ti") : `En revisión por ${pending.beingVerifiedBy?.adminName || 'otro admin'}`}
                  </div>
                )}
            </CardContent>
            <CardFooter className="items-center p-6 flex flex-col gap-2 border-t pt-4 mt-auto">
                {!isBeingVerified && (
                <Button
                    size="sm"
                    variant="outline"
                    className="h-auto py-2 flex items-center justify-center w-full"
                    onClick={() => handleVerification(pending, true)}
                >
                    <Lock className="mr-2 h-4 w-4" /> Revisar Pago
                </Button>
                )}
                {isVerifiedByCurrentUser && (
                <Button
                    size="sm"
                    variant="outline"
                    className="h-auto py-2 flex items-center justify-center border-orange-500 text-orange-600 hover:bg-orange-100 hover:text-orange-700 w-full"
                    onClick={() => handleVerification(pending, false)}
                >
                    <Unlock className="mr-2 h-4 w-4" /> Liberar
                </Button>
                )}
                <Button
                    size="sm"
                    variant="outline"
                    className="w-full flex-1 text-red-600 hover:bg-red-100 hover:text-red-700 border-red-500 hover:border-red-600 h-auto py-2 flex items-center justify-center"
                    onClick={() => openRejectionDialogForPublicPending(pending.id)}
                    disabled={!isVerifiedByCurrentUser}
                >
                    <XCircle className="mr-2 h-4 w-4 flex-shrink-0" />
                    <span className="whitespace-normal leading-tight">Rechazar</span>
                </Button>
                <Button
                    size="sm"
                    className="w-full flex-1 bg-green-600 hover:bg-green-700 text-white h-auto py-2 flex items-center justify-center"
                    onClick={() => openConfirmDialog(pending)}
                    disabled={!isVerifiedByCurrentUser || isDuplicate}
                >
                    <CheckCircle2 className="mr-2 h-4 w-4 flex-shrink-0" />
                    <span className="whitespace-normal leading-tight">Confirmar</span>
                </Button>
            </CardFooter>
          </Card>
        )})}
      </div>
    );
  };

  const renderConfirmedPaymentsAsCards = () => {
    if (isLoading) return <div className="text-center py-8"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div><p className="mt-4 text-muted-foreground">Cargando pagos confirmados...</p></div>;
    if (displayedPayments.length === 0) {
      if (confirmedSearchTerm) {
        return <div className="text-center py-12 border-2 border-dashed border-border rounded-lg"><Search className="mx-auto h-12 w-12 text-muted-foreground mb-4" /><p className="text-lg font-medium">No se encontraron pagos.</p><p className="text-muted-foreground">Intente con otro término de búsqueda.</p></div>;
      }
      return <div className="text-center py-12 border-2 border-dashed border-border rounded-lg"><CheckCircle2 className="mx-auto h-12 w-12 text-muted-foreground mb-4" /><p className="text-lg font-medium">No hay pagos confirmados.</p><p className="text-muted-foreground">Cuando confirme un pago, aparecerá aquí.</p></div>;
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedPayments.map((payment) => (
                <Card key={payment.paymentId} className="flex flex-col shadow-md hover:shadow-lg transition-all border-2 border-green-500/50">
                    <CardHeader>
                        <CardTitle className="text-lg text-primary">
                            {payment.buyerName}
                        </CardTitle>
                        <CardDescription>
                            CI: {payment.buyerId}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow space-y-2 text-sm">
                        <div className="flex items-center font-semibold text-primary-foreground bg-primary rounded-md px-3 py-1.5">
                            <TicketIcon className="mr-2 h-4 w-4" />
                            <span>Tickets: {(Array.isArray(payment.ticketNumbers) ? payment.ticketNumbers.join(', ') : 'N/A')}</span>
                        </div>
                         <div className="flex flex-wrap items-baseline gap-x-2">
                            <div className="flex items-center shrink-0">
                                <DollarSign className="mr-2 h-4 w-4 text-muted-foreground" />
                                <span>Monto:</span>
                            </div>
                            <span className="font-semibold">{payment.amount.toFixed(2)} Bs.</span>
                        </div>
                         <div className="flex flex-wrap items-baseline gap-x-2">
                            <div className="flex items-center shrink-0">
                                <Hash className="mr-2 h-4 w-4 text-muted-foreground" />
                                <span>Referencia:</span>
                            </div>
                            <span className="font-semibold break-all">{payment.referenceNumber}</span>
                        </div>
                         <div className="flex flex-wrap items-baseline gap-x-2">
                            <div className="flex items-center shrink-0">
                                <CalendarDays className="mr-2 h-4 w-4 text-muted-foreground" />
                                <span>Fecha Pago:</span>
                            </div>
                            <span className="font-semibold">{format(payment.paymentDate, "PPP p", { locale: es })}</span>
                        </div>
                        {payment.buyerPhoneNumber && 
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <div className="flex items-center shrink-0">
                              <Phone className="mr-2 h-4 w-4 text-muted-foreground" />
                              <span>Teléfono:</span>
                            </div>
                            <span className="font-semibold">{payment.buyerPhoneNumber}</span>
                          </div>
                        }
                        {payment.buyerEmail && 
                          <div className="flex flex-wrap items-baseline gap-x-2">
                             <div className="flex items-center shrink-0">
                              <Mail className="mr-2 h-4 w-4 text-muted-foreground" />
                              <span>Email:</span>
                            </div>
                            <span className="font-semibold break-all">{payment.buyerEmail}</span>
                          </div>
                        }
                    </CardContent>
                    <CardFooter className="border-t pt-4 mt-auto">
                        <Button
                            size="sm"
                            variant="outline"
                            className="w-full text-orange-600 hover:bg-orange-100 hover:text-orange-700 border-orange-500 hover:border-orange-600"
                            onClick={() => openUnconfirmDialog(payment)}
                        >
                            <Undo2 className="h-4 w-4 mr-2"/> Revertir Confirmación
                        </Button>
                    </CardFooter>
                </Card>
            ))}
        </div>
    );
  }

  const renderInternalPaymentsTable = () => {
    if (isLoading) return <div className="text-center py-8"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div><p className="mt-4 text-muted-foreground">Cargando pagos...</p></div>;
    if (displayedPayments.length === 0) return <div className="text-center py-12 border-2 border-dashed border-border rounded-lg"><AlertCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" /><p className="text-lg font-medium">No hay pagos en este estado.</p><p className="text-muted-foreground">Seleccione otro filtro o verifique más tarde.</p></div>;
    
    const currentMainFilter = selectedMainFilter as PaymentStatus;
    const hideTickets = statusesToHideTicketNumber.includes(currentMainFilter);
    
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {!hideTickets && (
                <TableHead className="text-center"><Hash className="h-4 w-4 inline mr-1"/>Ticket(s)</TableHead>
              )}
              <TableHead className="text-center"><UserCircle2 className="h-4 w-4 inline mr-1"/>Comprador</TableHead>
              <TableHead className="text-center"><Fingerprint className="h-4 w-4 inline mr-1"/>Cédula</TableHead>
              <TableHead className="text-center"><Phone className="h-4 w-4 inline mr-1"/>Teléfono</TableHead>
              <TableHead className="text-center"><Mail className="h-4 w-4 inline mr-1"/>Correo</TableHead>
              <TableHead className="text-center"><DollarSign className="h-4 w-4 inline mr-1"/>Monto</TableHead>
              <TableHead className="text-center"><ShoppingCart className="h-4 w-4 inline mr-1"/>Cant. Tickets</TableHead>
              <TableHead className="text-center"><CalendarDays className="h-4 w-4 inline mr-1"/>Fecha Pago</TableHead>
              <TableHead className="text-center"><UserIcon className="h-4 w-4 inline mr-1"/>Referencia</TableHead>
              <TableHead className="text-center"><Landmark className="h-4 w-4 inline mr-1"/>B. Emisor</TableHead>
              <TableHead className="text-center"><Landmark className="h-4 w-4 inline mr-1"/>B. Receptor</TableHead>
              <TableHead className="text-center">Estado Actual</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayedPayments.map((payment) => (
              <TableRow key={payment.paymentId}>
                {!hideTickets && (
                  !statusesToHideTicketNumber.includes(payment.status)
                  ? <TableCell className="font-medium text-center">{Array.isArray(payment.ticketNumbers) ? payment.ticketNumbers.join(', ') : payment.ticketNumber}</TableCell>
                  : <TableCell className="text-center">-</TableCell>
                )}
                <TableCell className="text-center">{payment.buyerName || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.buyerId || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.buyerPhoneNumber || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.buyerEmail || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.amount.toFixed(2)} Bs.</TableCell>
                <TableCell className="text-center">{payment.ticketQuantity || 'N/A'}</TableCell>
                <TableCell className="text-center">{format(payment.paymentDate, "dd/MM/yyyy p", { locale: es })}</TableCell>
                <TableCell className="text-center">{payment.referenceNumber || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.issuingBank || 'N/A'}</TableCell>
                <TableCell className="text-center">{payment.receivingBank || 'N/A'}</TableCell>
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
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  };
  
  const renderContent = () => {
    if (selectedMainFilter === 'public_pending') {
      return renderPublicPendingPayments();
    }
    if (selectedMainFilter === 'confirmed') {
      return renderConfirmedPaymentsAsCards();
    }
    return renderInternalPaymentsTable();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl text-primary">Gestionar Pagos de la Rifa</CardTitle>
        <CardDescription>Seleccione un estado para ver y gestionar los pagos correspondientes.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2 md:space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 md:gap-3">
            {mainFilterOptions.map(opt => (
              <Button
                key={opt.value}
                variant={selectedMainFilter === opt.value ? "default" : "outline"}
                onClick={() => setSelectedMainFilter(opt.value)}
                className={cn(`w-full text-xs md:text-sm py-2.5 px-2 h-auto min-h-[44px] shadow-md hover:shadow-lg transition-shadow`, 
                  {
                    'bg-primary text-primary-foreground hover:bg-primary/90': selectedMainFilter === opt.value,
                    'text-primary hover:bg-primary/10': selectedMainFilter !== opt.value,
                    'col-span-1 sm:col-span-3': opt.value === 'public_pending'
                  }
                )}
              >
                {paymentStatusConfig[opt.value]?.icon && React.createElement(paymentStatusConfig[opt.value].icon, { className: "h-5 w-5 mr-1.5" })}
                <span className="truncate">{opt.label}</span>
              </Button>
            ))}
          </div>
          {selectedMainFilter === 'rejected' && (
             <div className="border-t pt-4">
                 <p className="text-sm font-medium text-muted-foreground mb-2">Filtrar por motivo de rechazo:</p>
                 <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
                     {rejectionSubFilterOptions.map(opt => (
                         <Button
                             key={opt.value}
                             variant={selectedRejectionSubFilter === opt.value ? "secondary" : "ghost"}
                             onClick={() => setSelectedRejectionSubFilter(opt.value)}
                             className="w-full text-xs h-auto min-h-[40px] py-1 px-2 justify-start"
                         >
                            <opt.icon className="h-4 w-4 mr-1.5 flex-shrink-0" />
                            <span className="truncate leading-tight">{opt.label}</span>
                         </Button>
                     ))}
                 </div>
             </div>
          )}
          {selectedMainFilter === 'confirmed' && (
            <div className="border-t pt-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Buscar por Cédula, N° Ticket o Referencia..."
                  value={confirmedSearchTerm}
                  onChange={(e) => setConfirmedSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          )}
        </div>
        {renderContent()}
      </CardContent>

      {/* AlertDialog para Rechazar */}
      <AlertDialog open={isRejectionDialogOpen} onOpenChange={setIsRejectionDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Rechazar Pago Enviado por Cliente
            </AlertDialogTitle>
            <AlertDialogDescription>
              Seleccione un motivo para el rechazo. Esto moverá el pago a la sección de "Rechazados".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Select onValueChange={(value: PaymentStatus) => setSelectedRejectionReason(value)}>
                <SelectTrigger>
                    <SelectValue placeholder="Seleccione un motivo de rechazo" />
                </SelectTrigger>
                <SelectContent>
                    {rejectionReasonOptions.map(option => (
                        <SelectItem key={option.value} value={option.value}>
                            {option.label}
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
              setPaymentToModifyId(null);
              setSelectedRejectionReason(null);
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
              ¿Está seguro de procesar este pago enviado por el cliente? Se asignarán tickets y se registrará como confirmado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {paymentToConfirm && (
            <div className="py-4 space-y-2">
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Referencia:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.reference || 'N/A'}</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Cantidad Tickets:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.ticketQuantity || 'N/A'}</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Monto:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.amount.toFixed(2)} Bs.</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Comprador:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToConfirm.buyerName || 'N/A'}</span></p>
               <p className="text-sm"><span className="font-semibold text-muted-foreground">Enviado (Cliente):</span> <span className="ml-2 p-1 bg-secondary rounded">{format((paymentToConfirm.clientSubmittedAt as Timestamp).toDate(), "PPP p", { locale: es })}</span></p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setIsConfirmDialogOpen(false); setPaymentToConfirm(null); }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmPayment} className="bg-green-600 hover:bg-green-700 text-white">
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog para Revertir Confirmación */}
      <AlertDialog open={isUnconfirmDialogOpen} onOpenChange={setIsUnconfirmDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revertir Confirmación de Pago</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción moverá el pago a "Rechazados" y devolverá los tickets a la lista de disponibles. ¿Está seguro?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {paymentToUnconfirm && (
            <div className="py-4 space-y-2">
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Referencia:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToUnconfirm.referenceNumber || 'N/A'}</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Comprador:</span> <span className="ml-2 p-1 bg-secondary rounded">{paymentToUnconfirm.buyerName || 'N/A'}</span></p>
              <p className="text-sm"><span className="font-semibold text-muted-foreground">Tickets:</span> <span className="ml-2 p-1 bg-secondary rounded">{(paymentToUnconfirm.ticketNumbers || []).join(', ')}</span></p>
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
