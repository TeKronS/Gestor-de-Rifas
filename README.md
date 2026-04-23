# Gestor de Rifas Pro

Plataforma profesional para la gestión integral de rifas y sorteos, construida con Next.js y Firebase.

## Descripción

**Gestor de Rifas Pro** es una solución completa y robusta diseñada para automatizar y profesionalizar la venta de tickets. Permite crear rifas detalladas, gestionar pagos de clientes en tiempo real, asignar tickets automáticamente, y mantener un registro seguro de ganadores y transacciones. Su arquitectura incluye roles de usuario (administradores y empleados) para una delegación de tareas segura y eficiente.

## Características Principales

- **Creación y Gestión de Rifas:** Define premios, cantidad de tickets, precios y fechas de cierre.
- **Verificación de Pagos:** Bandeja de entrada para revisar, aprobar o rechazar pagos de clientes.
- **Asignación Automática de Tickets:** Los números se asignan y marcan como vendidos al confirmar un pago.
- **Gestión de Usuarios con Roles:** Crea cuentas para administradores (control total) y empleados (solo gestión de pagos).
- **Registro de Ganadores:** Asigna premios a los tickets ganadores y mantiene un historial.
- **Resúmenes Financieros:** Calcula ingresos, costos y ganancias.
- **Auditoría de Acciones:** Registra eventos importantes para seguridad y seguimiento.

## Stack Tecnológico

- **Frontend:** Next.js (App Router), React, TypeScript, ShadCN UI, Tailwind CSS.
- **Backend:** Firebase (Firestore para la base de datos, Firebase Authentication para la autenticación).
