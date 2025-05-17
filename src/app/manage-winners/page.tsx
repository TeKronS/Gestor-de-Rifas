
"use client";

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function ManageWinnersPage() {
  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <Button variant="outline" asChild className="mb-6">
          <Link href="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver al Inicio
          </Link>
        </Button>
        <Card className="w-full max-w-4xl mx-auto shadow-xl">
          <CardHeader>
            <CardTitle className="text-3xl font-bold text-primary">Gestionar Ganadores</CardTitle>
            <CardDescription>
              Esta sección está en desarrollo. Aquí podrá ver y gestionar la lista de ganadores de todas sus rifas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">Próximamente...</p>
            {/* Placeholder for table or list of winners */}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
