
"use client";

import type { Raffle } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from "@/components/ui/separator";
import { Banknote, Landmark, Wallet, PiggyBank, Scale, Gift } from 'lucide-react';

interface AccountingViewProps {
  raffle: Raffle;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('es-VE', {
    style: 'currency',
    currency: 'VED', // Using VED for Bolivar Digital
    minimumFractionDigits: 2,
  }).format(value);
};

export default function AccountingView({ raffle }: AccountingViewProps) {
  const { ticketsSold, price, conalotFeePercentage = 0, beneficencePercentage = 0, prizeCost = 0 } = raffle;

  const totalRevenue = ticketsSold * price;
  const conalotFeeAmount = totalRevenue * (conalotFeePercentage / 100);
  
  // Beneficence is calculated on the profit after the CONALOT fee
  const baseForBeneficence = totalRevenue - conalotFeeAmount;
  const beneficenceAmount = beneficencePercentage > 0 ? baseForBeneficence * (beneficencePercentage / 100) : 0;

  const totalDeductions = conalotFeeAmount + beneficenceAmount + prizeCost;
  const netRevenue = totalRevenue - totalDeductions;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl text-primary flex items-center">
          <Wallet className="mr-3 h-6 w-6" />
          Resumen de Contaduría
        </CardTitle>
        <CardDescription>
          Cálculos financieros basados en las ventas de tickets y los porcentajes de tarifas configurados.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Gross Revenue Section */}
        <div className="p-4 rounded-lg bg-muted/50 border border-dashed">
            <h3 className="text-lg font-semibold text-foreground mb-2">Ingresos</h3>
            <div className="flex justify-between items-center text-lg">
                <span className="text-muted-foreground">Ingresos Brutos ({ticketsSold} tickets x {formatCurrency(price)})</span>
                <span className="font-bold text-primary">{formatCurrency(totalRevenue)}</span>
            </div>
        </div>
        
        {/* Deductions Section */}
        <div className="space-y-4">
            <h3 className="text-lg font-semibold text-foreground">Deducciones y Contribuciones</h3>
            <div className="flex justify-between items-center">
                <div className="flex items-center text-muted-foreground">
                    <Gift className="mr-2 h-5 w-5 text-accent" />
                    <span>Costo del Premio</span>
                </div>
                <span className="font-medium">{formatCurrency(prizeCost)}</span>
            </div>
            <div className="flex justify-between items-center">
                <div className="flex items-center text-muted-foreground">
                    <Banknote className="mr-2 h-5 w-5 text-accent" />
                    <span>Tarifa CONALOT ({conalotFeePercentage}%)</span>
                </div>
                <span className="font-medium">{formatCurrency(conalotFeeAmount)}</span>
            </div>
            <div className="flex justify-between items-center">
                <div className="flex flex-col">
                    <div className="flex items-center text-muted-foreground">
                        <Landmark className="mr-2 h-5 w-5 text-accent" />
                        <span>Contribución Benéfica ({beneficencePercentage}%)</span>
                    </div>
                    {beneficencePercentage > 0 && (
                        <p className="text-xs text-muted-foreground pl-7">(sobre ingresos menos tarifa CONALOT)</p>
                    )}
                </div>
                <span className="font-medium">{formatCurrency(beneficenceAmount)}</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center font-semibold">
                <div className="flex items-center">
                    <Scale className="mr-2 h-5 w-5 text-destructive" />
                    <span>Total Deducciones</span>
                </div>
                <span className="text-destructive">{formatCurrency(totalDeductions)}</span>
            </div>
        </div>
        
        {/* Net Revenue Section */}
        <div className="p-4 rounded-lg bg-green-500/10 border-2 border-green-500/50">
            <div className="flex justify-between items-center text-xl">
                <div className="flex items-center font-bold text-green-700">
                    <PiggyBank className="mr-3 h-7 w-7" />
                    <span>Ingreso Neto</span>
                </div>
                <span className="font-bold text-green-700">{formatCurrency(netRevenue)}</span>
            </div>
        </div>
      </CardContent>
    </Card>
  );
}
