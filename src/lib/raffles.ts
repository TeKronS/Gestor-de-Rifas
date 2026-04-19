

import type { Raffle, Prize, Ticket, RaffleFormData, Winner, WinnerFormData, RawPendingPublicPaymentEntry, PaymentSummary, User, VerificationInfo, Payment, PaymentStatus, PaymentLog } from '@/types';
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
  runTransaction,
} from 'firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

/**
 * Converts a Firestore Timestamp, Date object, or date string into a JavaScript Date object.
 * @param date The date to convert.
 * @returns A JavaScript Date object.
 */
const toDate = (date: any): Date => {
  if (date instanceof Timestamp) return date.toDate();
  if (date instanceof Date) return date;
  // Handle cases where the date might be a string or needs parsing
  return new Date(date);
}

export async function getRaffles(): Promise<Raffle[]> {
  const rafflesCollection = collection(db, "Rifas");
  // Query all raffles sorted by date. We will filter out 'deleted' ones in the client.
  const q = query(rafflesCollection, orderBy("createdAt", "desc"));
  
  try {
    const raffleSnapshot = await getDocs(q);
    const rafflesList = raffleSnapshot.docs.map(docSnap => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        createdAt: toDate(data.createdAt),
        closeDate: data.closeDate ? toDate(data.closeDate) : new Date(), // Ensure closeDate is a valid Date
        prizes: data.prizes || [], 
        paymentSummary: data.paymentSummary || { confirmed: {}, rejected: {}, late: {}, invalid_date: {}, invalid_amount: {}, null_reference: {} },
        availableTicketNumbers: data.availableTicketNumbers || [],
        purchasedTicketNumbers: data.purchasedTicketNumbers || [],
      } as Raffle;
    }).filter(raffle => raffle.status !== 'deleted'); // Filter client-side
    return rafflesList;
  } catch (serverError) {
    const permissionError = new FirestorePermissionError({
        path: rafflesCollection.path,
        operation: 'list',
    });
    errorEmitter.emit('permission-error', permissionError);
    // Rethrow the original error to be caught by the calling function
    throw serverError;
  }
}

export async function getRaffleById(id: string): Promise<Raffle | null> {
    const raffleDocRef = doc(db, "Rifas", id);
    try {
        const raffleSnap = await getDoc(raffleDocRef);

        if (raffleSnap.exists()) {
        const data = raffleSnap.data();
        if (data.status === 'deleted') {
            // This raffle has been soft-deleted. Do not return it.
            return null;
        }
        return {
            id: raffleSnap.id,
            ...data,
            createdAt: toDate(data.createdAt),
            closeDate: data.closeDate ? toDate(data.closeDate) : new Date(),
            prizes: data.prizes || [],
            paymentSummary: data.paymentSummary || { confirmed: {}, rejected: {}, late: {}, invalid_date: {}, invalid_amount: {}, null_reference: {} },
            availableTicketNumbers: data.availableTicketNumbers || [],
            purchasedTicketNumbers: data.purchasedTicketNumbers || [],
        } as Raffle;
        } else {
        // No document found with this ID.
        return null;
        }
    } catch (serverError) {
        const permissionError = new FirestorePermissionError({
            path: raffleDocRef.path,
            operation: 'get',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function updateRaffleStatus(raffleId: string, newStatus: 'open' | 'closed' | 'paused', user: User): Promise<void> {
    const raffleDocRef = doc(db, "Rifas", raffleId);
    const data = { status: newStatus };
    
    await updateDoc(raffleDocRef, data).catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
            path: raffleDocRef.path,
            operation: 'update',
            requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    });

    const auditPayload = {
        action: 'update_raffle_status',
        userId: user.id,
        userName: user.name || user.email,
        userRole: user.role,
        timestamp: serverTimestamp(),
        details: {
            raffleId: raffleId,
            newStatus: newStatus,
        }
    };
    addDoc(collection(db, "Auditoria"), auditPayload);
}

export async function updateRaffleTitle(raffleId: string, newTitle: string, user: User): Promise<void> {
    if (!newTitle.trim()) {
        throw new Error("El título no puede estar vacío.");
    }
    const raffleDocRef = doc(db, "Rifas", raffleId);
    const data = { title: newTitle };
    
    await updateDoc(raffleDocRef, data).catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
            path: raffleDocRef.path,
            operation: 'update',
            requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    });

    const auditPayload = {
        action: 'update_raffle_title',
        userId: user.id,
        userName: user.name || user.email,
        userRole: user.role,
        timestamp: serverTimestamp(),
        details: {
            raffleId: raffleId,
            newTitle: newTitle,
        }
    };
    addDoc(collection(db, "Auditoria"), auditPayload);
}

