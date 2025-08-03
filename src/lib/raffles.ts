
import type { Raffle, Prize, Ticket, RaffleFormData, Winner, WinnerFormData, RawPendingPublicPaymentEntry } from '@/types';
import type { Payment, PaymentStatus } from '@/services/payment';
import { db } from '@/lib/firebase';
import { 
  collection, 
  getDocs, 
  doc, 
  getDoc, 
  query, 
  orderBy, 
  where, 
  Timestamp,
  updateDoc,
  serverTimestamp,
  writeBatch,
  addDoc, 
  deleteDoc,
  deleteField,
} from 'firebase/firestore';
import type { RawPendingPublicPayment } from '@/components/raffles/ManagePayments'; 

// Mock data for tickets (pagos internos/ya procesados)
let mockTickets: Ticket[] = [
    { id: 'ticket1', raffleId: 'raffle1', ticketNumber: '001', buyerName: 'Ana Pérez', buyerId: 'V-12345678', purchaseDate: new Date(), paymentStatus: 'confirmed', paymentId: 'pay-ticket1', buyerPhoneNumber: '0412-1112233', buyerEmail: 'ana.perez@example.com' },
    { id: 'ticket3', raffleId: 'raffle2', ticketNumber: '0001', buyerName: 'Carlos Rodríguez', buyerId: 'E-10101010', purchaseDate: new Date(), paymentStatus: 'confirmed', paymentId: 'pay-ticket3', buyerPhoneNumber: '0424-7778899', buyerEmail: 'carlos.rodriguez@example.com' },
    { id: 'ticket-late1-raffle1', raffleId: 'raffle1', ticketNumber: '102', buyerName: 'Tardío Rifa Uno', buyerId: 'V-22222222', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 4)), paymentStatus: 'late', paymentId: 'pay-late1-raffle1', buyerPhoneNumber: '0416-2345678', buyerEmail: 'tardio.raffle1@example.com' },
];


export async function getRaffles(): Promise<Raffle[]> {
  try {
    const rafflesCollection = collection(db, "Rifas");
    const q = query(rafflesCollection, orderBy("createdAt", "desc"));
    const raffleSnapshot = await getDocs(q);
    const rafflesList = raffleSnapshot.docs.map(docSnap => { 
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        createdAt: (data.createdAt as Timestamp)?.toDate ? (data.createdAt as Timestamp).toDate() : new Date(),
        closeDate: (data.closeDate as Timestamp)?.toDate ? (data.closeDate as Timestamp).toDate() : null,
        prizes: data.prizes || [], 
        paymentSummary: data.paymentSummary || { confirmed: {}, rejected: {}, late: {}, invalid_date: {}, invalid_amount: {}, null_reference: {} }, // Omitting 'pending'
        availableTicketNumbers: data.availableTicketNumbers || [],
        purchasedTicketNumbers: data.purchasedTicketNumbers || [],
        PublicPendingPayments: data.PublicPendingPayments || {},
      } as Raffle;
    });
    return rafflesList;
  } catch (error) {
    console.error("Error fetching raffles from Firestore:", error);
    throw error; 
  }
}

export async function getRaffleById(id: string): Promise<Raffle | null> {
  try {
    const raffleDocRef = doc(db, "Rifas", id);
    const raffleSnap = await getDoc(raffleDocRef);

    if (raffleSnap.exists()) {
      const data = raffleSnap.data();
      return {
        id: raffleSnap.id,
        ...data,
        createdAt: (data.createdAt as Timestamp)?.toDate ? (data.createdAt as Timestamp).toDate() : new Date(),
        closeDate: (data.closeDate as Timestamp)?.toDate ? (data.closeDate as Timestamp).toDate() : null,
        prizes: data.prizes || [],
        paymentSummary: data.paymentSummary || { confirmed: {}, rejected: {}, late: {}, invalid_date: {}, invalid_amount: {}, null_reference: {} }, // Omitting 'pending'
        availableTicketNumbers: data.availableTicketNumbers || [],
        purchasedTicketNumbers: data.purchasedTicketNumbers || [],
        PublicPendingPayments: data.PublicPendingPayments || {},
      } as Raffle;
    } else {
      console.log("No such raffle document!");
      return null;
    }
  } catch (error) {
    console.error("Error fetching raffle by ID from Firestore:", error);
    throw error;
  }
}


