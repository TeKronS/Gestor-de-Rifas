
import type { Raffle, Prize, Ticket, RaffleFormData, Winner, WinnerFormData } from '@/types';
import type { Payment, PaymentStatus } from '@/services/payment';

let mockRaffles: Raffle[] = [
  {
    id: 'raffle1',
    title: 'Gran Rifa de Verano',
    ticketQuantity: 999,
    price: 10,
    minTicketsPerPurchase: 1,
    closeDate: new Date(new Date().setDate(new Date().getDate() + 30)), // 30 days from now
    prizes: [
      { id: 'prize1-1', raffleId: 'raffle1', name: 'Smart TV 55"', brand: 'Samsung', model: 'QLED Q80C', serial: 'SN123456789' },
      { id: 'prize1-2', raffleId: 'raffle1', name: 'Bicicleta de Montaña', brand: 'Trek', model: 'Marlin 5' },
      { id: 'prize1-3', raffleId: 'raffle1', name: '$100 en Efectivo' },
    ],
    createdAt: new Date(new Date().setDate(new Date().getDate() - 5)), // 5 days ago
    ticketsSold: 350,
  },
  {
    id: 'raffle2',
    title: 'Rifa Especial de Aniversario',
    ticketQuantity: 9999,
    price: 5,
    minTicketsPerPurchase: 2,
    prizes: [
      { id: 'prize2-1', raffleId: 'raffle2', name: 'Laptop Gamer', brand: 'ASUS', model: 'ROG Strix G16', serial: 'SN987654321' },
      { id: 'prize2-2', raffleId: 'raffle2', name: 'Consola de Videojuegos', brand: 'Sony', model: 'PlayStation 5' },
    ],
    createdAt: new Date(new Date().setDate(new Date().getDate() - 2)), // 2 days ago
    ticketsSold: 1200,
  },
];

let mockTickets: Ticket[] = [
    { id: 'ticket1', raffleId: 'raffle1', ticketNumber: '001', buyerName: 'Ana Pérez', buyerId: 'V-12345678', purchaseDate: new Date(), paymentStatus: 'confirmed', paymentId: 'pay-ticket1', buyerPhoneNumber: '0412-1112233', buyerEmail: 'ana.perez@example.com' },
    { id: 'ticket2', raffleId: 'raffle1', ticketNumber: '002', buyerName: 'Luis Gómez', buyerId: 'V-87654321', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 1)), paymentStatus: 'pending', paymentId: 'pay-ticket2', buyerPhoneNumber: '0416-4445566', buyerEmail: 'luis.gomez@example.com' },
    { id: 'ticket3', raffleId: 'raffle2', ticketNumber: '0001', buyerName: 'Carlos Rodríguez', buyerId: 'E-10101010', purchaseDate: new Date(), paymentStatus: 'confirmed', paymentId: 'pay-ticket3', buyerPhoneNumber: '0424-7778899', buyerEmail: 'carlos.rodriguez@example.com' },
    { id: 'ticket-pending1', raffleId: 'raffle1', ticketNumber: '003', buyerName: 'Maria Fernanda Lopez', buyerId: 'V-23456789', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 2)), paymentStatus: 'pending', paymentId: 'pay-pending1', buyerPhoneNumber: '0414-1231231', buyerEmail: 'maria.lopez@example.com' },
    { id: 'ticket-pending2', raffleId: 'raffle1', ticketNumber: '004', buyerName: 'Pedro Jimenez Silva', buyerId: 'V-34567890', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 0)), paymentStatus: 'pending', paymentId: 'pay-pending2', buyerPhoneNumber: '0426-4564564', buyerEmail: 'pedro.jimenez@example.com' },
    { id: 'ticket-pending3', raffleId: 'raffle2', ticketNumber: '0002', buyerName: 'Laura Antonelli Rossi', buyerId: 'V-45678901', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 1)), paymentStatus: 'pending', paymentId: 'pay-pending3', buyerPhoneNumber: '0412-7897897', buyerEmail: 'laura.antonelli@example.com' },
    // Rejected payments for raffle1
    { id: 'ticket-rejected1', raffleId: 'raffle1', ticketNumber: '101', buyerName: 'Rechazado Uno', buyerId: 'V-11111111', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 3)), paymentStatus: 'rejected', paymentId: 'pay-rejected1', buyerPhoneNumber: '0412-1234567', buyerEmail: 'rechazado1@example.com' },
    { id: 'ticket-late1-raffle1', raffleId: 'raffle1', ticketNumber: '102', buyerName: 'Tardío Rifa Uno', buyerId: 'V-22222222', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 4)), paymentStatus: 'late', paymentId: 'pay-late1-raffle1', buyerPhoneNumber: '0416-2345678', buyerEmail: 'tardio.raffle1@example.com' },
    { id: 'ticket-invalidamount1-raffle1', raffleId: 'raffle1', ticketNumber: '103', buyerName: 'Monto Inválido Rifa Uno', buyerId: 'V-33333333', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 5)), paymentStatus: 'invalid_amount', paymentId: 'pay-invalidamount1-raffle1', buyerPhoneNumber: '0424-3456789', buyerEmail: 'monto.invalido.raffle1@example.com' },
    
    // Rejected payments for raffle2
    { id: 'ticket-invaliddate1-raffle2', raffleId: 'raffle2', ticketNumber: '2001', buyerName: 'Fecha Inválida Rifa Dos', buyerId: 'E-44444444', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 2)), paymentStatus: 'invalid_date', paymentId: 'pay-invaliddate1-raffle2', buyerPhoneNumber: '0412-5678901', buyerEmail: 'fecha.invalida.raffle2@example.com' },
    { id: 'ticket-nullref1-raffle2', raffleId: 'raffle2', ticketNumber: '2002', buyerName: 'Referencia Nula Rifa Dos', buyerId: 'E-55555555', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 1)), paymentStatus: 'null_reference', paymentId: 'pay-nullref1-raffle2', buyerPhoneNumber: '0416-6789012', buyerEmail: 'referencia.nula.raffle2@example.com' },
    { id: 'ticket-late2-raffle2', raffleId: 'raffle2', ticketNumber: '2003', buyerName: 'Compra Tardía Rifa Dos', buyerId: 'E-66666666', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 3)), paymentStatus: 'late', paymentId: 'pay-late2-raffle2', buyerPhoneNumber: '0426-7890123', buyerEmail: 'tardio.raffle2@example.com' },
    { id: 'ticket-invalidamount2-raffle2', raffleId: 'raffle2', ticketNumber: '2004', buyerName: 'Monto Inválido Rifa Dos', buyerId: 'E-77777777', purchaseDate: new Date(new Date().setDate(new Date().getDate() - 4)), paymentStatus: 'invalid_amount', paymentId: 'pay-invalidamount2-raffle2', buyerPhoneNumber: '0414-8901234', buyerEmail: 'monto.invalido.raffle2@example.com' },
];