export async function extendRaffleCloseDate(raffleId: string, daysToAdd: number, user: User): Promise<Date> {
    const raffleDocRef = doc(db, "Rifas", raffleId);
    try {
        return await runTransaction(db, async (transaction) => {
            const raffleSnap = await transaction.get(raffleDocRef);
            if (!raffleSnap.exists()) {
                throw new Error("Rifa no encontrada.");
            }
            const raffleData = raffleSnap.data();

            if (raffleData.hasBeenExtended) {
                throw new Error("La fecha de cierre de esta rifa ya ha sido extendida una vez.");
            }

            const currentCloseDate = raffleData.closeDate ? toDate(raffleData.closeDate) : new Date();
            
            const newCloseDate = new Date(currentCloseDate.getTime());
            newCloseDate.setDate(newCloseDate.getDate() + daysToAdd);

            const auditRef = doc(collection(db, "Auditoria"));
            const auditPayload = {
                action: 'extend_raffle_date',
                userId: user.id,
                userName: user.name || user.email,
                userRole: user.role,
                timestamp: serverTimestamp(),
                details: {
                    raffleId: raffleId,
                    oldDate: currentCloseDate.toISOString(),
                    newDate: newCloseDate.toISOString(),
                    daysAdded: daysToAdd
                }
            };
            transaction.set(auditRef, auditPayload);
            
            transaction.update(raffleDocRef, { 
                closeDate: Timestamp.fromDate(newCloseDate),
                hasBeenExtended: true,
            });
            
            return newCloseDate;
        });
    } catch (error) {
        if (error instanceof Error && error.message === "La fecha de cierre de esta rifa ya ha sido extendida una vez.") {
            throw error;
        }

        const permissionError = new FirestorePermissionError({
            path: raffleDocRef.path,
            operation: 'update',
            requestResourceData: { closeDate: `(extended by ${daysToAdd} days)`, hasBeenExtended: true },
        });
        errorEmitter.emit('permission-error', permissionError);
        console.error("Error extending raffle close date in Firestore:", error);
        throw error;
    }
}


