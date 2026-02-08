
import type { Raffle, Prize, Ticket, RaffleFormData, Winner, WinnerFormData, RawPendingPublicPaymentEntry, PaymentSummary, User, VerificationInfo } from '@/types';
import type { Payment, PaymentStatus } from '@/services/payment';
import { initializeFirebase } from '@/firebase';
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
  runTransaction,
} from 'firebase/firestore';

const { firestore: db } = initializeFirebase();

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
        ticketNumbers: pData.ticketNumbers || [],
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

export async function isReferenceNumberUnique(raffleId: string, referenceNumber: string): Promise<boolean> {
  if (!referenceNumber) {
    // If reference is empty or null, we can consider it "unique" to not block it,
    // though a separate validation might be needed if reference is mandatory.
    return true; 
  }

  try {
    const raffleDoc = await getRaffleById(raffleId);
    if (!raffleDoc || !raffleDoc.paymentSummary || !raffleDoc.paymentSummary.confirmed) {
      return true; // No confirmed payments means the reference must be unique.
    }

    const confirmedPayments = raffleDoc.paymentSummary.confirmed;
    for (const paymentId in confirmedPayments) {
      if (confirmedPayments[paymentId].referenceNumber === referenceNumber) {
        return false; // Found a duplicate
      }
    }

    return true; // No duplicates found
  } catch (error) {
    console.error("Error checking for duplicate reference number:", error);
    // In case of error, we throw it to be handled by the caller.
    // This prevents accidentally allowing a duplicate if the check fails.
    throw new Error("Could not verify reference number.");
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

export async function processPendingPayment(raffleId: string, pendingPaymentDocId: string, paymentData: RawPendingPublicPaymentEntry, adminUser: User): Promise<string[]> {
  const raffleDocRef = doc(db, "Rifas", raffleId);
  const pendingPaymentDocRef = doc(db, "Rifas", raffleId, "PagosPublicosPendientes", pendingPaymentDocId);
  let assignedTicketNumbers: string[] = [];

  try {
    await runTransaction(db, async (transaction) => {
      const raffleSnap = await transaction.get(raffleDocRef);
      if (!raffleSnap.exists()) {
        throw new Error(`Raffle ${raffleId} not found.`);
      }
      const raffleData = raffleSnap.data() as Raffle;

      // Double-check for duplicate reference inside the transaction for maximum safety
      const confirmedPayments = raffleData.paymentSummary?.confirmed || {};
      for (const paymentId in confirmedPayments) {
        if (confirmedPayments[paymentId].referenceNumber === paymentData.reference) {
          throw new Error(`Referencia duplicada: ${paymentData.reference} ya existe.`);
        }
      }

      const numTicketsToAssign = paymentData.ticketQuantity;
      if (raffleData.availableTicketNumbers.length < numTicketsToAssign) {
        // This throw will automatically roll back the transaction
        throw new Error("Not enough available tickets in the raffle.");
      }
      
      assignedTicketNumbers = raffleData.availableTicketNumbers.slice(0, numTicketsToAssign);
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

      // All updates are queued within the transaction
      transaction.update(raffleDocRef, {
        ticketsSold: raffleData.ticketsSold + numTicketsToAssign,
        availableTicketNumbers: remainingAvailableTickets,
        purchasedTicketNumbers: [...raffleData.purchasedTicketNumbers, ...assignedTicketNumbers],
        [`paymentSummary.confirmed.${confirmedPaymentId}`]: confirmedPaymentEntry
      });
      
      transaction.delete(pendingPaymentDocRef);
    });
    return assignedTicketNumbers;
  } catch (error) {
    console.error("Error processing pending payment within transaction:", error);
    // Rethrow the error so the calling function in the component knows it failed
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


export async function revertConfirmedPayment(raffleId: string, paymentId: string, adminUser: User): Promise<void> {
    const raffleDocRef = doc(db, "Rifas", raffleId);

    try {
        await runTransaction(db, async (transaction) => {
            const raffleSnap = await transaction.get(raffleDocRef);
            if (!raffleSnap.exists()) {
                throw new Error(`Raffle ${raffleId} not found.`);
            }

            const raffleData = raffleSnap.data() as Raffle;
            const paymentSummary = raffleData.paymentSummary || {};
            const paymentToRevert = paymentSummary.confirmed?.[paymentId];

            if (!paymentToRevert) {
                throw new Error(`Confirmed payment ${paymentId} not found in raffle ${raffleId}.`);
            }

            const ticketsToReturn = paymentToRevert.ticketNumbers || [];
            const newTicketsSold = raffleData.ticketsSold - ticketsToReturn.length;

            // Remove tickets from purchased and add them back to available
            const newPurchasedTicketNumbers = raffleData.purchasedTicketNumbers.filter(
                (ticket: string) => !ticketsToReturn.includes(ticket)
            );
            const newAvailableTicketNumbers = [
                ...raffleData.availableTicketNumbers,
                ...ticketsToReturn,
            ];

            // Create the new rejected entry
            const rejectedEntry = {
                ...paymentToRevert,
                status: 'rejected',
                revertedAt: serverTimestamp(),
                revertedBy: {
                    uid: adminUser.id,
                    name: adminUser.name || adminUser.email,
                    email: adminUser.email,
                },
            };

            // Prepare the updates for the raffle document
            transaction.update(raffleDocRef, {
                ticketsSold: newTicketsSold < 0 ? 0 : newTicketsSold,
                availableTicketNumbers: newAvailableTicketNumbers,
                purchasedTicketNumbers: newPurchasedTicketNumbers,
                [`paymentSummary.confirmed.${paymentId}`]: deleteField(),
                [`paymentSummary.rejected.${paymentId}`]: rejectedEntry,
            });
        });
    } catch (error) {
        console.error("Error reverting confirmed payment:", error);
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
