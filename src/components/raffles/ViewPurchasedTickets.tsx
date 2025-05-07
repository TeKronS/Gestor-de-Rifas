"use client";

import type React from 'react';
import { useState, useEffect, useCallback } from 'react';
import type { Ticket } from '@/types';
import { getTicketsByRaffleId, getTicketByNumber } from '@/lib/raffles'; // Using mock raffle service
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Search, UserCircle, CalendarCheck, Tag, AlertCircle, Ticket as TicketIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ViewPurchasedTicketsProps {
  raffleId: string;
}

const paymentStatusDisplay: Record<Ticket['paymentStatus'], { label: string, colorClass: string }> = {
  pending: { label: "Pendiente", colorClass: "bg-yellow-500 text-yellow-foreground" },
  confirmed: { label: "Confirmado", colorClass: "bg-green-500 text-green-foreground" },
  late: { label: "Tardío", colorClass: "bg-orange-500 text-orange-foreground" },
  invalid_date: { label: "Fecha Inválida", colorClass: "bg-red-500 text-red-foreground" },
  invalid_amount: { label: "Monto Inválido", colorClass: "bg-red-600 text-red-foreground" },
  null_reference: { label: "Ref. Nula", colorClass: "bg-purple-500 text-purple-foreground" },
};


export default function ViewPurchasedTickets({ raffleId }: ViewPurchasedTicketsProps) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchedTicket, setSearchedTicket] = useState<Ticket | null | undefined>(undefined); // undefined for initial, null for not found
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const { toast } = useToast();

  const fetchAllTickets = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getTicketsByRaffleId(raffleId);
      setTickets(data.sort((a,b) => a.ticketNumber.localeCompare(b.ticketNumber, undefined, { numeric: true }))); // Sort tickets
    } catch (error) {
      console.error("Error fetching tickets:", error);
      toast({ title: "Error", description: "No se pudieron cargar los tickets.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [raffleId, toast]);

  useEffect(() => {
    fetchAllTickets();
  }, [fetchAllTickets]);

  const handleSearch = async () => {
    if (!searchTerm.trim()) {
      setSearchedTicket(undefined); // Reset search if term is empty
      fetchAllTickets(); // Show all tickets
      return;
    }
    setIsSearching(true);
    try {
      const ticket = await getTicketByNumber(raffleId, searchTerm.trim());
      setSearchedTicket(ticket);
      if(ticket) {
        setTickets([ticket]); // Show only searched ticket if found
      } else {
        toast({ title: "No Encontrado", description: `El ticket número ${searchTerm} no fue encontrado para esta rifa.`, variant: "default" });
        setTickets([]); // Clear table if not found
      }
    } catch (error) {
      console.error("Error searching ticket:", error);
      toast({ title: "Error de Búsqueda", description: "Ocurrió un error al buscar el ticket.", variant: "destructive" });
      setSearchedTicket(null);
      setTickets([]);
    } finally {
      setIsSearching(false);
    }
  };
  
  const displayTickets = searchTerm && searchedTicket !== undefined ? (searchedTicket ? [searchedTicket] : []) : tickets;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl text-primary">Tickets Comprados</CardTitle>
        <CardDescription>Busque un ticket específico o vea la lista de todos los tickets vendidos.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-grow">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Número del Ticket (Ej: 001, 1234)"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
              onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
            />
          </div>
          <Button onClick={handleSearch} disabled={isSearching || !searchTerm.trim()} className="bg-accent hover:bg-accent/90 text-accent-foreground">
            {isSearching ? "Buscando..." : "Buscar Ticket"}
          </Button>
           {searchTerm && (
            <Button onClick={() => { setSearchTerm(''); setSearchedTicket(undefined); fetchAllTickets(); }} variant="outline">
              Mostrar Todos
            </Button>
          )}
        </div>

        {isLoading ? (
           <div className="text-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div>
            <p className="mt-4 text-muted-foreground">Cargando tickets...</p>
          </div>
        ) : displayTickets.length === 0 && !searchedTicket ? (
          <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
            <TicketIcon className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium">No hay tickets comprados para esta rifa aún.</p>
            <p className="text-muted-foreground">Los tickets aparecerán aquí una vez que se registren ventas.</p>
          </div>
        ) : displayTickets.length === 0 && searchedTicket === null ? (
           <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
            <AlertCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium">Ticket no encontrado.</p>
            <p className="text-muted-foreground">El número de ticket "{searchTerm}" no existe o no ha sido vendido.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><Tag className="h-4 w-4 inline mr-1"/>Ticket Nº</TableHead>
                  <TableHead><UserCircle className="h-4 w-4 inline mr-1"/>Comprador</TableHead>
                  <TableHead>Cédula</TableHead>
                  <TableHead><CalendarCheck className="h-4 w-4 inline mr-1"/>Fecha Compra</TableHead>
                  <TableHead>Estado Pago</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayTickets.map((ticket) => (
                  <TableRow key={ticket.id}>
                    <TableCell className="font-medium">{ticket.ticketNumber}</TableCell>
                    <TableCell>{ticket.buyerName}</TableCell>
                    <TableCell>{ticket.buyerId}</TableCell>
                    <TableCell>{format(new Date(ticket.purchaseDate), "dd/MM/yyyy p", { locale: es })}</TableCell>
                    <TableCell>
                       <Badge className={`${paymentStatusDisplay[ticket.paymentStatus].colorClass} whitespace-nowrap`}>
                         {paymentStatusDisplay[ticket.paymentStatus].label}
                       </Badge>
                    </TableCell>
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
