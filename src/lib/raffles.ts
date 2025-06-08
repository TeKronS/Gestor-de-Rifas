
import type { Raffle, Prize, Ticket, RaffleFormData, Winner, WinnerFormData } from '@/types';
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
  addDoc, // Para agregar a la subcolección
  deleteDoc // Para eliminar de la subcolección
} from 'firebase/firestore';
import type { RawPendingPublicPayment } from '@/components/raffles/ManagePayments'; // Importar la interfaz

// Mock data for tickets (pagos internos/ya procesados)
// Esta data se usará menos a medida que la lógica de PagosPublicosPendientes se complete.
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
    const rafflesList = raffleSnapshot.docs.map(docSnap => { // Renombrado doc a docSnap para evitar conflicto
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        createdAt: (data.createdAt as Timestamp)?.toDate ? (data.createdAt as Timestamp).toDate() : new Date(),
        closeDate: (data.closeDate as Timestamp)?.toDate ? (data.closeDate as Timestamp).toDate() : null,
        prizes: data.prizes || [], 
        paymentSummary: data.paymentSummary || { pending: {}, confirmed: {}, rejected: {}, late: {}, invalid_date: {}, invalid_amount: {}, null_reference: {} },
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
        paymentSummary: data.paymentSummary || { pending: {}, confirmed: {}, rejected: {}, late: {}, invalid_date: {}, invalid_amount: {}, null_reference: {} },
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


export async function getTicketsByRaffleId(raffleId: string): Promise<Ticket[]> {
    // Esta función podría eventualmente leer de una subcolección de tickets confirmados si se decide moverlos allí.
    // Por ahora, sigue usando mockTickets o paymentSummary.confirmed.
    const raffle = await getRaffleById(raffleId);
    if (!raffle || !raffle.paymentSummary.confirmed) {
      return [];
    }

    const confirmedTickets: Ticket[] = [];
    for (const paymentId in raffle.paymentSummary.confirmed) {
      const paymentDetails = raffle.paymentSummary.confirmed[paymentId];
      // Asumimos que paymentDetails contiene la info para construir un objeto Ticket
      confirmedTickets.push({
        id: paymentDetails.ticketId || paymentId, // El ticketId si se guardó o el paymentId como fallback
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

// Esta función ahora es un wrapper para los datos de mockTickets para estados no "pending".
// La lógica de "pending" se moverá a getPendingPublicPayments.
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
    // Para otros estados (late, invalid_date, etc.), seguimos usando mockTickets por ahora.
    // Esto se debería migrar a Firestore eventualmente.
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

// NUEVA FUNCIÓN para leer de la subcolección PagosPublicosPendientes
export async function getPendingPublicPayments(raffleId: string): Promise<RawPendingPublicPayment[]> {
  try {
    const pendingPaymentsColRef = collection(db, "Rifas", raffleId, "PagosPublicosPendientes");
    const q = query(pendingPaymentsColRef, orderBy("clientSubmittedAt", "asc")); // O la ordenación que prefieras
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docSnap => ({
      id: docSnap.id,
      ...docSnap.data()
    } as RawPendingPublicPayment));
  } catch (error) {
    console.error(`Error fetching pending public payments for raffle ${raffleId}:`, error);
    throw error;
  }
}

// NUEVA FUNCIÓN para procesar un pago de la subcolección PagosPublicosPendientes
export async function processPendingPayment(raffleId: string, pendingPaymentDocId: string, paymentData: RawPendingPublicPayment): Promise<void> {
  const raffleDocRef = doc(db, "Rifas", raffleId);
  const pendingPaymentDocRef = doc(db, "Rifas", raffleId, "PagosPublicosPendientes", pendingPaymentDocId);

  const batch = writeBatch(db);

  try {
    const raffleSnap = await getDoc(raffleDocRef);
    if (!raffleSnap.exists()) {
      throw new Error(`Raffle ${raffleId} not found.`);
    }
    const raffleData = raffleSnap.data() as Raffle;

    // 1. Asignar números de ticket
    const numTicketsToAssign = paymentData.ticketQuantity;
    if (raffleData.availableTicketNumbers.length < numTicketsToAssign) {
      throw new Error("Not enough available tickets in the raffle.");
    }
    const assignedTicketNumbers = raffleData.availableTicketNumbers.slice(0, numTicketsToAssign);
    const remainingAvailableTickets = raffleData.availableTicketNumbers.slice(numTicketsToAssign);
    
    // 2. Preparar los datos para paymentSummary.confirmed
    // Asumimos que el primer ticket asignado es el "principal" para la referencia en paymentSummary
    const confirmedPaymentId = `confirmed_${pendingPaymentDocId}`; // Crear un ID para el paymentSummary
    const confirmedPaymentEntry = {
      buyerName: paymentData.buyerName,
      buyerId: paymentData.buyerId,
      buyerPhoneNumber: paymentData.buyerPhoneNumber,
      buyerEmail: paymentData.buyerEmail,
      amount: paymentData.amount,
      referenceNumber: paymentData.reference,
      paymentDate: Timestamp.fromDate(new Date(paymentData.paymentDate)), // Convertir la fecha del usuario
      processedAt: serverTimestamp(), // Cuándo se procesó internamente
      ticketQuantity: numTicketsToAssign,
      ticketNumbers: assignedTicketNumbers, // Guardar todos los tickets asignados
      originalPendingId: pendingPaymentDocId, // Referencia al doc original
      paymentMethod: paymentData.paymentMethod,
    };

    // 3. Actualizar el documento de la rifa
    batch.update(raffleDocRef, {
      ticketsSold: raffleData.ticketsSold + numTicketsToAssign,
      availableTicketNumbers: remainingAvailableTickets,
      purchasedTicketNumbers: [...raffleData.purchasedTicketNumbers, ...assignedTicketNumbers],
      [`paymentSummary.confirmed.${confirmedPaymentId}`]: confirmedPaymentEntry,
      // Opcionalmente, limpiar de paymentSummary.pending si existiera por error previo
      // [`paymentSummary.pending.${pendingPaymentDocId}`]: deleteField() // Si usabas un mapa antes
    });

    // 4. Crear documentos en la subcolección Tickets (opcional, si la usas para búsqueda pública de tickets confirmados)
    // Esto es redundante si ViewPurchasedTickets lee de paymentSummary.confirmed, pero puede ser útil
    for (const ticketNum of assignedTicketNumbers) {
        const ticketDocRef = doc(collection(db, "Rifas", raffleId, "Tickets")); // Nuevo ID para cada ticket
        batch.set(ticketDocRef, {
            raffleId: raffleId,
            ticketNumber: ticketNum,
            buyerName: paymentData.buyerName,
            buyerId: paymentData.buyerId,
            purchaseDate: Timestamp.fromDate(new Date(paymentData.paymentDate)),
            paymentStatus: 'confirmed',
            paymentId: confirmedPaymentId, // Referencia al ID en paymentSummary.confirmed
            buyerPhoneNumber: paymentData.buyerPhoneNumber,
            buyerEmail: paymentData.buyerEmail,
            assignedAt: serverTimestamp(),
        });
    }


    // 5. Eliminar el documento de PagosPublicosPendientes
    batch.delete(pendingPaymentDocRef);

    await batch.commit();

  } catch (error) {
    console.error("Error processing pending payment:", error);
    throw error;
  }
}

// NUEVA FUNCIÓN para rechazar un pago de la subcolección PagosPublicosPendientes
export async function rejectPendingPayment(raffleId: string, pendingPaymentDocId: string, reason: string): Promise<void> {
  const pendingPaymentDocRef = doc(db, "Rifas", raffleId, "PagosPublicosPendientes", pendingPaymentDocId);
  try {
    await updateDoc(pendingPaymentDocRef, {
      statusInterno: "rechazado_desde_subcoleccion",
      motivoRechazo: reason,
      rechazadoAt: serverTimestamp()
    });
  } catch (error) {
    console.error("Error rejecting pending payment:", error);
    throw error;
  }
}


export async function updateRaffleTicketSold(raffleId: string, ticketsSoldIncrement: number): Promise<Raffle | undefined> {
  console.warn(`updateRaffleTicketSold DEPRECATED. Use processPendingPayment logic for raffleId: ${raffleId}.`);
  return Promise.resolve(undefined);
}

export async function updateMockTicketPaymentStatus(paymentId: string, newStatus: PaymentStatus): Promise<boolean> {
    // Esta función es para el mock data. Debería ser reemplazada o adaptada si paymentSummary se usa más.
    return new Promise((resolve) => {
        setTimeout(() => {
            const ticketIndex = mockTickets.findIndex(t => (t.paymentId || `payment-${t.id}`) === paymentId);
            if (ticketIndex !== -1) {
                mockTickets[ticketIndex].paymentStatus = newStatus;
                resolve(true);
            } else {
                // Aquí podrías intentar buscar en el paymentSummary de alguna rifa si el paymentId coincide
                // Pero se vuelve complejo con mock data.
                console.warn(`Mock payment ${paymentId} not found in mockTickets array for status update.`);
                resolve(false);
            }
        }, 100);
    });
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
