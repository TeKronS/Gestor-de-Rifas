"use client";

import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';
import Image from 'next/image';
import { LogIn, LogOut } from 'lucide-react';

export default function Header() {
  const { user, logout, isLoading } = useAuth();

  return (
    <header className="bg-primary text-primary-foreground shadow-md">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2 text-2xl font-bold">
          <Image 
            src="/RifaIcon.png" 
            alt="Gestor de Rifas Pro Logo" 
            width={32} 
            height={32} 
            className="h-8 w-8 object-contain"
          />
          <span>Gestor de Rifas Pro</span>
        </Link>
        <nav>
          {isLoading ? (
            <div className="h-8 w-20 animate-pulse rounded-md bg-primary-foreground/20" />
          ) : user ? (
            <Button variant="ghost" onClick={logout} className="hover:bg-primary-foreground/10 hover:text-primary-foreground">
              <LogOut className="mr-2 h-5 w-5" />
              Cerrar Sesión
            </Button>
          ) : (
            <Button variant="ghost" asChild className="hover:bg-primary-foreground/10 hover:text-primary-foreground">
              <Link href="/">
                <LogIn className="mr-2 h-5 w-5" />
                Iniciar Sesión
              </Link>
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}