let mockWinners: Winner[] = [
    {
        id: 'winner-mock-1',
        raffleId: 'raffle1',
        raffleTitle: 'Gran Rifa de Verano',
        prizeId: 'prize1-1',
        prizeName: 'Smart TV 55"',
        winningTicketNumber: '007',
        awardDate: new Date(new Date().setDate(new Date().getDate() - 1)), // Yesterday
        winnerImage: 'https://placehold.co/300x200.png', // data-ai-hint="person celebration"
        createdAt: new Date(new Date().setDate(new Date().getDate() - 1)),
    },
    {
        id: 'winner-mock-2',
        raffleId: 'raffle2',
        raffleTitle: 'Rifa Especial de Aniversario',
        prizeId: 'prize2-1',
        prizeName: 'Laptop Gamer',
        winningTicketNumber: '1234',
        awardDate: new Date(new Date().setDate(new Date().getDate() - 2)), // Two days ago
        winnerImage: 'https://placehold.co/300x200.png', // data-ai-hint="person award"
        createdAt: new Date(new Date().setDate(new Date().getDate() - 2)),
    }
];


export async function createRaffle(formData: RaffleFormData): Promise<Raffle> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const newRaffleId = `raffle${Date.now()}`;
      const newPrizes: Prize[] = formData.prizes.map((p, index) => ({
        ...p,
        id: `prize${newRaffleId}-${index}`,
        raffleId: newRaffleId,
      }));
      const newRaffle: Raffle = {
        ...formData,
        id: newRaffleId,
        prizes: newPrizes,
        createdAt: new Date(),
        ticketsSold: 0,
        minTicketsPerPurchase: formData.minTicketsPerPurchase || 1, 
      };
      mockRaffles = [newRaffle, ...mockRaffles];
      resolve(newRaffle);
    }, 500);
  });
}

export async function getRaffles(): Promise<Raffle[]> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve([...mockRaffles].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()));
    }, 300);
  });
}

export async function getRaffleById(id: string): Promise<Raffle | undefined> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(mockRaffles.find(r => r.id === id));
    }, 300);
  });
}

export async function getTicketsByRaffleId(raffleId: string): Promise<Ticket[]> {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve(mockTickets.filter(t => t.raffleId === raffleId));
      }, 300);
    });
}

export async function getTicketByNumber(raffleId: string, ticketNumber: string): Promise<Ticket | undefined> {
    return new Promise((resolve) => {
        setTimeout(() => {
            resolve(mockTickets.find(t => t.raffleId === raffleId && t.ticketNumber === ticketNumber));
        }, 200);
    });
}