export async function getTicketsByRaffleId(raffleId: string): Promise<Ticket[]> {
    const raffle = await getRaffleById(raffleId);
    if (!raffle || !raffle.paymentSummary.confirmed) {
      return [];
    }

    const confirmedTickets: Ticket[] = [];
    for (const paymentId in raffle.paymentSummary.confirmed) {
      const paymentDetails = raffle.paymentSummary.confirmed[paymentId];
      confirmedTickets.push({
        id: paymentDetails.ticketId || paymentId, 
        raffleId: raffleId,
        ticketNumber: paymentDetails.ticketNumber,
        buyerName: paymentDetails.buyerName,
        buyerId: paymentDetails.buyerId,
        purchaseDate: paymentDetails.paymentDate instanceof Timestamp ? paymentDetails.paymentDate.toDate() : new Date(paymentDetails.paymentDate),
        paymentStatus: 'confirmed',
        paymentId: paymentId,
        buyerPhoneNumber: paymentDetails.buyerPhoneNumber,
        buyerEmail: paymentDetails.buyerEmail,
      });
    }
    return confirmedTickets;
}

export async function getTicketByNumber(raffleId: string, ticketNumber: string): Promise<Ticket | undefined> {
    const confirmedTickets = await getTicketsByRaffleId(raffleId);
    return confirmedTickets.find(t => t.ticketNumber === ticketNumber);
}

export async function getPaymentsForRaffle(raffleId: string, status?: PaymentStatus): Promise<Payment[]> {
  const raffleData = await getRaffleById(raffleId); 
  
  let payments: Payment[] = [];

  if (status === 'confirmed' && raffleData?.paymentSummary.confirmed) {
    for (const paymentId in raffleData.paymentSummary.confirmed) {
      const pData = raffleData.paymentSummary.confirmed[paymentId];
      payments.push({
        paymentId: paymentId,
        ticketNumber: pData.ticketNumber || "N/A",
        ticketQuantity: pData.ticketQuantity || 1,
        amount: pData.amount || 0,
        paymentDate: pData.paymentDate instanceof Timestamp ? pData.paymentDate.toDate() : new Date(pData.paymentDate || Date.now()),
        status: 'confirmed',
        referenceNumber: pData.referenceNumber || "N/A",
        buyerName: pData.buyerName || "N/A",
        buyerId: pData.buyerId || "N/A",
        buyerPhoneNumber: pData.buyerPhoneNumber,
        buyerEmail: pData.buyerEmail,
      });
    }
  } else {
    payments = mockTickets
      .filter(t => t.raffleId === raffleId && (status ? t.paymentStatus === status : true))
      .map(t => ({
          paymentId: t.paymentId || `payment-${t.id}`,
          ticketNumber: t.ticketNumber, 
          ticketQuantity: raffleData?.minTicketsPerPurchase || 1,
          amount: (raffleData?.price || 0) * (raffleData?.minTicketsPerPurchase || 1),
          paymentDate: t.purchaseDate,
          status: t.paymentStatus,
          referenceNumber: `REF-${t.ticketNumber}-${t.buyerId.slice(-4)}`,
          buyerName: t.buyerName,
          buyerId: t.buyerId,
          buyerPhoneNumber: t.buyerPhoneNumber,
          buyerEmail: t.buyerEmail,
        }));
  }
  return payments;
}

