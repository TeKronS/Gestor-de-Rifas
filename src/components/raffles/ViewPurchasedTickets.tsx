"use client";

import type React from 'react';
import { useState, useEffect, useCallback } from 'react';
import type { Ticket } from '@/types';
import { getTicketsByRaffleId, getTicketByNumber } from '@/lib/raffles';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, UserCircle, AlertCircle, Ticket as TicketIcon, Tag, Eye, EyeOff } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ViewPurchasedTicketsProps {
  raffleId: string;
}

export default function ViewPurchasedTickets({ raffleId }: ViewPurchasedTicketsProps) {
  const [allTickets, setAllTickets] = useState<Ticket[]>([]); // Stores all tickets for the raffle
  const [displayedTickets, setDisplayedTickets] = useState<Ticket[]>([]); // Tickets to show in the table
  const [searchTerm, setSearchTerm] = useState('');
  // Tracks if the current display is a result of a specific search, and what number was searched.
  const [activeSearchQuery, setActiveSearchQuery] = useState<string | null>(null); 
  
  const [isLoadingAllTickets, setIsLoadingAllTickets] = useState(true); // For initial load of all tickets
  const [isSearchingSpecificTicket, setIsSearchingSpecificTicket] = useState(false); // For specific ticket search action
  // User's general preference for list visibility, respected when not overridden by a search.
  const [userPrefersListVisible, setUserPrefersListVisible] = useState(false); 

  const { toast } = useToast();

  const fetchAllTicketsData = useCallback(async () => {
    if (!raffleId) return;
    setIsLoadingAllTickets(true);
    try {
      const data = await getTicketsByRaffleId(raffleId);
      const sortedData = data.sort((a,b) => a.ticketNumber.localeCompare(b.ticketNumber, undefined, { numeric: true }));
      setAllTickets(sortedData);
    } catch (error) {
      console.error("Error fetching all tickets:", error);
      toast({ title: "Error", description: "No se pudieron cargar los tickets.", variant: "destructive" });
      setAllTickets([]); // Ensure it's an empty array on error
    } finally {
      setIsLoadingAllTickets(false);
    }
  }, [raffleId, toast]);

  useEffect(() => {
    fetchAllTicketsData();
  }, [fetchAllTicketsData]);

  // Effect to update displayedTickets based on allTickets, userPrefersListVisible, and activeSearchQuery
  useEffect(() => {
    if (isLoadingAllTickets) return; // Don't do anything while master list is loading

    if (activeSearchQuery) {
      // If a search is active, displayedTickets is managed by handleSearch
      return;
    }

    if (userPrefersListVisible) {
      setDisplayedTickets(allTickets);
    } else {
      setDisplayedTickets([]);
    }
  }, [allTickets, userPrefersListVisible, activeSearchQuery, isLoadingAllTickets]);


  const handleSearch = async () => {
    const trimmedSearchTerm = searchTerm.trim();
    if (!trimmedSearchTerm) {
      setActiveSearchQuery(null); // Clear active search
      // Revert to user preference for list visibility, which useEffect above will handle
      if (userPrefersListVisible) {
        setDisplayedTickets(allTickets);
      } else {
        setDisplayedTickets([]);
      }
      return;
    }

    setIsSearchingSpecificTicket(true);
    setActiveSearchQuery(trimmedSearchTerm); // Set that a search is active
    setDisplayedTickets([]); // Clear previous display while searching
    try {
      const ticket = await getTicketByNumber(raffleId, trimmedSearchTerm);
      if(ticket) {
        setDisplayedTickets([ticket]);
      } else {
        toast({ title: "No Encontrado", description: `El ticket número ${trimmedSearchTerm} no fue encontrado.`, variant: "default" });
        setDisplayedTickets([]); // Ensure display is empty for "not found"
      }
    } catch (error) {
      console.error("Error searching ticket:", error);
      toast({ title: "Error de Búsqueda", description: "Ocurrió un error al buscar el ticket.", variant: "destructive" });
      setDisplayedTickets([]); // Ensure display is empty on error
    } finally {
      setIsSearchingSpecificTicket(false);
    }
  };

  const handleToggleOrShowAllButton = () => {
    if (activeSearchQuery) { // If a search result is displayed (or was attempted)
      // Action: Clear search and show all tickets
      setSearchTerm('');
      setActiveSearchQuery(null);
      setUserPrefersListVisible(true); // User wants to see the list now
      // displayedTickets will be updated by the useEffect reacting to activeSearchQuery and userPrefersListVisible
    } else { // Toggle visibility of the full list
      setUserPrefersListVisible(prev => !prev);
      // displayedTickets will be updated by the useEffect
    }
  };

  let mainButtonText: string;
  let MainButtonIcon: React.ElementType;

  if (activeSearchQuery) {
    mainButtonText = "Ver Todos los Tickets";
    MainButtonIcon = Eye;
  } else {
    if (userPrefersListVisible) {
      mainButtonText = "Ocultar Lista Completa";
      MainButtonIcon = EyeOff;
    } else {
      mainButtonText = "Mostrar Lista Completa";
      MainButtonIcon = Eye;
    }
  }

  // Content Rendering Logic
  let content;
  if (isLoadingAllTickets && !activeSearchQuery) { 
    content = (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto"></div>
        <p className="mt-4 text-muted-foreground">Cargando tickets...</p>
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
        <p className="text-lg font-medium">Ticket no encontrado.</p>
        <p className="text-muted-foreground">El número de ticket "{activeSearchQuery}" no existe o no ha sido vendido.</p>
      </div>
    );
  } else if (!userPrefersListVisible && !activeSearchQuery && displayedTickets.length === 0) { 
    content = (
      <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
        <EyeOff className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-medium">La lista de tickets está oculta.</p>
        <p className="text-muted-foreground">Presione "{mainButtonText}" para ver los tickets.</p>
      </div>
    );
  } else if (displayedTickets.length === 0) { 
     content = (
      <div className="text-center py-12 border-2 border-dashed border-border rounded-lg">
        <TicketIcon className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-medium">No hay tickets comprados para esta rifa aún.</p>
        <p className="text-muted-foreground">Los tickets aparecerán aquí una vez que se registren ventas.</p>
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
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayedTickets.map((ticket) => (
              <TableRow key={ticket.id}>
                <TableCell className="font-medium">{ticket.ticketNumber}</TableCell>
                <TableCell>{ticket.buyerName}</TableCell>
                <TableCell>{ticket.buyerId}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl text-primary">Tickets Comprados</CardTitle>
        <CardDescription>Busque un ticket específico o gestione la visibilidad de la lista completa.</CardDescription>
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
              disabled={isLoadingAllTickets || isSearchingSpecificTicket}
            />
          </div>
          <Button onClick={handleSearch} disabled={isSearchingSpecificTicket || isLoadingAllTickets || !searchTerm.trim()} className="bg-accent hover:bg-accent/90 text-accent-foreground">
            <Search className="mr-2 h-4 w-4" />
            {isSearchingSpecificTicket ? "Buscando..." : "Buscar Ticket"}
          </Button>
        </div>
        
        <Button onClick={handleToggleOrShowAllButton} variant="outline" disabled={isLoadingAllTickets || isSearchingSpecificTicket}>
          <MainButtonIcon className="mr-2 h-4 w-4" />
          {mainButtonText}
        </Button>

        {content}
      </CardContent>
    </Card>
  );
}
