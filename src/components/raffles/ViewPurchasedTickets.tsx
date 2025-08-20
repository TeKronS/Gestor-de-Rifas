
"use client";

import type React from 'react';
import { useState, useEffect, useCallback } from 'react';
import type { Ticket } from '@/types';
import { getTicketsByRaffleId, getTicketByNumber } from '@/lib/raffles';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, UserCircle, AlertCircle, Ticket as TicketIcon, Tag, Eye, EyeOff, Phone } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ViewPurchasedTicketsProps {
  raffleId: string;
}

export default function ViewPurchasedTickets({ raffleId }: ViewPurchasedTicketsProps) {
  const [allConfirmedTickets, setAllConfirmedTickets] = useState<Ticket[]>([]); // Stores all CONFIRMED tickets for the raffle
  const [displayedTickets, setDisplayedTickets] = useState<Ticket[]>([]); // Tickets to show in the table
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState<string | null>(null); 
  
  const [isLoadingAllTickets, setIsLoadingAllTickets] = useState(true); 
  const [isSearchingSpecificTicket, setIsSearchingSpecificTicket] = useState(false); 
  const [userPrefersListVisible, setUserPrefersListVisible] = useState(false); 

  const { toast } = useToast();

  const fetchAllConfirmedTicketsData = useCallback(async () => {
    if (!raffleId) return;
    setIsLoadingAllTickets(true);
    try {
      const data = await getTicketsByRaffleId(raffleId);
      // Now data is already a flat list of individual tickets
      const sortedData = data.sort((a,b) => a.ticketNumber.localeCompare(b.ticketNumber, undefined, { numeric: true }));
      setAllConfirmedTickets(sortedData);
    } catch (error) {
      console.error("Error fetching confirmed tickets:", error);
      toast({ title: "Error", description: "No se pudieron cargar los tickets confirmados.", variant: "destructive" });
      setAllConfirmedTickets([]); 
    } finally {
      setIsLoadingAllTickets(false);
    }
  }, [raffleId, toast]);

  useEffect(() => {
    fetchAllConfirmedTicketsData();
  }, [fetchAllConfirmedTicketsData]);

  useEffect(() => {
    if (isLoadingAllTickets) return; 

    if (activeSearchQuery) {
      // If a search is active, don't change the displayed tickets
      return;
    }

    if (userPrefersListVisible) {
      setDisplayedTickets(allConfirmedTickets);
    } else {
      setDisplayedTickets([]);
    }
  }, [allConfirmedTickets, userPrefersListVisible, activeSearchQuery, isLoadingAllTickets]);


  const handleSearch = async () => {
    const trimmedSearchTerm = searchTerm.trim();
    if (!trimmedSearchTerm) {
      setActiveSearchQuery(null); 
      if (userPrefersListVisible) {
        setDisplayedTickets(allConfirmedTickets);
      } else {
        setDisplayedTickets([]);
      }
      return;
    }

    setIsSearchingSpecificTicket(true);
    setActiveSearchQuery(trimmedSearchTerm); 
    setDisplayedTickets([]); 
    try {
      const ticket = await getTicketByNumber(raffleId, trimmedSearchTerm);
      if(ticket) { // The function now only returns confirmed tickets
        setDisplayedTickets([ticket]);
      } else {
        const message = `El ticket número ${trimmedSearchTerm} no fue encontrado o no está confirmado.`;
        toast({ title: "No Encontrado o No Confirmado", description: message, variant: "default" });
        setDisplayedTickets([]); 
      }
    } catch (error) {
      console.error("Error searching ticket:", error);
      toast({ title: "Error de Búsqueda", description: "Ocurrió un error al buscar el ticket.", variant: "destructive" });
      setDisplayedTickets([]); 
    } finally {
      setIsSearchingSpecificTicket(false);
    }
  };

  const handleToggleOrShowAllButton = () => {
    if (activeSearchQuery) { 
      setSearchTerm('');
      setActiveSearchQuery(null);
      setUserPrefersListVisible(true); 
    } else { 
      setUserPrefersListVisible(prev => !prev);
    }
  };

  let mainButtonText: string;
  let MainButtonIcon: React.ElementType;

  if (activeSearchQuery) {
    mainButtonText = "Ver Todos los Tickets Confirmados";
    MainButtonIcon = Eye;
  } else {
    if (userPrefersListVisible) {
      mainButtonText = "Ocultar Lista de Confirmados";
      MainButtonIcon = EyeOff;
    } else {
      mainButtonText = "Mostrar Lista de Confirmados";
      MainButtonIcon = Eye;
    }
  }

  const formatWhatsAppLink = (phone?: string): string | null => {
    if (!phone) return null;
    const cleanedPhone = phone.replace(/\D/g, ''); // Remove all non-digit characters
    const phoneWithoutLeadingZero = cleanedPhone.startsWith('0') ? cleanedPhone.substring(1) : cleanedPhone;
    if (phoneWithoutLeadingZero.length < 10) return null; // Basic validation for Venezuelan numbers (e.g., 4141234567)
    return `https://wa.me/58${phoneWithoutLeadingZero}`;
  };

  let content;
  if (isLoadingAllTickets && !activeSearchQuery) { 
    content = (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div>
        <p className="mt-4 text-muted-foreground">Cargando tickets confirmados...</p>
      </div>
    );
  } else if (isSearchingSpecificTicket) { 
     content = (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div>
        <p className="mt-4 text-muted-foreground">Buscando ticket...</p>
      </div>
    );
  } else if (activeSearchQuery && displayedTickets.length === 0 && !isSearchingSpecificTicket) { 
    content = (
      <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
        <AlertCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-medium">Ticket no encontrado o no confirmado.</p>
        <p className="text-muted-foreground">El número de ticket "{activeSearchQuery}" no existe o su pago no ha sido confirmado.</p>
      </div>
    );
  } else if (!userPrefersListVisible && !activeSearchQuery && displayedTickets.length === 0 && allConfirmedTickets.length > 0) { 
    content = (
      <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
        <EyeOff className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-medium">La lista de tickets confirmados está oculta.</p>
        <p className="text-muted-foreground">Presione "{mainButtonText}" para ver los tickets.</p>
      </div>
    );
  } else if (allConfirmedTickets.length === 0) { 
     content = (
      <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
        <TicketIcon className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-medium">No hay tickets con pago confirmado para esta rifa aún.</p>
        <p className="text-muted-foreground">Los tickets confirmados aparecerán aquí.</p>
      </div>
    );
  } else { 
    content = (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead><Tag className="h-4 w-4 inline mr-1"/>Ticket Nº</TableHead>
              <TableHead><UserCircle className="h-4 w-4 inline mr-1"/>Comprador</TableHead>
              <TableHead>Cédula</TableHead>
              <TableHead><Phone className="h-4 w-4 inline mr-1"/>Teléfono</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayedTickets.map((ticket) => {
              const whatsappLink = formatWhatsAppLink(ticket.buyerPhoneNumber);
              return (
                <TableRow key={ticket.id}>
                  <TableCell className="font-medium">{ticket.ticketNumber}</TableCell>
                  <TableCell>
                    {whatsappLink ? (
                      <a 
                        href={whatsappLink} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-primary hover:underline hover:text-accent font-medium"
                        title={`Enviar WhatsApp a ${ticket.buyerName}`}
                      >
                        {ticket.buyerName}
                      </a>
                    ) : (
                      ticket.buyerName
                    )}
                  </TableCell>
                  <TableCell>{ticket.buyerId}</TableCell>
                  <TableCell>{ticket.buyerPhoneNumber || 'N/A'}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl text-primary">Tickets Comprados (Confirmados)</CardTitle>
        <CardDescription>Busque un ticket específico con pago confirmado o gestione la visibilidad de la lista.</CardDescription>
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
              onKeyUp={(e) => { if (e.key === 'Enter') handleSearch(); }}
            />
          </div>
          <Button onClick={handleSearch} disabled={isSearchingSpecificTicket}>
            <Search className="mr-2 h-4 w-4" />
            {isSearchingSpecificTicket ? "Buscando..." : "Buscar"}
          </Button>
          <Button onClick={handleToggleOrShowAllButton} variant="secondary" disabled={isLoadingAllTickets}>
            <MainButtonIcon className="mr-2 h-4 w-4" />
            {mainButtonText}
          </Button>
        </div>
        {content}
      </CardContent>
    </Card>
  );
}
