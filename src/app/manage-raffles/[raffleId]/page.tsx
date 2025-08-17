
"use client";

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { Raffle, Prize } from '@/types';
import { getRaffleById, updateRaffleStatus } from '@/lib/raffles';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Eye, Ticket, CalendarDays, DollarSign, Gift, CreditCard, Users, List, ArrowLeft, AlertTriangle, Package, Tag, Hash, Info, TrendingUp, Power, PowerOff } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ManagePayments from '@/components/raffles/ManagePayments';
import ViewPurchasedTickets from '@/components/raffles/ViewPurchasedTickets';
import { useToast } from '@/hooks/use-toast';


export default function RaffleDetailsPage() {
  const params = useParams();
  const raffleId = params.raffleId as string;
  const router = useRouter();
  const { toast } = useToast();

  const [raffle, setRaffle] = useState<Raffle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (raffleId) {
      async function loadRaffleDetails() {
        setIsLoading(true);
        setError(null);
        try {
          const data = await getRaffleById(raffleId);
          if (data) {
            setRaffle(data);
          } else {
            setError("Rifa no encontrada.");
          }
        } catch (err) {
          console.error("Error fetching raffle details:", err);
          setError("Error al cargar los detalles de la rifa.");
        } finally {
          setIsLoading(false);
        }
      }
      loadRaffleDetails();
    }
  }, [raffleId]);

  const handleToggleStatus = async () => {
    if (!raffle) return;
    setIsUpdatingStatus(true);
    const newStatus = raffle.status === 'open' ? 'closed' : 'open';
    try {
      await updateRaffleStatus(raffle.id, newStatus);
      setRaffle({ ...raffle, status: newStatus });
      toast({
        title: "Estado Actualizado",
        description: `La rifa ahora está ${newStatus === 'open' ? 'abierta' : 'cerrada'}.`,
        variant: "default",
      });
    } catch (error) {
      console.error("Error updating raffle status:", error);
      toast({
        title: "Error al Actualizar",
        description: "No se pudo cambiar el estado de la rifa.",
        variant: "destructive",
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex justify-center items-center min-h-[calc(100vh-10rem)]">
          <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-primary"></div>
        </div>
      </ProtectedRoute>
    );
  }

  if (error) {
    return (
      <ProtectedRoute>
        <Alert variant="destructive" className="max-w-lg mx-auto">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
          <Button variant="outline" onClick={() => router.push('/manage-raffles')} className="mt-4">
            <ArrowLeft className="mr-2 h-4 w-4" /> Volver a Gestionar Rifas
          </Button>
        </Alert>
      </ProtectedRoute>
    );
  }

  if (!raffle) {
    return (
      <ProtectedRoute>
        <p className="text-center">No se encontró la información de la rifa.</p>
        <Button variant="outline" onClick={() => router.push('/manage-raffles')} className="mt-4 mx-auto block">
            <ArrowLeft className="mr-2 h-4 w-4" /> Volver a Gestionar Rifas
        </Button>
      </ProtectedRoute>
    );
  }

  const progress = raffle.ticketQuantity > 0 ? (raffle.ticketsSold / raffle.ticketQuantity) * 100 : 0;
  const isRaffleOpen = raffle.status === 'open';

  return (
    <ProtectedRoute>
      <div className="space-y-8">
        <Button variant="outline" asChild>
          <Link href="/manage-raffles">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver a Todas las Rifas
          </Link>
        </Button>

        <Card className="shadow-xl">
          <CardHeader className="bg-secondary/50 p-6 rounded-t-lg">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="flex-1">
                <CardTitle className="text-3xl font-bold text-primary">{raffle.title}</CardTitle>
                <CardDescription className="mt-1 text-md">
                   Gestiona los detalles de la rifa, pagos y premios.
                </CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                 <Badge variant={isRaffleOpen ? "default" : "destructive"} className="text-sm px-3 py-1">
                  {isRaffleOpen ? "Abierta para la venta" : "Cerrada para la venta"}
                </Badge>
                <Button
                  onClick={handleToggleStatus}
                  disabled={isUpdatingStatus}
                  variant={isRaffleOpen ? "destructive" : "default"}
                  size="sm"
                  className="w-full sm:w-auto"
                >
                  {isRaffleOpen ? <PowerOff className="mr-2 h-4 w-4" /> : <Power className="mr-2 h-4 w-4" />}
                  {isUpdatingStatus ? "Cambiando..." : (isRaffleOpen ? "Cerrar Rifa" : "Abrir Rifa")}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              <div className="space-y-3">
                <h3 className="text-lg font-semibold text-primary">Progreso de Venta</h3>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-muted-foreground">Tickets Vendidos:</span>
                  <span className="font-medium">{raffle.ticketsSold} / {raffle.ticketQuantity}</span>
                </div>
                <Progress value={progress} aria-label={`${progress.toFixed(0)}% de tickets vendidos`} className="h-4 rounded-full" />
                <p className="text-xs text-muted-foreground text-right">{progress.toFixed(2)}% completado</p>
              </div>
              <div className="space-y-3">
                 <h3 className="text-lg font-semibold text-primary">Información General</h3>
                <div className="flex items-center text-muted-foreground">
                  <DollarSign className="h-5 w-5 mr-3 text-accent" />
                  <span>Precio por Ticket: <span className="font-semibold text-foreground">{raffle.price} Bs.</span></span>
                </div>
                {raffle.closeDate && (
                  <div className="flex items-center text-muted-foreground">
                    <CalendarDays className="h-5 w-5 mr-3 text-accent" />
                    <span>Fecha de Cierre (Opcional): <span className="font-semibold text-foreground">{format(new Date(raffle.closeDate), "PPP p", { locale: es })}</span></span>
                  </div>
                )}
                 <div className="flex items-center text-muted-foreground">
                    <Ticket className="h-5 w-5 mr-3 text-accent" />
                    <span>Tickets Disponibles: <span className="font-semibold text-foreground">{raffle.ticketQuantity - raffle.ticketsSold}</span></span>
                  </div>
              </div>
            </div>
            
            <Tabs defaultValue="tickets" className="w-full">
              <TabsList className="grid w-full grid-cols-1 sm:grid-cols-3 mb-4 bg-primary/10 h-auto">
                <TabsTrigger 
                  value="tickets" 
                  className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md whitespace-normal h-auto py-2 hover:bg-primary/80 hover:text-primary-foreground transition-colors duration-150"
                >
                  <Users className="mr-2 h-5 w-5 flex-shrink-0" /> Tickets Comprados
                </TabsTrigger>
                <TabsTrigger 
                  value="payments" 
                  className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md whitespace-normal h-auto py-2 hover:bg-primary/80 hover:text-primary-foreground transition-colors duration-150"
                >
                  <CreditCard className="mr-2 h-5 w-5 flex-shrink-0" /> Gestionar Pagos
                </TabsTrigger>
                <TabsTrigger 
                  value="prizes" 
                  className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md whitespace-normal h-auto py-2 hover:bg-primary/80 hover:text-primary-foreground transition-colors duration-150"
                >
                  <Gift className="mr-2 h-5 w-5 flex-shrink-0" /> Lista de Premios
                </TabsTrigger>
              </TabsList>

              <TabsContent value="tickets">
                <ViewPurchasedTickets raffleId={raffleId} />
              </TabsContent>

              <TabsContent value="payments">
                <ManagePayments raffleId={raffleId} />
              </TabsContent>

              <TabsContent value="prizes">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-xl text-primary">Lista de Premios</CardTitle>
                    <CardDescription>Detalles de los premios ofrecidos en esta rifa.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {raffle.prizes && raffle.prizes.length > 0 ? (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-[50px]"><Package className="h-5 w-5 text-muted-foreground"/></TableHead>
                              <TableHead>Nombre del Premio</TableHead>
                              <TableHead><Tag className="h-5 w-5 text-muted-foreground inline-block mr-1"/>Marca</TableHead>
                              <TableHead><Info className="h-5 w-5 text-muted-foreground inline-block mr-1"/>Modelo</TableHead>
                              <TableHead><Hash className="h-5 w-5 text-muted-foreground inline-block mr-1"/>Serial</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {raffle.prizes.map((prize, index) => (
                              <TableRow key={prize.id}>
                                <TableCell className="font-medium">{index + 1}</TableCell>
                                <TableCell>{prize.name}</TableCell>
                                <TableCell>{prize.brand || 'N/A'}</TableCell>
                                <TableCell>{prize.model || 'N/A'}</TableCell>
                                <TableCell>{prize.serial || 'N/A'}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <p className="text-muted-foreground">No hay premios listados para esta rifa.</p>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

          </CardContent>
           <CardFooter className="p-6 border-t">
             <p className="text-xs text-muted-foreground">
                Rifa creada el {raffle.createdAt ? format(new Date(raffle.createdAt), "PPPp", { locale: es }) : 'Fecha desconocida'}.
             </p>
           </CardFooter>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