export async function getPendingPublicPayments(raffleId: string): Promise<RawPendingPublicPaymentEntry[]> {
  try {
    const raffleDocRef = doc(db, "Rifas", raffleId);
    const raffleSnap = await getDoc(raffleDocRef);
    if (!raffleSnap.exists()) {
      return [];
    }
    const publicPendingPaymentsMap = raffleSnap.data().PublicPendingPayments || {};
    
    // Convertir el mapa a un array de objetos y añadir el id (la clave del mapa)
    const entries: RawPendingPublicPaymentEntry[] = Object.entries(publicPendingPaymentsMap).map(([id, data]) => ({
      id,
      ...data as Omit<RawPendingPublicPaymentEntry, 'id'>
    }));

    // Ordenar por fecha de envío
    entries.sort((a, b) => {
        const timeA = (a.clientSubmittedAt as Timestamp)?.toDate ? (a.clientSubmittedAt as Timestamp).toDate().getTime() : 0;
        const timeB = (b.clientSubmittedAt as Timestamp)?.toDate ? (b.clientSubmittedAt as Timestamp).toDate().getTime() : 0;
        return timeA - timeB; // Ascendente (más antiguo primero)
    });

    return entries;

  } catch (error) {
    console.error(`Error fetching pending public payments for raffle ${raffleId}:`, error);
    throw error;
  }
}

export async function processPendingPayment(raffleId: string, pendingPaymentEntryId: string, paymentData: RawPendingPublicPaymentEntry): Promise<void> {
  const raffleDocRef = doc(db, "Rifas", raffleId);

  const batch = writeBatch(db);

  try {
    const raffleSnap = await getDoc(raffleDocRef);
    if (!raffleSnap.exists()) {
      throw new Error(`Raffle ${raffleId} not found.`);
    }
    const raffleData = raffleSnap.data() as Raffle;

    const numTicketsToAssign = paymentData.ticketQuantity;
    if (raffleData.availableTicketNumbers.length < numTicketsToAssign) {
      throw new Error("Not enough available tickets in the raffle.");
    }
    const assignedTicketNumbers = raffleData.availableTicketNumbers.slice(0, numTicketsToAssign);
    const remainingAvailableTickets = raffleData.availableTicketNumbers.slice(numTicketsToAssign);
    
    // Usamos el ID de la entrada pendiente como clave en 'confirmed' para trazabilidad
    const confirmedPaymentId = pendingPaymentEntryId; 
    const confirmedPaymentEntry = {
      buyerName: paymentData.buyerName,
      buyerId: paymentData.buyerId,
      buyerPhoneNumber: paymentData.buyerPhoneNumber,
      buyerEmail: paymentData.buyerEmail,
      amount: paymentData.amount,
      referenceNumber: paymentData.reference,
      paymentDate: Timestamp.fromDate(new Date(paymentData.paymentDate)), 
      processedAt: serverTimestamp(), 
      ticketQuantity: numTicketsToAssign,
      ticketNumbers: assignedTicketNumbers, 
      originalPendingId: pendingPaymentEntryId, 
      paymentMethod: paymentData.paymentMethod,
    };

    batch.update(raffleDocRef, {
      ticketsSold: raffleData.ticketsSold + numTicketsToAssign,
      availableTicketNumbers: remainingAvailableTickets,
      purchasedTicketNumbers: [...raffleData.purchasedTicketNumbers, ...assignedTicketNumbers],
      [`paymentSummary.confirmed.${confirmedPaymentId}`]: confirmedPaymentEntry,
      [`PublicPendingPayments.${pendingPaymentEntryId}`]: deleteField() // Elimina la entrada del mapa de pendientes
    });

    for (const ticketNum of assignedTicketNumbers) {
        const ticketDocRef = doc(collection(db, "Rifas", raffleId, "Tickets")); 
        batch.set(ticketDocRef, {
            raffleId: raffleId,
            ticketNumber: ticketNum,
            buyerName: paymentData.buyerName,
            buyerId: paymentData.buyerId,
            purchaseDate: Timestamp.fromDate(new Date(paymentData.paymentDate)),
            paymentStatus: 'confirmed',
            paymentId: confirmedPaymentId, 
            buyerPhoneNumber: paymentData.buyerPhoneNumber,
            buyerEmail: paymentData.buyerEmail,
            assignedAt: serverTimestamp(),
        });
    }

    await batch.commit();

  } catch (error) {
    console.error("Error processing pending payment:", error);
    throw error;
  }
}

