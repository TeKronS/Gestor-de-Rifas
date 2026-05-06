
"use client";

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useAuth } from '@/contexts/AuthContext';
import { Mail, Lock, AlertTriangle, Info } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { FirebaseError } from 'firebase/app';

const formSchema = z.object({
  email: z.string().email({ message: 'Por favor ingrese un email válido.' }),
  password: z.string().min(6, { message: 'La contraseña debe tener al menos 6 caracteres.' }),
});

type LoginFormValues = z.infer<typeof formSchema>;

export default function LoginForm() {
  const { login } = useAuth();
  const { toast } = useToast();
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const { setError, formState: { errors } } = form;

  async function onSubmit(values: LoginFormValues) {
    form.clearErrors(); // Clear previous errors, including root errors
    try {
      await login(values.email, values.password);
    } catch (error) {
      console.error("Login failed on form:", error);
      const firebaseError = error as FirebaseError;
      let errorMessage = "Ocurrió un problema al intentar iniciar sesión. Por favor, inténtelo de nuevo.";

      if (firebaseError.code === 'auth/invalid-credential' || firebaseError.code === 'auth/user-not-found' || firebaseError.code === 'auth/wrong-password') {
        errorMessage = "El email o la contraseña son incorrectos. Por favor, verifique sus credenciales.";
      }
      
      setError("root.serverError", { type: "manual", message: errorMessage });
      toast({
        title: "Error de Inicio de Sesión",
        description: errorMessage,
        variant: "destructive",
      });
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-10rem)] relative px-4">
      {/* Aviso móvil: aparece arriba del formulario en pantallas pequeñas */}
      <div className="w-full max-w-md mb-4 sm:hidden animate-in fade-in slide-in-from-top-4 duration-500">
        <Alert className="shadow-lg border-accent bg-card border-2">
          <Info className="h-4 w-4 text-accent" />
          <AlertTitle className="text-primary font-bold text-xs">Acceso Demo</AlertTitle>
          <AlertDescription className="text-[10px] leading-tight mt-1">
            <strong>Email:</strong> ejemplo@gmail.com<br />
            <strong>Clave:</strong> 123456789
          </AlertDescription>
        </Alert>
      </div>

      <Card className="w-full max-w-md shadow-xl border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="text-3xl font-bold text-center text-primary">Iniciar Sesión</CardTitle>
          <CardDescription className="text-center">
            Ingrese sus credenciales para acceder al panel de administración.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <FormControl>
                        <Input type="email" placeholder="ejemplo@correo.com" {...field} className="pl-10" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contraseña</FormLabel>
                     <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <FormControl>
                        <Input type="password" placeholder="••••••••" {...field} className="pl-10" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {errors.root?.serverError && (
                <div className="flex items-center gap-2 text-sm font-medium text-destructive p-3 bg-destructive/10 border border-destructive/30 rounded-lg">
                  <AlertTriangle className="h-5 w-5 flex-shrink-0" />
                  <span>{errors.root.serverError.message}</span>
                </div>
              )}

              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground font-bold text-lg shadow-md" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Ingresando..." : "Ingresar"}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>

      {/* Ventana Flotante de Credenciales Demo (Desktop) */}
      <div className="fixed bottom-8 right-8 z-50 hidden sm:block animate-in fade-in slide-in-from-bottom-8 duration-1000">
        <Alert className="w-80 shadow-2xl border-2 border-accent bg-card/95 backdrop-blur-sm">
          <Info className="h-6 w-6 text-accent" />
          <AlertTitle className="text-primary font-bold text-lg">Prueba la Aplicación</AlertTitle>
          <AlertDescription className="mt-2">
            <p className="text-sm text-muted-foreground mb-3">Usa esta cuenta de prueba para explorar todas las funciones de administrador:</p>
            <div className="bg-primary/5 p-3 rounded-md border border-accent/20 font-mono text-sm space-y-1">
              <p className="flex justify-between">
                <span className="text-primary font-bold">Email:</span> 
                <span className="text-foreground select-all">ejemplo@gmail.com</span>
              </p>
              <p className="flex justify-between">
                <span className="text-primary font-bold">Clave:</span> 
                <span className="text-foreground select-all">123456789</span>
              </p>
            </div>
            <p className="mt-3 text-[10px] text-center text-muted-foreground italic">
              Haz clic sobre los datos para copiarlos.
            </p>
          </AlertDescription>
        </Alert>
      </div>
    </div>
  );
}
