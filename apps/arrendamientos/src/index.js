import { PrismaClient } from './infraestructura/cliente-generado/index.js';
import { ClienteInterno } from './infraestructura/ClienteInterno.js';
import { GestionarArrendamientos } from './aplicacion/GestionarArrendamientos.js';
import { crearApp } from './presentacion/app.js';
const secret=process.env.INTERNAL_IDENTITY_SECRET;const prisma=new PrismaClient();
const identidad={secret};
const gestion=new GestionarArrendamientos({prisma,propiedades:new ClienteInterno({baseUrl:process.env.PROPERTIES_SERVICE_URL??'http://propiedades:3002',...identidad}),finanzas:new ClienteInterno({baseUrl:process.env.FINANCE_SERVICE_URL??'http://finanzas:3004',...identidad})});
await prisma.$connect();const app=crearApp({gestion,secret});const server=app.listen(Number(process.env.PORT??3003));
for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>server.close(async()=>{await prisma.$disconnect();process.exit(0);}));
