
"use client";

import LoginForm from '@/components/auth/LoginForm';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { PenSquare, LayoutList, Ticket, Gift, DollarSign, CalendarClock, Users, Award, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function HomePage() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[calc(100vh-10rem)]">
        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-primary"></div>
      </div>
    );
  }

  if (!user) {
    return <LoginForm />;
  }

  return (
    <div className="space-y-8">
      <section className="text-center">
        <h1 className="text-3xl sm:text-4xl font-bold text-primary break-words">Bienvenido, {user.name || user.email}!</h1>
        <p className="text-muted-foreground mt-2 text-base sm:text-lg">Seleccione una opción para comenzar a administrar sus rifas.</p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300 flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-2xl font-semibold text-primary">Crear Nueva Rifa</CardTitle>
            <PenSquare className="h-10 w-10 text-accent" />
          </CardHeader>
          <CardContent className="flex flex-col flex-grow">
            <CardDescription className="mb-4">
              Configure todos los detalles para una nueva rifa, incluyendo premios, precios y fechas.
            </CardDescription>
            <Button asChild className="w-full bg-primary hover:bg-primary/90 text-primary-foreground mt-auto" size="lg">
              <Link href="/create-raffle">
                <PenSquare className="mr-2 h-5 w-5" />
                Crear Rifa
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300 flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-2xl font-semibold text-primary">Gestionar Rifas Existentes</CardTitle>
            <LayoutList className="h-10 w-10 text-accent" />
          </CardHeader>
          <CardContent className="flex flex-col flex-grow">
            <CardDescription className="mb-4">
              Vea, edite y administre todas sus rifas activas y pasadas. Realice seguimiento de ventas y gestione pagos.
            </CardDescription>
            <Button asChild className="w-full bg-secondary hover:bg-secondary/80 text-secondary-foreground mt-auto" size="lg">
              <Link href="/manage-raffles">
                <LayoutList className="mr-2 h-5 w-5" />
                Gestionar Rifas
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300 flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-2xl font-semibold text-primary">Agregar Ganadores</CardTitle>
            <Award className="h-10 w-10 text-accent" />
          </CardHeader>
          <CardContent className="flex flex-col flex-grow">
            <CardDescription className="mb-4">
              Seleccione los ganadores de las rifas finalizadas y registre los resultados.
            </CardDescription>
            <Button asChild className="w-full bg-primary hover:bg-primary/90 text-primary-foreground mt-auto" size="lg">
              <Link href="/add-winners">
                <Award className="mr-2 h-5 w-5" />
                Agregar Ganadores
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300 flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-2xl font-semibold text-primary">Gestionar Ganadores</CardTitle>
            <ClipboardList className="h-10 w-10 text-accent" />
          </CardHeader>
          <CardContent className="flex flex-col flex-grow">
            <CardDescription className="mb-4">
              Vea y administre la lista de ganadores de todas sus rifas.
            </CardDescription>
            <Button asChild className="w-full bg-secondary hover:bg-secondary/80 text-secondary-foreground mt-auto" size="lg">
              <Link href="/manage-winners">
                <ClipboardList className="mr-2 h-5 w-5" />
                Gestionar Ganadores
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold text-center mb-6 text-primary">Funcionalidades Clave</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[
            { icon: Ticket, title: "Gestión de Tickets", description: "Control total sobre la cantidad y precio de los tickets." },
            { icon: Gift, title: "Lista de Premios Detallada", description: "Defina múltiples premios con información opcional de marca, modelo y serial." },
            { icon: CalendarClock, title: "Fechas de Cierre Flexibles", description: "Establezca fechas de cierre para sus rifas o déjelas abiertas." },
            { icon: DollarSign, title: "Administración de Pagos", description: "Confirme pagos, gestione estados y mantenga un registro claro." },
            { icon: Users, title: "Seguimiento de Compradores", description: "Busque tickets y vea la información de los compradores." },
            { icon: Award, title: "Selección de Ganadores", description: "Asigne ganadores a sus rifas de forma sencilla." },
            { icon: ClipboardList, title: "Historial de Ganadores", description: "Mantenga un registro de todos los ganadores." },
          ].map(item => (
            <Card key={item.title} className="bg-card border border-border/50 p-1">
              <CardContent className="p-4 flex flex-col items-center text-center">
                <item.icon className="h-12 w-12 text-accent mb-3" />
                <h3 className="text-lg font-medium mb-1">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
