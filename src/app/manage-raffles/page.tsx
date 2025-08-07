
"use client";

import { useState, useEffect } from 'react';
import type { Raffle } from '@/types';
import { getRaffles } from '@/lib/raffles';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Eye, Ticket, CalendarDays, DollarSign, ArrowLeft, ListFilter, Search, AlertTriangle } from 'lucide-react';
import { format, endOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function ManageRafflesPage() {
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [filteredRaffles, setFilteredRaffles] = useState<Raffle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'closed'>('all');

  useEffect(() => {
    async function loadRaffles() {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getRaffles();
        setRaffles(data);
        setFilteredRaffles(data);
      } catch (err) {
        console.error("Error fetching raffles:", err);
        setError("No se pudieron cargar las rifas. Por favor, intente más tarde.");
      } finally {
        setIsLoading(false);
      }
    }
    loadRaffles();
  }, []);

  useEffect(() => {
    let currentRaffles = [...raffles];

    if (filterStatus === 'active') {
      currentRaffles = currentRaffles.filter(r => !r.closeDate || endOfDay(new Date(r.closeDate)) >= new Date());
    } else if (filterStatus === 'closed') {
      currentRaffles = currentRaffles.filter(r => r.closeDate && endOfDay(new Date(r.closeDate)) < new Date());
    }
    
    if (searchTerm) {
      currentRaffles = currentRaffles.filter(r => 
        r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.id.toLowerCase().includes(searchTerm.toLowerCase()) 
      );
    }

    setFilteredRaffles(currentRaffles);
  }, [searchTerm, filterStatus, raffles]);


  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="space-y-6">
          <div className="flex justify-between items-center">
             <h1 className="text-3xl font-bold text-primary">Gestionar Rifas</h1>
             <Button variant="outline" asChild>
                <Link href="/">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Volver al Inicio
                </Link>
              </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(3)].map((_, i) => (
              <Card key={i} className="shadow-lg">
                <CardHeader>
                  <div className="h-6 bg-muted rounded w-3/4 animate-pulse mb-2"></div>
                  <div className="h-4 bg-muted rounded w-1/2 animate-pulse"></div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="h-4 bg-muted rounded w-full animate-pulse"></div>
                  <div className="h-8 bg-muted rounded w-full animate-pulse"></div>
                  <div className="h-4 bg-muted rounded w-1/3 animate-pulse"></div>
                  <div className="h-4 bg-muted rounded w-1/2 animate-pulse"></div>
                </CardContent>
                <CardFooter>
                  <div className="h-10 bg-muted rounded w-full animate-pulse"></div>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
          <h1 className="text-3xl font-bold text-primary">Gestionar Rifas</h1>
          <Button variant="outline" asChild>
            <Link href="/">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver al Inicio
            </Link>
          </Button>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Card className="p-4 md:p-6 shadow-md">
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="relative flex-grow">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input 
                placeholder="Buscar rifas por título o ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex items-center gap-2">
              <ListFilter className="h-5 w-5 text-muted-foreground"/>
              <Select value={filterStatus} onValueChange={(value: 'all' | 'active' | 'closed') => setFilterStatus(value)}>
                <SelectTrigger className="w-full md:w-[180px]">
                  <SelectValue placeholder="Filtrar por estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="active">Activas</SelectItem>
                  <SelectItem value="closed">Cerradas</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        
          {filteredRaffles.length === 0 && !error ? (
            <div className="text-center py-12">
              <Ticket className="mx-auto h-16 w-16 text-muted-foreground mb-4" />
              <h2 className="text-2xl font-semibold">No se encontraron rifas</h2>
              <p className="text-muted-foreground">
                {searchTerm || filterStatus !== 'all' ? 'Intente ajustar su búsqueda o filtros.' : 'Aún no se han creado rifas. ¡Cree una nueva para comenzar!'}
              </p>
              {!(searchTerm || filterStatus !== 'all') && (
                <Button asChild className="mt-6">
                  <Link href="/create-raffle">Crear Nueva Rifa</Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredRaffles.map((raffle) => {
                const progress = raffle.ticketQuantity > 0 ? (raffle.ticketsSold / raffle.ticketQuantity) * 100 : 0;
                const isClosed = raffle.closeDate && endOfDay(new Date(raffle.closeDate)) < new Date();
                return (
                  <Card key={raffle.id} className="shadow-lg hover:shadow-xl transition-shadow duration-300 flex flex-col">
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <CardTitle className="text-xl font-semibold text-primary">{raffle.title}</CardTitle>
                        <Badge variant={isClosed ? "destructive" : "default"} className="ml-2 whitespace-nowrap">
                          {isClosed ? "Cerrada" : "Activa"}
                        </Badge>
                      </div>
                      <CardDescription>
                        Creada el {raffle.createdAt ? format(new Date(raffle.createdAt), "PPP", { locale: es }) : 'Fecha desconocida'}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 flex-grow">
                      <div>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-muted-foreground">Tickets Vendidos</span>
                          <span>{raffle.ticketsSold} / {raffle.ticketQuantity}</span>
                        </div>
                        <Progress value={progress} aria-label={`${progress.toFixed(0)}% de tickets vendidos`} className="h-3"/>
                      </div>
                      <div className="flex items-center text-sm text-muted-foreground">
                        <DollarSign className="h-4 w-4 mr-2 text-accent" />
                        Precio: {raffle.price} Bs.
                      </div>
                      <div className="flex items-center text-sm text-muted-foreground">
                        <CalendarDays className="h-4 w-4 mr-2 text-accent" />
                        {raffle.closeDate 
                          ? `Cierra el: ${format(new Date(raffle.closeDate), "PPP p", { locale: es })}`
                          : "Duración: Hasta completar ventas"}
                      </div>
                    </CardContent>
                    <CardFooter>
                      <Button asChild className="w-full bg-accent hover:bg-accent/90 text-accent-foreground justify-start overflow-hidden">
                        <Link href={`/manage-raffles/${raffle.id}`}>
                          <Eye className="mr-2 h-5 w-5" />
                          Ver Detalles y Gestionar
                        </Link>
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </ProtectedRoute>
  );
}