export async function rejectPendingPayment(raffleId: string, pendingPaymentEntryId: string, reason: string): Promise<void> {
  const raffleDocRef = doc(db, "Rifas", raffleId);
  try {
    await updateDoc(raffleDocRef, {
      [`PublicPendingPayments.${pendingPaymentEntryId}.statusInterno`]: "rechazado",
      [`PublicPendingPayments.${pendingPaymentEntryId}.motivoRechazo`]: reason,
      [`PublicPendingPayments.${pendingPaymentEntryId}.rechazadoAt`]: serverTimestamp()
    });
  } catch (error) {
    console.error("Error rejecting pending payment:", error);
    throw error;
  }
}

export async function updateInternalPaymentStatus(
    raffleId: string, 
    paymentId: string, 
    currentStatus: PaymentStatus, 
    newStatus: PaymentStatus
): Promise<void> {
    const raffleDocRef = doc(db, "Rifas", raffleId);
    try {
        const raffleSnap = await getDoc(raffleDocRef);
        if (!raffleSnap.exists()) {
            throw new Error(`Raffle ${raffleId} not found.`);
        }
        const paymentSummary = raffleSnap.data().paymentSummary || {};
        const paymentData = paymentSummary[currentStatus]?.[paymentId];

        if (!paymentData) {
            throw new Error(`Payment ${paymentId} with status ${currentStatus} not found in raffle ${raffleId}.`);
        }
        
        const updates: { [key: string]: any } = {
            [`paymentSummary.${currentStatus}.${paymentId}`]: deleteField(),
            [`paymentSummary.${newStatus}.${paymentId}`]: { ...paymentData, movedAt: serverTimestamp() }
        };

        await updateDoc(raffleDocRef, updates);

    } catch (error) {
        console.error("Error updating internal payment status:", error);
        throw error;
    }
}


// Winner Management Functions
export async function getWinners(): Promise<Winner[]> {
  try {
    const winnersCollection = collection(db, "Ganadores");
    const q = query(winnersCollection, orderBy("createdAt", "desc")); 
    const winnerSnapshot = await getDocs(q);
    const winnersList = winnerSnapshot.docs.map(docSnap => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        awardDate: (data.awardDate as Timestamp)?.toDate ? (data.awardDate as Timestamp).toDate() : new Date(),
        createdAt: (data.createdAt as Timestamp)?.toDate ? (data.createdAt as Timestamp).toDate() : new Date(),
      } as Winner;
    });
    return winnersList;
  } catch (error) {
    console.error("Error fetching winners from Firestore:", error);
    throw error;
  }
}

export async function getWinnerById(id: string): Promise<Winner | undefined> {
  try {
    const winnerDocRef = doc(db, "Ganadores", id);
    const winnerSnap = await getDoc(winnerDocRef);

    if (winnerSnap.exists()) {
      const data = winnerSnap.data();
      return {
        id: winnerSnap.id,
        ...data,
        awardDate: (data.awardDate as Timestamp)?.toDate ? (data.awardDate as Timestamp).toDate() : new Date(),
        createdAt: (data.createdAt as Timestamp)?.toDate ? (data.createdAt as Timestamp).toDate() : new Date(),
      } as Winner;
    } else {
      console.log("No such winner document!");
      return undefined;
    }
  } catch (error) {
    console.error("Error fetching winner by ID from Firestore:", error);
    throw error;
  }
}

export async function updateWinner(winnerId: string, formData: WinnerFormData, allRaffles: Raffle[]): Promise<void> {
    const raffle = allRaffles.find(r => r.id === formData.raffleId);
    if (!raffle) {
        throw new Error("Raffle not found for update");
    }
    const prize = raffle.prizes.find(p => p.id === formData.prizeId);
    if (!prize) {
        throw new Error("Prize not found for update");
    }

    const winnerDocRef = doc(db, "Ganadores", winnerId);
    const dataToUpdate: Partial<Omit<Winner, 'id' | 'createdAt'>> & { awardDate: Timestamp } = {
      ...formData,
      raffleTitle: raffle.title,
      prizeName: prize.name,
      awardDate: Timestamp.fromDate(formData.awardDate),
    };
    
    try {
        await updateDoc(winnerDocRef, dataToUpdate);
    } catch (error) {
        console.error("Error updating winner in Firestore:", error);
        throw error;
    }
}