export async function getPaymentsForRaffle(raffleId: string, status?: PaymentStatus): Promise<Payment[]> {
  const raffle = mockRaffles.find(r => r.id === raffleId);
  
  let payments: Payment[] = mockTickets
    .filter(t => t.raffleId === raffleId)
    .map(t => {
      const ticketQuantityForPayment = t.paymentStatus === 'pending'
                                      ? (mockRaffles.find(r => r.id === t.raffleId)?.minTicketsPerPurchase || 1) 
                                      : (raffle?.minTicketsPerPurchase || 1); 
      
      return {
        paymentId: t.paymentId || `payment-${t.id}`,
        ticketNumber: t.ticketNumber, 
        ticketQuantity: ticketQuantityForPayment,
        amount: (raffle?.price || 0) * ticketQuantityForPayment,
        paymentDate: t.purchaseDate,
        status: t.paymentStatus,
        referenceNumber: `REF-${t.ticketNumber}-${t.buyerId.slice(-4)}`,
        buyerName: t.buyerName,
        buyerId: t.buyerId,
        buyerPhoneNumber: t.buyerPhoneNumber,
        buyerEmail: t.buyerEmail,
      };
    });

  if (status) {
    payments = payments.filter(p => p.status === status);
  }
  return payments;
}

export async function updateRaffleTicketSold(raffleId: string, ticketsSoldIncrement: number): Promise<Raffle | undefined> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const raffleIndex = mockRaffles.findIndex(r => r.id === raffleId);
      if (raffleIndex !== -1) {
        mockRaffles[raffleIndex].ticketsSold += ticketsSoldIncrement;
        if (mockRaffles[raffleIndex].ticketsSold > mockRaffles[raffleIndex].ticketQuantity) {
           mockRaffles[raffleIndex].ticketsSold = mockRaffles[raffleIndex].ticketQuantity; 
        }
        resolve(mockRaffles[raffleIndex]);
      } else {
        resolve(undefined);
      }
    }, 100);
  });
}

export async function updateMockTicketPaymentStatus(paymentId: string, newStatus: PaymentStatus): Promise<boolean> {
    return new Promise((resolve) => {
        setTimeout(() => {
            const ticketIndex = mockTickets.findIndex(t => (t.paymentId || `payment-${t.id}`) === paymentId);
            if (ticketIndex !== -1) {
                mockTickets[ticketIndex].paymentStatus = newStatus;
                resolve(true);
            } else {
                resolve(false);
            }
        }, 100);
    });
}

// Winner Management Functions
export async function createWinner(formData: WinnerFormData, allRaffles: Raffle[]): Promise<Winner> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const raffle = allRaffles.find(r => r.id === formData.raffleId);
      if (!raffle) {
        reject(new Error("Raffle not found"));
        return;
      }
      const prize = raffle.prizes.find(p => p.id === formData.prizeId);
      if (!prize) {
        reject(new Error("Prize not found"));
        return;
      }

      const newWinner: Winner = {
        ...formData,
        id: `winner-${Date.now()}`,
        raffleTitle: raffle.title,
        prizeName: prize.name,
        createdAt: new Date(),
      };
      mockWinners = [newWinner, ...mockWinners];
      resolve(newWinner);
    }, 500);
  });
}

export async function getWinners(): Promise<Winner[]> {
  return new Promise((resolve) => {
    setTimeout(() => {
      // Sort by createdAt, newest first
      resolve([...mockWinners].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()));
    }, 300);
  });
}

export async function getWinnerById(id: string): Promise<Winner | undefined> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(mockWinners.find(w => w.id === id));
    }, 300);
  });
}

export async function updateWinner(id: string, formData: WinnerFormData, allRaffles: Raffle[]): Promise<Winner | undefined> {
    return new Promise((resolve, reject) => {
        setTimeout(() => {
            const winnerIndex = mockWinners.findIndex(w => w.id === id);
            if (winnerIndex === -1) {
                resolve(undefined); // Or reject(new Error("Winner not found"));
                return;
            }

            const raffle = allRaffles.find(r => r.id === formData.raffleId);
            if (!raffle) {
                reject(new Error("Raffle not found for update"));
                return;
            }
            const prize = raffle.prizes.find(p => p.id === formData.prizeId);
            if (!prize) {
                reject(new Error("Prize not found for update"));
                return;
            }

            const updatedWinner: Winner = {
                ...mockWinners[winnerIndex],
                ...formData,
                raffleTitle: raffle.title,
                prizeName: prize.name,
            };
            mockWinners[winnerIndex] = updatedWinner;
            resolve(updatedWinner);
        }, 500);
    });
}
