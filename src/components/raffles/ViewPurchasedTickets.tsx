"use client";

import type React from 'react';
import { useState, useEffect, useCallback } from 'react';
import type { Ticket } from '@/types';
import { getTicketsByRaffleId, getTicketByNumber } from '@/lib/raffles';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Search, UserCircle, AlertCircle, Ticket as TicketIcon, Eye, EyeOff, Phone, Fingerprint, Mail } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ViewPurchasedTicketsProps {
  raffleId: string;
}

/**
 * Formats a phone number into a WhatsApp link.
 * @param phone The phone number string. Can be a local or international format.
 * @returns A formatted URL for WhatsApp, or null if the number is invalid.
 */
const formatWhatsAppLink = (phone?: string): string | null => {
    if (!phone) return null;

    const trimmedPhone = phone.trim();
    // For international numbers starting with '+'
    if (trimmedPhone.startsWith('+')) {
        // Remove all non-digit characters except the leading '+'
        const internationalDigits = trimmedPhone.substring(1).replace(/\D/g, '');
        // Basic validation for some length
        return internationalDigits.length > 8 ? `https://wa.me/${internationalDigits}` : null;
    }
    
    // For local numbers (assuming Venezuela '58' by default)
    const localDigits = trimmedPhone.replace(/\D/g, '');
    // Handles cases like '04141234567' by removing the leading '0'
    const numberWithoutLocalPrefix = localDigits.startsWith('0') ? localDigits.substring(1) : localDigits;
    
    // A typical Venezuelan mobile number has 10 digits (e.g., 4141234567)
    return numberWithoutLocalPrefix.length === 10 ? `https://wa.me/58${numberWithoutLocalPrefix}` : null;
};


export default function ViewPurchasedTickets({ raffleId }: ViewPurchasedTicketsProps) {
  const [allConfirmedTickets, setAllConfirmedTickets] = useState<Ticket[]>([]);
  const [displayedTickets, setDisplayedTickets] = useState<Ticket[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState<string | null>(null); 
  
  const [isLoadingAllTickets, setIsLoadingAllTickets] = useState(true); 
  const [isSearchingSpecificTicket, setIsSearchingSpecificTicket] = useState(false); 
  const [userPrefersListVisible, setUserPrefersListVisible] = useState(false); 

  const [visibleDetails, setVisibleDetails] = useState<Set<string>>(new Set());

  const { toast } = useToast();

  const fetchAllConfirmedTicketsData = useCallback(async () => {
    if (!raffleId) return;
    setIsLoadingAllTickets(true);
    try {
      const data = await getTicketsByRaffleId(raffleId);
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
      return;
    }

    if (userPrefersListVisible) {
      setDisplayedTickets(allConfirmedTickets);
    } else {
      setDisplayedTickets([]);
    }
    setVisibleDetails(new Set());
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
      if(ticket) {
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
  
  const toggleTicketDetails = (ticketId: string) => {
    setVisibleDetails(prev => {
        const newSet = new Set(prev);
        if (newSet.has(ticketId)) {
            newSet.delete(ticketId);
        } else {
            newSet.add(ticketId);
        }
        return newSet;
    });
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
  } else if (displayedTickets.length > 0) {
    content = (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {displayedTickets.map((ticket) => {
            const isDetailsVisible = visibleDetails.has(ticket.id);
            const whatsAppLink = formatWhatsAppLink(ticket.buyerPhoneNumber);
            return (
              <Card key={ticket.id} className="flex flex-col shadow-md hover:shadow-lg transition-shadow">
                 <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-primary">
                            <TicketIcon className="h-6 w-6" />
                            Ticket: {ticket.ticketNumber}
                        </span>
                    </CardTitle>
                    <div className="pt-2">
                        <p className="text-sm text-muted-foreground">Comprador</p>
                        <p className="text-lg font-semibold text-foreground">{ticket.buyerName}</p>
                    </div>
                </CardHeader>
                <CardContent className="flex-grow space-y-3">
                   {isDetailsVisible && (
                       <div className="space-y-3 pt-2 border-t">
                            <div className="flex items-start gap-3">
                                <Fingerprint className="h-5 w-5 text-muted-foreground mt-1 flex-shrink-0" />
                                <div>
                                    <p className="text-xs text-muted-foreground">Cédula de Identidad</p>
                                    <p className="font-medium">{ticket.buyerId}</p>
                                </div>
                            </div>
                            {ticket.buyerPhoneNumber && (
                                <div className="flex items-start gap-3">
                                    <Phone className="h-5 w-5 text-muted-foreground mt-1 flex-shrink-0" />
                                    <div>
                                        <p className="text-xs text-muted-foreground">Teléfono</p>
                                        {whatsAppLink ? (
                                            <a href={whatsAppLink} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
                                                {ticket.buyerPhoneNumber} (WhatsApp)
                                            </a>
                                        ) : (
                                            <p className="font-medium">{ticket.buyerPhoneNumber}</p>
                                        )}
                                    </div>
                                </div>
                            )}
                            {ticket.buyerEmail && (
                                <div className="flex items-start gap-3">
                                    <Mail className="h-5 w-5 text-muted-foreground mt-1 flex-shrink-0" />
                                    <div>
                                        <p className="text-xs text-muted-foreground">Correo Electrónico</p>
                                        <a href={`mailto:${ticket.buyerEmail}`} className="font-medium text-primary hover:underline break-all">
                                            {ticket.buyerEmail}
                                        </a>
                                    </div>
                                </div>
                            )}
                       </div>
                   )}
                </CardContent>
                <CardFooter className="flex w-full flex-col sm:flex-row gap-2 pt-4 border-t">
                  {!isDetailsVisible && whatsAppLink ? (
                    <>
                      <Button variant="secondary" className="flex-1" onClick={() => toggleTicketDetails(ticket.id)}>
                        <Eye className="mr-2 h-4 w-4" />
                        Detalles
                      </Button>
                      <Button asChild className="flex-1 bg-green-600 hover:bg-green-700 text-white">
                        <a href={whatsAppLink} target="_blank" rel="noopener noreferrer">
                          <Phone className="mr-2 h-4 w-4" />
                          WhatsApp
                        </a>
                      </Button>
                    </>
                  ) : (
                    <Button variant="secondary" className="w-full" onClick={() => toggleTicketDetails(ticket.id)}>
                      {isDetailsVisible ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}
                      {isDetailsVisible ? 'Ocultar Detalles' : 'Mostrar Detalles'}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            )
        })}
      </div>
    );
  } else if (activeSearchQuery) {
    content = (
      <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
        <AlertCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-medium">Ticket no encontrado o no confirmado.</p>
        <p className="text-muted-foreground">El número de ticket "{activeSearchQuery}" no existe o su pago no ha sido confirmado.</p>
      </div>
    );
  } else if (userPrefersListVisible) {
     content = (
      <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
        <TicketIcon className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-medium">No hay tickets con pago confirmado para esta rifa aún.</p>
        <p className="text-muted-foreground">Los tickets confirmados aparecerán aquí.</p>
      </div>
    );
  } else {
    content = (
      <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
        <Search className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-medium">Busque un ticket para empezar.</p>
        <p className="text-muted-foreground">Utilice el campo de búsqueda para encontrar un ticket por su número.</p>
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
          {allConfirmedTickets.length > 0 && (
            <Button onClick={handleToggleOrShowAllButton} variant="secondary" disabled={isLoadingAllTickets}>
                <MainButtonIcon className="mr-2 h-4 w-4" />
                {mainButtonText}
            </Button>
          )}
        </div>
        {content}
      </CardContent>
    </Card>
  );
}
