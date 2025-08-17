
import type { Raffle, Prize, Ticket, RaffleFormData, Winner, WinnerFormData, RawPendingPublicPaymentEntry, PaymentSummary, User, VerificationInfo } from '@/types';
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
        paymentSummary: data.paymentSummary || { confirmed: {}, rejected: {}, late: {}, invalid_date: {}, invalid_amount: {}, null_reference: {} },
        availableTicketNumbers: data.availableTicketNumbers || [],
        purchasedTicketNumbers: data.purchasedTicketNumbers || [],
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
        paymentSummary: data.paymentSummary || { confirmed: {}, rejected: {}, late: {}, invalid_date: {}, invalid_amount: {}, null_reference: {} },
        availableTicketNumbers: data.availableTicketNumbers || [],
        purchasedTicketNumbers: data.purchasedTicketNumbers || [],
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

export async function updateRaffleStatus(raffleId: string, newStatus: 'open' | 'closed'): Promise<void> {
    const raffleDocRef = doc(db, "Rifas", raffleId);
    try {
        await updateDoc(raffleDocRef, {
            status: newStatus
        });
    } catch (error) {
        console.error("Error updating raffle status in Firestore:", error);
        throw error;
    }
}


export async function getTicketsByRaffleId(raffleId: string): Promise<Ticket[]> {
    const raffle = await getRaffleById(raffleId);
    if (!raffle || !raffle.paymentSummary.confirmed) {
      return [];
    }

    const confirmedTickets: Ticket[] = [];
    // Iterate over each confirmed payment
    for (const paymentId in raffle.paymentSummary.confirmed) {
      const paymentDetails = raffle.paymentSummary.confirmed[paymentId];
      const ticketNumbersArray = paymentDetails.ticketNumbers || [];
      
      // For each ticket number in the payment, create a separate Ticket object
      for (const ticketNumber of ticketNumbersArray) {
        confirmedTickets.push({
          id: `${paymentId}-${ticketNumber}`, // Create a unique ID for the list key
          raffleId: raffleId,
          ticketNumber: ticketNumber, // Individual ticket number
          buyerName: paymentDetails.buyerName,
          buyerId: paymentDetails.buyerId,
          purchaseDate: paymentDetails.paymentDate instanceof Timestamp ? paymentDetails.paymentDate.toDate() : new Date(paymentDetails.paymentDate),
          paymentStatus: 'confirmed',
          paymentId: paymentId,
          buyerPhoneNumber: paymentDetails.buyerPhoneNumber,
          buyerEmail: paymentDetails.buyerEmail,
        });
      }
    }
    return confirmedTickets;
}

export async function getTicketByNumber(raffleId: string, ticketNumber: string): Promise<Ticket | undefined> {
    const confirmedTickets = await getTicketsByRaffleId(raffleId);
    return confirmedTickets.find(t => t.ticketNumber === ticketNumber);
}

function mapPaymentData(paymentId: string, pData: any, status: PaymentStatus): Payment {
    return {
        paymentId: paymentId,
        ticketNumber: pData.ticketNumbers ? pData.ticketNumbers.join(', ') : (pData.ticketNumber || "N/A"),
        ticketQuantity: pData.ticketQuantity || 1,
        amount: pData.amount || 0,
        paymentDate: pData.paymentDate instanceof Timestamp ? pData.paymentDate.toDate() : new Date(pData.paymentDate || Date.now()),
        status: status,
        referenceNumber: pData.referenceNumber || pData.reference || "N/A",
        buyerName: pData.buyerName || "N/A",
        buyerId: pData.buyerId || "N/A",
        buyerPhoneNumber: pData.buyerPhoneNumber,
        buyerEmail: pData.buyerEmail,
    };
}

export async function getPaymentsForRaffle(raffleId: string, status: PaymentStatus): Promise<Payment[]> {
    const raffleData = await getRaffleById(raffleId);
    if (!raffleData || !raffleData.paymentSummary) {
        return [];
    }

    const payments: Payment[] = [];
    const paymentSummary: PaymentSummary = raffleData.paymentSummary;

    if (status === 'rejected') {
        // 'rejected' is a general category, we should aggregate all rejection-like statuses.
        const rejectionStatuses: (keyof PaymentSummary)[] = ['rejected', 'late', 'invalid_date', 'invalid_amount', 'null_reference'];
        for (const s of rejectionStatuses) {
            if (paymentSummary[s]) {
                for (const paymentId in paymentSummary[s]) {
                    payments.push(mapPaymentData(paymentId, paymentSummary[s][paymentId], s as PaymentStatus));
                }
            }
        }
    } else {
        // Handle specific statuses like 'confirmed'
        const statusMap = paymentSummary[status as keyof PaymentSummary];
        if (statusMap) {
            for (const paymentId in statusMap) {
                payments.push(mapPaymentData(paymentId, statusMap[paymentId], status));
            }
        }
    }

    return payments.sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
}

export async function getPendingPublicPayments(raffleId: string): Promise<RawPendingPublicPaymentEntry[]> {
  try {
    const pendingPaymentsRef = collection(db, "Rifas", raffleId, "PagosPublicosPendientes");
    const q = query(pendingPaymentsRef, orderBy("clientSubmittedAt", "asc"));
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      return [];
    }

    const entries: RawPendingPublicPaymentEntry[] = snapshot.docs.map(docSnap => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<RawPendingPublicPaymentEntry, 'id'>)
    }));
    
    return entries;

  } catch (error) {
    console.error(`Error fetching pending public payments for raffle ${raffleId}:`, error);
    throw error;
  }
}

