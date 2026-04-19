
"use client";

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { Raffle, User } from '@/types';
import { getRaffleById, updateRaffleStatus, deleteRaffle, updateRaffleTitle, extendRaffleCloseDate } from '@/lib/raffles';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Eye, Ticket, CalendarDays, DollarSign, Gift, CreditCard, Users, List, ArrowLeft, AlertTriangle, Package, Tag, Hash, Info, Pause, Play, Trash2, Pencil, CalendarPlus, CalendarCheck, Landmark } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ManagePayments from '@/components/raffles/ManagePayments';
import ViewPurchasedTickets from '@/components/raffles/ViewPurchasedTickets';
import AccountingView from '@/components/raffles/AccountingView';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';


export default function RaffleDetailsPage() {
  const params = useParams();
  const raffleId = params.raffleId as string;
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [raffle, setRaffle] = useState<Raffle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isAlertOpen, setIsAlertOpen] = useState(false);

  // New state for editing title
  const [isTitleDialogOpen, setIsTitleDialogOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [isUpdatingTitle, setIsUpdatingTitle] = useState(false);

  // New state for extending date
  const [isExtendingDate, setIsExtendingDate] = useState(false);
  const [isExtendDateAlertOpen, setIsExtendDateAlertOpen] = useState(false);

  useEffect(() => {
    if (raffleId) {
      async function loadRaffleDetails() {
        setIsLoading(true);
        setError(null);
        try {
          const data = await getRaffleById(raffleId);
          if (data) {
            setRaffle(data);
            setNewTitle(data.title); // Initialize newTitle state
          } else {
            setError("Rifa no encontrada o ha sido eliminada.");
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
    if (!raffle || !user || (raffle.status !== 'open' && raffle.status !== 'paused')) return;
    setIsUpdatingStatus(true);
    const newStatus = raffle.status === 'open' ? 'paused' : 'open';
    try {
      await updateRaffleStatus(raffle.id, newStatus, user);
      setRaffle({ ...raffle, status: newStatus });
      toast({
        title: "Estado Actualizado",
        description: `La rifa ahora está ${newStatus === 'open' ? 'activa' : 'en pausa'}.`,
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
  
  const handleUpdateTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!raffle || !newTitle.trim() || !user) return;
    setIsUpdatingTitle(true);
    try {
      await updateRaffleTitle(raffle.id, newTitle, user);
      setRaffle({ ...raffle, title: newTitle });
      toast({
        title: "Título Actualizado",
        description: `El nuevo título de la rifa es "${newTitle}".`,
        variant: "default",
      });
      setIsTitleDialogOpen(false);
    } catch (error) {
      console.error("Error updating raffle title:", error);
      toast({
        title: "Error al Actualizar Título",
        description: "No se pudo cambiar el título de la rifa.",
        variant: "destructive",
      });
    } finally {
      setIsUpdatingTitle(false);
    }
  };

  const handleExtendCloseDate = async () => {
    if (!raffle || !user) return;
    setIsExtendingDate(true);
    try {
      const newDate = await extendRaffleCloseDate(raffle.id, 7, user);
      setRaffle({ ...raffle, closeDate: newDate, hasBeenExtended: true });
      toast({
        title: "Fecha Extendida",
        description: `La fecha de cierre ha sido extendida por 7 días. Nueva fecha: ${format(newDate, "PPP p", { locale: es })}`,
        variant: "default",
      });
      setIsExtendDateAlertOpen(false);
    } catch (error) {
      console.error("Error extending raffle close date:", error);
      toast({
        title: "Error al Extender Fecha",
        description: error instanceof Error ? error.message : "No se pudo extender la fecha de cierre.",
        variant: "destructive",
      });
    } finally {
      setIsExtendingDate(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!raffle || !user) return;
    setIsDeleting(true);
    try {
      await deleteRaffle(raffle.id, user);
      toast({
        title: "Rifa Eliminada",
        description: `La rifa "${raffle.title}" ha sido eliminada. Ya no será visible.`,
        variant: "default",
      });
      router.push('/manage-raffles');
    } catch (error) {
      console.error("Error deleting raffle:", error);
      toast({
        title: "Error al Eliminar",
        description: "No se pudo eliminar la rifa.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setIsAlertOpen(false);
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
            <div className="flex flex-col md:flex-row justify-between items-start gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-3xl font-bold text-primary">{raffle.title}</CardTitle>
                  {isAdmin && (
                    <Dialog open={isTitleDialogOpen} onOpenChange={setIsTitleDialogOpen}>
                        <DialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                            <Pencil className="h-5 w-5 text-muted-foreground" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Editar Título de la Rifa</DialogTitle>
                            <DialogDescription>
                              Ingrese el nuevo título para la rifa. Este cambio se reflejará en toda la aplicación.
                            </DialogDescription>
                          </DialogHeader>
                          <form onSubmit={handleUpdateTitle} className="space-y-4">
                              <div className="space-y-2">
                                <Label htmlFor="newTitleInput">Nuevo Título</Label>
                                <Input
                                  id="newTitleInput"
                                  value={newTitle}
                                  onChange={(e) => setNewTitle(e.target.value)}
                                  placeholder="Escriba el nuevo título aquí"
                                  disabled={isUpdatingTitle}
                                />
                              </div>
                              <DialogFooter>
                                <Button type="button" variant="secondary" onClick={() => setIsTitleDialogOpen(false)} disabled={isUpdatingTitle}>
                                  Cancelar
                                </Button>
                                <Button type="submit" disabled={isUpdatingTitle || !newTitle.trim()}>
                                  {isUpdatingTitle ? "Guardando..." : "Guardar Cambios"}
                                </Button>
                              </DialogFooter>
                          </form>
                        </DialogContent>
                      </Dialog>
                  )}
                </div>
                <CardDescription className="mt-1 text-md">
                   Gestiona los detalles de la rifa, pagos y premios.
                </CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                <Badge 
                    variant={
                        raffle.status === 'open' ? 'default' :
                        raffle.status === 'paused' ? 'secondary' :
                        'destructive'
                    } 
                    className="text-sm px-3 py-1"
                >
                    {
                        raffle.status === 'open' ? "Abierta para la venta" :
                        raffle.status === 'paused' ? "En Pausa" :
                        "Cerrada"
                    }
                </Badge>
                {isAdmin && (
                  <>
                    {(raffle.status === 'open' || raffle.status === 'paused') && (
                      <Button
                        onClick={handleToggleStatus}
                        disabled={isUpdatingStatus || isDeleting}
                        variant={raffle.status === 'open' ? "secondary" : "default"}
                        size="sm"
                        className="w-full sm:w-auto"
                      >
                        {raffle.status === 'open' ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
                        {isUpdatingStatus ? "Cambiando..." : (raffle.status === 'open' ? "Pausar Rifa" : "Reanudar Rifa")}
                      </Button>
                    )}
                    <Button
                      onClick={() => setIsAlertOpen(true)}
                      disabled={isDeleting || isUpdatingStatus}
                      variant="destructive"
                      size="sm"
                      className="w-full sm:w-auto"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Eliminar Rifa
                    </Button>
                  </>
                )}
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
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-muted-foreground">
                  <div className="flex items-center">
                      <CalendarDays className="h-5 w-5 mr-3 text-accent" />
                      <span>Fecha Cierre: <span className="font-semibold text-foreground">{format(new Date(raffle.closeDate), "PPP p", { locale: es })}</span></span>
                  </div>
                   {isAdmin && !raffle.hasBeenExtended && (
                    <AlertDialog open={isExtendDateAlertOpen} onOpenChange={setIsExtendDateAlertOpen}>
                        <AlertDialogTrigger asChild>
                            <Button variant="secondary" size="sm">
                                <CalendarPlus className="mr-2 h-4 w-4" />
                                Extender 7 Días
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>¿Confirmar Extensión de Fecha?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Está a punto de extender la fecha de cierre por 7 días adicionales a partir de la fecha actual. Esta acción solo se puede realizar una vez por rifa. ¿Desea continuar?
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel disabled={isExtendingDate}>Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={handleExtendCloseDate} disabled={isExtendingDate}>
                                    {isExtendingDate ? "Extendiendo..." : "Sí, Extender"}
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                  )}
                  {isAdmin && raffle.hasBeenExtended && (
                    <Badge variant="outline" className="text-sm px-3 py-1.5 border-yellow-500 text-yellow-600 bg-yellow-500/10">
                        <CalendarCheck className="mr-2 h-4 w-4"/>
                        Fecha Ya Extendida
                    </Badge>
                  )}
                </div>
                 <div className="flex items-center text-muted-foreground">
                    <Ticket className="h-5 w-5 mr-3 text-accent" />
                    <span>Tickets Disponibles: <span className="font-semibold text-foreground">{raffle.ticketQuantity - raffle.ticketsSold}</span></span>
                  </div>
              </div>
            </div>
            
            <Tabs defaultValue="payments" className="w-full">
               <TabsList className={cn("grid w-full mb-4 bg-primary/10 h-auto", isAdmin ? "sm:grid-cols-4" : "grid-cols-1")}>
                {isAdmin && (
                  <TabsTrigger 
                    value="tickets" 
                    className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md whitespace-normal h-auto py-2 hover:bg-primary/80 hover:text-primary-foreground transition-colors duration-150"
                  >
                    <Users className="mr-2 h-5 w-5 flex-shrink-0" /> Tickets Comprados
                  </TabsTrigger>
                )}
                <TabsTrigger 
                  value="payments" 
                  className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md whitespace-normal h-auto py-2 hover:bg-primary/80 hover:text-primary-foreground transition-colors duration-150"
                >
                  <CreditCard className="mr-2 h-5 w-5 flex-shrink-0" /> Gestionar Pagos
                </TabsTrigger>
                {isAdmin && (
                   <TabsTrigger 
                    value="accounting" 
                    className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md whitespace-normal h-auto py-2 hover:bg-primary/80 hover:text-primary-foreground transition-colors duration-150"
                  >
                    <Landmark className="mr-2 h-5 w-5 flex-shrink-0" /> Contaduría
                  </TabsTrigger>
                )}
                {isAdmin && (
                  <TabsTrigger 
                    value="prizes" 
                    className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md whitespace-normal h-auto py-2 hover:bg-primary/80 hover:text-primary-foreground transition-colors duration-150"
                  >
                    <Gift className="mr-2 h-5 w-5 flex-shrink-0" /> Lista de Premios
                  </TabsTrigger>
                )}
              </TabsList>

              {isAdmin && (
                <TabsContent value="tickets">
                  <ViewPurchasedTickets raffleId={raffleId} />
                </TabsContent>
              )}

              <TabsContent value="payments">
                <ManagePayments raffleId={raffleId} />
              </TabsContent>

              {isAdmin && (
                <TabsContent value="accounting">
                  <AccountingView raffle={raffle} />
                </TabsContent>
              )}

              {isAdmin && (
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
                                <TableHead className="text-right"><DollarSign className="h-5 w-5 text-muted-foreground inline-block mr-1"/>Costo</TableHead>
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
                                  <TableCell className="text-right font-mono">{prize.cost ? `${prize.cost.toFixed(2)} Bs.` : 'N/A'}</TableCell>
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
              )}
            </Tabs>

          </CardContent>
           <CardFooter className="p-6 border-t">
             <p className="text-xs text-muted-foreground">
                Rifa creada el {raffle.createdAt ? format(new Date(raffle.createdAt), "PPPp", { locale: es }) : 'Fecha desconocida'}.
             </p>
           </CardFooter>
        </Card>
        
        <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-6 w-6 text-destructive" />
                ¿Confirmar Eliminación?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Está a punto de eliminar la rifa: <strong className="text-foreground">{raffle.title}</strong>.
                <br /><br />
                Esta acción es <strong className="text-destructive">irreversible</strong> y marcará la rifa como eliminada, ocultándola de las listas principales. El historial se conservará en la colección de auditoría.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmDelete} disabled={isDeleting} className="bg-destructive hover:bg-destructive/90">
                {isDeleting ? "Eliminando..." : "Sí, Eliminar"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </ProtectedRoute>
  );
}