export async function getTicketsByRaffleId(raffleId: string): Promise<Ticket[]> {
    const raffle = await getRaffleById(raffleId);
    if (!raffle || !raffle.paymentSummary.confirmed) {
      return [];
    }

    const confirmedTickets: Ticket[] = [];
    const confirmedPayments = raffle.paymentSummary.confirmed;

    for (const paymentId in confirmedPayments) {
      const paymentDetails = confirmedPayments[paymentId];
      const ticketNumbersArray = paymentDetails.ticketNumbers || [];
      
      for (const ticketNumber of ticketNumbersArray) {
        confirmedTickets.push({
          id: `${paymentId}-${ticketNumber}`,
          raffleId: raffleId,
          ticketNumber: ticketNumber,
          buyerName: paymentDetails.buyerName,
          buyerId: paymentDetails.buyerId,
          purchaseDate: toDate(paymentDetails.paymentDate),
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

function mapPaymentData(paymentId: string, pData: PaymentLog, status: PaymentStatus): Payment {
    return {
        paymentId: paymentId,
        ticketNumbers: pData.ticketNumbers || [],
        ticketQuantity: pData.ticketQuantity || 1,
        amount: pData.amount || 0,
        paymentDate: toDate(pData.paymentDate),
        status: status,
        referenceNumber: pData.referenceNumber || pData.reference || "N/A",
        buyerName: pData.buyerName || "N/A",
        buyerId: pData.buyerId || "N/A",
        buyerPhoneNumber: pData.buyerPhoneNumber,
        buyerEmail: pData.buyerEmail,
        issuingBank: pData.issuingBank,
        receivingBank: pData.receivingBank,
    };
}

export async function getPaymentsForRaffle(raffleId: string, status: PaymentStatus): Promise<Payment[]> {
    const raffleData = await getRaffleById(raffleId);
    if (!raffleData || !raffleData.paymentSummary) {
        return [];
    }

    const payments: Payment[] = [];
    const paymentSummary: PaymentSummary = raffleData.paymentSummary;
    const allRejectionStatuses: Array<Exclude<PaymentStatus, 'pending' | 'confirmed'>> = ['rejected', 'late', 'invalid_date', 'invalid_amount', 'null_reference'];

    if (status === 'rejected') {
        for (const s of allRejectionStatuses) {
            if (paymentSummary[s]) {
                for (const paymentId in paymentSummary[s]) {
                    payments.push(mapPaymentData(paymentId, paymentSummary[s]![paymentId], s));
                }
            }
        }
    } else {
        const statusMap = paymentSummary[status as keyof PaymentSummary];
        if (statusMap) {
            for (const paymentId in statusMap) {
                payments.push(mapPaymentData(paymentId, statusMap[paymentId], status));
            }
        }
    }

    return payments.sort((a, b) => b.paymentDate.getTime() - a.paymentDate.getTime());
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
    return true; 
  }

  try {
    const raffleDoc = await getRaffleById(raffleId);
    if (!raffleDoc || !raffleDoc.paymentSummary || !raffleDoc.paymentSummary.confirmed) {
      return true;
    }

    const confirmedPayments = raffleDoc.paymentSummary.confirmed;
    for (const paymentId in confirmedPayments) {
      if (confirmedPayments[paymentId].referenceNumber === referenceNumber) {
        return false;
      }
    }

    return true;
  } catch (error) {
    console.error("Error checking for duplicate reference number:", error);
    throw new Error("Could not verify reference number.");
  }
}


export async function setPendingPaymentVerificationStatus(raffleId: string, pendingPaymentDocId: string, verificationInfo: VerificationInfo | null): Promise<void> {
    const pendingPaymentDocRef = doc(db, "Rifas", raffleId, "PagosPublicosPendientes", pendingPaymentDocId);
    const data = { beingVerifiedBy: verificationInfo };
    return updateDoc(pendingPaymentDocRef, data).catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
            path: pendingPaymentDocRef.path,
            operation: 'update',
            requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    });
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

      const confirmedPayments = raffleData.paymentSummary?.confirmed || {};
      for (const paymentId in confirmedPayments) {
        if (confirmedPayments[paymentId].referenceNumber === paymentData.reference) {
          throw new Error(`Referencia duplicada: ${paymentData.reference} ya existe.`);
        }
      }

      const numTicketsToAssign = paymentData.ticketQuantity;
      if (raffleData.availableTicketNumbers.length < numTicketsToAssign) {
        throw new Error("Not enough available tickets in the raffle.");
      }
      
      assignedTicketNumbers = raffleData.availableTicketNumbers.slice(0, numTicketsToAssign);
      const remainingAvailableTickets = raffleData.availableTicketNumbers.slice(numTicketsToAssign);
      
      const confirmedPaymentId = pendingPaymentDocId; 
      const confirmedPaymentEntry: PaymentLog = {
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
        issuingBank: paymentData.issuingBank,
        receivingBank: paymentData.receivingBank,
        raffleTitle: paymentData.raffleTitle,
        confirmedBy: {
          uid: adminUser.id,
          name: adminUser.name || adminUser.email,
          email: adminUser.email,
        },
      };

      const auditRef = doc(collection(db, "Auditoria"));
      transaction.set(auditRef, {
          action: 'confirm_payment',
          userId: adminUser.id,
          userName: adminUser.name || adminUser.email,
          userRole: adminUser.role,
          timestamp: serverTimestamp(),
          details: {
              raffleId: raffleId,
              raffleTitle: raffleData.title,
              paymentId: confirmedPaymentId,
              buyerName: paymentData.buyerName,
              tickets: assignedTicketNumbers
          }
      });

      transaction.update(raffleDocRef, {
        ticketsSold: raffleData.ticketsSold + numTicketsToAssign,
        availableTicketNumbers: remainingAvailableTickets,
        purchasedTicketNumbers: [...raffleData.purchasedTicketNumbers, ...assignedTicketNumbers],
        [`paymentSummary.confirmed.${confirmedPaymentId}`]: confirmedPaymentEntry,
      });
      
      transaction.delete(pendingPaymentDocRef);
    });
    return assignedTicketNumbers;
  } catch (error) {
    const permissionError = new FirestorePermissionError({
        path: raffleDocRef.path,
        operation: 'update',
        requestResourceData: { ticketsSold: '...', availableTicketNumbers: '...', etc: '...' },
    });
    errorEmitter.emit('permission-error', permissionError);
    console.error("Error processing pending payment within transaction:", error);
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

        const rejectionId = pendingPaymentDocId; 
        const rejectionEntry: PaymentLog = {
            ...pendingData,
            amount: pendingData.amount,
            reference: pendingData.reference,
            rejectionReason: reason,
            status: reason,
            rejectedAt: serverTimestamp(),
            rejectedBy: {
                uid: adminUser.id,
                name: adminUser.name || adminUser.email,
                email: adminUser.email,
            },
        };
        
        const rejectionStatusKey: keyof Omit<PaymentSummary, 'confirmed'> = reason as keyof Omit<PaymentSummary, 'confirmed'>;
        if (!['late', 'invalid_date', 'invalid_amount', 'null_reference', 'rejected'].includes(rejectionStatusKey)) {
            throw new Error(`Invalid rejection reason/status: ${reason}`);
        }

        batch.set(doc(collection(db, "Auditoria")), {
            action: 'reject_payment',
            userId: adminUser.id,
            userName: adminUser.name || adminUser.email,
            userRole: adminUser.role,
            timestamp: serverTimestamp(),
            details: {
                raffleId: raffleId,
                paymentId: rejectionId,
                buyerName: pendingData.buyerName,
                reason: reason
            }
        });

        batch.update(raffleDocRef, {
            [`paymentSummary.${rejectionStatusKey}.${rejectionId}`]: rejectionEntry,
        });

        batch.delete(pendingPaymentDocRef);

        await batch.commit().catch(async (serverError) => {
          const permissionError = new FirestorePermissionError({
              path: `${raffleDocRef.path} or ${pendingPaymentDocRef.path}`,
              operation: 'update',
              requestResourceData: { rejection: rejectionEntry },
          });
          errorEmitter.emit('permission-error', permissionError);
          throw serverError;
        });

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

            const newPurchasedTicketNumbers = raffleData.purchasedTicketNumbers.filter(
                (ticket: string) => !ticketsToReturn.includes(ticket)
            );
            const newAvailableTicketNumbers = [
                ...raffleData.availableTicketNumbers,
                ...ticketsToReturn,
            ];

            const rejectedEntry: PaymentLog = {
                ...paymentToRevert,
                status: 'rejected',
                revertedAt: serverTimestamp(),
                revertedBy: {
                    uid: adminUser.id,
                    name: adminUser.name || adminUser.email,
                    email: adminUser.email,
                },
            };
            
            transaction.set(doc(collection(db, "Auditoria")), {
                action: 'revert_payment',
                userId: adminUser.id,
                userName: adminUser.name || adminUser.email,
                userRole: adminUser.role,
                timestamp: serverTimestamp(),
                details: {
                    raffleId: raffleId,
                    raffleTitle: raffleData.title,
                    paymentId: paymentId,
                    buyerName: paymentToRevert.buyerName,
                    tickets: ticketsToReturn,
                }
            });

            transaction.update(raffleDocRef, {
                ticketsSold: newTicketsSold < 0 ? 0 : newTicketsSold,
                availableTicketNumbers: newAvailableTicketNumbers,
                purchasedTicketNumbers: newPurchasedTicketNumbers,
                [`paymentSummary.confirmed.${paymentId}`]: deleteField(),
                [`paymentSummary.rejected.${paymentId}`]: rejectedEntry,
            });
        });
    } catch (error) {
        const permissionError = new FirestorePermissionError({
            path: raffleDocRef.path,
            operation: 'update',
            requestResourceData: { revertPayment: paymentId },
        });
        errorEmitter.emit('permission-error', permissionError);
        console.error("Error reverting confirmed payment:", error);
        throw error;
    }
}


