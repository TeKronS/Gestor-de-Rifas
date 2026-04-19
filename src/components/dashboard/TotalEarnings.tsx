'use client';

import type { Raffle } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Banknote, Landmark, Wallet, PiggyBank, Scale, Gift, DollarSign } from 'lucide-react';
import { useMemo } from 'react';

interface TotalEarningsProps {
  raffles: Raffle[];
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('es-VE', {
    style: 'currency',
    currency: 'VED', // Using VED for Bolivar Digital
    minimumFractionDigits: 2,
  }).format(value);
};

export default function TotalEarnings({ raffles }: TotalEarningsProps) {
  const stats = useMemo(() => {
    let totalRevenue = 0;
    let totalPrizeCost = 0;
    let totalConalotFee = 0;
    let totalBeneficence = 0;

    for (const raffle of raffles) {
      const {
        ticketsSold,
        price,
        prizeCost = 0,
        conalotFeePercentage = 0,
        beneficencePercentage = 0,
      } = raffle;

      const raffleRevenue = ticketsSold * price;
      const conalotFeeAmount = raffleRevenue * (conalotFeePercentage / 100);
      const baseForBeneficence = raffleRevenue - conalotFeeAmount;
      const beneficenceAmount = beneficencePercentage > 0 ? baseForBeneficence * (beneficencePercentage / 100) : 0;
      
      totalRevenue += raffleRevenue;
      totalPrizeCost += prizeCost;
      totalConalotFee += conalotFeeAmount;
      totalBeneficence += beneficenceAmount;
    }
    
    const totalDeductions = totalPrizeCost + totalConalotFee + totalBeneficence;
    const netProfit = totalRevenue - totalDeductions;

    return {
      totalRevenue,
      totalPrizeCost,
      totalConalotFee,
      totalBeneficence,
      totalDeductions,
      netProfit,
    };
  }, [raffles]);

  return (
    <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300 md:col-span-2">
      <CardHeader>
        <CardTitle className="text-2xl font-semibold text-primary flex items-center">
            <DollarSign className="mr-3 h-8 w-8 text-accent" />
            Resumen Financiero Total
        </CardTitle>
        <CardDescription>
          Un resumen de los ingresos, costos y ganancias de todas las rifas completadas y en curso.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="p-4 rounded-lg bg-muted/50 border border-dashed">
            <div className="flex justify-between items-center text-lg">
                <span className="text-muted-foreground flex items-center"><Wallet className="mr-2 h-5 w-5" /> Ingresos Brutos Totales</span>
                <span className="font-bold text-primary">{formatCurrency(stats.totalRevenue)}</span>
            </div>
        </div>

        <div className="space-y-4">
            <h3 className="text-lg font-semibold text-foreground">Deducciones Totales</h3>
            <div className="flex justify-between items-center">
                <div className="flex items-center text-muted-foreground">
                    <Gift className="mr-2 h-5 w-5 text-accent" />
                    <span>Costo Total de Premios</span>
                </div>
                <span className="font-medium">{formatCurrency(stats.totalPrizeCost)}</span>
            </div>
             <div className="flex justify-between items-center">
                <div className="flex items-center text-muted-foreground">
                    <Banknote className="mr-2 h-5 w-5 text-accent" />
                    <span>Tarifa Total CONALOT</span>
                </div>
                <span className="font-medium">{formatCurrency(stats.totalConalotFee)}</span>
            </div>
            <div className="flex justify-between items-center">
                <div className="flex items-center text-muted-foreground">
                    <Landmark className="mr-2 h-5 w-5 text-accent" />
                    <span>Contribución Benéfica Total</span>
                </div>
                <span className="font-medium">{formatCurrency(stats.totalBeneficence)}</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center font-semibold">
                <div className="flex items-center">
                    <Scale className="mr-2 h-5 w-5 text-destructive" />
                    <span>Total Deducciones</span>
                </div>
                <span className="text-destructive">{formatCurrency(stats.totalDeductions)}</span>
            </div>
        </div>

         <div className="p-4 rounded-lg bg-green-500/10 border-2 border-green-500/50">
            <div className="flex justify-between items-center text-xl">
                <div className="flex items-center font-bold text-green-700">
                    <PiggyBank className="mr-3 h-7 w-7" />
                    <span>Ganancia Neta Total</span>
                </div>
                <span className="font-bold text-green-700">{formatCurrency(stats.netProfit)}</span>
            </div>
        </div>
      </CardContent>
    </Card>
  );
}