export async function setPendingPaymentVerificationStatus(raffleId: string, pendingPaymentDocId: string, verificationInfo: VerificationInfo | null): Promise<void> {
    const pendingPaymentDocRef = doc(db, "Rifas", raffleId, "PagosPublicosPendientes", pendingPaymentDocId);
    try {
        await updateDoc(pendingPaymentDocRef, {
            beingVerifiedBy: verificationInfo, // This will be the object or null
        });
    } catch (error) {
        console.error(`Error setting verification status for payment ${pendingPaymentDocId}:`, error);
        throw error;
    }
}

export async function processPendingPayment(raffleId: string, pendingPaymentDocId: string, paymentData: RawPendingPublicPaymentEntry, adminUser: User): Promise<void> {
  const raffleDocRef = doc(db, "Rifas", raffleId);
  const pendingPaymentDocRef = doc(db, "Rifas", raffleId, "PagosPublicosPendientes", pendingPaymentDocId);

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
    
    const confirmedPaymentId = pendingPaymentDocId; 
    const confirmedPaymentEntry = {
      buyerName: paymentData.buyerName,
      buyerId: paymentData.buyerId,
      buyerPhoneNumber: paymentData.buyerPhoneNumber,
      buyerEmail: paymentData.buyerEmail,
      amount: paymentData.amount,
      referenceNumber: paymentData.reference,
      paymentDate: paymentData.paymentDate,
      processedAt: serverTimestamp(), 
      ticketQuantity: numTicketsToAssign,
      ticketNumbers: assignedTicketNumbers, 
      originalPendingId: pendingPaymentDocId, 
      paymentMethod: paymentData.paymentMethod,
      confirmedBy: {
        uid: adminUser.id,
        name: adminUser.name || adminUser.email,
        email: adminUser.email,
      },
    };

    batch.update(raffleDocRef, {
      ticketsSold: raffleData.ticketsSold + numTicketsToAssign,
      availableTicketNumbers: remainingAvailableTickets,
      purchasedTicketNumbers: [...raffleData.purchasedTicketNumbers, ...assignedTicketNumbers],
      [`paymentSummary.confirmed.${confirmedPaymentId}`]: confirmedPaymentEntry
    });
    
    batch.delete(pendingPaymentDocRef);

    await batch.commit();

  } catch (error) {
    console.error("Error processing pending payment:", error);
    throw error;
  }
}

export async function rejectPendingPayment(raffleId: string, pendingPaymentDocId: string, reason: PaymentStatus, adminUser: User): Promise<void> {
    const pendingPaymentDocRef = doc(db, "Rifas", raffleId, "PagosPublicosPendientes", pendingPaymentDocId);
    const raffleDocRef = doc(db, "Rifas", raffleId);

    const batch = writeBatch(db);
    try {
        const pendingSnap = await getDoc(pendingPaymentDocRef);
        if (!pendingSnap.exists()) {
            throw new Error(`Pending payment document ${pendingPaymentDocId} not found.`);
        }
        const pendingData = pendingSnap.data() as RawPendingPublicPaymentEntry;

        const rejectionId = pendingPaymentDocId; // Use the same ID for traceability
        const rejectionEntry = {
            ...pendingData,
            amount: pendingData.amount,
            reference: pendingData.reference,
            rejectionReason: reason,
            status: reason,
            rejectedAt: serverTimestamp(),
            rejectedBy: { // Add auditoria info
                uid: adminUser.id,
                name: adminUser.name || adminUser.email,
                email: adminUser.email,
            },
        };
        
        // Add to the correct rejection map in paymentSummary
        const rejectionStatusKey: keyof Omit<PaymentSummary, 'confirmed'> = reason as keyof Omit<PaymentSummary, 'confirmed'>;
        if (!['late', 'invalid_date', 'invalid_amount', 'null_reference', 'rejected'].includes(rejectionStatusKey)) {
            throw new Error(`Invalid rejection reason/status: ${reason}`);
        }

        batch.update(raffleDocRef, {
            [`paymentSummary.${rejectionStatusKey}.${rejectionId}`]: rejectionEntry
        });

        // Delete from the pending subcollection
        batch.delete(pendingPaymentDocRef);

        await batch.commit();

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
        const paymentData = paymentSummary[currentStatus as keyof PaymentSummary]?.[paymentId];

        if (!paymentData) {
            throw new Error(`Payment ${paymentId} with status ${currentStatus} not found in raffle ${raffleId}.`);
        }
        
        const updates: { [key: string]: any } = {
            [`paymentSummary.${currentStatus}.${paymentId}`]: deleteField(),
            [`paymentSummary.${newStatus}.${paymentId}`]: { ...paymentData, status: newStatus, movedAt: serverTimestamp() }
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

// Remove this export if it is defined in types/index.ts or services/payment.ts to avoid duplication
export declare function updateMockTicketPaymentStatus(paymentId: string, newStatus: PaymentStatus): Promise<boolean>;


    