// Winner Management Functions
export async function getWinners(): Promise<Winner[]> {
    const winnersCollection = collection(db, "Ganadores");
    const q = query(winnersCollection, orderBy("createdAt", "desc")); 
    const winnerSnapshot = await getDocs(q);
    return winnerSnapshot.docs.map(docSnap => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        awardDate: toDate(data.awardDate),
        createdAt: toDate(data.createdAt),
      } as Winner;
    });
}

export async function getWinnerById(id: string): Promise<Winner | undefined> {
    const winnerDocRef = doc(db, "Ganadores", id);
    const winnerSnap = await getDoc(winnerDocRef);

    if (winnerSnap.exists()) {
      const data = winnerSnap.data();
      return {
        id: winnerSnap.id,
        ...data,
        awardDate: toDate(data.awardDate),
        createdAt: toDate(data.createdAt),
      } as Winner;
    }
    return undefined;
}

type WinnerUpdatePayload = Omit<WinnerFormData, 'awardDate'> & {
  raffleTitle: string;
  prizeName: string;
  awardDate: Timestamp;
};

export async function updateWinner(winnerId: string, formData: WinnerFormData, allRaffles: Raffle[], user: User): Promise<void> {
    const raffle = allRaffles.find(r => r.id === formData.raffleId);
    if (!raffle) {
        throw new Error("Raffle not found for update");
    }
    const prize = raffle.prizes.find(p => p.id === formData.prizeId);
    if (!prize) {
        throw new Error("Prize not found for update");
    }

    const winnerDocRef = doc(db, "Ganadores", winnerId);

    const dataToUpdate: WinnerUpdatePayload = {
      ...formData,
      raffleTitle: raffle.title,
      prizeName: prize.name,
      awardDate: Timestamp.fromDate(formData.awardDate),
    };
    
    await updateDoc(winnerDocRef, dataToUpdate).catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
            path: winnerDocRef.path,
            operation: 'update',
            requestResourceData: dataToUpdate,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    });

    addDoc(collection(db, "Auditoria"), {
        action: 'update_winner',
        userId: user.id,
        userName: user.name || user.email,
        userRole: user.role,
        timestamp: serverTimestamp(),
        details: {
            winnerId: winnerId,
            ...formData,
        }
    });
}

// Soft delete
export async function deleteRaffle(raffleId: string, user: User): Promise<void> {
  const raffleDocRef = doc(db, "Rifas", raffleId);
  const data = {
    status: 'deleted',
  };
  await updateDoc(raffleDocRef, data).catch(async (serverError) => {
      const permissionError = new FirestorePermissionError({
          path: raffleDocRef.path,
          operation: 'update',
          requestResourceData: data,
      });
      errorEmitter.emit('permission-error', permissionError);
      throw serverError;
  });

  addDoc(collection(db, "Auditoria"), {
      action: 'delete_raffle',
      userId: user.id,
      userName: user.name || user.email,
      userRole: user.role,
      timestamp: serverTimestamp(),
      details: {
          raffleId: raffleId,
      }
  });
}
